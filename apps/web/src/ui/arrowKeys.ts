import { useEffect } from "react";

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type Direction = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

/** Distance from one box to another in a direction, or null if it lies elsewhere. */
function distance(from: Box, to: Box, direction: Direction): number | null {
  const horizontal = direction === "ArrowLeft" || direction === "ArrowRight";
  const forward = direction === "ArrowRight" || direction === "ArrowDown";
  const [start, end, side, otherSide] = horizontal
    ? (["left", "right", "top", "bottom"] as const)
    : (["top", "bottom", "left", "right"] as const);
  const middle = (box: Box) => (box[start] + box[end]) / 2;
  const ahead = forward ? middle(to) - middle(from) : middle(from) - middle(to);
  const gap = forward ? to[start] - from[end] : from[start] - to[end];
  // Neighbors in the same row or column overlap a little at most.
  if (ahead <= 0 || gap < -Math.min(from[end] - from[start], to[end] - to[start]) / 2) return null;
  const sideways = Math.max(to[side] - from[otherSide], from[side] - to[otherSide], 0);
  const offset = Math.abs(to[side] + to[otherSide] - from[side] - from[otherSide]) / 2;
  return Math.max(gap, 0) + sideways * 4 + offset / 100;
}

/** Index of the closest box in a direction, or -1. */
export function nearest(from: Box, boxes: readonly Box[], direction: Direction): number {
  let best = -1;
  let shortest = Infinity;
  boxes.forEach((box, index) => {
    const length = distance(from, box, direction);
    if (length !== null && length < shortest) [best, shortest] = [index, length];
  });
  return best;
}

const CONTROLS = ["button", "input", "select", "a[href]"]
  .map((name) => `${name}:not(:disabled)`)
  .join(",");

function isDirection(key: string): key is Direction {
  return ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key);
}

/** Fields that need this arrow key themselves. Tab always leaves them. */
function needsKey(element: Element | null, direction: Direction): boolean {
  if (element instanceof HTMLSelectElement) return true;
  if (!(element instanceof HTMLInputElement) || element.type === "checkbox") return false;
  return direction === "ArrowLeft" || direction === "ArrowRight";
}

function onKeyDown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return;
  }
  if (!isDirection(event.key) || needsKey(document.activeElement, event.key)) return;
  const scope = document.querySelector("dialog[open]") ?? document.body;
  const controls = [...scope.querySelectorAll<HTMLElement>(CONTROLS)].filter(
    (control) => control.getClientRects().length > 0 && control !== document.activeElement,
  );
  const active = document.activeElement;
  const target =
    active && active !== document.body && scope.contains(active)
      ? controls[
          nearest(
            active.getBoundingClientRect(),
            controls.map((control) => control.getBoundingClientRect()),
            event.key,
          )
        ]
      : controls[0];
  event.preventDefault();
  target?.focus();
  target?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/** Move the focus with the arrow keys, as on a television. */
export function useArrowKeys(): void {
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
}
