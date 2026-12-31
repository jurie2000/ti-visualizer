import { MiniMap, useOnViewportChange } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { useUi } from "../store";
import { categoryColor } from "../ui/deviceStyle";
import type { DeviceFlowNode } from "./toFlow";

const HIDE_MS = 1200;

/** Übersichtskarte (M-3): nur sichtbar, solange jemand verschiebt oder zoomt, nicht wenn die App selbst bewegt. */
export function Overview() {
  const [moving, setMoving] = useState(false);
  const timer = useRef(0);
  useOnViewportChange({
    onChange: () => {
      if (!useUi.getState().steered) return;
      setMoving(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setMoving(false);
      }, HIDE_MS);
    },
  });
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );
  return (
    <MiniMap
      className={moving ? "is-moving" : ""}
      pannable
      zoomable
      nodeColor={(n) =>
        n.type === "zone"
          ? "transparent"
          : categoryColor((n as DeviceFlowNode).data.device.category)
      }
    />
  );
}
