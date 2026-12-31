/** What one input sounded like for about 11 ms. Times are seconds of the audio clock. */
export interface Reading {
  start: number;
  end: number;
  /** Fractional MIDI number, or null for silence. */
  pitch: number | null;
  /** Root mean square from 0 to 1. */
  level: number;
}
