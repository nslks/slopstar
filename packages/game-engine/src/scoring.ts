/** Score sung pitch against target notes. Rules: docs/adr/0013-scoring.md. */
import type { Note } from "./song";

export type Difficulty = "easy" | "normal" | "hard";

/** Largest accepted distance from the target in semitones. */
export const TOLERANCE: Record<Difficulty, number> = { easy: 2, normal: 1, hard: 0.5 };

const POINTS_PER_SECOND = 11;
const GOLDEN_FACTOR = 2;
/** Share of a golden note that must be hit to count it as caught. */
const GOLDEN_SHARE = 0.5;

/** What one singer did during a part of the song. */
export interface Observation {
  startMs: number;
  endMs: number;
  /** Fractional MIDI number, or null for silence. */
  pitch: number | null;
}

export interface Range {
  startMs: number;
  endMs: number;
}

export interface Score {
  points: number;
  /** Hit time as a share of all note time, from 0 to 1. */
  hitRate: number;
  goldenHit: number;
  goldenTotal: number;
}

/** Distance in semitones, ignoring octaves. */
export function pitchDistance(sung: number, target: number): number {
  const distance = Math.abs(sung - target) % 12;
  return Math.min(distance, 12 - distance);
}

function lengthOf(ranges: readonly Range[]): number {
  return ranges.reduce((sum, range) => sum + range.endMs - range.startMs, 0);
}

/** Collects the hits of one singer in one round. */
export class Scorer {
  readonly #notes: readonly Note[];
  readonly #tolerance: number;
  readonly #hits: Range[][];
  #scoredUntil = 0;
  /** Notes before this index are over. */
  #next = 0;

  constructor(notes: readonly Note[], difficulty: Difficulty) {
    this.#notes = notes;
    this.#tolerance = TOLERANCE[difficulty];
    this.#hits = notes.map(() => []);
  }

  /** Count an observation. Time that was already scored never counts again. */
  observe({ startMs, endMs, pitch }: Observation): void {
    const from = Math.max(startMs, this.#scoredUntil);
    if (endMs <= from) return;
    this.#scoredUntil = endMs;
    while ((this.#notes[this.#next]?.endMs ?? Infinity) <= from) this.#next += 1;
    if (pitch === null) return;
    for (let index = this.#next; index < this.#notes.length; index += 1) {
      const note = this.#notes[index];
      if (!note || note.startMs >= endMs) break;
      if (pitchDistance(pitch, note.pitch) > this.#tolerance) continue;
      this.#add(index, {
        startMs: Math.max(from, note.startMs),
        endMs: Math.min(endMs, note.endMs),
      });
    }
  }

  /** Hit parts of a note, in order and without gaps between neighbors. */
  hitsOf(index: number): readonly Range[] {
    return this.#hits[index] ?? [];
  }

  /** Hit share of the notes that start in a part of the song, or null without notes. */
  shareOf({ startMs, endMs }: Range): number | null {
    let hit = 0;
    let total = 0;
    this.#notes.forEach((note, index) => {
      if (note.startMs < startMs || note.startMs >= endMs) return;
      hit += lengthOf(this.hitsOf(index));
      total += note.endMs - note.startMs;
    });
    return total === 0 ? null : hit / total;
  }

  get score(): Score {
    let weighted = 0;
    let goldenHit = 0;
    let goldenTotal = 0;
    this.#notes.forEach((note, index) => {
      const hit = lengthOf(this.hitsOf(index));
      weighted += note.golden ? hit * GOLDEN_FACTOR : hit;
      if (!note.golden) return;
      goldenTotal += 1;
      if (hit >= (note.endMs - note.startMs) * GOLDEN_SHARE) goldenHit += 1;
    });
    return {
      points: Math.round((weighted / 1000) * POINTS_PER_SECOND),
      hitRate: this.shareOf({ startMs: 0, endMs: Infinity }) ?? 0,
      goldenHit,
      goldenTotal,
    };
  }

  #add(index: number, range: Range): void {
    const hits = this.#hits[index];
    const last = hits?.at(-1);
    if (last?.endMs === range.startMs) last.endMs = range.endMs;
    else hits?.push(range);
  }
}

export function untested(value: number): string {
  if (value > 1) return "many";
  return "one";
}
