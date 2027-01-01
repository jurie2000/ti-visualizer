import {
  Building2,
  CreditCard,
  Globe,
  Play,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

export interface Choice {
  /** Leer steht für „Ohne Ziel“. */
  id: string;
  name: string;
  note?: string;
}

interface Props {
  /** Ziele (#631) und Terminals (Regelwerk 6.0), soweit es etwas zu wählen gibt. */
  targets: Choice[];
  terminals: Choice[];
  onStart: (choice: {
    target?: string | undefined;
    terminal?: string | undefined;
  }) => void;
}

const reveal = (el: HTMLElement | null) => {
  el?.scrollIntoView({ block: "nearest" });
};

/** Klappt unter einer Aktion auf: Der Klick auf Ziel oder Terminal startet sie. */
export function StartChoice({ targets, terminals, onStart }: Props) {
  const [terminal, setTerminal] = useState(terminals[0]?.id);
  const aim = targets.length > 0;
  return (
    <div className="tiv-choice" ref={reveal}>
      {aim && terminals.length > 0 && (
        <fieldset>
          <legend>Über welches Kartenterminal?</legend>
          {terminals.map((t) => (
            <label key={t.id}>
              <input
                type="radio"
                name="terminal"
                checked={terminal === t.id}
                onChange={() => {
                  setTerminal(t.id);
                }}
              />
              {t.name}
            </label>
          ))}
        </fieldset>
      )}
      <Starts
        legend={aim ? "An wen?" : "Über welches Kartenterminal?"}
        options={aim ? targets : terminals}
        icon={aim ? Building2 : CreditCard}
        onPick={(id) => {
          onStart(aim ? { target: id, terminal } : { terminal: id });
        }}
      />
    </div>
  );
}

function Starts({
  legend,
  options,
  icon,
  onPick,
}: {
  legend: string;
  options: Choice[];
  icon: LucideIcon;
  onPick: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend>{legend}</legend>
      {options.map(({ id, name, note }) => {
        const Icon = id ? icon : Globe;
        return (
          <button
            key={id}
            type="button"
            onClick={() => {
              onPick(id);
            }}
          >
            <Icon size={18} aria-hidden="true" />
            <span>
              <strong>{name}</strong>
              {note && <small>{note}</small>}
            </span>
            <Play size={12} aria-hidden="true" />
          </button>
        );
      })}
    </fieldset>
  );
}
