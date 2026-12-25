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
    <BuildingBar
      building={z}
      clash={false}
      closed={false}
      onToggle={vi.fn()}
      onPreview={onPreview}
      onPlace={onPlace}
    />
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

it("[R-10] dreht nach beiden Seiten, die Datei behält 0 bis 359 Grad (#444)", () => {
  const onPreview = vi.fn();
  render(
    <BuildingBar
      building={{ ...building, place: { ...AT_PLAN, turn: 330 } }}
      clash={false}
      closed={false}
      onToggle={vi.fn()}
      onPreview={onPreview}
      onPlace={vi.fn()}
    />,
  );
  const slider = screen.getByRole("slider", { name: /Drehen/ });
  expect(slider).toHaveValue("-30");
  for (const [value, turn] of [
    ["-180", 180],
    ["-5", 355],
    ["0", 0],
  ] as const) {
    fireEvent.change(slider, { target: { value } });
    expect(onPreview).toHaveBeenLastCalledWith({ ...AT_PLAN, turn });
    expect(slider).toHaveValue(value);
  }
});
