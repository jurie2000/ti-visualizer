/** Steht die Erklärung unter der Liste (schmale Breite), dorthin rollen (#601). */
export function revealDetail(item: HTMLElement): void {
  const list = item.closest<HTMLElement>(".tiv-lex__list");
  const detail = list?.parentElement?.querySelector(".tiv-lex__detail");
  if (!list || !detail) return;
  const below =
    detail.getBoundingClientRect().left < list.getBoundingClientRect().right;
  if (below) detail.scrollIntoView({ block: "start" });
}
