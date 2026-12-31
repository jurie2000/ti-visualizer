import { z } from "zod";
import {
  Environment,
  LIMITS,
  Settings,
  TivFile,
  Tokens,
  Topology,
  type Catalog,
} from "../schema";
import { build, checkRules } from "./build";
import { dropped, isObject, safe, strip, type Finding } from "./findings";
import { migrate, SCHEMA_VERSION } from "./migrate";

/** Größte Datei, die `parse` liest. */
export const MAX_FILE_BYTES = 1_048_576;

export type ParseResult =
  | {
      ok: true;
      topology: Topology;
      /** Nur wenn die Datei gültige Einstellungen enthält. Übernahme nach Rückfrage (D23). */
      settings?: Settings;
      /** `catalogVersion` der Datei. */
      catalogVersion: string;
      findings: Finding[];
    }
  | {
      ok: false;
      /** Meldung für den Benutzer, die ganze Datei wurde abgelehnt. */
      reason: string;
    };

export const MESSAGES = {
  tooBig: "Die Datei ist größer als 1 MB.",
  foreign:
    "Das ist kein lesbares TI-Visualizer-Projekt. Öffnen lassen sich Dateien, die du hier gespeichert hast (.tiv.json).",
  version: "Die Datei hat keine gültige Versionsangabe.",
  newer:
    "Die Datei stammt aus einer neueren Version der App. Lade die Seite neu.",
  noTopology: "Die Datei enthält keine Topologie.",
} as const;

const fail = (reason: string): ParseResult => ({ ok: false, reason });

/**
 * Liest eine `.tiv.json` (Text) und prüft sie als nicht vertrauenswürdige
 * Eingabe: Größe, JSON, Version (Migration oder Ablehnung), Schema,
 * Anschlüsse, Karten und Konfiguration gegen den Katalog. Bei abweichender
 * `catalogVersion` zusätzlich die Verbindungsregeln. Was nicht übernommen wird,
 * steht in `findings`. Wirft nie.
 */
export function parse(text: string, catalog: Catalog): ParseResult {
  if (text.length > MAX_FILE_BYTES) return fail(MESSAGES.tooBig);
  if (new TextEncoder().encode(text).length > MAX_FILE_BYTES)
    return fail(MESSAGES.tooBig);
  let data: unknown;
  try {
    data = JSON.parse(text.codePointAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    // auch zu tief verschachteltes JSON (Stapelüberlauf)
    return fail(MESSAGES.foreign);
  }
  return parseData(data, catalog);
}

/** Entfernt unsichtbare Zeichen aus allen Texten. */
function cleanTexts(t: Topology): { topology: Topology; stripped: boolean } {
  let stripped = false as boolean;
  const clean = (v: string, keepNewline = false) => {
    const c = strip(v, keepNewline);
    if (c !== v) stripped = true;
    return c;
  };
  const label = <T extends { label?: string | undefined }>(el: T): T =>
    el.label === undefined ? el : { ...el, label: clean(el.label) };
  const topology: Topology = {
    ...t,
    name: clean(t.name),
    description: clean(t.description, true),
    nodes: t.nodes.map((n) => {
      const l = label(n);
      return l.config === undefined
        ? l
        : {
            ...l,
            config: Object.fromEntries(
              Object.entries(l.config).map(([k, v]) => [
                k,
                typeof v === "string"
                  ? clean(v)
                  : Array.isArray(v)
                    ? v.map((x) => clean(x))
                    : v,
              ]),
            ),
          };
    }),
    edges: t.edges.map(label),
    zones: t.zones.map((z) => {
      const l = label(z);
      return l.description === undefined
        ? l
        : { ...l, description: clean(l.description, true) };
    }),
    ...(t.scenarios && {
      scenarios: t.scenarios.map((s) => ({
        ...s,
        name: clean(s.name),
        chapters: s.chapters.map((c) =>
          c.text === undefined ? c : { ...c, text: clean(c.text, true) },
        ),
      })),
    }),
  };
  return { topology, stripped };
}

/** Wie `parse` für bereits gelesene JSON-Daten (z. B. ein Objekt aus dem Autosave). */
export function parseData(data: unknown, catalog: Catalog): ParseResult {
  if (!isObject(data) || data.format !== "ti-visualizer")
    return fail(MESSAGES.foreign);
  const v = data.schemaVersion;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1)
    return fail(MESSAGES.version);
  if (v > SCHEMA_VERSION) return fail(MESSAGES.newer);
  const file = migrate(data);
  if (!file)
    return fail(`Für Dateiversion ${String(v)} gibt es keine Migration.`);

  const head = z.object({
    exportedAt: TivFile.shape.exportedAt,
    catalogVersion: TivFile.shape.catalogVersion,
  });
  const header = head.safeParse(file);
  if (!header.success) return fail(MESSAGES.foreign);

  const raw = file.topology;
  if (!isObject(raw)) return fail(MESSAGES.noTopology);
  const meta = z
    .object({
      name: Topology.shape.name,
      description: Topology.shape.description,
      simDate: Topology.shape.simDate,
    })
    .safeParse(raw);
  if (!meta.success)
    return fail("Name, Beschreibung oder Datum sind ungültig.");
  for (const [key, max, label] of [
    ["nodes", LIMITS.nodes, "Geräte"],
    ["edges", LIMITS.edges, "Verbindungen"],
    ["zones", LIMITS.zones, "Zonen"],
    ["scenarios", LIMITS.scenarios, "Szenarien"],
  ] as const) {
    // Ältere Dateien haben keine Szenarien
    const list = raw[key] ?? (key === "scenarios" ? [] : undefined);
    if (!Array.isArray(list)) return fail(MESSAGES.noTopology);
    if (list.length > max)
      return fail(`Die Datei hat mehr als ${String(max)} ${label}.`);
  }

  const findings: Finding[] = [];
  const add = (f: Finding) => {
    findings.push(f);
  };
  const known = (
    obj: Record<string, unknown>,
    keys: string[],
    path: string,
  ) => {
    dropped(obj, Object.fromEntries(keys.map((k) => [k, 1])), path, add);
  };
  known(
    file,
    [
      "format",
      "schemaVersion",
      "exportedAt",
      "catalogVersion",
      "settings",
      "topology",
    ],
    "Datei",
  );
  known(
    raw,
    [
      "name",
      "description",
      "simDate",
      "tokens",
      "nodes",
      "edges",
      "zones",
      "scenarios",
      "environment",
    ],
    "topology",
  );

  const topology = build(raw, meta.data, catalog, add);
  if (raw.tokens !== undefined) {
    const tokens = Tokens.safeParse(raw.tokens);
    if (tokens.success) {
      dropped(raw.tokens, tokens.data, "topology.tokens", add);
      topology.tokens = tokens.data;
    } else
      add({
        severity: "Warnung",
        code: "tokens",
        message:
          "Der Token-Zustand in der Datei ist ungültig und wurde nicht übernommen.",
      });
  }
  if (raw.environment !== undefined) {
    const environment = Environment.safeParse(raw.environment);
    if (environment.success) topology.environment = environment.data;
    else
      add({
        severity: "Warnung",
        code: "umgebung",
        message:
          "Die Umgebung der 3D-Ansicht in der Datei ist unbekannt und wurde nicht übernommen.",
      });
  }
  if (header.data.catalogVersion !== catalog.meta.version) {
    add({
      severity: "Hinweis",
      code: "katalogversion",
      message: `Die Datei nutzt Katalog ${safe(header.data.catalogVersion)}, geprüft wurde gegen ${catalog.meta.version}.`,
    });
    checkRules(topology, catalog, add);
  }
  // Sicherheitsnetz: der bereinigte Stand muss das Schema erfüllen
  const final = Topology.safeParse(topology);
  if (!final.success)
    return fail("Die Topologie in der Datei ist inkonsistent.");

  const { topology: clean, stripped } = cleanTexts(final.data);
  if (stripped)
    add({
      severity: "Hinweis",
      code: "zeichen",
      message:
        "Unsichtbare Steuer- oder Formatzeichen in Namen und Texten wurden entfernt.",
    });

  const result: ParseResult = {
    ok: true,
    topology: clean,
    catalogVersion: header.data.catalogVersion,
    findings,
  };
  if (file.settings !== undefined) {
    const s = Settings.safeParse(file.settings);
    if (s.success) {
      dropped(file.settings, s.data, "settings", add);
      result.settings = s.data;
    } else
      add({
        severity: "Warnung",
        code: "einstellungen",
        message:
          "Die Einstellungen in der Datei sind ungültig und wurden nicht übernommen.",
      });
  }
  return result;
}
