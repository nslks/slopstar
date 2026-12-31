import { expect, it } from "vitest";

import { entry } from "../fakes";
import { formatDuration, pickRandom, search, sort } from "./catalog";

const songs = [
  entry({ videoId: "a", title: "Über den Wolken", artist: "Mey", addedAt: "2026-01-01T00:00:00Z" }),
  entry({ videoId: "b", title: "99 Balloons", artist: "Nena", addedAt: "2026-01-03T00:00:00Z" }),
  entry({ videoId: "c", title: "Song 2", artist: "Blur", addedAt: "2026-01-02T00:00:00+02:00" }),
  entry({ videoId: "d", title: "Song 10", artist: "blur", addedAt: "2025-12-31T00:00:00Z" }),
];
const ids = (list: { videoId: string }[]) => list.map(({ videoId }) => videoId).join("");

it.each([
  ["", "abcd"],
  ["uber", "a"],
  ["NENA 99", "b"],
  ["blur song", "cd"],
  ["song nena", ""],
])("searches title and artist together for %j", (query, found) => {
  expect(ids(search(songs, query))).toBe(found);
});

it("sorts by addition, title or artist", () => {
  expect(ids(sort(songs, "newest"))).toBe("bcad");
  expect(ids(sort(songs, "title"))).toBe("bcda");
  expect(ids(sort(songs, "artist"))).toBe("cdab");
});

it("picks among ready songs only", () => {
  const ready = entry({ videoId: "r", status: "ready" });
  for (const random of [0, 0.5, 0.999, 1])
    expect(pickRandom([...songs, ready], random)).toBe(ready);
  expect(pickRandom(songs, 0.5)).toBeNull();
  const other = entry({ videoId: "s", status: "ready" });
  expect([0, 0.49, 0.5, 1].map((random) => pickRandom([ready, other], random)?.videoId)).toEqual([
    "r",
    "r",
    "s",
    "s",
  ]);
});

it("formats durations", () => {
  expect([0, 59_600, 305_000, 3_600_000].map(formatDuration)).toEqual([
    "0:00",
    "1:00",
    "5:05",
    "60:00",
  ]);
});
