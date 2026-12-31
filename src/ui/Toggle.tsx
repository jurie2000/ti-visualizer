import { Button } from "./Button";

/** Umschalter mit gleichwertigen Optionen, eine ist immer gewählt (M-16). */
export function Toggle<T extends string | boolean>({
  label,
  options,
  value,
  onChange,
  wide = false,
}: {
  label: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T;
  onChange: (value: T) => void;
  /** Füllt die Breite, für Reiter. */
  wide?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={wide ? "tiv-theme tiv-theme--wide" : "tiv-theme"}
    >
      {options.map(([key, name]) => (
        <Button
          key={String(key)}
          aria-pressed={value === key}
          onClick={() => {
            onChange(key);
          }}
        >
          {name}
        </Button>
      ))}
    </div>
  );
}
