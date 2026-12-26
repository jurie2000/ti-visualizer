import { z } from "zod";
import { Institution, Topology } from "./topology";

// Zod-Schemas des Katalogs (D13). Alle Objekte sind strikt,
// damit Tippfehler in den JSON-Dateien auffallen (D5).

const Id = z.string().min(1);
const Text = z.string().min(1);

export const Status = z.enum([
  "bestätigt",
  "plausibel",
  "Vereinfachung",
  "offen",
]);

/** Fundstellen: Dokument (ID aus `sources.json`) und Anforderung oder Kapitel darin (#333). */
const refs = z
  .array(z.strictObject({ source: Id, at: Text }))
  .min(1)
  .optional();

/** Jeder fachliche Eintrag trägt Quelle(n) (IDs aus `sources.json`) und Status. */
const sourced = {
  source: z.array(Id).min(1),
  refs,
  status: Status,
};

/** Wählt Gerätetypen direkt oder über eine Fähigkeit (z. B. `zugang`). */
const Selector = z.union([
  z.strictObject({ types: z.array(Id).min(1) }),
  z.strictObject({ capability: Id }),
]);
export type Selector = z.infer<typeof Selector>;

/** Deklarativer Ausdruck für Voraussetzungen und Prüfregeln, kein Code. */
export type Expr =
  | { all: Expr[] }
  | { any: Expr[] }
  | { not: Expr }
  | {
      card: string;
      unlocked?: boolean | undefined;
      pin?: boolean | undefined;
      reader?: boolean | undefined;
      at?: "cardlink" | undefined;
    }
  | {
      need:
        | "zugang"
        | "ti"
        | "pruefungsnachweis"
        | "befugnis"
        | "zetaToken"
        | "poppToken"
        | "hsmb"
        | "kimNachricht";
    }
  | { service: string }
  | { present: string }
  | {
      field: string;
      op: "eq" | "neq" | "lt" | "lte" | "gt" | "gte";
      value: string | number | boolean;
    };

export const Expr: z.ZodType<Expr> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(Expr) }),
    z.strictObject({ any: z.array(Expr) }),
    z.strictObject({ not: Expr }),
    z.strictObject({
      card: Id,
      unlocked: z.boolean().optional(),
      // K-7: eGK-PIN als Einwilligung für eMP/AMTS
      pin: z.boolean().optional(),
      // K-13: die eGK darf auch im Standardkartenleser am Rechner stecken
      reader: z.boolean().optional(),
      // K-6: die versicherte Person liest ihre eGK am CardLink ein, ein Kartenterminal zählt nicht (#508)
      at: z.literal("cardlink").optional(),
    }),
    z.strictObject({
      need: z.enum([
        "zugang",
        "ti",
        "pruefungsnachweis",
        "befugnis",
        "zetaToken",
        "poppToken",
        "hsmb",
        "kimNachricht",
      ]),
    }),
    z.strictObject({ service: Id }),
    z.strictObject({ present: Id }),
    z.strictObject({
      field: Id,
      op: z.enum(["eq", "neq", "lt", "lte", "gt", "gte"]),
      value: z.union([z.string(), z.number(), z.boolean()]),
    }),
  ]),
);

export const meta = z.strictObject({
  version: Id,
  date: z.iso.date(),
  note: z.string(),
});

export const active = z.strictObject({ version: Id });

export const categories = z.array(
  z.strictObject({
    id: Id,
    name: Text,
    color: Text,
    colorDark: Text,
    shape: Text,
    order: z.number().int(),
  }),
);

// Anschlüsse tragen eigene Quelle und eigenen Status (Regelwerk 2.2).
const Port = z.strictObject({
  id: Id,
  name: Text,
  kind: Id,
  multi: z.boolean().default(false),
  ...sourced,
});

export const deviceTypes = z.array(
  z.strictObject({
    id: Id,
    abbr: Text,
    name: Text,
    category: Id,
    /** Erklärtext im Detailpanel (T-712a); nicht jeder Typ hat einen. */
    description: Text.optional(),
    // false für Smartcards: Karten sind keine Knoten (D12), nicht in der Palette
    placeable: z.boolean().default(true),
    // Palette bietet den Typ nur im Modus Erweitert an (Regelwerk 11)
    onlyAdvanced: z.boolean().optional(),
    icon: Id,
    capabilities: z.array(Id),
    ports: z.array(Port),
    ...sourced,
  }),
);

export const portKinds = z.strictObject({
  kinds: z.array(z.strictObject({ id: Id, name: Text, ...sourced })),
  compatible: z.array(z.strictObject({ a: Id, b: Id, ...sourced })),
});

export const connectionRules = z.array(
  z.strictObject({
    id: Id,
    a: Selector,
    b: Selector,
    // Nennt das Regelwerk konkrete Anschlüsse (z. B. „Router-LAN“, „Zugang
    // (WAN)“), beschränkt dies die Anschlussarten je Seite. Ohne Angabe gilt
    // jeder verträgliche Anschluss.
    kinds: z
      .strictObject({
        a: z.array(Id).min(1).optional(),
        b: z.array(Id).min(1).optional(),
      })
      .optional(),
    ...sourced,
  }),
);

export const reasonRules = z.array(
  z.strictObject({
    id: Id,
    a: Selector,
    b: Selector,
    // Paare, die trotz Treffer von a/b nicht gemeint sind (z. B. V-6: erlaubte
    // Primärsystem-Paare), damit keine Begründung ein erlaubtes Paar erfasst.
    except: z.array(z.strictObject({ a: Selector, b: Selector })).optional(),
    message: Text,
    ...sourced,
  }),
);

export const baseChecks = z.array(
  z.strictObject({
    id: Id,
    check: z.enum(["self", "duplicate", "freePort", "singleZugang"]),
    message: Text,
    ...sourced,
  }),
);

export const exclusionRules = z.array(
  z.strictObject({
    id: Id,
    exclusive: z.tuple([Selector, Selector]),
    message: Text,
    ...sourced,
  }),
);

export const protocols = z.strictObject({
  connectionKinds: z.array(
    z.strictObject({ id: Id, name: Text, meaning: Text, lineStyle: Text }),
  ),
  protocols: z.array(
    z.strictObject({
      id: Id,
      a: Selector,
      b: Selector,
      label: Text,
      protocol: Text,
      netPort: z.string().nullable(),
      // Nur gesetzt, wenn der Netzport schwächer belegt ist als die Zeile selbst
      netPortStatus: Status.optional(),
      tls: z.boolean().nullable(),
      ...sourced,
    }),
  ),
});

export const actions = z.array(
  z.strictObject({
    id: Id,
    name: Text,
    /** Überschrift der Spalte im Kontextmenü (#217). */
    /** Untergruppe im Aktionsfenster (#217). */
    category: Text,
    /** Spalte im Aktionsfenster: Online-Dienste über die TI oder lokal (eGK, TI 2.0). */
    section: z.enum(["online", "lokal"]),
    offeredBy: Selector,
    requires: Expr,
    flow: Id,
    /** Token oder KIM-Nachricht, die die Aktion nach dem Ablauf ausstellt, ablegt bzw. abholt (Regelwerk 6.2). */
    issues: z.enum(["zeta", "popp", "kimAblegen", "kimAbholen"]).optional(),
    ...sourced,
  }),
);

// Rollen in Abläufen (Regelwerk 7): Auslöser, Zugang, Terminal, E = außerhalb der Topologie (Empfängerseite, Smartphone der versicherten Person). Sonst steht dort eine Gerätetyp-ID.
const FLOW_ROLES = ["P", "K", "T", "E"];

export const flows = z.array(
  z.strictObject({
    id: Id,
    name: Text,
    steps: z.array(
      z.strictObject({
        from: Id,
        to: Id,
        label: Text,
        text: Text,
        /** Text für Auslöser mit NFC (Dienst-Smartphone) bzw. Software im Rechenzentrum; sonst gilt `text`. */
        textNfc: Text.optional(),
        textReader: Text.optional(),
        textCloud: Text.optional(),
        /** Protokolle, Operationen und Weg (#316). Gilt für alle Textvarianten. */
        tech: Text.optional(),
        protocol: Id.optional(),
        /** Karte, die der Schritt am Terminal (Rolle T) nutzt: bei verteilten Karten bestimmt sie das Terminal (#370). */
        card: z.enum(["egk", "hba", "smcb"]).optional(),
        /** Entfällt, wenn das Gerät fehlt oder nicht erreichbar ist (#281). */
        optional: z.boolean().optional(),
        /** Fundstellen des Schritts; sonst gelten die des Ablaufs. */
        refs,
      }),
    ),
    ...sourced,
  }),
);

/** Einrichtungsarten und die Aktionen, die nur einige von ihnen nutzen dürfen (K-14, #375). */
export const institutions = z.strictObject({
  types: z.array(z.strictObject({ id: Institution, name: Text })),
  limits: z.array(
    z.strictObject({
      id: Id,
      actions: z.array(Id).min(1),
      /** Ergänzt die Meldung „… ist für ‹subject› nicht zugelassen“. */
      subject: Text,
      allowed: z.array(Institution).min(1),
      ...sourced,
    }),
  ),
});

export const configDefaults = z.array(
  z.strictObject({
    field: Id,
    name: Text,
    default: z.union([z.string(), z.number(), z.boolean(), z.null()]),
    rule: z.string(),
    ...sourced,
  }),
);

export const checks = z.array(
  z.strictObject({
    id: Id,
    name: Text,
    severity: z.enum(["Fehler", "Warnung", "Hinweis"]),
    onlyAdvanced: z.boolean(),
    /** Lerntext: warum die Regel zählt. Die Logik steht in `engine/checks.ts`. */
    explanation: Text,
    ...sourced,
  }),
);

/** Ein Preset ist eine fertige Topologie im Format der Dateien. */
export const presets = z.array(
  z.strictObject({
    id: Id,
    /** Modus, in dem das Preset öffnet (Regelwerk 13). */
    mode: z.enum(["simple", "advanced"]),
    topology: Topology,
    ...sourced,
  }),
);

/** Aufgabe einer Begleitkarte. `done` nennt die eine Prüfung, die den Haken setzt (#363). */
const GuideTask = z.strictObject({
  text: Text,
  done: z.union([
    /** Aktion lief ohne Problem durch. */
    z.strictObject({ played: Id }),
    /** Aktion ist am Gerät `node` gesperrt. */
    z.strictObject({ locked: Id, node: Id }),
    /** Prüfregel schlägt an. */
    z.strictObject({ reported: Id }),
    /** Prüfregel schlägt nicht mehr an. */
    z.strictObject({ fixed: Id }),
  ]),
});

/** Begleitkarte je Preset: Mittelpunkt, Aufgaben und Fehler zum Zeigen (#363). */
export const guides = z.array(
  z.strictObject({
    preset: Id,
    focus: Text,
    /** Knoten des Presets, die „Geräte zeigen“ auswählt. */
    devices: z.array(Id).min(2),
    tasks: z.array(GuideTask).min(1),
    faults: z.array(GuideTask).min(1),
    ...sourced,
  }),
);

export const tutorial = z.strictObject({
  personas: z.array(
    z.strictObject({
      id: Id,
      name: Text,
      /** Rolle der Figur, steht neben dem Bild. */
      text: Text,
      /** Dateiname in `src/assets/` (WebP). */
      image: z.string().regex(/^[\w-]+\.webp$/),
      /** Alt-Text des Bildes (D10). */
      alt: Text,
    }),
  ),
  steps: z.array(
    z
      .strictObject({
        id: Id,
        part: z.enum(["praxis", "apotheke"]),
        title: Text,
        text: Text,
        /** Aussage der Persona in Ich-Form. */
        story: Text,
        persona: Id,
        task: Text.optional(),
        /** Gerätetypen, um die es im Schritt geht. */
        devices: z.array(Id),
        /** Aktion, die im Schritt ausgelöst wird. */
        action: Id.optional(),
        ...sourced,
      })
      .refine((st) => st.devices.length > 0 || st.action !== undefined, {
        error: "Schritt braucht ein Gerät oder eine Aktion",
      }),
  ),
});

export const glossary = z.array(
  z.strictObject({ term: Text, text: Text, ...sourced }),
);

/** Lexikon-Eintrag je Gerätetyp (`id` ist die Gerätetyp-ID). */
export const lexicon = z.array(
  z.strictObject({
    id: Id,
    short: Text,
    purpose: Text,
    where: Text,
    connected: Text,
    fault: Text,
    confusion: Text,
    /** Was die App anders macht als die echte TI (#318). */
    model: Text.optional(),
    /** Gerätetypen, auf die „Nicht verwechseln mit“ verweist. */
    related: z.array(Id),
    ...sourced,
  }),
);

/** Kleinster Aufbau, in dem die Aktionen laufen (#507). Jeder Gerätetyp kommt darin höchstens einmal vor. */
export const examples = z.array(
  z.strictObject({
    actions: z.array(Id).min(1),
    /** Verbundene Gerätetypen. Quelle und Status trägt die Verbindungsregel des Paars. */
    connections: z.array(z.tuple([Id, Id])).min(1),
    /** Gesteckte Karten je Gerätetyp. */
    cards: z.record(Id, z.array(z.enum(["egk", "hba", "smcb", "hsmb"])).min(1)),
  }),
);
export type Example = z.infer<typeof examples>[number];

export const sources = z.array(
  z.strictObject({ id: Id, title: Text, url: z.url({ protocol: /^https$/ }) }),
);

export const catalogSchema = z.strictObject({
  active,
  meta,
  categories,
  deviceTypes,
  portKinds,
  connectionRules,
  reasonRules,
  baseChecks,
  exclusionRules,
  protocols,
  actions,
  flows,
  institutions,
  configDefaults,
  checks,
  presets,
  guides,
  tutorial,
  glossary,
  lexicon,
  examples,
  sources,
});
export type Catalog = z.infer<typeof catalogSchema>;

export type SourceRef = { source: string; at?: string };

/** Fundstellen eines Eintrags, danach seine Dokumente ohne Fundstelle. Leer bei Editorregeln (Quelle „editor“). */
export const refsOf = (x: {
  source: string[];
  refs?: SourceRef[] | undefined;
}): SourceRef[] => {
  const refs = x.refs ?? [];
  const rest = x.source.filter(
    (s) => s !== "editor" && !refs.some((r) => r.source === s),
  );
  return [...refs, ...rest.map((source) => ({ source }))];
};

function exprTypes(e: Expr, out: string[]) {
  if ("all" in e)
    e.all.forEach((x) => {
      exprTypes(x, out);
    });
  else if ("any" in e)
    e.any.forEach((x) => {
      exprTypes(x, out);
    });
  else if ("not" in e) exprTypes(e.not, out);
  else if ("service" in e) out.push(e.service);
  else if ("present" in e) out.push(e.present);
}

type Row = {
  id?: string;
  term?: string;
  field?: string;
  source: string[];
  refs?: SourceRef[] | undefined;
};

/** Prüft Verweise zwischen den Dateien. Liefert eine Meldung je kaputtem Verweis. */
export function checkReferences(c: Catalog): string[] {
  const errors: string[] = [];
  const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id));
  const types = ids(c.deviceTypes);
  const caps = new Set(c.deviceTypes.flatMap((t) => t.capabilities));
  const kinds = ids(c.portKinds.kinds);
  const srcs = ids(c.sources);
  const protos = ids(c.protocols.protocols);
  const cats = ids(c.categories);
  const actionIds = ids(c.actions);
  const flowIds = ids(c.flows);
  const personaIds = ids(c.tutorial.personas);

  const ref = (where: string, id: string, known: Set<string>, what: string) => {
    if (!known.has(id)) errors.push(`${where}: ${what} „${id}“ fehlt`);
  };
  const sel = (where: string, s: Selector) => {
    if ("types" in s)
      s.types.forEach((t) => {
        ref(where, t, types, "Gerätetyp");
      });
    else ref(where, s.capability, caps, "Fähigkeit");
  };
  const expr = (where: string, e: Expr) => {
    const used: string[] = [];
    exprTypes(e, used);
    used.forEach((t) => {
      ref(where, t, types, "Gerätetyp");
    });
  };
  const withSource = (what: string, xs: Row[]) => {
    xs.forEach((x) => {
      const w = `${what} ${x.id ?? x.term ?? x.field ?? ""}`;
      x.source.forEach((s) => {
        ref(w, s, srcs, "Quelle");
      });
      // Die Fundstelle präzisiert eine genannte Quelle, sie führt keine neue ein.
      x.refs?.forEach((r) => {
        ref(w, r.source, new Set(x.source), "Quelle zur Fundstelle");
      });
    });
  };

  const lists: [string, { id: string }[]][] = [
    ["Kategorien", c.categories],
    ["Gerätetypen", c.deviceTypes],
    ["Anschlussarten", c.portKinds.kinds],
    ["Regeln 4.2", c.connectionRules],
    ["Regeln 4.3", c.reasonRules],
    ["Regeln 4.1", c.baseChecks],
    ["Regeln 4.4", c.exclusionRules],
    ["Protokolle", c.protocols.protocols],
    ["Verbindungsarten", c.protocols.connectionKinds],
    ["Aktionen", c.actions],
    ["Abläufe", c.flows],
    ["Einrichtungsarten", c.institutions.types],
    ["Zulassungen", c.institutions.limits],
    ["Prüfregeln", c.checks],
    ["Presets", c.presets],
    ["Tutorial-Personas", c.tutorial.personas],
    ["Tutorial-Schritte", c.tutorial.steps],
    ["Lexikon", c.lexicon],
    ["Quellen", c.sources],
  ];
  for (const [what, xs] of lists)
    if (ids(xs).size !== xs.length) errors.push(`${what}: doppelte ID`);

  for (const t of c.deviceTypes) {
    const w = `Gerätetyp ${t.id}`;
    ref(w, t.category, cats, "Kategorie");
    if (new Set(t.ports.map((p) => p.id)).size !== t.ports.length)
      errors.push(`${w}: doppelte Anschluss-ID`);
    t.ports.forEach((p) => {
      ref(w, p.kind, kinds, "Anschlussart");
    });
  }
  for (const e of c.lexicon) {
    ref(`Lexikon ${e.id}`, e.id, types, "Gerätetyp");
    e.related.forEach((r) => {
      ref(`Lexikon ${e.id}`, r, types, "Gerätetyp");
    });
  }
  for (const x of c.examples) {
    const w = `Beispielaufbau ${x.actions.join(", ")}`;
    x.actions.forEach((a) => {
      ref(w, a, actionIds, "Aktion");
    });
    [...x.connections.flat(), ...Object.keys(x.cards)].forEach((t) => {
      ref(w, t, types, "Gerätetyp");
    });
  }
  for (const p of c.portKinds.compatible) {
    const w = `Verträglichkeit ${p.a}/${p.b}`;
    ref(w, p.a, kinds, "Anschlussart");
    ref(w, p.b, kinds, "Anschlussart");
  }
  for (const r of [
    ...c.connectionRules,
    ...c.reasonRules,
    ...c.protocols.protocols,
  ]) {
    sel(`Regel ${r.id}`, r.a);
    sel(`Regel ${r.id}`, r.b);
  }
  for (const r of c.connectionRules)
    [...(r.kinds?.a ?? []), ...(r.kinds?.b ?? [])].forEach((k) => {
      ref(`Regel ${r.id}`, k, kinds, "Anschlussart");
    });
  for (const r of c.reasonRules)
    r.except?.forEach((e) => {
      sel(`Regel ${r.id}`, e.a);
      sel(`Regel ${r.id}`, e.b);
    });
  for (const r of c.exclusionRules)
    r.exclusive.forEach((s) => {
      sel(`Regel ${r.id}`, s);
    });
  for (const a of c.actions) {
    sel(`Aktion ${a.id}`, a.offeredBy);
    expr(`Aktion ${a.id}`, a.requires);
    ref(`Aktion ${a.id}`, a.flow, flowIds, "Ablauf");
  }
  for (const l of c.institutions.limits)
    l.actions.forEach((a) => {
      ref(`Zulassung ${l.id}`, a, actionIds, "Aktion");
    });
  const ends = new Set([...types, ...FLOW_ROLES]);
  for (const f of c.flows)
    for (const s of f.steps) {
      const w = `Ablauf ${f.id}`;
      ref(w, s.from, ends, "Gerätetyp");
      ref(w, s.to, ends, "Gerätetyp");
      if (s.protocol) ref(w, s.protocol, protos, "Protokoll");
    }
  for (const st of c.tutorial.steps) {
    const w = `Tutorial-Schritt ${st.id}`;
    ref(w, st.persona, personaIds, "Persona");
    st.devices.forEach((t) => {
      ref(w, t, types, "Gerätetyp");
    });
    if (st.action) ref(w, st.action, actionIds, "Aktion");
  }
  for (const p of c.presets) {
    const w = `Preset ${p.id}`;
    const typeOf = new Map(p.topology.nodes.map((n) => [n.id, n.type]));
    for (const n of p.topology.nodes) ref(w, n.type, types, "Gerätetyp");
    const taken = new Set<string>();
    for (const e of p.topology.edges)
      for (const end of e.ends) {
        const port = c.deviceTypes
          .find((t) => t.id === typeOf.get(end.node))
          ?.ports.find((q) => q.id === end.port);
        if (!port)
          errors.push(
            `${w}: Kante ${e.id} endet an unbekanntem Anschluss ${end.node}.${end.port}`,
          );
        else if (!port.multi) {
          const slot = `${end.node}.${end.port}`;
          if (taken.has(slot))
            errors.push(
              `${w}: Anschluss ${slot} trägt mehr als eine Kante, ist aber nicht mehrfach`,
            );
          taken.add(slot);
        }
      }
  }

  const checkIds = ids(c.checks);
  if (new Set(c.guides.map((g) => g.preset)).size !== c.guides.length)
    errors.push("Begleitkarten: doppeltes Preset");
  for (const g of c.guides) {
    const w = `Begleitkarte ${g.preset}`;
    ref(w, g.preset, ids(c.presets), "Preset");
    const nodes = ids(
      c.presets.find((p) => p.id === g.preset)?.topology.nodes ?? [],
    );
    g.devices.forEach((d) => {
      ref(w, d, nodes, "Gerät");
    });
    for (const { done } of [...g.tasks, ...g.faults]) {
      if ("played" in done) ref(w, done.played, actionIds, "Aktion");
      else if ("locked" in done) {
        ref(w, done.locked, actionIds, "Aktion");
        ref(w, done.node, nodes, "Gerät");
      } else
        ref(
          w,
          "reported" in done ? done.reported : done.fixed,
          checkIds,
          "Prüfregel",
        );
    }
  }

  withSource("Gerätetyp", c.deviceTypes);
  withSource(
    "Anschluss",
    c.deviceTypes.flatMap((t) =>
      t.ports.map((p) => ({ ...p, id: `${t.id}.${p.id}` })),
    ),
  );
  withSource("Anschlussart", c.portKinds.kinds);
  withSource("Verträglichkeit", c.portKinds.compatible);
  withSource("Regel", [
    ...c.connectionRules,
    ...c.reasonRules,
    ...c.baseChecks,
    ...c.exclusionRules,
    ...c.protocols.protocols,
  ]);
  withSource("Aktion", c.actions);
  withSource("Ablauf", c.flows);
  withSource(
    "Schritt",
    c.flows.flatMap((f) =>
      f.steps.map((s) => ({
        id: `${f.id}: ${s.label}`,
        source: f.source,
        refs: s.refs,
      })),
    ),
  );
  withSource("Zulassung", c.institutions.limits);
  withSource("Konfiguration", c.configDefaults);
  withSource("Prüfregel", c.checks);
  withSource("Preset", c.presets);
  withSource(
    "Begleitkarte",
    c.guides.map((g) => ({ ...g, id: g.preset })),
  );
  withSource("Tutorial-Schritt", c.tutorial.steps);
  withSource("Glossar", c.glossary);
  withSource("Lexikon", c.lexicon);

  return errors;
}
