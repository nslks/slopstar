import type { Line, Note, Range } from "@slopstar/game-engine";

/** Visible time around the cursor. */
export const BEHIND_MS = 1500;
export const AHEAD_MS = 4500;
/** Visible semitones above and below the center. */
export const REACH = 10;

/** Index range of the notes in view. Notes are ordered and do not overlap. */
export function visibleNotes(notes: readonly Note[], positionMs: number): [number, number] {
  const first = notes.findIndex((note) => note.endMs > positionMs - BEHIND_MS);
  if (first === -1) return [0, 0];
  const end = notes.findIndex((note) => note.startMs >= positionMs + AHEAD_MS);
  return [first, end === -1 ? notes.length : end];
}

/** Median pitch, which keeps the melody in the middle of the lane. */
export function centerOf(notes: readonly Note[]): number | null {
  const pitches = notes.map((note) => note.pitch).sort((a, b) => a - b);
  return pitches[Math.floor(pitches.length / 2)] ?? null;
}

/** Move a pitch by octaves until it is as close as possible to another one. */
export function nearestOctave(pitch: number, reference: number): number {
  return pitch - 12 * Math.round((pitch - reference) / 12);
}

/** Keep the written octave where possible, because it shows the melody best. */
export function placeNote(pitch: number, center: number): number {
  return Math.abs(pitch - center) < REACH ? pitch : nearestOctave(pitch, center);
}

export type Praise = "Perfect" | "Great" | "Good" | "Keep going";

export function praise(share: number): Praise {
  if (share >= 0.85) return "Perfect";
  if (share >= 0.6) return "Great";
  if (share >= 0.3) return "Good";
  return "Keep going";
}

/** Late readings still count before a line is judged. */
const JUDGE_AFTER_MS = 200;
const PRAISE_MS = 1500;

/** The line that ended just now and deserves feedback. */
export function justFinished(lines: readonly Line[], positionMs: number): Range | null {
  const line = lines.findLast(
    ({ syllables }) => (syllables.at(-1)?.endMs ?? Infinity) + JUDGE_AFTER_MS <= positionMs,
  );
  const startMs = line?.syllables[0]?.startMs;
  const endMs = line?.syllables.at(-1)?.endMs;
  if (startMs === undefined || endMs === undefined) return null;
  return positionMs < endMs + JUDGE_AFTER_MS + PRAISE_MS ? { startMs, endMs } : null;
}
