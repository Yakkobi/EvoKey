// Lets the user drag the cards of a list into another order by their handles, or move
// them with the up and down arrow keys.
const EDGE = 60;
const FASTEST_SCROLL = 14;

export function makeReorderable(list, { onMove, onEnd }) {
  let dragged;
  let startIndex;
  let pointerY;

  const indexOf = (item) => [...list.children].indexOf(item);
  const middle = (item) => {
    const { top, height } = item.getBoundingClientRect();
    return top + height / 2;
  };

  // The other cards move around the dragged one, because taking the dragged card out of
  // the page would end the drag.
  function follow() {
    const { previousElementSibling: above, nextElementSibling: below } = dragged;
    if (above && pointerY < middle(above)) dragged.after(above);
    else if (below && pointerY > middle(below)) dragged.before(below);
    else return;
    follow();
  }

  function scrollAtEdges() {
    if (!dragged) return;
    const past = Math.max(0, pointerY - (innerHeight - EDGE)) - Math.max(0, EDGE - pointerY);
    if (past !== 0) {
      scrollBy(0, Math.max(-1, Math.min(1, past / EDGE)) * FASTEST_SCROLL);
      follow();
    }
    requestAnimationFrame(scrollAtEdges);
  }

  function finish(isCancelled) {
    if (!dragged) return;
    const item = dragged;
    const index = indexOf(item);
    dragged = undefined;
    item.classList.remove("dragged");
    list.classList.remove("reordering");
    if (!isCancelled && index !== startIndex) onMove(item.dataset.id, index);
    else onEnd();
  }

  list.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(".dragHandle");
    if (!handle || e.button !== 0 || dragged) return;
    dragged = handle.closest("li");
    startIndex = indexOf(dragged);
    pointerY = e.clientY;
    handle.setPointerCapture(e.pointerId);
    dragged.classList.add("dragged");
    list.classList.add("reordering");
    requestAnimationFrame(scrollAtEdges);
  });
  list.addEventListener("pointermove", (e) => {
    if (!dragged) return;
    pointerY = e.clientY;
    follow();
  });
  list.addEventListener("pointerup", () => finish(false));
  list.addEventListener("pointercancel", () => finish(true));
  list.addEventListener("lostpointercapture", () => finish(false));
  document.addEventListener("keydown", (e) => {
    if (dragged && e.key === "Escape") finish(true);
  });

  list.addEventListener("keydown", (e) => {
    const handle = e.target.closest(".dragHandle");
    const offset = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!handle || !offset || dragged) return;
    e.preventDefault();
    const item = handle.closest("li");
    const index = indexOf(item) + offset;
    if (index >= 0 && index < list.children.length) onMove(item.dataset.id, index);
  });

  return { isDragging: () => Boolean(dragged) };
}
