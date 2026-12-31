import { CardChip } from "../ui/CardChip";
import { plugCardDialog } from "../dialogs/PlugCardDialog";
import { missingKinds } from "../engine/network/cards";
import type { AnyCard, Catalog, Node } from "../schema";
import { useTopology, useUi } from "../store";
import { deviceName } from "../engine/network/names";
import { Button } from "../ui/Button";
import { deviceOf } from "../engine/network/devices";

/**
 * Gesteckte Karten eines Geräts (Mockup `showCardSlots`, FR-8, K-2). Gilt in beiden Modi.
 * Stecken öffnet den vorhandenen Dialog (Ablaufdatum K-3, PIN K-4), Ziehen ist der Knopf am Chip.
 */
export function CardSlots({ node, catalog }: { node: Node; catalog: Catalog }) {
  const device = deviceOf(node.type, catalog);
  const caps = device?.capabilities ?? [];
  const nfc = caps.includes("nfcCard");
  const topology = useTopology((s) => s.topology);
  if (
    !["nfcCard", "egkReader", "cardSlots", "hsmSlot"].some((c) =>
      caps.includes(c),
    )
  )
    return null;
  const cards = node.cards ?? [];
  const software = (c: AnyCard) => {
    const id = c.kind === "hsmb" ? c.software : undefined;
    return topology.nodes.some((x) => x.id === id) && id
      ? deviceName(topology, catalog, id)
      : undefined;
  };
  return (
    <section className="tiv-cards" aria-label="Gesteckte Karten">
      <h4>Gesteckte Karten</h4>
      <div className="tiv-cards__list">
        {cards.length === 0 && <span>Noch keine Karte gesteckt.</span>}
        {cards.map((c) => (
          <CardChip
            key={c.kind}
            nodeId={node.id}
            card={c}
            nfc={nfc}
            owner={deviceName(topology, catalog, node.id)}
            software={software(c)}
            institution={
              catalog.institutions.types.find(
                (t) => "institution" in c && t.id === c.institution,
              )?.name
            }
          />
        ))}
      </div>
      {missingKinds(node, device).free.length > 0 && (
        <Button
          onClick={() => {
            useUi.getState().openDialog(plugCardDialog(node.id));
          }}
        >
          Karte stecken
        </Button>
      )}
    </section>
  );
}
