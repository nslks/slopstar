import { expect, it } from "vitest";

import { Analyzer } from "./analyzer";
import type { Reading } from "./domain/reading";

const RATE = 48_000;
const BLOCK = 128;

/** Analyze one second of generated sound. */
function analyze(sample: (seconds: number) => number, sampleRate = RATE): Reading[] {
  const analyzer = new Analyzer(sampleRate);
  const readings: Reading[] = [];
  for (let frame = 0; frame + BLOCK <= sampleRate; frame += BLOCK) {
    const block = Float32Array.from({ length: BLOCK }, (_, i) => sample((frame + i) / sampleRate));
    const reading = analyzer.push(block, frame + BLOCK);
    if (reading) readings.push(reading);
  }
  return readings;
}

const tone = (hertz: number, volume: number) => (seconds: number) =>
  volume * Math.sin(2 * Math.PI * hertz * seconds);

const settled = (readings: Reading[]) => readings.filter(({ start }) => start > 0.05);

it.each([
  [110, 45, 48_000],
  [220, 57, 48_000],
  [440, 69, 44_100],
  [880, 81, 44_100],
])("hears %d Hz as MIDI %d at %d Hz sample rate", (hertz, midi, sampleRate) => {
  const readings = settled(analyze(tone(hertz, 0.3), sampleRate));
  expect(readings.length).toBeGreaterThan(70);
  for (const { pitch } of readings) expect(pitch).toBeCloseTo(midi, 1);
});

it.each([
  ["silence", () => 0],
  ["a very quiet tone", tone(220, 0.005)],
  ["a rumble below any voice", tone(40, 0.3)],
])("reports no pitch for %s", (_, sample) => {
  expect(settled(analyze(sample)).every(({ pitch }) => pitch === null)).toBe(true);
});

function noise() {
  let seed = 1;
  return () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return 0.4 * (seed / 2_147_483_647 - 0.5);
  };
}

it("holds the pitch over a short consonant but not over silence or long noise", () => {
  const hiss = noise();
  const pitchAt = (gap: () => number, seconds: number) =>
    analyze((now) => (now < 0.5 ? tone(220, 0.3)(now) : gap())).find(({ end }) => end >= seconds)
      ?.pitch;
  expect(pitchAt(hiss, 0.56)).toBeCloseTo(57, 0);
  expect(pitchAt(hiss, 0.7)).toBeNull();
  expect(pitchAt(() => 0, 0.56)).toBeNull();
});

it("reports no pitch for noise", () => {
  const heard = settled(analyze(noise())).filter(({ pitch }) => pitch !== null);
  expect(heard).toEqual([]);
});

it("measures the level", () => {
  expect(settled(analyze(tone(220, 0.5)))[0]?.level).toBeCloseTo(0.5 / Math.SQRT2, 2);
});

it("places a new tone at its time and leaves no gaps", () => {
  const readings = analyze((seconds) => (seconds < 0.5 ? 0 : tone(330, 0.3)(seconds)));
  const first = readings.find(({ pitch }) => pitch !== null);
  expect(Math.abs((first?.start ?? 0) - 0.5)).toBeLessThan(0.025);
  readings.slice(1).forEach((reading, index) => {
    expect(reading.start).toBeCloseTo(readings[index]?.end ?? 0, 9);
  });
});

it("keeps several inputs independent", () => {
  const [low, silent] = [new Analyzer(RATE), new Analyzer(RATE)];
  let heard: (number | null)[] = [];
  for (let frame = 0; frame < RATE / 4; frame += BLOCK) {
    const block = Float32Array.from({ length: BLOCK }, (_, i) =>
      tone(220, 0.3)((frame + i) / RATE),
    );
    const readings = [
      low.push(block, frame + BLOCK),
      silent.push(new Float32Array(BLOCK), frame + BLOCK),
    ];
    if (readings[0]) heard = readings.map((reading) => reading?.pitch ?? null);
  }
  expect(heard[0]).toBeCloseTo(57, 1);
  expect(heard[1]).toBeNull();
});
