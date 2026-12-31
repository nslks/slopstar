import { expect, it } from "vitest";

import { FeedbackGuard } from "./feedback";

const STEP = 512 / 48_000;

/** Seconds until the guard reacts, or null if it never does within ten seconds. */
function reaction(sound: (time: number) => { level: number; pitch: number | null }) {
  const guard = new FeedbackGuard();
  for (let time = 0; time < 10; time += STEP) {
    if (guard.hear({ start: time, end: time + STEP, ...sound(time) })) return time + STEP;
  }
  return null;
}

it.each([
  ["a steady loud tone", () => ({ level: 0.5, pitch: 80 })],
  ["a whistle above all voices", () => ({ level: 0.4, pitch: null })],
])("recognizes %s after two seconds", (_, sound) => {
  expect(reaction(sound)).toBeCloseTo(2, 1);
});

it.each([
  ["a quiet hum", () => ({ level: 0.1, pitch: 40 })],
  [
    "a long note with vibrato",
    (time: number) => ({ level: 0.4, pitch: 60 + 0.4 * Math.sin(time * 35) }),
  ],
  [
    "a long note that swells",
    (time: number) => ({ level: 0.3 + 0.1 * Math.sin(time * 3), pitch: 60 }),
  ],
  ["loud notes in turn", (time: number) => ({ level: 0.4, pitch: 60 + Math.floor(time) })],
])("ignores %s", (_, sound) => {
  expect(reaction(sound)).toBeNull();
});
