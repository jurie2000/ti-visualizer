import {
  useReactFlowStoreApi,
  type Connection,
  type OnConnectEnd,
  type OnConnectStart,
} from "@xyflow/react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { portPairs, validateConnection } from "../engine/rules";
import { refsOf } from "../schema";
import { useCatalog, useSettings, useTopology, useUi } from "../store";
import type { PickPair } from "../dialogs/PortPicker";
import { useToast } from "../ui/Toast";

/** Regeln, deren Verstoß der ExclusionDialog erklärt: X-1 und V-10 (Konnektor an TI-Gateway). */
const EXCLUSION_RULES = ["X-1", "V-10"];

/**
 * Verbinden mit Begründung: Maus über die Anschlusspunkte, Tastatur über „V“
 * am Gerät (Quelle wählen, mit Tab zum Ziel, „V“, Esc bricht ab). Die Topologie
 * ändert nur `useTopology.connect`; ungültige Versuche melden ihre Begründung
 * als Toast oder, bei X-1, im Dialog.
 */
export function useConnecting() {
  const toast = useToast();
  const connect = useTopology((s) => s.connect);
  const [source, setSource] = useState<string>();
  const [exclusion, setExclusion] = useState<string>();
  const [picking, setPicking] = useState<PickPair>();
  // Klick-Zug: Quelle vom ersten Klick, und ob der zweite Klick verbunden hat.
  // React Flow liefert im Klick-Modus kein Prüfergebnis an `onClickConnectEnd`.
  const clickFrom = useRef<string>(undefined);
  const clickConnected = useRef(false);
  const { connectionStore } = useReactFlowStoreApi();
  const connectPort = useUi((s) => s.connectPort);

  /** Bricht einen Klick-Zug ab (Punkt angeklickt, Ziel noch offen). */
  const cancelClick = () => {
    useUi.getState().setConnectPort(undefined);
    if (connectionStore.getState().connectionClickStartHandle === null)
      return false;
    connectionStore.setState({ connectionClickStartHandle: null });
    toast.show("Verbinden abgebrochen.", "done");
    return true;
  };

  const nameOf = (id: string) => {
    const node = useTopology.getState().topology.nodes.find((n) => n.id === id);
    const device = useCatalog
      .getState()
      .catalog.deviceTypes.find((d) => d.id === node?.type);
    return node?.label ?? device?.name ?? id;
  };

  const check = (a: string, b: string) =>
    validateConnection(
      useTopology.getState().topology,
      a,
      undefined,
      b,
      undefined,
      useCatalog.getState().catalog,
    );

  const reject = (reason: string, ruleId?: string) => {
    const { baseChecks, exclusionRules, reasonRules } =
      useCatalog.getState().catalog;
    const rule = [...baseChecks, ...exclusionRules, ...reasonRules].find(
      (r) => r.id === ruleId,
    );
    const refs = rule ? refsOf(rule) : [];
    const text =
      refs.length > 0
        ? `${reason} Quelle: ${refs.map((r) => [r.source, r.at].filter(Boolean).join(", ")).join("; ")}.`
        : reason;
    if (ruleId && EXCLUSION_RULES.includes(ruleId)) setExclusion(text);
    else toast.show(text, "error");
  };

  const tryConnect = (a: string, b: string) => {
    let ports: { a: string; b: string } | undefined;
    // A-3: im Modus Erweitert wählt der Nutzer die Anschlüsse; die Paarprüfung läuft vorher
    if (useSettings.getState().mode === "advanced") {
      const r = check(a, b);
      if (!r.ok) {
        reject(r.reason ?? "Verbindung nicht möglich.", r.ruleId);
        return;
      }
      const from = useUi.getState().connectPort;
      const portA = from?.node === a ? from.port : undefined;
      const [only, ...others] = portPairs(
        useTopology.getState().topology,
        a,
        b,
        useCatalog.getState().catalog,
      ).filter((p) => p.free);
      // Ein im Detailpanel angeklickter Anschluss, der nicht passt, bleibt eine Wahl
      if (!only || others.length > 0 || (portA && portA !== only.a)) {
        setPicking({ a, b, ...(portA && { portA }) });
        return;
      }
      ports = only;
    }
    const r = connect(a, b, ports);
    if (r.ok) toast.show(`Verbunden: ${nameOf(a)} mit ${nameOf(b)}.`, "done");
    else reject(r.reason, r.ruleId);
  };

  // Start aus dem Detailpanel (Anschluss oder „Verbinden“): wie ein Klick auf den Quellpunkt
  useEffect(() => {
    if (!connectPort) return;
    clickFrom.current = connectPort.node;
    clickConnected.current = false;
    connectionStore.setState({
      connectionClickStartHandle: {
        nodeId: connectPort.node,
        type: "source",
        id: null,
      },
    });
    // Das Panel schließt (M-9): der Fokus bleibt am Gerät, dort wirkt Esc
    document
      .querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(connectPort.node)}"]`,
      )
      ?.focus({ preventScroll: true });
    toast.show(
      `Quelle ${nameOf(connectPort.node)} gewählt. Jetzt das Zielgerät anklicken, Esc oder ein Klick auf die freie Fläche bricht ab.`,
      "done",
    );
    // nur der gewählte Anschluss löst aus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectPort]);

  return {
    /** Gerät, das per Tastatur als Quelle gewählt ist. */
    source,
    exclusion,
    /** Geräte, zwischen denen der PortPicker offen ist. */
    picking,
    closePicking: () => {
      setPicking(undefined);
    },
    closeExclusion: () => {
      setExclusion(undefined);
    },
    isValidConnection: (c: { source: string; target: string }) =>
      check(c.source, c.target).ok,
    onConnect: (c: Connection) => {
      clickConnected.current = true;
      tryConnect(c.source, c.target);
    },
    /** Ein losgelassener, ungültiger Zug auf ein Gerät nennt den Grund. */
    onConnectEnd: ((_, state) => {
      if (state.isValid !== false || !state.toNode) return;
      const r = check(state.fromNode.id, state.toNode.id);
      if (!r.ok) reject(r.reason ?? "Verbindung nicht möglich.", r.ruleId);
    }) satisfies OnConnectEnd,
    /** Verbinden per Klick: erst den Punkt, dann das Zielgerät. */
    onClickConnectStart: ((_, { nodeId }) => {
      clickFrom.current = nodeId ?? undefined;
      clickConnected.current = false;
      if (nodeId)
        toast.show(
          `Quelle ${nameOf(nodeId)} gewählt. Jetzt das Zielgerät anklicken, Esc oder ein Klick auf die freie Fläche bricht ab.`,
          "done",
        );
    }) satisfies OnConnectStart,
    /** Zweiter Klick ohne Verbindung (Zielfläche oder Punkt eines Geräts): Grund nennen. */
    onClickConnectEnd: ((event) => {
      const from = clickFrom.current;
      clickFrom.current = undefined;
      useUi.getState().setConnectPort(undefined);
      if (clickConnected.current) {
        clickConnected.current = false;
        return;
      }
      const target = event.target instanceof Element ? event.target : null;
      const to = target?.closest(".react-flow__node")?.getAttribute("data-id");
      if (!from || !to) return;
      if (from === to) {
        toast.show("Verbinden abgebrochen.", "done");
        return;
      }
      const r = check(from, to);
      if (!r.ok) reject(r.reason ?? "Verbindung nicht möglich.", r.ruleId);
    }) satisfies OnConnectEnd,
    cancelClick,
    /** Klick auf ein Gerät im Klick-Modus verbindet, auch wenn er den Zielpunkt knapp verfehlt. */
    onNodeClick: (event: MouseEvent, node: { id: string }) => {
      // Treffer auf einen Punkt behandelt React Flow selbst
      if ((event.target as Element).closest(".react-flow__handle")) return;
      const from =
        connectionStore.getState().connectionClickStartHandle?.nodeId;
      if (!from) return;
      connectionStore.setState({ connectionClickStartHandle: null });
      clickFrom.current = undefined;
      if (from === node.id) toast.show("Verbinden abgebrochen.", "done");
      else tryConnect(from, node.id);
      useUi.getState().setConnectPort(undefined);
    },
    onKeyDown: (e: KeyboardEvent) => {
      // Esc bricht von jeder Stelle der Canvas aus ab
      if (e.key === "Escape" && cancelClick()) return;
      if (e.key === "Escape" && source) {
        setSource(undefined);
        toast.show("Verbinden abgebrochen.", "done");
        return;
      }
      const el = e.target as HTMLElement;
      // nur am fokussierten Gerät selbst, nicht in Unterelementen
      if (!el.classList.contains("react-flow__node")) return;
      const id = el.dataset["id"];
      if (!id) return;
      // Strg/Cmd/Alt+V sind Einfügen und Systemkürzel
      if (e.key.toLowerCase() !== "v" || e.ctrlKey || e.metaKey || e.altKey)
        return;
      if (!source) {
        setSource(id);
        toast.show(
          `Quelle ${nameOf(id)} gewählt. Mit Tab zum Zielgerät gehen und V drücken, Esc bricht ab.`,
          "done",
        );
        return;
      }
      setSource(undefined);
      if (source === id) toast.show("Verbinden abgebrochen.", "done");
      else tryConnect(source, id);
    },
  };
}
