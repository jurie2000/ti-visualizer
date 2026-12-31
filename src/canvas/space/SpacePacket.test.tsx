import { act, render } from "@testing-library/react";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BoundStep } from "../../engine/flow/bindFlow";
import { IDLE } from "../../engine/flow/player";
import { useSim } from "../../store";
import type { CableRoute } from "./cables";
import { pointAlong, SpacePacket } from "./SpacePacket";

const v = (x: number, y = 0) => new THREE.Vector3(x, y, 0);
const route = (
  id: string,
  a: string,
  b: string,
  points: THREE.Vector3[],
): CableRoute => ({
  edge: {
    id,
    ends: [
      { node: a, port: "lan" },
      { node: b, port: "lan" },
    ],
    fault: false,
  },
  kind: "phys",
  points,
});
// Der zweite Weg ist gegen die Laufrichtung angelegt
const routes = [
  route("e1", "a", "b", [v(0), v(10)]),
  route("e2", "c", "b", [v(10, 30), v(10)]),
];
const step: BoundStep = {
  label: "",
  text: "",
  nodes: ["a", "b", "c"],
  edges: ["e1", "e2"],
};

describe("[R-9] Paket in der 3D-Ansicht", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    useSim.setState({ sim: IDLE, steps: [] });
  });

  it("folgt den Ecken des Wegs", () => {
    const path = [v(0), v(10), v(10, 30)];
    expect(pointAlong(path, 0.25)).toEqual(v(10));
    expect(pointAlong(path, 0.5)).toEqual(v(10, 10));
    expect(pointAlong(path, 1)).toEqual(v(10, 30));
  });

  it("läuft beim Abspielen Teilstrecke für Teilstrecke bis zum Ziel", () => {
    useSim.setState({
      steps: [step],
      sim: { status: "running", step: 0, tempo: 0.5 },
    });
    let hop = 0;
    const spots: (THREE.Vector3 | undefined)[] = [];
    const ui = () => (
      <SpacePacket
        routes={routes}
        hop={hop}
        onHop={onHop}
        onMove={(_, at) => at && spots.push(at)}
      />
    );
    const onHop = (h: number) => {
      hop = h;
    };
    const { rerender } = render(ui());
    act(() => {
      vi.advanceTimersByTime(1600);
    });
    expect(hop).toBe(1);
    expect(spots.at(-1)).toEqual(v(10));
    rerender(ui());
    act(() => {
      vi.advanceTimersByTime(1600);
    });
    expect(spots.at(-1)?.toArray().map(Math.round)).toEqual([10, 30, 0]);
  });

  it("steht pausiert am Ziel des Schritts", () => {
    useSim.setState({
      steps: [step],
      sim: { status: "paused", step: 0, tempo: 0.5 },
    });
    const onHop = vi.fn();
    render(
      <SpacePacket routes={routes} hop={1} onHop={onHop} onMove={vi.fn()} />,
    );
    expect(onHop).toHaveBeenCalledWith(1);
  });
});
