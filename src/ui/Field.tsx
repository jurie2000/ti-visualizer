import { useState } from "react";
import type { ActionResult } from "../store";

/** Eingabe, die erst bei Verlassen oder Enter übernommen wird (ein Rückgängig-Schritt je Änderung). */
export function Field({
  id,
  label,
  stored,
  hint,
  placeholder,
  multiline,
  onCommit,
}: {
  id: string;
  label: string;
  stored: string;
  hint?: string;
  placeholder?: string;
  /** Mehrzeiliges Feld: Enter macht einen Umbruch, übernommen wird beim Verlassen. */
  multiline?: boolean;
  onCommit: (raw: string) => ActionResult;
}) {
  const [draft, setDraft] = useState(stored);
  const [seen, setSeen] = useState(stored);
  const [error, setError] = useState<string>();
  // Folgt dem gespeicherten Wert (Rückgängig), ohne das Feld neu einzuhängen: der Fokus bleibt.
  if (seen !== stored) {
    setSeen(stored);
    setDraft(stored);
    setError(undefined);
  }
  const commit = () => {
    const r = draft === stored ? undefined : onCommit(draft);
    setError(r && !r.ok ? r.reason : undefined);
  };
  const shared = {
    id,
    value: draft,
    placeholder,
    "aria-invalid": error !== undefined,
    "aria-describedby":
      [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(" ") ||
      undefined,
    onBlur: commit,
  };
  return (
    <div className="tiv-config__field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea
          {...shared}
          rows={4}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
        />
      ) : (
        <input
          {...shared}
          type="text"
          onChange={(e) => {
            setDraft(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
      )}
      {hint && (
        <p id={`${id}-hint`} className="tiv-config__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} role="alert" className="tiv-config__error">
          Fehler: {error}
        </p>
      )}
    </div>
  );
}
