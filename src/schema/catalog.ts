import { z } from "zod";
import { Institution, Topology } from "./topology";

// Zod-Schemas des Katalogs (D13). Alle Objekte sind strikt,
// damit Tippfehler in den JSON-Dateien auffallen (D5).

const Id = z.string().min(1);
const Text = z.string().min(1);

const Status = z.enum(["bestätigt", "plausibel", "Vereinfachung", "offen"]);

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
        | "kimNachricht"
        | "zuweisung";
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
        "zuweisung",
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

const meta = z.strictObject({
  version: Id,
  date: z.iso.date(),
  note: z.string(),
});

const active = z.strictObject({ version: Id });

const categories = z.array(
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

const deviceTypes = z.array(
  z.strictObject({
    id: Id,
    abbr: Text,
    name: Text,
    category: Id,
    /** Erklärtext im Detailpanel (T-712a); nicht jeder Typ hat einen. */
    description: Text.optional(),
    // false für Smartcards: Karten sind keine Knoten (D12), nicht in der Palette
    placeable: z.boolean().default(true),
    icon: Id,
    capabilities: z.array(Id),
    ports: z.array(Port),
    ...sourced,
  }),
);

const portKinds = z.strictObject({
  kinds: z.array(z.strictObject({ id: Id, name: Text, ...sourced })),
  compatible: z.array(z.strictObject({ a: Id, b: Id, ...sourced })),
});

const connectionRules = z.array(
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

const reasonRules = z.array(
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

const baseChecks = z.array(
  z.strictObject({
    id: Id,
    check: z.enum(["self", "duplicate", "freePort", "singleZugang"]),
    message: Text,
    ...sourced,
  }),
);

const exclusionRules = z.array(
  z.strictObject({
    id: Id,
    exclusive: z.tuple([Selector, Selector]),
    message: Text,
    ...sourced,
  }),
);

const protocols = z.strictObject({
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

const actions = z.array(
  z.strictObject({
    id: Id,
    name: Text,
    /** Thema, unter dem die Aktion steht (M-8). */
    category: Text,
    offeredBy: Selector,
    requires: Expr,
    flow: Id,
    /** Geräte, an die sich die Aktion richten kann, und der Ablauf mit Ziel, falls er abweicht (#631). */
    target: z
      .strictObject({ types: z.array(Id).min(1), flow: Id.optional() })
      .optional(),
    /** Token, Nachricht oder Dokument, das die Aktion nach dem Ablauf ausstellt, ablegt, abholt oder zeigt (Regelwerk 6.2). */
    issues: z
      .enum([
        "zeta",
        "popp",
        "kimAblegen",
        "kimAbholen",
        "rezeptZuweisen",
        "rezeptEinloesen",
        "epaAblegen",
        "epaEinsehen",
      ])
      .optional(),
    ...sourced,
  }),
);

const flows = z.array(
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
const institutions = z.strictObject({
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

const configDefaults = z.array(
  z.strictObject({
    field: Id,
    name: Text,
    default: z.union([z.string(), z.number(), z.boolean(), z.null()]),
    rule: z.string(),
    ...sourced,
  }),
);

const checks = z.array(
  z.strictObject({
    id: Id,
    name: Text,
    severity: z.enum(["Fehler", "Warnung", "Hinweis"]),
    /** Lerntext: warum die Regel zählt. Die Logik steht in `engine/network/checks.ts`. */
    explanation: Text,
    ...sourced,
  }),
);

/** Ein Preset ist eine fertige Topologie im Format der Dateien. */
const presets = z.array(
  z.strictObject({
    id: Id,
    /** Modus, in dem das Preset öffnet (Regelwerk 13). */
    mode: z.enum(["simple", "advanced"]),
    /** Gruppe in der Bibliothek: Art der Einrichtung oder Szenario zwischen Einrichtungen (#649). */
    group: z.enum([
      "praxis",
      "apotheke",
      "pflege",
      "krankenhaus",
      "klinikum",
      "szenario",
    ]),
    topology: Topology,
    ...sourced,
  }),
);

/** Aufgabe einer Begleitkarte. `done` nennt die eine Prüfung, die den Haken setzt (#363). */
const GuideTask = z.strictObject({
  text: Text,
  done: z.union([
    /** Aktion lief ohne Problem durch. */
    z.strictObject({ played: Id, via: Id.optional() }),
    /** Aktion ist am Gerät `node` gesperrt. */
    z.strictObject({ locked: Id, node: Id }),
    /** Prüfregel schlägt an. */
    z.strictObject({ reported: Id }),
    /** Prüfregel schlägt nicht mehr an. */
    z.strictObject({ fixed: Id }),
    /** Gerät `removed` ist nicht mehr da. */
    z.strictObject({ removed: Id }),
    /** Zwischen zwei Geräten dieser Typen liegt eine Verbindung. */
    z.strictObject({ linked: z.tuple([Id, Id]) }),
    /** Jedes dieser Terminals ist mit einem Zugang des Typs `with` gepairt. */
    z.strictObject({ paired: z.array(Id).min(1), with: Id }),
  ]),
});

/** Begleitkarte je Preset: Mittelpunkt, Aufgaben und Fehler zum Zeigen (#363). */
const guides = z.array(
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

const tutorial = z.strictObject({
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

const glossary = z.array(
  z.strictObject({ term: Text, text: Text, ...sourced }),
);

/** Lexikon-Eintrag je Gerätetyp (`id` ist die Gerätetyp-ID). */
const lexicon = z.array(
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
const examples = z.array(
  z.strictObject({
    actions: z.array(Id).min(1),
    /** Verbundene Gerätetypen. Quelle und Status trägt die Verbindungsregel des Paars. */
    connections: z.array(z.tuple([Id, Id])).min(1),
    /** Gesteckte Karten je Gerätetyp. */
    cards: z.record(Id, z.array(z.enum(["egk", "hba", "smcb", "hsmb"])).min(1)),
  }),
);
export type Example = z.infer<typeof examples>[number];

const sources = z.array(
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
