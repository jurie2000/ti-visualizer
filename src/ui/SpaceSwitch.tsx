import { Toggle } from "./Toggle";

const OPTIONS: [boolean, string][] = [
  [false, "2D"],
  [true, "3D"],
];

/** Umschalter zwischen Plan und 3D-Ansicht. */
export function SpaceSwitch({
  space,
  onChange,
}: {
  space: boolean;
  onChange: (space: boolean) => void;
}) {
  return (
    <Toggle
      label="Darstellung"
      options={OPTIONS}
      value={space}
      onChange={onChange}
    />
  );
}
