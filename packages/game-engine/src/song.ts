/** The prepared song document, version 1. See docs/contracts/song-format.md. */
export interface Song {
  schemaVersion: 1;
  videoId: string;
  durationMs: number;
  language: string;
  lines: Line[];
  notes: Note[];
  media: { video: string; backing: string; vocals: string };
  provenance: {
    pipelineVersion: number;
    models: Record<string, { name: string; version: string }>;
  };
}

export interface Line {
  syllables: Syllable[];
}

/** A sung text part. The first syllable of a new word starts with a space. */
export interface Syllable {
  text: string;
  startMs: number;
  endMs: number;
}

export interface Note {
  startMs: number;
  endMs: number;
  /** MIDI note number, 69 is A4. */
  pitch: number;
  golden: boolean;
}

export class SongFormatError extends Error {}

/** The document is newer than this reader or was never a valid version. */
export class UnsupportedVersionError extends SongFormatError {}

type Check<T> = (value: unknown, path: string) => T;

function fail(path: string, expected: string): never {
  throw new SongFormatError(`${path || "document"}: expected ${expected}`);
}

function object<T extends object>(fields: { [K in keyof T]: Check<T[K]> }): Check<T> {
  return (value, path) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return fail(path, "an object");
    }
    const unknown = Object.keys(value).find((key) => !Object.hasOwn(fields, key));
    if (unknown !== undefined) fail(path, `no field ${unknown}`);
    const entries = Object.entries<Check<unknown>>(fields).map(([key, check]) => [
      key,
      check((value as Record<string, unknown>)[key], `${path}.${key}`),
    ]);
    return Object.fromEntries(entries) as T;
  };
}

function nonEmptyList<T>(item: Check<T>): Check<T[]> {
  return (value, path) => {
    if (!Array.isArray(value) || value.length === 0) return fail(path, "a non-empty list");
    return value.map((element, index) => item(element, `${path}[${String(index)}]`));
  };
}

function record<T>(item: Check<T>): Check<Record<string, T>> {
  return (value, path) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return fail(path, "an object");
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, element]) => [key, item(element, `${path}.${key}`)]),
    );
  };
}

function integer(minimum: number, maximum = Number.MAX_SAFE_INTEGER): Check<number> {
  return (value, path) =>
    typeof value === "number" && Number.isInteger(value) && value >= minimum && value <= maximum
      ? value
      : fail(path, `an integer from ${String(minimum)} to ${String(maximum)}`);
}

function text(pattern: RegExp): Check<string> {
  return (value, path) =>
    typeof value === "string" && pattern.test(value) ? value : fail(path, String(pattern));
}

const flag: Check<boolean> = (value, path) =>
  typeof value === "boolean" ? value : fail(path, "true or false");

const name = text(/\S/);
const mediaFile = text(/^[a-z]+\.(mp4|m4a)$/);

const checkSong = object<Song>({
  schemaVersion: (value) => {
    if (value !== 1) throw new UnsupportedVersionError(`Unsupported version ${String(value)}`);
    return value;
  },
  videoId: text(/^[A-Za-z0-9_-]{11}$/),
  durationMs: integer(1),
  language: text(/^[a-z]{2,3}$/),
  lines: nonEmptyList(
    object<Line>({
      syllables: nonEmptyList(
        object<Syllable>({ text: name, startMs: integer(0), endMs: integer(0) }),
      ),
    }),
  ),
  notes: nonEmptyList(
    object<Note>({
      startMs: integer(0),
      endMs: integer(0),
      pitch: integer(0, 127),
      golden: flag,
    }),
  ),
  media: object<Song["media"]>({ video: mediaFile, backing: mediaFile, vocals: mediaFile }),
  provenance: object<Song["provenance"]>({
    pipelineVersion: integer(1),
    models: record(object({ name, version: name })),
  }),
});

function checkOrder(
  intervals: readonly { startMs: number; endMs: number }[],
  durationMs: number,
  path: string,
) {
  let previousEnd = 0;
  for (const { startMs, endMs } of intervals) {
    if (startMs < previousEnd || endMs <= startMs || endMs > durationMs) {
      fail(path, "positive, ordered intervals within the song");
    }
    previousEnd = endMs;
  }
}

/** Return a checked song or throw SongFormatError. */
export function parseSong(value: unknown): Song {
  const song = checkSong(value, "");
  checkOrder(
    song.lines.flatMap((line) => line.syllables),
    song.durationMs,
    ".lines",
  );
  checkOrder(song.notes, song.durationMs, ".notes");
  return song;
}
