/** All sounds of the interface, written for SlopStar and computed in the browser. */

export type Cue = "move" | "confirm" | "countdown" | "go" | "golden" | "victory";

export interface Tone {
  /** Seconds after the start of the cue. */
  at: number;
  seconds: number;
  /** MIDI number. */
  pitch: number;
  /** From 0 to 1. */
  volume: number;
  wave: OscillatorType;
}

const tone = (
  at: number,
  pitch: number,
  seconds: number,
  volume: number,
  wave: OscillatorType = "triangle",
): Tone => ({ at, seconds, pitch, volume, wave });

export const CUES: Record<Cue, readonly Tone[]> = {
  move: [tone(0, 88, 0.05, 0.25)],
  confirm: [tone(0, 76, 0.09, 0.4), tone(0.06, 83, 0.16, 0.4)],
  countdown: [tone(0, 69, 0.16, 0.6, "square")],
  go: [tone(0, 81, 0.4, 0.6, "square")],
  golden: [88, 92, 95, 100].map((pitch, index) => tone(index * 0.05, pitch, 0.25, 0.35, "sine")),
  victory: [
    ...[64, 67, 71, 76].map((pitch, index) => tone(index * 0.13, pitch, 0.2, 0.5, "sawtooth")),
    ...[64, 68, 71, 76, 80].map((pitch) => tone(0.56, pitch, 1.2, 0.3, "sawtooth")),
  ],
};

/** Length of a sixteenth note at 108 beats per minute. */
const STEP = 60 / 108 / 4;
const BARS = [
  { bass: 38, chord: [62, 65, 69, 72] },
  { bass: 34, chord: [62, 65, 70, 74] },
  { bass: 41, chord: [60, 65, 69, 72] },
  { bass: 36, chord: [60, 64, 67, 74] },
];

export const MUSIC_SECONDS = BARS.length * 2 * 16 * STEP;

/** Eight bars that repeat without a seam. The second half adds a lead voice. */
export const MUSIC: readonly Tone[] = [...BARS, ...BARS].flatMap(({ bass, chord }, bar) => {
  const start = bar * 16 * STEP;
  const arpeggio = Array.from({ length: 16 }, (_, step) => {
    const pitch = chord[(step * 3) % 4] ?? bass;
    return tone(start + step * STEP, pitch + (step % 8 > 5 ? 12 : 0), STEP * 0.9, 0.16);
  });
  const line = [0, 3, 6, 10, 12].map((step) =>
    tone(start + step * STEP, bass + (step === 10 ? 12 : 0), STEP * 1.8, 0.34, "sawtooth"),
  );
  const lead =
    bar < 4
      ? []
      : [2, 0, 3].map((voice, index) =>
          tone(start + index * 5 * STEP, (chord[voice] ?? bass) + 12, STEP * 4, 0.15, "square"),
        );
  return [...arpeggio, ...line, ...lead];
});
