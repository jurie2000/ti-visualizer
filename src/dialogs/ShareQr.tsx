import { ImageDown } from "lucide-react";
import type { Topology } from "../schema";
import { download, suggestFileName } from "../store";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";
import type { QrCode } from "./qrCode";

/** Ab so vielen Modulen ist ein QR-Code für ältere Kameras schwer zu lesen. */
const DENSE = 130;

export function ShareQr({ qr, topology }: { qr: QrCode; topology: Topology }) {
  const toast = useToast();
  const savePicture = async () => {
    try {
      const { qrPicture } = await import("./qrCode");
      const name = suggestFileName(topology, "-qr.png");
      download(await qrPicture(qr, topology.name || "TI Visualizer"), name);
      toast.show(`Bild gespeichert: ${name}`, "done");
    } catch {
      toast.show("Das Bild ließ sich nicht speichern.", "error");
    }
  };
  return (
    <div className="tiv-share__qr" data-dense={qr.size > DENSE}>
      <svg
        viewBox={`0 0 ${String(qr.size)} ${String(qr.size)}`}
        role="img"
        aria-label="QR-Code zum Projekt"
      >
        {qr.shapes.map(({ path, color }) => (
          <path key={path} d={path} fill={color} />
        ))}
        {qr.icon && (
          <path
            d={qr.icon.path}
            transform={`translate(${String(qr.icon.at)} ${String(qr.icon.at)}) scale(${String(qr.icon.scale)})`}
            fill="none"
            stroke={qr.icon.color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
      <div className="tiv-share__part">
        <p>
          Mit der Handykamera scannen, das Projekt öffnet sich in der Ansicht.
        </p>
        {qr.size > DENSE && (
          <p>
            Das Projekt ist groß, der Code deshalb sehr fein. Klappt das Scannen
            nicht, schicke den Link.
          </p>
        )}
        <Button
          variant="primary"
          onClick={() => {
            void savePicture();
          }}
        >
          <ImageDown size={18} aria-hidden="true" />
          Als Bild speichern
        </Button>
      </div>
    </div>
  );
}
