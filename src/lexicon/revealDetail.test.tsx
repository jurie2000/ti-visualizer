import { describe, expect, it, vi } from "vitest";
import { revealDetail } from "./revealDetail";

const setup = (detailLeft: number) => {
  document.body.innerHTML = `
    <div>
      <section class="tiv-lex__list"><button>Kachel</button></section>
      <article class="tiv-lex__detail"></article>
    </div>`;
  const find = (selector: string) => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(selector);
    return el;
  };
  const list = find(".tiv-lex__list");
  const detail = find(".tiv-lex__detail");
  list.getBoundingClientRect = () => new DOMRect(0, 0, 400, 100);
  detail.getBoundingClientRect = () => new DOMRect(detailLeft, 0, 400, 100);
  const scroll = vi.fn();
  detail.scrollIntoView = scroll;
  return { scroll, item: find("button") };
};

describe("[M-21] Sprung zur Erklärung", () => {
  it("rollt hin, wenn die Erklärung unter der Liste steht", () => {
    const { scroll, item } = setup(0);
    revealDetail(item);
    expect(scroll).toHaveBeenCalledWith({ block: "start" });
  });

  it("bleibt stehen, wenn die Erklärung daneben steht", () => {
    const { scroll, item } = setup(420);
    revealDetail(item);
    expect(scroll).not.toHaveBeenCalled();
  });

  it("tut nichts ohne Liste oder Erklärung", () => {
    const item = document.createElement("button");
    expect(() => {
      revealDetail(item);
    }).not.toThrow();
  });
});
