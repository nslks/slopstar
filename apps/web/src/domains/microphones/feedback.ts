import type { Reading } from "./analyzer";

/** Speakers that feed a microphone produce a loud tone that hardly changes. Voices always do. */
const LOUD = 0.25;
const STEADY_LEVEL = 1.3;
const STEADY_PITCH = 0.3;
const SECONDS = 2;

/** Recognizes a howling feedback loop from the readings of one input. */
export class FeedbackGuard {
  #since: number | null = null;
  #levels = { min: 0, max: 0 };
  #pitches = { min: 0, max: 0 };

  /** Returns true once a tone has howled for two seconds. */
  hear({ start, end, level, pitch }: Reading): boolean {
    // Tones above the range of voices have no pitch here but howl all the same.
    const tone = pitch ?? Infinity;
    const levels = {
      min: Math.min(this.#levels.min, level),
      max: Math.max(this.#levels.max, level),
    };
    const pitches = {
      min: Math.min(this.#pitches.min, tone),
      max: Math.max(this.#pitches.max, tone),
    };
    const steady =
      levels.max <= levels.min * STEADY_LEVEL &&
      (pitches.min === pitches.max || pitches.max - pitches.min <= STEADY_PITCH);
    if (level < LOUD) {
      this.#since = null;
    } else if (this.#since === null || !steady) {
      this.#since = start;
      this.#levels = { min: level, max: level };
      this.#pitches = { min: tone, max: tone };
    } else {
      this.#levels = levels;
      this.#pitches = pitches;
    }
    if (this.#since === null || end - this.#since < SECONDS) return false;
    this.#since = null;
    return true;
  }
}
