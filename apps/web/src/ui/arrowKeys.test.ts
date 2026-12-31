import { expect, it } from "vitest";

import { type Box, type Direction, nearest } from "./arrowKeys";

const box = (left: number, top: number, width = 100, height = 50): Box => ({
  left,
  right: left + width,
  top,
  bottom: top + height,
});

// Two rows of three tiles and a wide search field above them.
const search = box(0, 0, 340);
const grid = [search, ...[100, 200].flatMap((top) => [0, 120, 240].map((left) => box(left, top)))];

it.each<[string, number, Direction, number]>([
  ["to the next tile", 1, "ArrowRight", 2],
  ["to the previous tile", 3, "ArrowLeft", 2],
  ["to the tile below", 2, "ArrowDown", 5],
  ["from a tile to the wide field", 3, "ArrowUp", 0],
  ["from the wide field to the middle tile", 0, "ArrowDown", 2],
  ["nowhere at the edge", 6, "ArrowRight", -1],
  ["nowhere below the last row", 5, "ArrowDown", -1],
])("moves %s", (_, from, direction, to) => {
  const start = grid[from];
  if (!start) throw new Error("Missing box");
  expect(nearest(start, grid, direction)).toBe(to);
});
