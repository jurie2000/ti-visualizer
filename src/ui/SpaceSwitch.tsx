import { Button } from "./Button";

/** Umschalter zwischen Plan und 3D-Ansicht. */
export function SpaceSwitch({
  space,
  onChange,
}: {
  space: boolean;
  onChange: (space: boolean) => void;
}) {
  return (
    <div role="group" aria-label="Darstellung" className="tiv-theme">
      {[false, true].map((is3d) => (
        <Button
          key={String(is3d)}
          aria-pressed={space === is3d}
          onClick={() => {
            onChange(is3d);
          }}
        >
          {is3d ? "3D" : "2D"}
        </Button>
      ))}
    </div>
  );
}
