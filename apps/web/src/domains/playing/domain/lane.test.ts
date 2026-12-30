import type { Line, Note } from "@slopstar/game-engine";
import { expect, it } from "vitest";

import { centerOf, justFinished, nearestOctave, placeNote, praise, visibleNotes } from "./lane";

const note = (startMs: number, endMs: number, pitch = 60): Note => ({
  startMs,
  endMs,
  pitch,
  golden: false,
});

it("selects the notes in view", () => {
  const notes = [note(0, 1000), note(2000, 3000), note(8000, 9000)];
  expect(visibleNotes(notes, 0)).toEqual([0, 2]);
  expect(visibleNotes(notes, 2500)).toEqual([1, 2]);
  expect(visibleNotes(notes, 3600)).toEqual([1, 3]);
  expect(visibleNotes(notes, 20_000)).toEqual([0, 0]);
  expect(visibleNotes([], 0)).toEqual([0, 0]);
});

it("centers on the median and shows nothing for instrumental parts", () => {
  expect(centerOf([note(0, 1, 40), note(1, 2, 60), note(2, 3, 62)])).toBe(60);
  expect(centerOf([])).toBeNull();
});

it("moves pitches by octaves only", () => {
  expect(nearestOctave(48.3, 60)).toBeCloseTo(60.3, 9);
  expect(nearestOctave(85, 60)).toBe(61);
  expect(placeNote(69, 60)).toBe(69);
  expect(placeNote(76, 60)).toBe(64);
});

it.each([
  [1, "Perfect"],
  [0.85, "Perfect"],
  [0.6, "Great"],
  [0.3, "Good"],
  [0, "Keep going"],
])("rates a hit share of %d as %s", (share, text) => {
  expect(praise(share)).toBe(text);
});

it("gives feedback for a short time after each line", () => {
  const line = (startMs: number, endMs: number): Line => ({
    syllables: [{ text: "la", startMs, endMs }],
  });
  const lines = [line(1000, 2000), line(5000, 6000)];
  expect(justFinished(lines, 2100)).toBeNull();
  expect(justFinished(lines, 2200)).toEqual({ startMs: 1000, endMs: 2000 });
  expect(justFinished(lines, 3700)).toBeNull();
  expect(justFinished(lines, 6500)).toEqual({ startMs: 5000, endMs: 6000 });
});
