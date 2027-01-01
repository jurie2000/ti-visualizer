import { describe, expect, it } from "vitest";
import { loadCatalog, type Selector, type Topology } from "../../schema";
import { availableActions } from "./actions";
import { issueToken } from "./tokens";
import { plugCard } from "../network/cards";
import { runChecks } from "../network/checks";
import { resolvePath } from "../network/paths";
import { autoPorts, validateConnection } from "../network/rules";
import { tileSize } from "../plan/layout";
import { bindFlow } from "./bindFlow";
import {
  buildingOf,
  containedNodes,
  containedZones,
  CORRIDOR,
  SHAFT,
} from "../plan/zones";

const catalog = loadCatalog();

const expand = (s: Selector): string[] =>
  "types" in s
    ? s.types
    : catalog.deviceTypes
        .filter((t) => t.capabilities.includes(s.capability))
        .map((t) => t.id);

const SIZE = { width: 148, height: 64 };

describe("Presets (Regelwerk 13)", () => {
  it("[B-16] genau die Presets mit Räumen oder Stockwerken öffnen im Modus Erweitert (#405, #551)", () => {
    const built = catalog.presets.filter((p) =>
      p.topology.zones.some((z) => z.kind),
    );
    expect(built.length).toBeGreaterThan(0);
    expect(catalog.presets.filter((p) => p.mode === "advanced")).toEqual(built);
  });

  it.each([
    "krankenhaus",
    "klinikum",
    "zwei-kliniken",
    "onkologie-apotheke",
    "krankenhaus-cloud",
  ])(
    "[B-1, B-4] %s: Räume lassen Flur und Schacht frei, Kacheln liegen einzeln in ihrem Raum",
    (id) => {
      const t = catalog.presets.find((p) => p.id === id)?.topology;
      if (!t) throw new Error("Preset fehlt");
      const floors = t.zones.filter((z) => z.kind === "stockwerk");
      const level = (f: (typeof floors)[number]) =>
        `${buildingOf(f.area, t.zones)?.id ?? ""} ${String(f.level)}`;
      expect(new Set(floors.map(level)).size).toBe(floors.length);
      for (const f of floors) {
        const rooms = containedZones(f, t.zones);
        const inRooms = rooms.flatMap((r) => containedNodes(r, t.nodes, SIZE));
        expect(inRooms.length, f.id).toBe(
          containedNodes(f, t.nodes, SIZE).length,
        );
        for (const { area: r } of rooms) {
          expect(r.x + r.w).toBeLessThanOrEqual(f.area.x + f.area.w - SHAFT);
          expect(r.y + r.h).toBeLessThanOrEqual(f.area.y + f.area.h - CORRIDOR);
          const tiles = containedNodes({ area: r }, t.nodes, SIZE).map((n) => ({
            id: n.id,
            ...n.position,
            ...tileSize(n, catalog, SIZE),
          }));
          for (const a of tiles) {
            expect(a.y + a.height, a.id).toBeLessThanOrEqual(r.y + r.h);
            expect(a.x + a.width, a.id).toBeLessThanOrEqual(r.x + r.w);
            for (const b of tiles)
              if (a.id < b.id && Math.abs(a.x - b.x) < SIZE.width)
                expect(
                  Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height)),
                  `${a.id}/${b.id}`,
                ).toBeGreaterThanOrEqual(0);
          }
        }
      }
    },
  );

  it("[#665] im Modus Erweitert stehen die Dienste der TI in einem Rechenzentrum", () => {
    const dienste = [
      ...["vsdm", "erp", "kim", "tim", "epa", "idp"],
      ...["zentral", "vzd", "gateway", "vpn"],
    ];
    for (const p of catalog.presets.filter((p) => p.mode === "advanced")) {
      const { zones, nodes } = p.topology;
      const haus = zones.filter((z) => z.label === "Rechenzentrum TI");
      expect(haus.length, p.id).toBe(1);
      const drin = new Set(
        haus.flatMap((z) => containedNodes(z, nodes, SIZE)).map((n) => n.id),
      );
      const draussen = nodes.filter(
        (n) =>
          dienste.includes(n.type) &&
          !drin.has(n.id) &&
          // Im MVZ gehört das Gateway dem Anbieter der Cloud
          !(p.id === "mvz-cloud" && n.type === "gateway"),
      );
      expect(
        draussen.map((n) => n.id),
        p.id,
      ).toEqual([]);
    }
  });

  it("[A-5] jede Kante jedes Presets besteht validateConnection ohne Doppelbelegung", () => {
    expect(catalog.presets.map((p) => p.id)).toEqual([
      "praxis",
      "apotheke",
      "krankenhaus",
      "klinikum",
      "praxis-parallel",
      "pflege-mobil",
      "kim-hebamme-krankenhaus",
      "mvz-cloud",
      "pflegeheim",
      "apotheke-popp",
      "zwei-kliniken",
      "onkologie-apotheke",
      "praxis-tiaas",
      "krankenhaus-cloud",
    ]);
    for (const { id, topology } of catalog.presets) {
      expect(topology.simDate, id).toBe("2026-11-01");
      // Kanten der Reihe nach einsetzen: so zählt jeder Anschluss nur einmal
      let built: Topology = { ...topology, edges: [] };
      for (const e of topology.edges) {
        const [x, y] = e.ends;
        const res = validateConnection(
          built,
          x.node,
          x.port,
          y.node,
          y.port,
          catalog,
        );
        expect(res, `${id}: ${e.id}`).toMatchObject({ ok: true });
        built = { ...built, edges: [...built.edges, e] };
      }
    }
  });

  it("[#211] Klinikum nutzt ein TI-Gateway statt Highspeed-Konnektor", () => {
    const klinikum = catalog.presets.find((p) => p.id === "klinikum");
    const types = klinikum?.topology.nodes.map((n) => n.type) ?? [];
    expect(types).toContain("gateway");
    expect(types).not.toContain("kon");
    const ports = (klinikum?.topology.edges ?? [])
      .flatMap((e) => e.ends)
      .filter((x) => x.node === "gw1")
      .map((x) => x.port)
      .sort();
    expect(ports).toEqual(["lan", "ti", "ti", "ti", "ti", "ti", "ti"]);
  });

  it("[#241] Krankenhaus und Klinikum: Gateway am Router, ohne VPN-Zugangsdienst, direkt an den Diensten", () => {
    for (const id of ["krankenhaus", "klinikum"]) {
      const t = catalog.presets.find((p) => p.id === id)?.topology;
      expect(
        t?.nodes.map((n) => n.type),
        id,
      ).not.toContain("vpn");
      const gw = (t?.edges ?? []).filter((e) =>
        e.ends.some((x) => x.node === "gw1"),
      );
      expect(
        gw.some(
          (e) =>
            e.ends.some((x) => x.node === "gw1" && x.port === "lan") &&
            e.ends.some((x) => x.node === "rt1"),
        ),
        id,
      ).toBe(true);
      expect(
        t?.edges.some((e) => e.ends.some((x) => x.node === "vpn1")),
        id,
      ).toBe(false);
    }
  });

  it("[#338] Presets mit E-Rezept oder ePA enthalten den IDP in der TI", () => {
    for (const { id, topology: t } of catalog.presets) {
      const hat = (type: string) => t.nodes.some((n) => n.type === type);
      expect(hat("idp"), id).toBe(hat("erp") || hat("epa"));
      const idp = t.nodes.find((n) => n.type === "idp");
      if (idp)
        expect(
          t.edges.flatMap((e) => e.ends).filter((x) => x.node === idp.id),
          id,
        ).toEqual(
          // Je Zugang eine Leitung, zwei Kliniken haben zwei TI-Gateways
          Array.from({ length: id === "zwei-kliniken" ? 2 : 1 }, () => ({
            node: idp.id,
            port: "ti",
          })),
        );
    }
  });

  it("[#244] Preset im Parallelbetrieb: Token am Simulationstag, keine Fehler", () => {
    const t = catalog.presets.find((p) => p.id === "praxis-parallel")?.topology;
    if (!t) throw new Error("Preset praxis-parallel fehlt");
    expect(t.tokens?.zeta).toBe(t.simDate);
    const found = runChecks(t, catalog).filter((f) => f.severity === "Fehler");
    expect(found.map((f) => f.id)).toEqual([]);
  });

  const epa = "befund-epa-hochladen";
  const kim = ["kim-senden", "earztbrief-kim"];
  it.each<[string, string[], string[]]>([
    [
      "mvz-cloud",
      ["pc1", "pc2"],
      ["erezept-ausstellen", "eau-senden", ...kim, epa],
    ],
    ["pflegeheim", ["pc1"], ["kim-senden", "epa-dokument-pflege"]],
    // Reihenfolge zählt: jede Aktion stellt den Token für die nächste aus
    [
      "apotheke-popp",
      ["pc1"],
      ["zeta-anmelden", "popp-token-beantragen", "erezept-popp-einloesen"],
    ],
  ])(
    "[#361] %s: Aktionen aus der Beschreibung laufen durch, keine Fehler oder Warnungen",
    (id, arbeitsplaetze, aktionen) => {
      const preset = catalog.presets.find((p) => p.id === id)?.topology;
      if (!preset) throw new Error(`Preset ${id} fehlt`);
      expect(
        runChecks(preset, catalog)
          .filter((f) => f.severity !== "Hinweis")
          .map((f) => f.id),
      ).toEqual([]);
      for (const ap of arbeitsplaetze) {
        let t: Topology = preset;
        for (const aktion of aktionen) {
          const pc = t.nodes.find((n) => n.id === ap);
          const def = catalog.actions.find((a) => a.id === aktion);
          const flow = catalog.flows.find((f) => f.id === def?.flow);
          if (!pc || !flow) throw new Error(`${ap} oder ${aktion} fehlt`);
          const a = availableActions(pc, t, catalog).find(
            (x) => x.id === aktion,
          );
          expect(a?.disabledReason, `${ap} ${aktion}`).toBeUndefined();
          expect(a?.enabled, `${ap} ${aktion}`).toBe(true);
          expect(
            bindFlow(flow, pc, t, catalog, a?.terminal)
              .filter((s) => s.problem)
              .map((s) => s.label),
            `${ap} ${aktion}`,
          ).toEqual([]);
          if (def?.issues)
            t = issueToken(def.issues, pc, t, catalog, a?.terminal);
        }
      }
    },
  );

  it("[#359] KIM und eAU laufen in Praxis, Krankenhaus und Klinikum, E-Rezept und ePA im Parallelbetrieb", () => {
    const kim = ["eau-senden", "earztbrief-kim", "kim-senden"];
    const soll: [string, string, string[]][] = [
      ["praxis", "pc1", kim],
      ["krankenhaus", "pc1", kim],
      ["klinikum", "na_pc", kim],
      [
        "praxis-parallel",
        "pc-1",
        ["erezept-ausstellen", "befund-epa-hochladen", "vsdm2-pruefen"],
      ],
    ];
    for (const [id, pc, aktionen] of soll) {
      const t = catalog.presets.find((p) => p.id === id)?.topology;
      const node = t?.nodes.find((n) => n.id === pc);
      if (!t || !node) throw new Error(`${id}: ${pc} fehlt`);
      const offen = availableActions(node, t, catalog)
        .filter((a) => a.enabled)
        .map((a) => a.id);
      expect(offen, id).toEqual(expect.arrayContaining(aktionen));
    }
  });

  it("[#359] keiner ausführbaren Aktion fehlt ein Gerät", () => {
    for (const { id, topology: t } of catalog.presets)
      for (const n of t.nodes)
        for (const a of availableActions(n, t, catalog)) {
          const flow = catalog.actions.find((x) => x.id === a.id)?.flow;
          const f = catalog.flows.find((x) => x.id === flow);
          if (!a.enabled || !f) continue;
          const fehlt = bindFlow(f, n, t, catalog, a.terminal)
            .filter((s) => s.problem?.kind === "fehlt")
            .map((s) => s.label);
          expect(fehlt, `${id}: ${n.id} ${a.id}`).toEqual([]);
        }
  }, 30_000);

  it("[#370] keine Aktion verlangt eine Terminalwahl, die das Menü nicht anbietet", () => {
    for (const { id, topology: t } of catalog.presets)
      for (const n of t.nodes)
        for (const a of availableActions(n, t, catalog)) {
          const flow = catalog.actions.find((x) => x.id === a.id)?.flow;
          const f = catalog.flows.find((x) => x.id === flow);
          if (!a.enabled || a.chooseTerminal || !f) continue;
          const offen = bindFlow(f, n, t, catalog, a.terminal)
            .filter((s) => s.problem?.kind === "terminal-waehlen")
            .map((s) => s.label);
          expect(offen, `${id}: ${n.id} ${a.id}`).toEqual([]);
        }
  }, 30_000);

  it("[#370] Arztpraxis: Schritte laufen zu dem Terminal, in dem ihre Karte steckt", () => {
    const t = catalog.presets.find((p) => p.id === "praxis")?.topology;
    const pc = t?.nodes.find((n) => n.id === "pc1");
    const flow = catalog.flows.find((f) => f.id === "notfalldatenSchreiben");
    if (!t || !pc || !flow) throw new Error("Preset praxis unvollständig");
    const terminals = bindFlow(flow, pc, t, catalog).flatMap((s) => {
      const kt = s.nodes.find((n) => n.startsWith("kt"));
      return kt ? [[s.label, kt]] : [];
    });
    expect(terminals).toEqual([
      ["Notfalldatensatz unterschreiben", "kt1"],
      ["Karten prüfen", "kt2"],
      ["Auf die eGK schreiben", "kt2"],
      ["Speichern bestätigen", "kt2"],
    ]);
  });

  it("[P-34] kein Preset löst P-34 aus", () => {
    for (const { id, topology } of catalog.presets) {
      const found = runChecks(topology, catalog).map((f) => f.id);
      expect(found, id).not.toContain("P-34");
    }
  });

  it("[P-29] [#213] jeder Arbeitsplatz eines Presets ist eindeutig und kein Preset löst P-29 aus", () => {
    for (const { id, topology } of catalog.presets) {
      const ids = topology.nodes
        .filter((n) => ["pc", "tab"].includes(n.type))
        .map((n) => n.config?.workplace);
      expect(ids.every(Boolean), id).toBe(true);
      expect(new Set(ids).size, id).toBe(ids.length);
      const found = runChecks(topology, catalog).map((f) => f.id);
      expect(found, id).not.toContain("P-29");
    }
  });

  it("[A-5] jede erlaubte Verbindung aus 4.2 ist über Anschlüsse herstellbar", () => {
    for (const rule of catalog.connectionRules)
      for (const ta of expand(rule.a))
        for (const tb of expand(rule.b)) {
          const t: Topology = {
            name: "t",
            description: "",
            simDate: "2026-11-01",
            nodes: [
              ["x", ta],
              ["y", tb],
            ].map(([id, type]) => ({
              id: id as string,
              type: type as string,
              fault: false,
              position: { x: 0, y: 0 },
            })),
            edges: [],
            zones: [],
          };
          const label = `${rule.id}: ${ta} - ${tb}`;
          const ports = autoPorts(t, "x", "y", catalog);
          expect(ports, label).toBeDefined();
          expect(
            validateConnection(t, "x", ports?.a, "y", ports?.b, catalog).ok,
            label,
          ).toBe(true);
        }
  });

  it("[A-5] Karten der Presets bestehen plugCard", () => {
    for (const { id, topology } of catalog.presets) {
      let built: Topology = {
        ...topology,
        nodes: topology.nodes.map((n) => ({ ...n, cards: [] })),
      };
      for (const n of topology.nodes)
        for (const card of n.cards ?? []) {
          const res = plugCard(built, n.id, card, catalog);
          expect(res.ok, `${id}: ${n.id} ${card.kind}`).toBe(true);
          if (res.ok) built = res.topology;
        }
    }
  });
});

describe("Cloud-PVS: Kartenterminal per VPN am TI-Gateway (#644)", () => {
  const mvz = () =>
    structuredClone(
      catalog.presets.find((p) => p.id === "mvz-cloud")?.topology as Topology,
    );

  it("[gemF_TI-Gateway 5.2, A_26391] der Weg des Terminals führt nicht über den Cloud-Server", () => {
    const hin = resolvePath(mvz(), "kt1", "gw1", catalog);
    expect(hin.ok && hin.nodes).toEqual(
      expect.arrayContaining(["rt1", "net1", "gw1"]),
    );
    expect(hin.ok && hin.nodes).not.toContain("cloud1");
    const zurueck = resolvePath(mvz(), "pc1", "kt1", catalog, "local");
    // Der PC nutzt den Cloud-Server, ab dem Gateway geht es direkt zum Terminal.
    expect(
      zurueck.ok && zurueck.nodes.slice(zurueck.nodes.indexOf("gw1")),
    ).toEqual(["gw1", "net1", "rt1", "fw1", "sw1", "kt1"]);
  });

  it("[#221] ohne WAN-Anschluss des Gateways bleibt der Weg über den Cloud-Server", () => {
    const t = mvz();
    t.edges = t.edges.filter((e) => e.id !== "e-gw1-net1");
    const hin = resolvePath(t, "kt1", "gw1", catalog);
    expect(hin.ok && hin.nodes).toContain("cloud1");
  });
});
