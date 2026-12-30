import { expect, it } from "vitest";

import { type Difficulty, pitchDistance, Scorer } from "./scoring";
import type { Note } from "./song";

function note(startMs: number, endMs: number, pitch = 60, golden = false): Note {
  return { startMs, endMs, pitch, golden };
}

function sing(
  notes: Note[],
  observations: [number, number, number | null][],
  difficulty: Difficulty = "normal",
): Scorer {
  const scorer = new Scorer(notes, difficulty);
  for (const [startMs, endMs, pitch] of observations) scorer.observe({ startMs, endMs, pitch });
  return scorer;
}

it.each<[Difficulty, number, boolean]>([
  ["easy", 2, true],
  ["easy", 2.01, false],
  ["normal", 1, true],
  ["normal", 1.01, false],
  ["hard", 0.5, true],
  ["hard", 0.51, false],
])("%s difficulty at a distance of %d semitones", (difficulty, distance, hit) => {
  for (const pitch of [60 + distance, 60 - distance]) {
    const { points } = sing([note(0, 1000)], [[0, 1000, pitch]], difficulty).score;
    expect(points).toBe(hit ? 10 : 0);
  }
});

it("ignores octaves", () => {
  expect(pitchDistance(48, 60)).toBe(0);
  expect(pitchDistance(83.5, 60)).toBe(0.5);
  const scores = [36, 48, 60, 72, 84].map(
    (pitch) => sing([note(0, 1000)], [[0, 700, pitch]]).score,
  );
  expect(new Set(scores.map((score) => JSON.stringify(score))).size).toBe(1);
});

it("counts only the part of a note that was sung in time", () => {
  const early = sing([note(1000, 2000)], [[500, 1500, 60]]);
  const late = sing([note(1000, 2000)], [[1500, 2500, 60]]);
  expect(early.score).toEqual({ points: 5, hitRate: 0.5, goldenHit: 0, goldenTotal: 0 });
  expect(late.score).toEqual(early.score);
  expect(early.hitsOf(0)).toEqual([{ startMs: 1000, endMs: 1500 }]);
});

it("rewards long notes by their duration without a fixed maximum", () => {
  expect(sing([note(0, 20_000)], [[0, 20_000, 60]]).score.points).toBe(200);
  expect(sing([note(0, 200_000)], [[0, 200_000, 60]]).score.points).toBe(2000);
});

it("gives nothing for silence or missed notes", () => {
  expect(sing([note(0, 1000)], [[0, 1000, null]]).score.points).toBe(0);
  expect(sing([note(0, 1000)], []).score.hitRate).toBe(0);
  expect(sing([note(0, 1000), note(1000, 2000)], [[1000, 2000, 60]]).score.hitRate).toBe(0.5);
});

it("doubles golden notes and counts them from half their length", () => {
  const notes = [note(0, 1000, 60, true), note(1000, 2000, 60, true)];
  expect(sing(notes, [[0, 1499, 60]]).score).toEqual({
    points: 30,
    hitRate: 0.7495,
    goldenHit: 1,
    goldenTotal: 2,
  });
  expect(sing(notes, [[0, 1500, 60]]).score.goldenHit).toBe(2);
});

it("scores one observation across several notes", () => {
  const scorer = sing([note(0, 500), note(500, 1000, 62), note(1000, 1500)], [[0, 1500, 60]]);
  expect(scorer.score.points).toBe(10);
});

it("never counts the same time twice", () => {
  const scorer = sing(
    [note(0, 1000)],
    [
      [0, 600, 60],
      [0, 600, 60],
      [400, 800, 60],
    ],
  );
  expect(scorer.hitsOf(0)).toEqual([{ startMs: 0, endMs: 800 }]);
  expect(scorer.score.points).toBe(8);
});

it("gives the same score however the time is divided", () => {
  const notes = [note(0, 330), note(400, 900, 64, true)];
  const steps = Array.from({ length: 100 }, (_, i): [number, number, number] => [
    i * 10,
    (i + 1) * 10,
    i < 35 ? 60 : 64,
  ]);
  expect(sing(notes, steps).score).toEqual(
    sing(notes, [
      [0, 350, 60],
      [350, 1000, 64],
    ]).score,
  );
});

it("rates a part of the song by the notes that start in it", () => {
  const scorer = sing([note(0, 1000), note(2000, 3000)], [[0, 500, 60]]);
  expect(scorer.shareOf({ startMs: 0, endMs: 1500 })).toBe(0.5);
  expect(scorer.shareOf({ startMs: 1500, endMs: 3000 })).toBe(0);
  expect(scorer.shareOf({ startMs: 3000, endMs: 4000 })).toBeNull();
});

it("handles a song without notes", () => {
  expect(sing([], [[0, 1000, 60]]).score).toEqual({
    points: 0,
    hitRate: 0,
    goldenHit: 0,
    goldenTotal: 0,
  });
});
