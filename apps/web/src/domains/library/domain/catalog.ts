import type { Entry } from "./entry";

export type Order = "newest" | "title" | "artist";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Every word has to appear in the title or the artist. Accents do not matter. */
export function search(entries: readonly Entry[], query: string): Entry[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return entries.filter(({ title, artist }) => {
    const text = plain(`${title} ${artist}`);
    return words.every((word) => text.includes(word));
  });
}

const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }).compare;

export function sort(entries: readonly Entry[], order: Order): Entry[] {
  const byTitle = (a: Entry, b: Entry) => compare(a.title, b.title);
  const byArtist = (a: Entry, b: Entry) => compare(a.artist, b.artist);
  return [...entries].sort((a, b) => {
    if (order === "title") return byTitle(a, b) || byArtist(a, b);
    if (order === "artist") return byArtist(a, b) || byTitle(a, b);
    return Date.parse(b.addedAt) - Date.parse(a.addedAt);
  });
}

export function isReady(entry: Entry): boolean {
  return entry.status === "ready";
}

/** Choose any ready song. The random number lies between 0 and 1. */
export function pickRandom(entries: readonly Entry[], random: number): Entry | null {
  const ready = entries.filter(isReady);
  return ready[Math.min(Math.floor(random * ready.length), ready.length - 1)] ?? null;
}

export function formatDuration(durationMs: number): string {
  const seconds = Math.round(durationMs / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;
}
