import {
  ReactFlow,
  ReactFlowProvider,
  type ReactFlowInstance,
} from "@xyflow/react";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useUi } from "../store";
import { Overview } from "./Overview";

let flow: Pick<ReactFlowInstance, "setViewport">;
const move = (x: number) => void flow.setViewport({ x, y: 0, zoom: 1 });
const karte = () =>
  screen.getByLabelText(/map/i).closest(".react-flow__minimap");

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("[M-3] die Minimap erscheint beim Verschieben von Hand, nicht wenn die App bewegt", () => {
  render(
    <ReactFlowProvider>
      <ReactFlow
        nodes={[]}
        edges={[]}
        onInit={(f) => {
          flow = f;
        }}
      >
        <Overview />
      </ReactFlow>
    </ReactFlowProvider>,
  );
  act(() => {
    vi.advanceTimersByTime(50);
  });
  act(() => {
    useUi.getState().setSteered(false);
    move(10);
  });
  expect(karte()).not.toHaveClass("is-moving");
  act(() => {
    useUi.getState().setSteered(true);
    move(20);
  });
  expect(karte()).toHaveClass("is-moving");
  act(() => {
    vi.advanceTimersByTime(1500);
  });
  expect(karte()).not.toHaveClass("is-moving");
});
