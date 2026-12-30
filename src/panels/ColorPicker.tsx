import { Check, Pipette } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { isOwn, TONE_TOKEN, zoneColor } from "../canvas/deviceStyle";
import { TONE_NAME } from "../canvas/toFlow";
import { OwnColor, Tone, type Zone } from "../schema";

const CHANNELS = ["Rot", "Grün", "Blau"] as const;

const withChannel = (hex: string, i: number, value: number) => {
  const at = 1 + i * 2;
  const part = Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0");
  return hex.slice(0, at) + part + hex.slice(at + 2);
};

/** Mischer für eine eigene Farbe: übernimmt erst beim Loslassen, damit ein Zug ein Rückgängig-Schritt bleibt. */
function Mixer({
  id,
  stored,
  onChange,
}: {
  id: string;
  stored: string;
  onChange: (color: OwnColor) => void;
}) {
  const [draft, setDraft] = useState(stored);
  const [seen, setSeen] = useState(stored);
  if (seen !== stored) {
    setSeen(stored);
    setDraft(stored);
  }
  const parsed = OwnColor.safeParse(draft);
  const color = parsed.success ? parsed.data : stored;
  const commit = () => {
    if (!parsed.success) setDraft(stored);
    else if (parsed.data !== stored) onChange(parsed.data);
  };
  return (
    <div className="tiv-mixer">
      <div>
        <span
          className="tiv-mixer__preview"
          style={{ background: color }}
          aria-hidden="true"
        />
        <label htmlFor={`${id}-hex`}>Hex-Wert</label>
        <input
          id={`${id}-hex`}
          type="text"
          maxLength={7}
          spellCheck={false}
          value={draft}
          aria-invalid={!parsed.success}
          onChange={(e) => {
            const text = e.target.value.toLowerCase();
            setDraft(text.startsWith("#") ? text : `#${text}`);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
      </div>
      {CHANNELS.map((name, i) => {
        const value = parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
        const set = (v: number) => {
          setDraft(withChannel(color, i, v || 0));
        };
        return (
          <div key={name}>
            <label htmlFor={`${id}-${name}`}>{name}</label>
            <input
              id={`${id}-${name}`}
              type="range"
              min={0}
              max={255}
              value={value}
              style={
                {
                  "--from": withChannel(color, i, 0),
                  "--to": withChannel(color, i, 255),
                } as CSSProperties
              }
              onChange={(e) => {
                set(e.target.valueAsNumber);
              }}
              onPointerUp={commit}
              onKeyUp={commit}
              onBlur={commit}
            />
            <input
              type="number"
              min={0}
              max={255}
              aria-label={`${name} als Zahl`}
              value={value}
              onChange={(e) => {
                set(e.target.valueAsNumber);
              }}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

/** Farbe einer Zone (#556): Standardfarben und ein Mischer für die eigene. */
export function ColorPicker({
  id,
  tone,
  onChange,
}: {
  id: string;
  tone: Zone["tone"];
  onChange: (tone: Zone["tone"]) => void;
}) {
  const [open, setOpen] = useState(false);
  const own = isOwn(tone);
  // Der Mischer beginnt bei der gewählten Standardfarbe
  const hex = own
    ? tone.toLowerCase()
    : getComputedStyle(document.documentElement)
        .getPropertyValue(TONE_TOKEN[tone])
        .trim();
  return (
    <section>
      <h4 id={`${id}-title`}>Farbe</h4>
      <div className="tiv-group">
        <div
          className="tiv-swatches"
          role="radiogroup"
          aria-labelledby={`${id}-title`}
        >
          {Tone.options.map((t) => (
            <label
              key={t}
              title={TONE_NAME[t]}
              style={{ background: zoneColor(t) }}
            >
              <input
                type="radio"
                name={id}
                aria-label={TONE_NAME[t]}
                checked={tone === t}
                onChange={() => {
                  onChange(t);
                }}
              />
              {tone === t && <Check size={17} strokeWidth={3} aria-hidden />}
            </label>
          ))}
          <button
            type="button"
            title="Eigene Farbe mischen"
            aria-label={
              own ? "Eigene Farbe mischen, gewählt" : "Eigene Farbe mischen"
            }
            aria-expanded={open}
            className={own ? "is-own" : undefined}
            onClick={() => {
              setOpen(!open);
            }}
          >
            <Pipette size={16} aria-hidden="true" />
          </button>
        </div>
        {open && (
          <Mixer
            id={`${id}-mix`}
            stored={/^#[0-9a-f]{6}$/.test(hex) ? hex : "#82796a"}
            onChange={onChange}
          />
        )}
      </div>
    </section>
  );
}
