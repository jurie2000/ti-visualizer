import { NO_WARD } from "../engine/flow/scenario";
import type { Chapter, Zone } from "../schema";
import { Button } from "../ui/Button";

export type Ends = "offen" | "stationaer";

/** Ende des Szenarios wählen: nach Hause oder stationär mit Zimmer. */
export function ScenarioEnding({
  ends,
  rooms,
  room,
  onEnds,
  onWard,
  onFinish,
}: {
  ends: Ends | undefined;
  rooms: readonly Zone[];
  room: Zone | undefined;
  onEnds: (ends: Ends) => void;
  onWard: (id: string) => void;
  onFinish: (chapter: Omit<Chapter, "id">) => void;
}) {
  return (
    <div className="tiv-scenario__end">
      {!ends ? (
        <Button
          onClick={() => {
            onEnds("offen");
          }}
        >
          Beenden
        </Button>
      ) : (
        <>
          <p>Wie endet das Szenario?</p>
          <div className="tiv-scenario__add">
            <Button
              onClick={() => {
                onFinish({ kind: "heimweg" });
              }}
            >
              Zu Fuß nach Hause
            </Button>
            <Button
              aria-pressed={ends === "stationaer"}
              disabled={!room}
              aria-describedby={room ? undefined : "no-ward"}
              onClick={() => {
                onEnds("stationaer");
              }}
            >
              Stationär aufnehmen
            </Button>
          </div>
          {!room && (
            <p id="no-ward" className="tiv-config__hint">
              {NO_WARD}
            </p>
          )}
          {ends === "stationaer" && room && (
            <>
              <div className="tiv-config__field">
                <label htmlFor="chapter-room">Zimmer</label>
                <select
                  id="chapter-room"
                  value={room.id}
                  onChange={(e) => {
                    onWard(e.target.value);
                  }}
                >
                  {rooms.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.label ?? "Zimmer"}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                variant="primary"
                onClick={() => {
                  onFinish({ kind: "stationaer", room: room.id });
                }}
              >
                Aufnahme hinzufügen
              </Button>
            </>
          )}
        </>
      )}
    </div>
  );
}
