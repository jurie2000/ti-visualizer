import type { Catalog, Selector } from "../../schema";

export type DeviceCatalog = Pick<Catalog, "deviceTypes">;

export const deviceOf = (type: string | undefined, catalog: DeviceCatalog) =>
  catalog.deviceTypes.find((d) => d.id === type);

export const capsOf = (type: string, catalog: DeviceCatalog) =>
  deviceOf(type, catalog)?.capabilities ?? [];

export const hasCapability = (
  type: string,
  catalog: DeviceCatalog,
  capability: string,
) => capsOf(type, catalog).includes(capability);

/** Wählt der Selektor den Gerätetyp aus, direkt oder über eine Fähigkeit? */
export const matches = (s: Selector, type: string, catalog: DeviceCatalog) =>
  "types" in s
    ? s.types.includes(type)
    : hasCapability(type, catalog, s.capability);
