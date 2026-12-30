import { PitchDetector } from "pitchy";

/** Size and distance of the analyzed windows in samples, 43 and 11 ms at 48 kHz. */
const WINDOW = 2048;
const HOP = 512;
/** Quieter input is silence, so room noise and distant speakers do not score. */
const MIN_LEVEL = 0.01;
const MIN_CLARITY = 0.5;
/** Consonants interrupt the tone, so the last pitch holds this long while the voice goes on. */
const HOLD_SECONDS = 0.1;
const MIN_HERTZ = 60;
const MAX_HERTZ = 1200;

export interface Reading {
  /** Start and end of the part of the input this reading stands for, in seconds. */
  start: number;
  end: number;
  /** Fractional MIDI number, or null for silence. */
  pitch: number | null;
  /** Root mean square from 0 to 1. */
  level: number;
}

/** Turn the samples of one input into pitch readings. Keeps only the last window. */
export class Analyzer {
  readonly #sampleRate: number;
  readonly #detector = PitchDetector.forFloat32Array(WINDOW);
  readonly #window = new Float32Array(WINDOW);
  #pending = 0;
  #held: { pitch: number; until: number } | null = null;

  constructor(sampleRate: number) {
    this.#sampleRate = sampleRate;
  }

  /** Add one block that ends at the given frame. Returns a reading for every full hop. */
  push(block: Float32Array, endFrame: number): Reading | null {
    this.#window.copyWithin(0, block.length);
    this.#window.set(block, WINDOW - block.length);
    this.#pending += block.length;
    if (this.#pending < HOP) return null;
    // The pitch belongs to the middle of the window, not to its end.
    const middle = endFrame - WINDOW / 2;
    const half = this.#pending / 2;
    this.#pending = 0;
    const level = Math.sqrt(this.#window.reduce((sum, value) => sum + value * value, 0) / WINDOW);
    const end = (middle + half) / this.#sampleRate;
    return {
      start: (middle - half) / this.#sampleRate,
      end,
      pitch: level < MIN_LEVEL ? this.#release() : this.#sustain(end),
      level,
    };
  }

  #release(): null {
    this.#held = null;
    return null;
  }

  #sustain(end: number): number | null {
    const pitch = this.#detect();
    if (pitch !== null) this.#held = { pitch, until: end + HOLD_SECONDS };
    else if (this.#held && end > this.#held.until) this.#held = null;
    return this.#held?.pitch ?? null;
  }

  #detect(): number | null {
    const [hertz, clarity] = this.#detector.findPitch(this.#window, this.#sampleRate);
    if (clarity < MIN_CLARITY || hertz < MIN_HERTZ || hertz > MAX_HERTZ) return null;
    return 69 + 12 * Math.log2(hertz / 440);
  }
}
