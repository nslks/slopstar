import { expect, it } from "vitest";

import { readFromPhone, readSeat } from "./messages";

it("reads a phone's name and mute state", () => {
  const message = JSON.stringify({ name: `  ${"x".repeat(30)}`, muted: true, points: 99 });
  expect(readFromPhone(message)).toEqual({ name: "x".repeat(20), muted: true });
});

it.each([
  "",
  "null",
  "[]",
  '{"name":" ","muted":false}',
  '{"name":"Ada"}',
  '{"name":5,"muted":false}',
  new ArrayBuffer(4),
  JSON.stringify({ name: "x".repeat(1000), muted: false }),
])("ignores %j from a phone", (data) => {
  expect(readFromPhone(data)).toBeNull();
});

it("reads the seat that the game assigns", () => {
  expect(readSeat('{"kind":"seated","slot":2,"name":"Ada"}')).toEqual({
    kind: "seated",
    slot: 2,
    name: "Ada",
  });
  for (const kind of ["waiting", "full", "dismissed"]) {
    expect(readSeat(JSON.stringify({ kind }))).toEqual({ kind });
  }
  expect(readSeat('{"kind":"seated","slot":4,"name":"Ada"}')).toBeNull();
  expect(readSeat('{"kind":"seated","slot":1}')).toBeNull();
  expect(readSeat('{"kind":"other"}')).toBeNull();
});
