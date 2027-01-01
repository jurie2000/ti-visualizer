import type { Catalog, Expr } from "../schema";

type Action = Catalog["actions"][number];
type Need = Extract<Expr, { need: string }>["need"];

/** Gleichwertige Komponenten oder Aktionen und was dabei zu beachten ist. */
export interface Option {
  types?: string[];
  actions?: string[];
  note?: string;
}

/** Eine Zeile unter „Komponenten“, eine der Möglichkeiten genügt. */
export interface Requirement {
  options: Option[];
  /** Bedingung aus `actions.json`; fehlt bei dem Gerät, an dem die Aktion startet. */
  expr?: Expr;
}

const NEEDS: Record<Need, Option[]> = {
  zugang: [{ types: ["kon", "konrz", "gateway"] }],
  ti: [{ types: ["vpn"], note: "nur mit Konnektor, nicht mit TI-Gateway" }],
  pruefungsnachweis: [
    { types: ["vsdm"], note: "liefert mit eGK und SMC-B den Prüfungsnachweis" },
  ],
  befugnis: [
    { types: ["vsdm"], note: "mit eGK und SMC-B, für die Befugnis" },
    { types: ["popp"], note: "für die Befugnis" },
  ],
  zetaToken: [
    {
      actions: ["zeta-anmelden", "zeta-anmelden-hsmb"],
      note: "vorher am selben Simulationstag",
    },
  ],
  poppToken: [
    { actions: ["popp-token-beantragen"], note: "vorher mit dieser eGK" },
  ],
  hsmb: [{ types: ["hsmb"], note: "im TI-Gateway, der Software zugeordnet" }],
  kimNachricht: [
    { actions: ["kim-senden"], note: "vorher von einem anderen System aus" },
  ],
  zuweisung: [
    { actions: ["erezept-zuweisen"], note: "mit dieser Apotheke als Ziel" },
    { actions: ["kim-abholen"], note: "danach in der Apotheke" },
  ],
};

function optionsOf(e: Expr): Option[] {
  if ("any" in e) {
    const out: Option[] = [];
    for (const o of e.any.flatMap(optionsOf)) {
      const same = out.find((x) => x.types && o.types && x.note === o.note);
      if (same) same.types = [...(same.types ?? []), ...(o.types ?? [])];
      else out.push({ ...o });
    }
    return out;
  }
  if ("need" in e) return NEEDS[e.need];
  if ("card" in e) {
    const note = [
      e.unlocked && "freigeschaltet",
      e.pin && "mit aktiver PIN",
      e.reader && "auch im Standardkartenleser",
      e.at && "per NFC am CardLink",
    ].filter(Boolean);
    return [
      { types: [e.card], ...(note.length > 0 && { note: note.join(", ") }) },
    ];
  }
  if ("service" in e) return [{ types: [e.service] }];
  if ("present" in e) return [{ types: [e.present] }];
  return [];
}

/** Was eine Aktion braucht, abgeleitet aus ihren Voraussetzungen im Katalog (#507). */
export function requirementsOf({ offeredBy, requires }: Action): Requirement[] {
  const start = "types" in offeredBy ? offeredBy.types : [];
  const list = "all" in requires ? requires.all : [requires];
  // Das HSM-B gibt es nur im TI-Gateway, der Weg über den Konnektor entfällt
  const hsmb = list.some((e) => "need" in e && e.need === "hsmb");
  return [
    { options: [{ types: start, note: "hier startet die Aktion" }] },
    ...list
      // Das startende Gerät steht schon in der ersten Zeile (CardLink)
      .filter((e) => !("present" in e && start.includes(e.present)))
      .filter((e) => !(hsmb && "need" in e && e.need === "ti"))
      .map((expr) => ({
        options:
          hsmb && "need" in expr && expr.need === "zugang"
            ? [{ types: ["gateway"] }]
            : optionsOf(expr),
        expr,
      })),
  ];
}
