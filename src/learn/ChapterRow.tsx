import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { shortName } from "../engine/network/names";
import { chapterPlace, chapterTitle } from "../engine/flow/scenario";
import { targetsOf } from "../engine/flow/tokens";
import { houseName } from "../engine/plan/houses";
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
  const { target } = chapter;
  const node = topology.nodes.find((n) => n.id === chapter.node);
  const action = catalog.actions.find((a) => a.id === chapter.action);
  const targets = new Set(
    open && node && action ? targetsOf(action, node, topology, catalog) : [],
  );
  // Ein gelöschtes Ziel bleibt wählbar, sonst zeigte das Feld „Ohne Ziel“
  if (open && target) targets.add(target);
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
          {targets.size > 0 && (
            <div className="tiv-config__field">
              <label htmlFor="chapter-target">Ziel</label>
              <select
                id="chapter-target"
                value={target ?? ""}
                onChange={(e) => {
                  onChange({ target: e.target.value || undefined });
                }}
              >
                <option value="">Ohne Ziel</option>
                {[...targets].map((id) => (
                  <option key={id} value={id}>
                    {topology.nodes.some((n) => n.id === id)
                      ? [
                          houseName(id, topology, NODE_SIZE),
                          shortName(topology, catalog, id),
                        ]
                          .filter(Boolean)
                          .join(", ")
                      : "Ziel fehlt"}
                  </option>
                ))}
              </select>
            </div>
          )}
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
