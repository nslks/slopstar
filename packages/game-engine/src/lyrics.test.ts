import { expect, it } from "vitest";

import { lyricsAt } from "./lyrics";
import type { Line } from "./song";

function line(...times: [number, number][]): Line {
  return { syllables: times.map(([startMs, endMs]) => ({ text: "la", startMs, endMs })) };
}

const first = line([5000, 5500], [5500, 6000]);
const second = line([6000, 7000]);
const last = line([20_000, 21_000]);
const lines = [first, second, last];

it.each([
  ["long before the first line", 0, null, first, 0],
  ["shortly before the first line", 3000, first, second, 0],
  ["on the first syllable", 5000, first, second, 1],
  ["on the second syllable", 5500, first, second, 2],
  ["at a line change", 6000, second, last, 1],
  ["in an instrumental part", 7000, null, last, 0],
  ["on the last line", 20_500, last, null, 1],
  ["after the last line", 21_000, null, null, 0],
])("%s", (_, position, current, next, sung) => {
  expect(lyricsAt(lines, position)).toEqual({ current, next, sung });
});
