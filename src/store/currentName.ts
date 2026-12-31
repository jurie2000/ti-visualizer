import { deviceName } from "../engine/network/names";
import { useCatalog } from "./catalogStore";
import { useTopology } from "./topologyStore";

/** Name eines Geräts im aktuellen Aufbau. */
export const currentName = (id: string) =>
  deviceName(
    useTopology.getState().topology,
    useCatalog.getState().catalog,
    id,
  );
