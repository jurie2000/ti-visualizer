import { z } from "zod";

// Die CSP verbietet eval. Zod prüft sonst mit `new Function`, ob es erlaubt ist,
// und löst dabei eine CSP-Verletzung aus. Ohne JIT entfällt die Probe.
z.config({ jitless: true });

// Grenzen gegen überlange oder schädliche Dateien beim Öffnen
export const LIMITS = {
  nodes: 500,
  edges: 2000,
  zones: 50,
  name: 100,
  description: 2000,
  coord: 100_000,
  waypoints: 20,
  scenarios: 20,
  chapters: 30,
} as const;

const text = (max: number) => z.string().max(max);
const key = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/i);
const coord = z.number().min(-LIMITS.coord).max(LIMITS.coord);
const date = z.iso.date();

export const Point = z.object({ x: coord, y: coord });
export const Rect = z.object({
  x: coord,
  y: coord,
  w: z.number().positive().max(100_000),
  h: z.number().positive().max(100_000),
});
export const Endpoint = z.object({ node: key, port: key });

export const Tone = z.enum([
  "sage",
  "accent",
  "neutral",
  "blue",
  "teal",
  "olive",
  "gold",
  "rust",
  "pink",
  "violet",
  "slate",
  "red",
  "sky",
]);
/** Eigene Farbe als `#rrggbb` (#556). */
export const OwnColor = z.templateLiteral([
  "#",
  z.string().regex(/^[0-9a-fA-F]{6}$/),
]);
/** Form einer Zone (T-715); ohne Angabe gilt `rect`, so bleiben ältere Dateien gültig. */
export const ZoneShape = z.enum(["rect", "ellipse"]);
/** Bauliche Art einer Zone (B-1); ohne Angabe eine einfache Zone, so bleiben ältere Dateien gültig. */
export const ZoneKind = z.enum(["raum", "stockwerk", "gebaeude"]);
/** Tür eines Raums (B-14): Wand und Lage darauf, gezählt von links oder oben. Ohne Angabe unten rechts. */
export const Door = z.object({
  side: z.enum(["top", "right", "bottom", "left"]),
  at: z.enum(["start", "middle", "end"]),
});
/** Weg zwischen den Stockwerken (B-15), an allen Stockwerken gleich; ohne Angabe keiner. */
export const Access = z.enum(["treppenhaus", "fahrstuhl"]);
/** Art eines Gebäudes (B-21); ohne Angabe schlägt die 3D-Ansicht eine vor. */
export const Facility = z.enum(["praxis", "klinik", "rechenzentrum"]);

const Element = z.object({ id: key, label: text(LIMITS.name).optional() });

/** Einrichtungsart (K-14), benannt nach der professionOID im Zertifikat der Karte. */
export const Institution = z.enum([
  "oid_praxis_arzt",
  "oid_zahnarztpraxis",
  "oid_praxis_psychotherapeut",
  "oid_krankenhaus",
  "oid_institution-vorsorge-reha",
  "oid_oeffentliche_apotheke",
  "oid_krankenhausapotheke",
  "oid_institution-pflege",
  "oid_institution-geburtshilfe",
  "oid_praxis-physiotherapeut",
]);

// Karten (D35): eGK als Card, HBA und SMC-B als PinCard, HSM-B als HsmCard, unterschieden über `kind`
export const Card = z.object({
  kind: z.literal("egk"),
  id: key.optional(),
  expires: date,
  pinActive: z.boolean().optional(),
  revoked: z.boolean().optional(),
});
export const PinCard = z.object({
  kind: z.enum(["hba", "smcb"]),
  id: key.optional(),
  expires: date,
  unlocked: z.boolean().optional(),
  /** PIN nach drei Fehlversuchen gesperrt (K-11), geht `unlocked` vor. */
  pinBlocked: z.boolean().optional(),
  /** Zertifikat laut OCSP gesperrt (K-12). */
  revoked: z.boolean().optional(),
  /** Nur SMC-B (K-14); ohne Angabe schränkt die Karte nichts ein. */
  institution: Institution.optional(),
});
/** HSM-B (K-10): steckt im TI-Gateway und gehört einer Software (`software`), ohne PIN-Zustand. */
export const HsmCard = z.object({
  kind: z.literal("hsmb"),
  id: key.optional(),
  expires: date,
  software: key.optional(),
  revoked: z.boolean().optional(),
  institution: Institution.optional(),
});
export const AnyCard = z.discriminatedUnion("kind", [Card, PinCard, HsmCard]);

// Netzwerkeinstellungen (Regelwerk 8). Die Variante legt der Katalog über die
// Fähigkeit `netConfig:<variante>` fest, nicht die Datei.
export const NetConfig = z.object({
  vlan: text(32).optional(),
});
export const KonnektorConfig = NetConfig.extend({
  mode: z.enum(["reihe", "parallel"]).optional(),
  sis: z.boolean().optional(),
  timeOffset: z.number().min(-1e9).max(1e9).optional(),
  certExpires: date.optional(),
  updateOk: z.boolean().optional(),
  tlsClients: z.boolean().optional(),
  lastTimeSync: date.optional(),
});
export const TerminalConfig = NetConfig.extend({
  paired: z.boolean().optional(),
  pairedWith: key.optional(),
  /** Mehrere Arbeitsplätze teilen sich ein Terminal (#519); ein einzelner steht als Text wie in älteren Dateien. */
  workplace: z
    .union([text(LIMITS.name), z.array(text(LIMITS.name)).max(LIMITS.nodes)])
    .optional(),
});
export const ClientConfig = NetConfig.extend({
  workplace: text(LIMITS.name).optional(),
});
export const RouterConfig = NetConfig.extend({
  ipsecAllowed: z.boolean().optional(),
});
export const InfraConfig = NetConfig;

/** Varianten nach Katalog-Fähigkeit `netConfig:<variante>`. */
export const configVariants = {
  konnektor: KonnektorConfig,
  terminal: TerminalConfig,
  client: ClientConfig,
  router: RouterConfig,
  infra: InfraConfig,
} as const;

/** Variante aus der Fähigkeit `netConfig:<variante>` eines Gerätetyps. */
export const configVariantOf = (capabilities: readonly string[]) => {
  const name = capabilities
    .find((c) => c.startsWith("netConfig:"))
    ?.slice("netConfig:".length);
  return name !== undefined && Object.hasOwn(configVariants, name)
    ? (name as keyof typeof configVariants)
    : undefined;
};

// Ohne Katalog ist die Variante unbekannt: das Knotenschema lässt alle Felder
// der Varianten zu (sonst würde Zod sie verwerfen). Die Prüfung gegen die
// Variante des Gerätetyps (`configVariants`) folgt beim Öffnen mit dem Katalog.
const AnyConfig = z.object({
  ...KonnektorConfig.shape,
  ...TerminalConfig.shape,
  ...ClientConfig.shape,
  ...RouterConfig.shape,
  workplace: TerminalConfig.shape.workplace,
});

export const Node = Element.extend({
  type: key,
  position: Point,
  fault: z.boolean(),
  cards: z.array(AnyCard).max(3).optional(),
  config: AnyConfig.optional(),
});
export const Edge = Element.extend({
  ends: z.tuple([Endpoint, Endpoint]),
  fault: z.boolean(),
  /** Gelenkpunkte der Linienführung von `ends[0]` nach `ends[1]` (FR-23); ohne Angabe läuft die Linie automatisch. */
  waypoints: z.array(Point).max(LIMITS.waypoints).optional(),
});
/** Platz eines Gebäudes in der 3D-Ansicht (R-10): Abstand zu seiner Lage im Plan und Drehung im Uhrzeigersinn in Grad. */
export const Place = z.object({
  dx: z.int().min(-LIMITS.coord).max(LIMITS.coord),
  dy: z.int().min(-LIMITS.coord).max(LIMITS.coord),
  turn: z.int().min(0).max(359),
});
export const Zone = Element.extend({
  area: Rect,
  tone: z.union([Tone, OwnColor]),
  shape: ZoneShape.optional(),
  kind: ZoneKind.optional(),
  /** Ebene eines Stockwerks (B-2): 0 Erdgeschoss, negativ Untergeschoss. */
  level: z.int().min(-9).max(99).optional(),
  door: Door.optional(),
  access: Access.optional(),
  place: Place.optional(),
  facility: Facility.optional(),
  /** Verschieben nimmt die Geräte in der Zone mit (T-715); ohne Angabe bewegt es nur die Zone. */
  withContents: z.boolean().optional(),
  /** Eigener Text im Detailpanel; leer gilt die Standardbeschreibung (T-717). */
  description: text(LIMITS.description).optional(),
});

/** Kapitel eines Szenarios (S-1). Gelöschte Geräte bleiben stehen, das Kapitel nennt sie dann als fehlend. */
export const Chapter = z
  .object({
    id: key,
    kind: z.enum([
      "rettungswagen",
      "hubschrauber",
      "zufuss",
      "aktion",
      "heimweg",
      "stationaer",
    ]),
    text: text(LIMITS.description).optional(),
    node: key.optional(),
    action: key.optional(),
    /** Zimmer der stationären Aufnahme. */
    room: key.optional(),
    /** Der Patient geht mit zum Arbeitsplatz. */
    along: z.boolean().optional(),
  })
  .refine((c) => c.kind !== "aktion" || (c.node && c.action), {
    error: "Ein Kapitel mit Aktion braucht Gerät und Aktion",
  })
  .refine((c) => c.kind !== "stationaer" || c.room, {
    error: "Eine stationäre Aufnahme braucht ein Zimmer",
  });
const hasDuplicates = (list: readonly { id: string }[]) =>
  new Set(list.map((x) => x.id)).size < list.length;
/** Mehrere Aktionen als Geschichte (S-1). */
export const Scenario = z
  .object({
    id: key,
    name: text(LIMITS.name),
    chapters: z.array(Chapter).max(LIMITS.chapters),
  })
  .refine((s) => !hasDuplicates(s.chapters), {
    error: "Ein Kapitel ist doppelt",
  });

/** Zustand der Simulation (Regelwerk 6.1): ZETA-Token mit Ausstellungstag, PoPP-Token je eGK-ID, KIM-Nachrichten je Absender-ID. */
export const Tokens = z.object({
  zeta: date.optional(),
  popp: z.array(key).max(LIMITS.nodes).optional(),
  kim: z.array(key).max(LIMITS.nodes).optional(),
});

/** Umgebung der 3D-Ansicht (R-18). */
export const Environment = z.enum(["ohne", "land", "ort", "stadt", "berge"]);

export const Topology = z
  .object({
    name: text(LIMITS.name),
    description: text(LIMITS.description),
    simDate: date,
    tokens: Tokens.optional(),
    nodes: z.array(Node).max(LIMITS.nodes),
    edges: z.array(Edge).max(LIMITS.edges),
    zones: z.array(Zone).max(LIMITS.zones),
    scenarios: z.array(Scenario).max(LIMITS.scenarios).optional(),
    /** Ohne Angabe „Ort“. */
    environment: Environment.optional(),
  })
  .superRefine((t, ctx) => {
    const issue = (path: (string | number)[], message: string) => {
      ctx.addIssue({ code: "custom", path, message });
    };

    if (hasDuplicates(t.scenarios ?? []))
      issue(["scenarios"], "Ein Szenario ist doppelt");

    const ids = new Set<string>();
    for (const list of ["nodes", "edges", "zones"] as const) {
      t[list].forEach((el, i) => {
        if (ids.has(el.id)) issue([list, i, "id"], `ID „${el.id}“ ist doppelt`);
        ids.add(el.id);
      });
    }

    const nodeIds = new Set(t.nodes.map((n) => n.id));
    // Wie viele Kanten ein Anschluss trägt, legt der Katalog fest (`multi`,
    // Regelwerk 2.2). Diese Prüfung steht beim Öffnen mit dem Katalog.
    t.edges.forEach((e, i) => {
      e.ends.forEach((end, j) => {
        if (!nodeIds.has(end.node))
          issue(["edges", i, "ends", j], `Knoten „${end.node}“ fehlt`);
      });
    });

    // K-1: je Gerät eine Karte pro Art. K-9: eine Karte (id) steckt in einem Gerät.
    const cardIds = new Set<string>();
    t.nodes.forEach((n, i) => {
      const kinds = new Set<string>();
      n.cards?.forEach((c, j) => {
        const path = ["nodes", i, "cards", j];
        if (kinds.has(c.kind))
          issue(path, `Gerät „${n.id}“ hat zwei Karten der Art ${c.kind}`);
        kinds.add(c.kind);
        if (c.id !== undefined) {
          if (cardIds.has(c.id))
            issue(path, `Karte „${c.id}“ steckt in mehr als einem Gerät`);
          cardIds.add(c.id);
        }
      });
    });
  });

export type Tokens = z.infer<typeof Tokens>;
export type Point = z.infer<typeof Point>;
export type Rect = z.infer<typeof Rect>;
export type Tone = z.infer<typeof Tone>;
export type OwnColor = z.infer<typeof OwnColor>;
export type ZoneShape = z.infer<typeof ZoneShape>;
export type ZoneKind = z.infer<typeof ZoneKind>;
export type Door = z.infer<typeof Door>;
export type Access = z.infer<typeof Access>;
export type Chapter = z.infer<typeof Chapter>;
export type Scenario = z.infer<typeof Scenario>;
export type Environment = z.infer<typeof Environment>;
export type Facility = z.infer<typeof Facility>;
export type Endpoint = z.infer<typeof Endpoint>;
export type Card = z.infer<typeof Card>;
export type PinCard = z.infer<typeof PinCard>;
export type HsmCard = z.infer<typeof HsmCard>;
export type AnyCard = z.infer<typeof AnyCard>;
export type NetConfig = z.infer<typeof NetConfig>;
export type KonnektorConfig = z.infer<typeof KonnektorConfig>;
export type TerminalConfig = z.infer<typeof TerminalConfig>;
export type ClientConfig = z.infer<typeof ClientConfig>;
export type RouterConfig = z.infer<typeof RouterConfig>;
export type InfraConfig = z.infer<typeof InfraConfig>;
export type Node = z.infer<typeof Node>;
export type Edge = z.infer<typeof Edge>;
export type Place = z.infer<typeof Place>;
export type Zone = z.infer<typeof Zone>;
export type Topology = z.infer<typeof Topology>;
