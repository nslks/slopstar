import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { parseSong, SongFormatError, UnsupportedVersionError } from "./song";

interface Fixtures {
  valid: object;
  invalid: { name: string; path: (string | number)[]; value: unknown }[];
}

const file = new URL("../../shared/fixtures/songs.json", import.meta.url);
const { valid, invalid } = JSON.parse(readFileSync(file, "utf8")) as Fixtures;

function change(path: (string | number)[], value: unknown): unknown {
  const song = structuredClone(valid);
  const parents = path.slice(0, -1);
  const target = parents.reduce<unknown>((node, key) => Reflect.get(node as object, key), song);
  Reflect.set(target as object, path.at(-1) ?? "", value);
  return song;
}

it("reads the shared valid song unchanged", () => {
  expect(parseSong(valid)).toEqual(valid);
});

it.each(invalid)("rejects $name", ({ path, value }) => {
  expect(() => parseSong(change(path, value))).toThrow(SongFormatError);
});

it("distinguishes an unsupported version from a damaged document", () => {
  expect(() => parseSong(change(["schemaVersion"], 2))).toThrow(UnsupportedVersionError);
  expect(() => parseSong(change(["durationMs"], 0))).not.toThrow(UnsupportedVersionError);
});

it.each([null, [], "song", 1])("rejects %j as a document", (value) => {
  expect(() => parseSong(value)).toThrow(SongFormatError);
});
