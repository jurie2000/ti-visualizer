import { Cable, Network } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { FALLBACK_ICON, ICONS, categoryColor } from "../canvas/deviceStyle";
import { describeEdge } from "../canvas/edgeKind";
import { deviceName, shortName } from "../engine/names";
import { PORT_ICON } from "../panels/PortList";
import { autoPorts, isFree, portPairs } from "../engine/rules";
import { useCatalog, useTopology } from "../store";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { useToast } from "../ui/Toast";
import "./portPicker.css";
import "./window.css";

export interface PickPair {
  a: string;
  b: string;
  /** Vorgewählter Anschluss an Gerät A (Klick im Detailpanel). */
  portA?: string;
}

type Props = { pair: PickPair | undefined; onClose: () => void };

/** Anschlüsse wählen (A-3, #562): beide Geräte mit ihren Buchsen, eine belegte zeigt ihre Gegenstelle. */
export function PortPicker({ pair, onClose }: Props) {
  return (
    <Dialog
      open={pair !== undefined}
      title="Anschlüsse wählen"
      onClose={onClose}
    >
      {pair && <Form pair={pair} onClose={onClose} />}
    </Dialog>
  );
}

function Form({ pair, onClose }: { pair: PickPair; onClose: () => void }) {
  const topology = useTopology((s) => s.topology);
  const connect = useTopology((s) => s.connect);
  const catalog = useCatalog((s) => s.catalog);
  const toast = useToast();
  const pairs = portPairs(topology, pair.a, pair.b, catalog);
  const free = pairs.filter((p) => p.free);
  const start =
    free.find((p) => p.a === pair.portA) ??
    autoPorts(topology, pair.a, pair.b, catalog);
  const [pa, setPa] = useState(start?.a);
  const [pbRaw, setPb] = useState(start?.b);
  const [error, setError] = useState<string>();

  // Nach Wechsel am Gerät A: B nur, wenn es zu A passt, sonst das erste passende
  const forB = free.filter((p) => p.a === pa).map((p) => p.b);
  const pb = pbRaw && forB.includes(pbRaw) ? pbRaw : forB[0];

  const side = (id: string, side: "a" | "b", value: string | undefined) => {
    const node = topology.nodes.find((n) => n.id === id);
    const device = catalog.deviceTypes.find((d) => d.id === node?.type);
    const ids = new Set(
      side === "a"
        ? pairs.map((p) => p.a)
        : pairs.filter((p) => p.a === pa).map((p) => p.b),
    );
    return {
      id,
      side,
      value,
      device,
      name: shortName(topology, catalog, id),
      ports: (device?.ports ?? [])
        .filter((p) => ids.has(p.id))
        .map((p) => ({ ...p, free: isFree(topology, id, p) })),
    };
  };
  const sides = [side(pair.a, "a", pa), side(pair.b, "b", pb)] as const;

  /** Gegenstelle einer belegten Buchse. */
  const peerOf = (id: string, port: string) => {
    const at = (e: { node: string; port: string }) =>
      e.node === id && e.port === port;
    const other = topology.edges
      .find((e) => e.ends.some(at))
      ?.ends.find((e) => !at(e));
    return shortName(topology, catalog, other?.node ?? "");
  };

  const portName = (i: 0 | 1) =>
    sides[i].ports.find((p) => p.id === sides[i].value)?.name;
  const kind =
    pa &&
    pb &&
    describeEdge(
      {
        id: "",
        fault: false,
        ends: [
          { node: pair.a, port: pa },
          { node: pair.b, port: pb },
        ],
      },
      topology,
      catalog,
    ).kind;

  const wire =
    kind === "phys"
      ? "Netzwerkkabel"
      : catalog.protocols.connectionKinds.find((k) => k.id === kind)?.name;

  const submit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!pa || !pb) return;
    const r = connect(pair.a, pair.b, { a: pa, b: pb });
    if (r.ok) {
      // Der Toast liegt außerhalb des modalen Dialogs: erst schließen, dann melden.
      onClose();
      toast.show(
        `Verbunden: ${deviceName(topology, catalog, pair.a)} mit ${deviceName(topology, catalog, pair.b)}.`,
        "done",
      );
    } else setError(r.reason);
  };

  return (
    <form className="tiv-pick" onSubmit={submit}>
      <p className="tiv-pick__hint">Wähle an jedem Gerät eine freie Buchse.</p>
      <div className="tiv-pick__sides">
        {sides.map(({ id, side, value, device, name, ports }) => {
          const Icon = ICONS[device?.icon ?? ""] ?? FALLBACK_ICON;
          const count = ports.filter((p) => p.free).length;
          return (
            <fieldset
              key={side}
              data-single={ports.length === 1}
              style={
                {
                  "--cat": categoryColor(device?.category ?? ""),
                } as CSSProperties
              }
            >
              <legend>
                <span className="tiv-pick__device">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span>
                  <strong>{name}</strong>
                  <small>
                    {ports.length === 1
                      ? "einziger passender Anschluss"
                      : `${String(count)} von ${String(ports.length)} frei`}
                  </small>
                </span>
              </legend>
              <div className="tiv-pick__ports">
                {ports.map((p) => {
                  const Socket = PORT_ICON[p.kind] ?? Network;
                  const peer = p.free ? undefined : peerOf(id, p.id);
                  return (
                    <label
                      key={p.id}
                      className="tiv-socket"
                      title={peer && `Belegt durch ${peer}`}
                    >
                      <input
                        type="radio"
                        name={`port-${side}`}
                        checked={value === p.id}
                        disabled={!p.free}
                        onChange={() => {
                          setError(undefined);
                          if (side === "a") setPa(p.id);
                          else setPb(p.id);
                        }}
                      />
                      <Socket size={20} aria-hidden="true" />
                      <strong>{p.name}</strong>{" "}
                      <small>
                        {peer ?? (value === p.id ? "gewählt" : "frei")}
                      </small>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      <footer className="tiv-pick__foot">
        <p role="status">
          <Cable size={18} aria-hidden="true" />
          <span>
            {kind
              ? `${portName(0) ?? ""} mit ${portName(1) ?? ""} · ${wire ?? ""}`
              : "Keine passende Buchse frei"}
          </span>
        </p>
        <Button onClick={onClose}>Abbrechen</Button>
        <Button type="submit" variant="primary" disabled={!kind}>
          Verbinden
        </Button>
      </footer>
    </form>
  );
}
