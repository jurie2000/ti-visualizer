import { Search } from "lucide-react";

/** Suche einer Menükarte (M-15). */
export function SearchField({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <label className="tiv-palette__search">
      <Search size={15} aria-hidden="true" />
      <input
        type="search"
        aria-label={name}
        placeholder="Suchen"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      />
    </label>
  );
}
