import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { chapterPlace, chapterTitle } from "../engine/flow/scenario";
import { NODE_SIZE } from "../engine/plan/sizes";
import type { Chapter } from "../schema";
import {
  currentName,
  useCatalog,
  useTopology,
  type ActionResult,
} from "../store";
import { Field } from "../ui/Field";

/** Zeile eines Kapitels im Szenario-Editor, geöffnet mit Text und Begleitung. */
export function ChapterRow({
  chapter,
  index,
  count,
  open,
  onToggle,
  onMove,
  onRemove,
  onChange,
}: {
  chapter: Chapter;
  index: number;
  count: number;
  open: boolean;
  onToggle: () => void;
  onMove: (by: number) => void;
  onRemove: () => void;
  onChange: (patch: Partial<Chapter>) => ActionResult;
}) {
  const topology = useTopology((s) => s.topology);
  const catalog = useCatalog((s) => s.catalog);
  const title = chapterTitle(chapter, catalog);
  const at = chapterPlace(chapter, topology, currentName, NODE_SIZE);
  return (
    <li>
      <div className="tiv-scenario__row">
        <button type="button" aria-expanded={open} onClick={onToggle}>
          <span className="tiv-scenario__no" aria-hidden="true">
            {index + 1}
          </span>
          <span>
            <strong>{title}</strong>
            {at && <small>{at}</small>}
          </span>
        </button>
        <button
          type="button"
          className="tiv-tutorial__icon"
          aria-label={`${title} nach oben`}
          disabled={index === 0}
          onClick={() => {
            onMove(-1);
          }}
        >
          <ArrowUp aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tiv-tutorial__icon"
          aria-label={`${title} nach unten`}
          disabled={index === count - 1}
          onClick={() => {
            onMove(1);
          }}
        >
          <ArrowDown aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tiv-tutorial__icon"
          aria-label={`${title} entfernen`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="tiv-scenario__open">
          <Field
            id="chapter-text"
            label="Was passiert?"
            stored={chapter.text ?? ""}
            hint="Steht beim Abspielen in der Karte."
            multiline
            onCommit={(text) => onChange({ text })}
          />
          {chapter.kind === "aktion" && (
            <div className="tiv-config__field">
              <label>
                <input
                  type="checkbox"
                  checked={chapter.along ?? false}
                  onChange={(e) => {
                    onChange({ along: e.target.checked });
                  }}
                />
                Patient geht mit
              </label>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
