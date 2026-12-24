import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { Zone } from "../../schema";
import { AT_PLAN, BuildingBar } from "./BuildingBar";

const building: Zone = {
  id: "h",
  kind: "gebaeude",
  label: "Haus A",
  tone: "neutral",
  area: { x: 0, y: 0, w: 100, h: 100 },
};

it("[R-10] dreht mit Vorschau und übernimmt erst beim Loslassen", () => {
  const onPreview = vi.fn();
  const onPlace = vi.fn();
  const bar = (z: Zone) => (
    <BuildingBar building={z} onPreview={onPreview} onPlace={onPlace} />
  );
  const { rerender } = render(bar(building));
  const slider = screen.getByRole("slider", { name: /Drehen/ });
  expect(screen.getByRole("button", { name: "Wie im Plan" })).toBeDisabled();
  fireEvent.change(slider, { target: { value: "45" } });
  const turned = { ...AT_PLAN, turn: 45 };
  expect(onPreview).toHaveBeenCalledWith(turned);
  expect(onPlace).not.toHaveBeenCalled();
  rerender(bar({ ...building, place: turned }));
  fireEvent.pointerUp(slider);
  expect(onPlace).toHaveBeenCalledExactlyOnceWith(turned);
  fireEvent.click(screen.getByRole("button", { name: "Wie im Plan" }));
  expect(onPlace).toHaveBeenLastCalledWith(AT_PLAN);
});
