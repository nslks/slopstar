import { expect, it } from "vitest";

import { Performance, Timeline } from "./performance";

const NOTES = [{ startMs: 0, endMs: 10_000, pitch: 60, golden: false }];

it("maps the audio clock to the song and follows jumps at once", () => {
  const timeline = new Timeline();
  timeline.align(1000, 50_000);
  expect(timeline.positionAt(50_010)).toBe(1010);
  timeline.align(1110, 50_100);
  expect(timeline.positionAt(50_100)).toBeCloseTo(1100.5, 5);
  timeline.align(9000, 50_200);
  expect(timeline.positionAt(50_200)).toBe(9000);
});

it("joins readings despite small differences between the clocks", () => {
  const performance = new Performance(NOTES, "normal");
  for (let i = 0; i < 100; i += 1) {
    const shift = i % 2 === 0 ? 0 : 1.5;
    performance.hear({ startMs: i * 10 + shift, endMs: (i + 1) * 10 + shift, pitch: 60 });
  }
  expect(performance.scorer.hitsOf(0)).toHaveLength(1);
  expect(performance.scorer.score.points).toBe(10);
});

it("ignores sound from before a pause", () => {
  const performance = new Performance(NOTES, "normal");
  performance.continueFrom(5000);
  performance.hear({ startMs: 4990, endMs: 5000, pitch: 60 });
  performance.hear({ startMs: 4000, endMs: 4900, pitch: 60 });
  expect(performance.trace).toEqual([]);
  expect(performance.scorer.score.points).toBe(0);
  performance.hear({ startMs: 5000, endMs: 6000, pitch: 60 });
  expect(performance.scorer.score.points).toBe(10);
});

it("keeps only the visible part of the trace", () => {
  const performance = new Performance(NOTES, "normal");
  for (let i = 0; i < 100; i += 1) {
    performance.hear({ startMs: i * 100, endMs: (i + 1) * 100, pitch: null });
  }
  expect(performance.trace[0]?.endMs).toBe(6000);
});
