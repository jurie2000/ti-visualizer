import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";

type Props = { open: boolean; reason: string; onClose: () => void };

/** X-1: Konnektor und TI-Gateway schließen sich im selben System aus. Der Dialog erklärt das Lernmodell. */
export function ExclusionDialog({ open, reason, onClose }: Props) {
  return (
    <Dialog
      open={open}
      title="Konnektor und TI-Gateway schließen sich aus"
      onClose={onClose}
    >
      <p>{reason}</p>
      <p>
        Alle Geräte, die über Kabel zusammenhängen, bilden hier eine
        Einrichtung. Das TI-Gateway ist die Alternative zum Konnektor. Verboten
        ist beides nebeneinander nicht, das Lernmodell vereinfacht hier (Regel
        X-1).
      </p>
      <p>
        Entferne das andere Gerät, wenn du den Zugang wechseln möchtest. Eine
        zweite Einrichtung baust du getrennt auf und verbindest sie nur über das
        Internet.
      </p>
      <Button variant="primary" onClick={onClose}>
        Verstanden
      </Button>
    </Dialog>
  );
}
