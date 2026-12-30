import { z } from "zod";
import { create } from "zustand";
import { NODE_SIZE } from "../canvas/deviceStyle";
import { defaultConfig, workplaceLabel } from "../engine/config";
import { plugCard, unplugCard, type CardKind } from "../engine/cards";
import { autoPorts, validateConnection } from "../engine/rules";
import { tileSize } from "../engine/layout";
import {
  containedNodes,
  containedZones,
  corridorOf,
  floorName,
  floorsOf,
  floorsWith,
  mirrorZone,
} from "../engine/zones";
import { withFloor } from "../engine/floors";
import { strip } from "../persistence";
import type { ZoneTool } from "./uiStore";
import {
  configVariantOf,
  configVariants,
  LIMITS,
  type AnyCard,
  type Edge,
  type Access,
  type Facility,
  type Scenario,
  type Door,
  type Place,
  type Point,
  type Rect,
  type Topology,
  Zone,
  ZoneKind,
  type ZoneShape,
} from "../schema";
import { useCatalog } from "./catalogStore";

/** D25: so viele Schritte merkt sich Rückgängig. */
export const HISTORY_LIMIT = 80;

/** Ergebnis einer Aktion. Bei `ok: false` steht die Begründung für die Anzeige (Toast, T-204) bereit. */
export type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; reason: string; ruleId?: string | undefined };

export const emptyTopology = (): Topology => ({
  name: "",
  description: "",
  simDate: new Date().toISOString().slice(0, 10),
  nodes: [],
  edges: [],
  zones: [],
});

interface TopologyState {
  topology: Topology;
  past: Topology[];
  future: Topology[];
  /** Neuer Stand ohne Verlauf (Programmstart). */
  reset: (topology: Topology) => void;
  /** Ersetzt die Topologie als ein Rückgängig-Schritt (Öffnen, Preset). */
  replace: (topology: Topology) => void;
  addNode: (type: string, position: Point) => ActionResult;
  /** Ein Schritt je Aufruf: die Canvas ruft es beim Loslassen, nicht bei jeder Mausbewegung. */
  moveNodes: (moves: Record<string, Point>) => void;
  removeNode: (id: string) => void;
  /** Setzt die Gelenkpunkte einer Verbindung (FR-23) als ein Schritt; leer entfernt sie. */
  setWaypoints: (edgeId: string, points: Point[]) => void;
  /** Ohne Anschlüsse wählt `autoPorts` das erste freie Paar (A-3). */
  connect: (
    a: string,
    b: string,
    ports?: { a: string; b: string },
  ) => ActionResult;
  removeEdge: (id: string) => void;
  plugCard: (nodeId: string, card: AnyCard) => ActionResult;
  unplugCard: (nodeId: string, kind: CardKind) => void;
  /** Setzt Felder der Geräteeinstellungen (Regelwerk 8); `undefined` leert ein Feld. Prüft gegen das Schema der Variante. */
  setConfig: (nodeId: string, patch: Record<string, unknown>) => ActionResult;
  /** Legt eine Zone an (FR-15); die Geräte darin ergeben sich aus der Lage. */
  /** `label` nur für feste Namen aus dem Code (Tutorial), ein Rückgängig-Schritt. */
  addZone: (area: Rect, label?: string, tool?: ZoneTool) => ActionResult;
  /** Oberstes (1) oder unterstes (-1) Stockwerk eines Gebäudes ergänzen (B-22), ein Rückgängig-Schritt. */
  addFloor: (buildingId: string, dir: 1 | -1) => ActionResult;
  /** Name (leer löscht ihn), Farbe, Größe. */
  setZone: (
    id: string,
    patch: {
      label?: string;
      tone?: Zone["tone"];
      shape?: ZoneShape;
      /** Ebene eines Stockwerks (B-2); ein Name aus der Vorgabe zieht mit. */
      level?: number;
      /** Tür eines Raums (B-14). */
      door?: Door;
      /** Treppenhaus oder Fahrstuhl (B-15), gilt für alle Stockwerke; `none` entfernt ihn. */
      access?: Access | "none";
      /** Platz eines Gebäudes in der 3D-Ansicht (R-10). */
      place?: Place;
      /** Art eines Gebäudes (B-21), `auto` überlässt sie dem Vorschlag. */
      facility?: Facility | "auto";
      /** Eigener Beschreibungstext (leer löscht ihn, dann gilt die Standardbeschreibung). */
      description?: string;
      /** Verschieben mit den Geräten in der Zone. */
      withContents?: boolean;
      /** Größe und Lage (Ziehen an den Ecken und Kanten, T-716). */
      x?: number;
      y?: number;
      w?: number;
      h?: number;
    },
  ) => ActionResult;
  /** Setzt die obere linke Ecke; mit `withContents` ziehen die Geräte in der Zone als ein Schritt mit, beim Stockwerk auch seine Räume (B-3), beim Gebäude auch seine Stockwerke (B-17). */
  moveZone: (id: string, to: Point) => void;
  /** Spiegelt einen Raum samt Geräten oder den Inhalt eines Stockwerks (B-14); `x` vertauscht links und rechts. */
  mirrorZone: (id: string, axis: "x" | "y") => void;
  /** Entfernt nur die Zone; mit `withContents` auch ihre Geräte und beim Stockwerk seine Räume (B-12). */
  removeZone: (id: string, withContents?: boolean) => void;
  /** Legt ein Szenario an oder ersetzt es (S-1), Texte sind bereinigt und gekürzt. */
  saveScenario: (scenario: Scenario) => ActionResult;
  removeScenario: (id: string) => void;
  /** Schaltet die Störung von Gerät oder Kante um. */
  toggleFault: (id: string) => void;
  /** Lehnt zu lange Texte ab (Grenzen aus `LIMITS`). */
  setMeta: (
    meta: Partial<Pick<Topology, "name" | "description">>,
  ) => ActionResult;
  undo: () => void;
  redo: () => void;
}

const MAX_SIDE = 100_000;
const clamp = (v: number) => Math.max(-LIMITS.coord, Math.min(LIMITS.coord, v));

/** Entfernt Geräte samt ihren Verbindungen. K-10: ein HSM-B ohne Software bleibt stecken, nur die Zuordnung entfällt. */
const withoutNodes = (t: Topology, gone: ReadonlySet<string>): Topology => ({
  ...t,
  nodes: t.nodes
    .filter((n) => !gone.has(n.id))
    .map((n) =>
      n.cards?.some(
        (c) => c.kind === "hsmb" && c.software && gone.has(c.software),
      )
        ? {
            ...n,
            cards: n.cards.map((c) =>
              c.kind === "hsmb" && c.software && gone.has(c.software)
                ? { kind: c.kind, expires: c.expires, id: c.id }
                : c,
            ),
          }
        : n,
    ),
  edges: t.edges.filter((e) => e.ends.every((end) => !gone.has(end.node))),
});

/** Treppenhaus oder Fahrstuhl des Gebäudes (B-15): neue Stockwerke übernehmen ihn. */
const accessOf = (floors: readonly Zone[]) =>
  floors.find((z) => z.access)?.access;

/** Ein neues Stockwerk kommt oben auf sein Gebäude, unter dem untersten gezeichnet darunter, das erste ist das Erdgeschoss (B-2, B-17). */
const nextLevel = (area: Rect, floors: readonly Zone[]) => {
  const levels = floors.map((z) => z.level ?? 0);
  const min = Math.min(...levels);
  const lowest = floors.find((z) => (z.level ?? 0) === min);
  const below =
    lowest && area.y + area.h / 2 > lowest.area.y + lowest.area.h && min > -9;
  return below ? min - 1 : Math.min(99, Math.max(-1, ...levels) + 1);
};

/** Vorgabe für den Namen eines Gebäudes, damit die Leiste mehrere unterscheidet. */
const buildingName = (zones: readonly Zone[]) =>
  `Gebäude ${String(zones.filter((z) => z.kind === "gebaeude").length + 1)}`;

export const freeId = (prefix: string, t: Topology) => {
  const used = new Set([...t.nodes, ...t.edges, ...t.zones].map((e) => e.id));
  let n = 1;
  while (used.has(`${prefix}-${String(n)}`)) n++;
  return `${prefix}-${String(n)}`;
};

export const useTopology = create<TopologyState>((set, get) => {
  /** Übernimmt `next` als neuen Stand und merkt den alten für Rückgängig. */
  const commit = (next: Topology) => {
    // Aktionen ohne Wirkung (unbekannte ID, nichts zu ziehen) legen keinen Schritt an
    if (JSON.stringify(next) === JSON.stringify(get().topology)) return;
    set((s) => ({
      topology: next,
      past: [...s.past, s.topology].slice(-HISTORY_LIMIT),
      future: [],
    }));
  };
  const catalog = () => useCatalog.getState().catalog;
  const fail = (reason: string): ActionResult => ({ ok: false, reason });

  return {
    topology: emptyTopology(),
    past: [],
    future: [],
    reset: (topology) => {
      set({ topology, past: [], future: [] });
    },
    replace: commit,

    addNode: (type, position) => {
      const t = get().topology;
      const device = catalog().deviceTypes.find((d) => d.id === type);
      if (!device?.placeable) return fail("Dieses Gerät gibt es nicht.");
      if (t.nodes.length >= LIMITS.nodes)
        return fail(
          `Mehr als ${String(LIMITS.nodes)} Geräte sind nicht möglich.`,
        );
      const id = freeId(type, t);
      const config = defaultConfig(type, t, catalog());
      const label = workplaceLabel(type, catalog(), config);
      commit({
        ...t,
        nodes: [
          ...t.nodes,
          {
            id,
            type,
            position,
            fault: false,
            ...(label && { label }),
            ...(config && { config }),
          },
        ],
      });
      return { ok: true, id };
    },

    moveNodes: (moves) => {
      const t = get().topology;
      commit({
        ...t,
        nodes: t.nodes.map((n) => {
          const position = moves[n.id];
          return position
            ? { ...n, position: { x: clamp(position.x), y: clamp(position.y) } }
            : n;
        }),
      });
    },

    removeNode: (id) => {
      commit(withoutNodes(get().topology, new Set([id])));
    },

    connect: (a, b, ports) => {
      const t = get().topology;
      const c = catalog();
      const check = validateConnection(t, a, ports?.a, b, ports?.b, c);
      if (!check.ok)
        return {
          ok: false,
          reason: check.reason ?? "Verbindung nicht möglich.",
          ruleId: check.ruleId,
        };
      if (t.edges.length >= LIMITS.edges)
        return fail(
          `Mehr als ${String(LIMITS.edges)} Verbindungen sind nicht möglich.`,
        );
      const pair = ports ?? autoPorts(t, a, b, c);
      if (!pair)
        return fail("Kein freier Anschluss. Entferne zuerst eine Verbindung.");
      const id = freeId("e", t);
      commit({
        ...t,
        edges: [
          ...t.edges,
          {
            id,
            fault: false,
            ends: [
              { node: a, port: pair.a },
              { node: b, port: pair.b },
            ],
          },
        ],
      });
      return { ok: true, id };
    },

    setWaypoints: (edgeId, points) => {
      const t = get().topology;
      commit({
        ...t,
        edges: t.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const next: Edge = { ...e, waypoints: points };
          if (points.length === 0) delete next.waypoints;
          return next;
        }),
      });
    },

    removeEdge: (id) => {
      const t = get().topology;
      commit({ ...t, edges: t.edges.filter((e) => e.id !== id) });
    },

    plugCard: (nodeId, card) => {
      const r = plugCard(get().topology, nodeId, card, catalog());
      if (!r.ok) return fail(r.message);
      commit(r.topology);
      return { ok: true };
    },

    unplugCard: (nodeId, kind) => {
      commit(unplugCard(get().topology, nodeId, kind));
    },

    addZone: (area, label, tool) => {
      const t = get().topology;
      if (t.zones.length >= LIMITS.zones)
        return fail(
          `Mehr als ${String(LIMITS.zones)} Zonen sind nicht möglich.`,
        );
      const id = freeId("zone", t);
      const kind = ZoneKind.safeParse(tool).data;
      const shape = kind ? undefined : (tool as ZoneShape | undefined);
      const floors = floorsWith(area, t.zones);
      const level = kind === "stockwerk" ? nextLevel(area, floors) : undefined;
      const access = kind === "stockwerk" ? accessOf(floors) : undefined;
      const name =
        label ??
        (level !== undefined
          ? floorName(level)
          : kind === "gebaeude"
            ? buildingName(t.zones)
            : undefined);
      // Ein Raum unterhalb des Flurs öffnet sich nach oben (B-20)
      const home = t.zones.find(
        (z) =>
          z.kind === "stockwerk" &&
          containedZones(z, [{ id, tone: "neutral", area }]).length > 0,
      );
      const below =
        kind === "raum" &&
        home &&
        corridorOf(home, [...t.zones, { id, kind, tone: "neutral", area }]) <=
          area.y;
      const next: Topology = {
        ...t,
        zones: [
          ...t.zones,
          {
            id,
            ...(below && {
              door: { side: "top" as const, at: "end" as const },
            }),
            ...(name && { label: name }),
            ...(shape && { shape }),
            ...(kind && { kind, withContents: true }),
            ...(level !== undefined && { level }),
            ...(access && { access }),
            tone: kind ? "neutral" : "sage",
            area: {
              x: clamp(area.x),
              y: clamp(area.y),
              w: Math.min(area.w, MAX_SIDE),
              h: Math.min(area.h, MAX_SIDE),
            },
          },
        ],
      };
      const building = next.zones.at(-1);
      // Ein leeres Gebäude bekommt gleich sein Erdgeschoss (B-22)
      commit(
        building?.kind === "gebaeude" &&
          next.zones.length < LIMITS.zones &&
          floorsOf(containedZones(building, t.zones)).length === 0
          ? withFloor(next, building, 1, freeId("zone", next), NODE_SIZE)
          : next,
      );
      return { ok: true, id };
    },

    addFloor: (buildingId, dir) => {
      const t = get().topology;
      const building = t.zones.find((z) => z.id === buildingId);
      if (!building) return fail("Dieses Gebäude gibt es nicht.");
      if (t.zones.length >= LIMITS.zones)
        return fail(
          `Mehr als ${String(LIMITS.zones)} Zonen sind nicht möglich.`,
        );
      const id = freeId("zone", t);
      commit(withFloor(t, building, dir, id, NODE_SIZE));
      return { ok: true, id };
    },

    saveScenario: (scenario) => {
      const t = get().topology;
      const all = t.scenarios ?? [];
      const next: Scenario = {
        ...scenario,
        name: strip(scenario.name).trim().slice(0, LIMITS.name) || "Szenario",
        chapters: scenario.chapters.map(({ text, ...c }) => {
          const clean = strip(text ?? "", true).trim();
          return clean ? { ...c, text: clean.slice(0, LIMITS.description) } : c;
        }),
      };
      if (next.chapters.length > LIMITS.chapters)
        return fail(
          `Mehr als ${String(LIMITS.chapters)} Kapitel sind nicht möglich.`,
        );
      const known = all.some((s) => s.id === next.id);
      if (!known && all.length >= LIMITS.scenarios)
        return fail(
          `Mehr als ${String(LIMITS.scenarios)} Szenarien sind nicht möglich.`,
        );
      commit({
        ...t,
        scenarios: known
          ? all.map((s) => (s.id === next.id ? next : s))
          : [...all, next],
      });
      return { ok: true, id: next.id };
    },

    removeScenario: (id) => {
      const { scenarios = [], ...t } = get().topology;
      const left = scenarios.filter((s) => s.id !== id);
      commit({ ...t, ...(left.length > 0 && { scenarios: left }) });
    },

    setZone: (id, patch) => {
      const t = get().topology;
      const zone = t.zones.find((z) => z.id === id);
      if (!zone) return fail("Diese Zone gibt es nicht.");
      const { label, w, h, x, y, tone, shape, withContents, description } =
        patch;
      const name = label === undefined ? undefined : strip(label).trim();
      if (name !== undefined && name.length > LIMITS.name)
        return fail(
          `Der Name darf höchstens ${String(LIMITS.name)} Zeichen haben.`,
        );
      const text =
        description === undefined ? undefined : strip(description, true).trim();
      if (text !== undefined && text.length > LIMITS.description)
        return fail(
          `Die Beschreibung darf höchstens ${String(LIMITS.description)} Zeichen haben.`,
        );
      for (const side of [w, h])
        if (side !== undefined && !(side > 0 && side <= MAX_SIDE))
          return fail(
            `Die Größe muss zwischen 1 und ${String(MAX_SIDE)} liegen.`,
          );
      const {
        label: oldLabel,
        withContents: oldWith,
        description: oldText,
        shape: oldShape,
        kind,
        level: oldLevel,
        door: oldDoor,
        access: oldAccess,
        place: oldPlace,
        facility: oldFacility,
        ...rest
      } = zone;
      const keptShape = kind ? undefined : (shape ?? oldShape);
      const level = patch.level ?? oldLevel;
      if (level !== undefined && !Zone.shape.level.safeParse(level).success)
        return fail("Die Ebene muss eine ganze Zahl von -9 bis 99 sein.");
      const door = kind === "raum" ? (patch.door ?? oldDoor) : undefined;
      const place = kind === "gebaeude" ? (patch.place ?? oldPlace) : undefined;
      if (place && !Zone.shape.place.safeParse(place).success)
        return fail("Der Platz liegt außerhalb der Fläche.");
      const facility =
        kind === "gebaeude" ? (patch.facility ?? oldFacility) : undefined;
      const floors = floorsWith(zone.area, t.zones);
      const access = patch.access ?? oldAccess ?? accessOf(floors);
      // Alle Stockwerke des Gebäudes haben denselben Weg, damit der Turm durchgeht (B-15)
      const sameBuilding = new Set([id, ...floors.map((f) => f.id)]);
      const withAccess = (z: Zone): Zone => {
        if (z.kind !== "stockwerk" || !sameBuilding.has(z.id)) return z;
        const next = { ...z };
        delete next.access;
        return access && access !== "none" ? { ...next, access } : next;
      };
      // Der vorgegebene Name folgt der Ebene, ein eigener bleibt
      const auto =
        !oldLabel ||
        (oldLevel !== undefined && oldLabel === floorName(oldLevel));
      const moves = withContents ?? oldWith;
      const keptText = text === undefined ? oldText : text;
      const kept =
        name ?? (level !== undefined && auto ? floorName(level) : oldLabel);
      commit({
        ...t,
        zones: t.zones.map((z) =>
          withAccess(
            z.id === id
              ? {
                  ...rest,
                  ...(kept && { label: kept }),
                  ...(keptText && { description: keptText }),
                  tone: tone ?? zone.tone,
                  ...(keptShape && { shape: keptShape }),
                  ...(kind && { kind }),
                  ...(level !== undefined && { level }),
                  ...(door && { door }),
                  // Ohne Versatz und Drehung bleibt die Datei wie vorher
                  ...(place && (place.dx || place.dy || place.turn)
                    ? { place }
                    : {}),
                  ...(facility && facility !== "auto" && { facility }),
                  ...(moves !== undefined && { withContents: moves }),
                  area: {
                    x: x === undefined ? zone.area.x : clamp(x),
                    y: y === undefined ? zone.area.y : clamp(y),
                    w: w ?? zone.area.w,
                    h: h ?? zone.area.h,
                  },
                }
              : z,
          ),
        ),
      });
      return { ok: true };
    },

    moveZone: (id, to) => {
      const t = get().topology;
      const zone = t.zones.find((z) => z.id === id);
      if (!zone) return;
      const dx = clamp(to.x) - zone.area.x;
      const dy = clamp(to.y) - zone.area.y;
      // Ohne `withContents` bewegt sich nur die Zone (T-715)
      const inside = new Set(
        zone.withContents
          ? containedNodes(zone, t.nodes, NODE_SIZE).map((n) => n.id)
          : [],
      );
      const zones = new Set([
        id,
        ...(zone.withContents
          ? containedZones(zone, t.zones).map((z) => z.id)
          : []),
      ]);
      commit({
        ...t,
        zones: t.zones.map((z) =>
          zones.has(z.id)
            ? { ...z, area: { ...z.area, x: z.area.x + dx, y: z.area.y + dy } }
            : z,
        ),
        nodes: t.nodes.map((n) =>
          inside.has(n.id)
            ? {
                ...n,
                position: {
                  x: clamp(n.position.x + dx),
                  y: clamp(n.position.y + dy),
                },
              }
            : n,
        ),
      });
    },

    mirrorZone: (id, axis) => {
      const t = get().topology;
      const zone = t.zones.find((z) => z.id === id);
      if (!zone) return;
      commit(
        mirrorZone(t, zone, axis, NODE_SIZE, (n) =>
          tileSize(n, catalog(), NODE_SIZE),
        ),
      );
    },

    removeZone: (id, withContents) => {
      const t = get().topology;
      const zone = t.zones.find((z) => z.id === id);
      if (!zone) return;
      const zones = new Set([id]);
      const nodes = new Set<string>();
      if (withContents) {
        for (const z of containedZones(zone, t.zones)) zones.add(z.id);
        for (const n of containedNodes(zone, t.nodes, NODE_SIZE))
          nodes.add(n.id);
      }
      commit({
        ...withoutNodes(t, nodes),
        zones: t.zones.filter((z) => !zones.has(z.id)),
      });
    },

    toggleFault: (id) => {
      const t = get().topology;
      const flip = <T extends { id: string; fault: boolean }>(e: T): T =>
        e.id === id ? { ...e, fault: !e.fault } : e;
      commit({ ...t, nodes: t.nodes.map(flip), edges: t.edges.map(flip) });
    },

    setConfig: (nodeId, patch) => {
      const t = get().topology;
      const c = catalog();
      const node = t.nodes.find((n) => n.id === nodeId);
      const type = c.deviceTypes.find((d) => d.id === node?.type);
      const variant = type && configVariantOf(type.capabilities);
      if (!node || !variant)
        return fail("Dieses Gerät hat keine Einstellungen.");
      const schema = configVariants[variant];
      const label = (field: string) =>
        c.configDefaults.find((d) => d.field === field)?.name ?? field;
      for (const field of Object.keys(patch))
        if (!Object.hasOwn(schema.shape, field))
          return fail(`${label(field)} gibt es bei diesem Gerät nicht.`);
      // `undefined` leert das Feld
      const config: Record<string, unknown> = Object.fromEntries(
        Object.entries({ ...node.config, ...patch }).filter(
          ([, v]) => v !== undefined,
        ),
      );
      const parsed = schema.strict().safeParse(config);
      if (!parsed.success) {
        const field = String(parsed.error.issues[0]?.path[0] ?? "");
        return fail(`${label(field)}: ungültiger Wert.`);
      }
      // Nur das Formular (Eingabe) verlangt IPv4; geöffnete Dateien prüfen P-8 und P-12.
      for (const field of ["ip", "mask", "gateway", "dns"] as const) {
        const v = config[field];
        if (v !== undefined && !z.ipv4().safeParse(v).success)
          return fail(`${label(field)}: ungültiger Wert.`);
      }
      const partner = config["pairedWith"];
      if (
        typeof partner === "string" &&
        !t.nodes.some(
          (n) =>
            n.id === partner &&
            c.deviceTypes
              .find((d) => d.id === n.type)
              ?.capabilities.includes("zugang"),
        )
      )
        return fail(
          `${label("pairedWith")}: Wähle einen Konnektor oder ein TI-Gateway.`,
        );
      // Der Name folgt dem Arbeitsplatz und überschreibt einen eigenen Namen (Regelwerk 8).
      const follow = "workplace" in patch;
      const name = workplaceLabel(node.type, c, parsed.data);
      commit({
        ...t,
        nodes: t.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const next = { ...n, config: parsed.data };
          if (follow && name) next.label = name;
          else if (follow) delete next.label;
          return next;
        }),
      });
      return { ok: true };
    },

    setMeta: (meta) => {
      if ((meta.name?.length ?? 0) > LIMITS.name)
        return fail(
          `Der Name darf höchstens ${String(LIMITS.name)} Zeichen haben.`,
        );
      if ((meta.description?.length ?? 0) > LIMITS.description)
        return fail(
          `Die Beschreibung darf höchstens ${String(LIMITS.description)} Zeichen haben.`,
        );
      commit({ ...get().topology, ...meta });
      return { ok: true };
    },

    undo: () => {
      set((s) => {
        const previous = s.past.at(-1);
        return previous
          ? {
              topology: previous,
              past: s.past.slice(0, -1),
              future: [s.topology, ...s.future],
            }
          : s;
      });
    },

    redo: () => {
      set((s) => {
        const [next, ...rest] = s.future;
        return next
          ? { topology: next, past: [...s.past, s.topology], future: rest }
          : s;
      });
    },
  };
});
