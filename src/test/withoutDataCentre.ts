import type { Topology } from "../schema";

/** Preset ohne das Gebäude „Rechenzentrum TI“ (#665): die Dienste stehen dann im Freien. */
export const withoutDataCentre = (t: Topology): Topology => ({
  ...t,
  zones: t.zones.filter((z) => !z.id.startsWith("z-ti-")),
});
