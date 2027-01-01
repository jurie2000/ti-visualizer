import type { Catalog, Expr, Selector, SourceRef } from "./catalog";

// Rollen in Abläufen (Regelwerk 7): Auslöser, Zugang, Terminal, E = außerhalb der Topologie (Empfängerseite, Smartphone der versicherten Person). Sonst steht dort eine Gerätetyp-ID.
const FLOW_ROLES = ["P", "K", "T", "E", "Z"];

function exprTypes(e: Expr, out: string[]) {
  if ("all" in e)
    e.all.forEach((x) => {
      exprTypes(x, out);
    });
  else if ("any" in e)
    e.any.forEach((x) => {
      exprTypes(x, out);
    });
  else if ("not" in e) exprTypes(e.not, out);
  else if ("service" in e) out.push(e.service);
  else if ("present" in e) out.push(e.present);
}

type Row = {
  id?: string;
  term?: string;
  field?: string;
  source: string[];
  refs?: SourceRef[] | undefined;
};

/** Prüft Verweise zwischen den Dateien. Liefert eine Meldung je kaputtem Verweis. */
export function checkReferences(c: Catalog): string[] {
  const errors: string[] = [];
  const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id));
  const types = ids(c.deviceTypes);
  const caps = new Set(c.deviceTypes.flatMap((t) => t.capabilities));
  const kinds = ids(c.portKinds.kinds);
  const srcs = ids(c.sources);
  const protos = ids(c.protocols.protocols);
  const cats = ids(c.categories);
  const actionIds = ids(c.actions);
  const flowIds = ids(c.flows);
  const personaIds = ids(c.tutorial.personas);

  const ref = (where: string, id: string, known: Set<string>, what: string) => {
    if (!known.has(id)) errors.push(`${where}: ${what} „${id}“ fehlt`);
  };
  const sel = (where: string, s: Selector) => {
    if ("types" in s)
      s.types.forEach((t) => {
        ref(where, t, types, "Gerätetyp");
      });
    else ref(where, s.capability, caps, "Fähigkeit");
  };
  const expr = (where: string, e: Expr) => {
    const used: string[] = [];
    exprTypes(e, used);
    used.forEach((t) => {
      ref(where, t, types, "Gerätetyp");
    });
  };
  const withSource = (what: string, xs: Row[]) => {
    xs.forEach((x) => {
      const w = `${what} ${x.id ?? x.term ?? x.field ?? ""}`;
      x.source.forEach((s) => {
        ref(w, s, srcs, "Quelle");
      });
      // Die Fundstelle präzisiert eine genannte Quelle, sie führt keine neue ein.
      x.refs?.forEach((r) => {
        ref(w, r.source, new Set(x.source), "Quelle zur Fundstelle");
      });
    });
  };

  const lists: [string, { id: string }[]][] = [
    ["Kategorien", c.categories],
    ["Gerätetypen", c.deviceTypes],
    ["Anschlussarten", c.portKinds.kinds],
    ["Regeln 4.2", c.connectionRules],
    ["Regeln 4.3", c.reasonRules],
    ["Regeln 4.1", c.baseChecks],
    ["Regeln 4.4", c.exclusionRules],
    ["Protokolle", c.protocols.protocols],
    ["Verbindungsarten", c.protocols.connectionKinds],
    ["Aktionen", c.actions],
    ["Abläufe", c.flows],
    ["Einrichtungsarten", c.institutions.types],
    ["Zulassungen", c.institutions.limits],
    ["Prüfregeln", c.checks],
    ["Presets", c.presets],
    ["Tutorial-Personas", c.tutorial.personas],
    ["Tutorial-Schritte", c.tutorial.steps],
    ["Lexikon", c.lexicon],
    ["Quellen", c.sources],
  ];
  for (const [what, xs] of lists)
    if (ids(xs).size !== xs.length) errors.push(`${what}: doppelte ID`);

  for (const t of c.deviceTypes) {
    const w = `Gerätetyp ${t.id}`;
    ref(w, t.category, cats, "Kategorie");
    if (new Set(t.ports.map((p) => p.id)).size !== t.ports.length)
      errors.push(`${w}: doppelte Anschluss-ID`);
    t.ports.forEach((p) => {
      ref(w, p.kind, kinds, "Anschlussart");
    });
  }
  for (const e of c.lexicon) {
    ref(`Lexikon ${e.id}`, e.id, types, "Gerätetyp");
    e.related.forEach((r) => {
      ref(`Lexikon ${e.id}`, r, types, "Gerätetyp");
    });
  }
  for (const x of c.examples) {
    const w = `Beispielaufbau ${x.actions.join(", ")}`;
    x.actions.forEach((a) => {
      ref(w, a, actionIds, "Aktion");
    });
    [...x.connections.flat(), ...Object.keys(x.cards)].forEach((t) => {
      ref(w, t, types, "Gerätetyp");
    });
  }
  for (const p of c.portKinds.compatible) {
    const w = `Verträglichkeit ${p.a}/${p.b}`;
    ref(w, p.a, kinds, "Anschlussart");
    ref(w, p.b, kinds, "Anschlussart");
  }
  for (const r of [
    ...c.connectionRules,
    ...c.reasonRules,
    ...c.protocols.protocols,
  ]) {
    sel(`Regel ${r.id}`, r.a);
    sel(`Regel ${r.id}`, r.b);
  }
  for (const r of c.connectionRules)
    [...(r.kinds?.a ?? []), ...(r.kinds?.b ?? [])].forEach((k) => {
      ref(`Regel ${r.id}`, k, kinds, "Anschlussart");
    });
  for (const r of c.reasonRules)
    r.except?.forEach((e) => {
      sel(`Regel ${r.id}`, e.a);
      sel(`Regel ${r.id}`, e.b);
    });
  for (const r of c.exclusionRules)
    r.exclusive.forEach((s) => {
      sel(`Regel ${r.id}`, s);
    });
  for (const a of c.actions) {
    sel(`Aktion ${a.id}`, a.offeredBy);
    expr(`Aktion ${a.id}`, a.requires);
    ref(`Aktion ${a.id}`, a.flow, flowIds, "Ablauf");
    if (a.target?.flow) ref(`Aktion ${a.id}`, a.target.flow, flowIds, "Ablauf");
    a.target?.types.forEach((t) => {
      ref(`Aktion ${a.id}`, t, types, "Gerätetyp");
    });
  }
  for (const l of c.institutions.limits)
    l.actions.forEach((a) => {
      ref(`Zulassung ${l.id}`, a, actionIds, "Aktion");
    });
  const ends = new Set([...types, ...FLOW_ROLES]);
  for (const f of c.flows)
    for (const s of f.steps) {
      const w = `Ablauf ${f.id}`;
      ref(w, s.from, ends, "Gerätetyp");
      ref(w, s.to, ends, "Gerätetyp");
      if (s.protocol) ref(w, s.protocol, protos, "Protokoll");
    }
  for (const st of c.tutorial.steps) {
    const w = `Tutorial-Schritt ${st.id}`;
    ref(w, st.persona, personaIds, "Persona");
    st.devices.forEach((t) => {
      ref(w, t, types, "Gerätetyp");
    });
    if (st.action) ref(w, st.action, actionIds, "Aktion");
  }
  for (const p of c.presets) {
    const w = `Preset ${p.id}`;
    const typeOf = new Map(p.topology.nodes.map((n) => [n.id, n.type]));
    for (const n of p.topology.nodes) ref(w, n.type, types, "Gerätetyp");
    const taken = new Set<string>();
    for (const e of p.topology.edges)
      for (const end of e.ends) {
        const port = c.deviceTypes
          .find((t) => t.id === typeOf.get(end.node))
          ?.ports.find((q) => q.id === end.port);
        if (!port)
          errors.push(
            `${w}: Kante ${e.id} endet an unbekanntem Anschluss ${end.node}.${end.port}`,
          );
        else if (!port.multi) {
          const slot = `${end.node}.${end.port}`;
          if (taken.has(slot))
            errors.push(
              `${w}: Anschluss ${slot} trägt mehr als eine Kante, ist aber nicht mehrfach`,
            );
          taken.add(slot);
        }
      }
  }

  const checkIds = ids(c.checks);
  if (new Set(c.guides.map((g) => g.preset)).size !== c.guides.length)
    errors.push("Begleitkarten: doppeltes Preset");
  for (const g of c.guides) {
    const w = `Begleitkarte ${g.preset}`;
    ref(w, g.preset, ids(c.presets), "Preset");
    const nodes = ids(
      c.presets.find((p) => p.id === g.preset)?.topology.nodes ?? [],
    );
    g.devices.forEach((d) => {
      ref(w, d, nodes, "Gerät");
    });
    for (const { done } of [...g.tasks, ...g.faults]) {
      const types = ids(c.deviceTypes);
      if ("played" in done) {
        ref(w, done.played, actionIds, "Aktion");
        if (done.via) ref(w, done.via, types, "Gerätetyp");
      } else if ("removed" in done) ref(w, done.removed, nodes, "Gerät");
      else if ("linked" in done)
        done.linked.forEach((t) => {
          ref(w, t, types, "Gerätetyp");
        });
      else if ("paired" in done) {
        done.paired.forEach((n) => {
          ref(w, n, nodes, "Gerät");
        });
        ref(w, done.with, types, "Gerätetyp");
      } else if ("locked" in done) {
        ref(w, done.locked, actionIds, "Aktion");
        ref(w, done.node, nodes, "Gerät");
      } else
        ref(
          w,
          "reported" in done ? done.reported : done.fixed,
          checkIds,
          "Prüfregel",
        );
    }
  }

  withSource("Gerätetyp", c.deviceTypes);
  withSource(
    "Anschluss",
    c.deviceTypes.flatMap((t) =>
      t.ports.map((p) => ({ ...p, id: `${t.id}.${p.id}` })),
    ),
  );
  withSource("Anschlussart", c.portKinds.kinds);
  withSource("Verträglichkeit", c.portKinds.compatible);
  withSource("Regel", [
    ...c.connectionRules,
    ...c.reasonRules,
    ...c.baseChecks,
    ...c.exclusionRules,
    ...c.protocols.protocols,
  ]);
  withSource("Aktion", c.actions);
  withSource("Ablauf", c.flows);
  withSource(
    "Schritt",
    c.flows.flatMap((f) =>
      f.steps.map((s) => ({
        id: `${f.id}: ${s.label}`,
        source: f.source,
        refs: s.refs,
      })),
    ),
  );
  withSource("Zulassung", c.institutions.limits);
  withSource("Konfiguration", c.configDefaults);
  withSource("Prüfregel", c.checks);
  withSource("Preset", c.presets);
  withSource(
    "Begleitkarte",
    c.guides.map((g) => ({ ...g, id: g.preset })),
  );
  withSource("Tutorial-Schritt", c.tutorial.steps);
  withSource("Glossar", c.glossary);
  withSource("Lexikon", c.lexicon);

  return errors;
}
