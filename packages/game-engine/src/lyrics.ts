import type { Line } from "./song";

export interface LyricView {
  current: Line | null;
  next: Line | null;
  /** Syllables of the current line that have begun. */
  sung: number;
}

/** How long before its first syllable a line becomes the current one. */
export const LEAD_MS = 2000;

/** Select the line to sing and the one after it for a playback position. */
export function lyricsAt(lines: readonly Line[], positionMs: number): LyricView {
  const ending = lines.findIndex((line) => (line.syllables.at(-1)?.endMs ?? 0) > positionMs);
  const upcoming = lines[ending];
  if (!upcoming) return { current: null, next: null, sung: 0 };
  if ((upcoming.syllables[0]?.startMs ?? 0) - LEAD_MS > positionMs) {
    return { current: null, next: upcoming, sung: 0 };
  }
  return {
    current: upcoming,
    next: lines[ending + 1] ?? null,
    sung: upcoming.syllables.filter((syllable) => syllable.startMs <= positionMs).length,
  };
}
