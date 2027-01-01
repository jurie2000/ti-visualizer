import {
  FileText,
  FolderOpen,
  HeartPulse,
  IdCard,
  Lock,
  Mail,
  MessageCircle,
  Pill,
  Play,
  Smartphone,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { lexiconHref } from "../ui/lexiconHash";
import { Button } from "../ui/Button";
import type { ActionState } from "../engine/flow/actions";

/** Symbole der Themen aus `actions.json`. */
export const TOPIC_ICON: Record<string, LucideIcon> = {
  "Verordnung & Bescheinigung": FileText,
  "E-Rezept": Smartphone,
  "E-Rezept einlösen": Pill,
  KIM: Mail,
  ePA: FolderOpen,
  Versichertenstammdaten: IdCard,
  Notfalldaten: HeartPulse,
  "Medikationsplan (eMP)": Pill,
  "Mobil & CardLink": Smartphone,
  "TI-Messenger": MessageCircle,
};

export const byTopic = (list: readonly ActionState[]) =>
  [...new Set(list.map((a) => a.category))].map(
    (topic) => [topic, list.filter((a) => a.category === topic)] as const,
  );

/** Aktionen unter der Überschrift ihres Themas. */
export function ActionTopics({
  heading: Heading,
  actions,
  children,
}: {
  heading: "h3" | "h4";
  actions: readonly ActionState[];
  children: (action: ActionState) => ReactNode;
}) {
  return byTopic(actions).map(([topic, list]) => {
    const Icon = TOPIC_ICON[topic] ?? Play;
    return (
      <section key={topic}>
        <Heading>
          <Icon size={14} aria-hidden="true" />
          {topic}
        </Heading>
        <ul className="tiv-group">
          {list.map((a) => (
            <li key={a.id}>{children(a)}</li>
          ))}
        </ul>
      </section>
    );
  });
}

/** Hinweis unter einer startbaren Aktion, die in einen Ausfall läuft (#652). */
export const Outage = ({ at }: { at: string | undefined }) =>
  at ? <small>{`Läuft bis zum Ausfall: ${at}`}</small> : null;

/** Gesperrte Aktionen mit Grund, eingeklappt. */
export function BlockedActions({
  actions,
}: {
  actions: readonly ActionState[];
}) {
  if (actions.length === 0) return null;
  return (
    <details>
      <summary>
        <Lock size={14} aria-hidden="true" />
        {`${String(actions.length)} gesperrt`}
      </summary>
      <ul>
        {actions.map((a) => (
          <li key={a.id}>
            {a.name}
            <small>{a.disabledReason || "Nicht ausführbar."}</small>
            <Button
              aria-label={`Was brauche ich für „${a.name}“?`}
              onClick={() => {
                location.hash = lexiconHref("aktion", a.id);
              }}
            >
              Was brauche ich dafür?
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
