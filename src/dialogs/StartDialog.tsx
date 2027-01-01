import { useState, type SyntheticEvent } from "react";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";

export interface Choice {
  /** Leer steht für „Ohne Ziel“. */
  id: string;
  name: string;
  note?: string;
}

interface Props {
  /** Ziele (#631) und Terminals (Regelwerk 6.0) zur Auswahl, beide leer = Dialog zu. */
  targets: Choice[];
  terminals: Choice[];
  onStart: (choice: { target: string; terminal: string }) => void;
  onClose: () => void;
}

/** Fragt vor dem Start nach Ziel und Kartenterminal, soweit es etwas zu wählen gibt. */
export function StartDialog({ targets, terminals, onStart, onClose }: Props) {
  const [aim, slot] = [targets.length > 0, terminals.length > 0];
  return (
    <Dialog
      open={aim || slot}
      title={
        aim
          ? slot
            ? "Vor dem Start"
            : "Ziel wählen"
          : "Welches Kartenterminal?"
      }
      onClose={onClose}
    >
      {(aim || slot) && (
        <Form targets={targets} terminals={terminals} onStart={onStart} />
      )}
    </Dialog>
  );
}

function Form({ targets, terminals, onStart }: Omit<Props, "onClose">) {
  const [target, setTarget] = useState(targets[0]?.id ?? "");
  const [terminal, setTerminal] = useState(terminals[0]?.id ?? "");
  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    onStart({ target, terminal });
  };
  return (
    <form className="tiv-choice" onSubmit={submit}>
      <Group
        legend="An wen soll es gehen?"
        name="target"
        options={targets}
        value={target}
        onChange={setTarget}
      />
      <Group
        legend="Über welches Kartenterminal?"
        name="terminal"
        options={terminals}
        value={terminal}
        onChange={setTerminal}
      />
      <Button type="submit" variant="primary">
        Starten
      </Button>
    </form>
  );
}

function Group({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: Choice[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <fieldset>
      <legend>{legend}</legend>
      {options.map((o) => (
        <label key={o.id}>
          <input
            type="radio"
            name={name}
            checked={value === o.id}
            onChange={() => {
              onChange(o.id);
            }}
          />
          <span>
            <strong>{o.name}</strong>
            {o.note && <small>{o.note}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
