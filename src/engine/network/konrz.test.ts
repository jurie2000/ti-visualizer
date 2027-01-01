import { describe, expect, it } from "vitest";
import { loadCatalog, type AnyCard, type Topology } from "../../schema";
import { availableActions } from "../flow/actions";
import { runChecks } from "./checks";
import { defaultConfig } from "./config";
import { describeEdge } from "./edgeKind";
import { validateConnection } from "./rules";

const catalog = loadCatalog();

type N = Topology["nodes"][number];
const node = (id: string, type: string, extra: Partial<N> = {}): N => ({
  id,
  type,
  fault: false,
  position: { x: 0, y: 0 },
  ...extra,
});
const edge = (a: string, portA: string, b: string, portB: string) => ({
  id: `${a}-${b}`,
  fault: false,
  ends: [
    { node: a, port: portA },
    { node: b, port: portB },
  ] as [{ node: string; port: string }, { node: string; port: string }],
});
const card = (kind: "hba" | "smcb"): AnyCard => ({
  kind,
  expires: "2027-01-01",
  unlocked: true,
});

/** Praxis ohne Konnektor vor Ort: der Router führt per VPN in das LAN des Konnektors im Rechenzentrum. */
const tiaas = (): Topology => ({
  name: "t",
  description: "",
  simDate: "2026-11-01",
  zones: [],
  nodes: [
    node("pc", "pc", { config: { workplace: "AP-1" } }),
    node("pvs", "pvs"),
    node("kt", "kt", {
      config: { workplace: "AP-1" },
      cards: [
        card("hba"),
        card("smcb"),
        { kind: "egk", expires: "2027-01-01" },
      ],
    }),
    node("sw", "switch"),
    node("fw", "fw"),
    node("rt", "router"),
    node("kon", "konrz"),
    node("vpn", "vpn"),
    node("zn", "zentral"),
    node("erp", "erp"),
    node("vsdm", "vsdm"),
    node("idp", "idp"),
  ],
  edges: [
    edge("pvs", "host", "pc", "soft"),
    edge("pc", "eth0", "sw", "p1"),
    edge("kt", "lan0", "sw", "p2"),
    edge("sw", "p3", "fw", "lan"),
    edge("fw", "wan", "rt", "lan1"),
    edge("rt", "lan2", "kon", "lan"),
    edge("kon", "vpn", "vpn", "zugang"),
    edge("vpn", "zentral", "zn", "netz"),
    edge("zn", "netz", "erp", "ti"),
    edge("zn", "netz", "vsdm", "ti"),
    edge("zn", "netz", "idp", "ti"),
  ],
});

const ids = (t: Topology) => runChecks(t, catalog).map((f) => f.id);

describe("Einbox-Konnektor im Rechenzentrum (#645)", () => {
  it("[TIP1-A_4724] der Router der Praxis führt per VPN in sein LAN", () => {
    const t = tiaas();
    t.edges = t.edges.filter((e) => e.id !== "rt-kon");
    expect(validateConnection(t, "rt", "lan2", "kon", "lan", catalog).ok).toBe(
      true,
    );
    const full = tiaas();
    const vpn = full.edges.find((e) => e.id === "rt-kon");
    expect(vpn && describeEdge(vpn, full, catalog).kind).toBe("vpn");
  });

  it("Kartenterminal und Primärsystem erreichen die TI", () => {
    const t = tiaas();
    const pc = t.nodes[0] as N;
    const actions = availableActions(pc, t, catalog);
    for (const id of ["vsdm-pruefen", "erezept-ausstellen"])
      expect(actions.find((a) => a.id === id)?.enabled, id).toBe(true);
    expect(ids(t)).toEqual([]);
  });

  it("[P-19] ohne Firewall kommt die Warnung, es gibt keine Betriebsart und kein SIS", () => {
    const t = tiaas();
    t.nodes = t.nodes.filter((n) => n.id !== "fw");
    t.edges = t.edges.filter((e) => !e.id.includes("fw"));
    t.edges.push(edge("sw", "p3", "rt", "lan1"));
    expect(ids(t)).toContain("P-19");
    const config = defaultConfig("konrz", t, catalog);
    expect(config).not.toHaveProperty("mode");
    expect(config).not.toHaveProperty("sis");
    expect(config).toHaveProperty("certExpires");
  });

  it("[X-1] nicht zusammen mit dem TI-Gateway in einem System", () => {
    const t = tiaas();
    t.nodes.push(node("gw", "gateway"));
    expect(
      validateConnection(t, "rt", "lan3", "gw", "lan", catalog),
    ).toMatchObject({ ok: false, ruleId: "X-1" });
  });
});
