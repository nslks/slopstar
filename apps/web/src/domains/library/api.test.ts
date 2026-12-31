import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { watchLibrary } from "./api";
import type { Entry } from "./domain/entry";
import { entry, FakeEventSource } from "./fakes";

let entries: Entry[];
let connected: boolean;
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("EventSource", FakeEventSource);
  FakeEventSource.instances = [];
  entries = [];
  connected = false;
  stop = watchLibrary({
    onEntries: (value) => (entries = value),
    onConnection: (value) => (connected = value),
  });
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("converges although events are lost or repeated", () => {
  const ready = entry({ status: "ready" });
  FakeEventSource.latest.send([entry()]);
  // The processing event is lost, the last one arrives twice.
  FakeEventSource.latest.send([ready]);
  FakeEventSource.latest.send([ready]);
  expect(entries).toEqual([ready]);
  expect(connected).toBe(true);
});

it("replaces stale entries after a reconnect", () => {
  FakeEventSource.latest.send([entry(), entry({ videoId: "bbbbbbbbbbb" })]);
  FakeEventSource.latest.fail(0);
  expect(connected).toBe(false);
  expect(entries).toHaveLength(2);
  FakeEventSource.latest.send([entry()]);
  expect(entries).toEqual([entry()]);
  expect(connected).toBe(true);
  expect(FakeEventSource.instances).toHaveLength(1);
});

it("opens a new connection when the browser gives up", () => {
  FakeEventSource.latest.fail(FakeEventSource.CLOSED);
  vi.advanceTimersByTime(3000);
  expect(FakeEventSource.instances).toHaveLength(2);
});

it("stays closed after stopping", () => {
  FakeEventSource.latest.fail(FakeEventSource.CLOSED);
  stop();
  vi.advanceTimersByTime(10_000);
  expect(FakeEventSource.instances).toHaveLength(1);
});
