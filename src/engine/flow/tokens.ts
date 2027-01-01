import { LIMITS, type Catalog, type Node, type Topology } from "../../schema";
import { cardState } from "../network/cards";
import { terminalFor } from "../network/paths";
import { ownIds } from "../network/software";

type Cat = Pick<Catalog, "deviceTypes" | "actions">;
type Issues = NonNullable<Catalog["actions"][number]["issues"]>;

const exists = (topology: Topology, id: string) =>
  topology.nodes.some((n) => n.id === id);

/**
 * Nächste KIM-Nachricht für den Auslöser: zuerst an ihn gerichtete (#639), dann fremde
 * ohne Ziel. Absender, die es im Plan nicht mehr gibt, zählen nicht.
 */
export function mailFor(topology: Topology, trigger: Node, catalog: Cat) {
  const { mails, kim } = topology.tokens ?? {};
  if (!mails?.length && !kim?.length) return undefined;
  const own = ownIds(topology, trigger, catalog);
  const mail = mails?.find(
    (m) => !m.fetched && own.includes(m.to) && exists(topology, m.from),
  );
  if (mail) return { from: mail.from, mail };
  const from = kim?.find((s) => !own.includes(s) && exists(topology, s));
  return from === undefined ? undefined : { from };
}

/** Zugewiesenes Rezept, das der Auslöser abgeholt und noch nicht eingelöst hat (#635). */
export function rezeptFor(topology: Topology, trigger: Node, catalog: Cat) {
  const mails = topology.tokens?.mails?.filter((m) => m.rezept && m.fetched);
  if (!mails?.length) return undefined;
  const own = ownIds(topology, trigger, catalog);
  return mails.find((m) => own.includes(m.to));
}

/** Geräte im Plan, an die der Auslöser die Aktion richten kann (#631). */
export function targetsOf(
  { target }: Catalog["actions"][number],
  trigger: Node,
  topology: Topology,
  catalog: Cat,
): string[] {
  if (!target) return [];
  const own = ownIds(topology, trigger, catalog);
  return topology.nodes
    .filter((n) => target.types.includes(n.type) && !own.includes(n.id))
    .map((n) => n.id);
}

/** Gegenüber der Aktion für den Titel des Players: Ziel, Absender oder wer das Dokument in die ePA geladen hat. */
export function partnerOf(
  issues: Issues | undefined,
  trigger: Node,
  topology: Topology,
  catalog: Cat,
  target?: string,
): { word: "an" | "von"; id: string } | undefined {
  if (target) return { word: "an", id: target };
  const from = () => {
    switch (issues) {
      case "kimAbholen":
        return mailFor(topology, trigger, catalog)?.from;
      case "rezeptEinloesen":
        return rezeptFor(topology, trigger, catalog)?.from;
      case "epaEinsehen":
        return topology.tokens?.epa?.findLast((s) => exists(topology, s));
      default:
        return undefined;
    }
  };
  const id = from();
  return id !== undefined && exists(topology, id)
    ? { word: "von", id }
    : undefined;
}

/** Stand nach einer Aktion mit KIM-Nachricht, Zuweisung oder ePA-Dokument. */
function exchange(
  issues: Exclude<Issues, "zeta" | "popp">,
  trigger: Node,
  topology: Topology,
  catalog: Cat,
  to: string | undefined,
): Topology["tokens"] | undefined {
  const old = topology.tokens;
  const { kim = [], mails = [], epa = [] } = old ?? {};
  const sender = () => ownIds(topology, trigger, catalog)[1] ?? trigger.id;
  switch (issues) {
    case "kimAblegen":
    case "rezeptZuweisen": {
      const from = sender();
      const rezept = issues === "rezeptZuweisen";
      // Eine Zuweisung ohne Ziel geht an eine Apotheke außerhalb des Plans
      if (!to)
        return rezept ? old : { ...old, kim: [...new Set([...kim, from])] };
      const same = (m: (typeof mails)[number]) =>
        m.from === from && m.to === to && !!m.rezept === rezept && !m.fetched;
      return {
        ...old,
        mails: [
          ...mails.filter((m) => !same(m)),
          { from, to, ...(rezept && { rezept }) },
        ].slice(-LIMITS.nodes),
      };
    }
    case "kimAbholen": {
      const next = mailFor(topology, trigger, catalog);
      if (!next?.mail)
        return { ...old, kim: kim.filter((s) => s !== next?.from) };
      const { mail } = next;
      return {
        ...old,
        mails: mails.flatMap((m) =>
          m !== mail ? [m] : m.rezept ? [{ ...m, fetched: true }] : [],
        ),
      };
    }
    case "rezeptEinloesen": {
      const done = rezeptFor(topology, trigger, catalog);
      return { ...old, mails: mails.filter((m) => m !== done) };
    }
    case "epaAblegen": {
      const from = sender();
      return { ...old, epa: [...epa.filter((s) => s !== from), from] };
    }
    case "epaEinsehen":
      return old;
  }
}

/**
 * Topologie nach einem Ablauf, der einen Token ausstellt oder etwas ablegt (Regelwerk 6.2):
 * ZETA am `simDate`, PoPP für die eGK des Auslösers oder Terminals (ohne `id` bekommt sie eine).
 * Absender ist die erste Software des Auslösers (#256).
 */
export function issueToken(
  issues: Issues,
  trigger: Node,
  topology: Topology,
  catalog: Cat,
  terminal?: string,
  target?: string,
): Topology {
  if (issues !== "zeta" && issues !== "popp") {
    const tokens = exchange(issues, trigger, topology, catalog, target);
    return tokens ? { ...topology, tokens } : topology;
  }
  if (issues === "zeta")
    return {
      ...topology,
      tokens: { ...topology.tokens, zeta: topology.simDate },
    };
  const choice = terminalFor(topology, trigger.id, catalog);
  const holders = [
    trigger.id,
    terminal ?? (choice.status === "one" ? choice.terminal : undefined),
  ];
  const holder = topology.nodes.find(
    (n) => holders.includes(n.id) && cardState(topology, n.id, "egk").plugged,
  );
  const egk = holder?.cards?.find((c) => c.kind === "egk");
  if (!holder || !egk) return topology;
  let id = egk.id;
  if (id === undefined) {
    const used = new Set(
      topology.nodes.flatMap((n) => n.cards ?? []).map((c) => c.id),
    );
    let n = 1;
    while (used.has(`egk-${String(n)}`)) n++;
    id = `egk-${String(n)}`;
  }
  return {
    ...topology,
    nodes: topology.nodes.map((x) =>
      x === holder
        ? { ...x, cards: x.cards?.map((c) => (c === egk ? { ...c, id } : c)) }
        : x,
    ),
    tokens: {
      ...topology.tokens,
      popp: [...new Set([...(topology.tokens?.popp ?? []), id])],
    },
  };
}
