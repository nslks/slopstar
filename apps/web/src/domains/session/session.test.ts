import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { type Control, holdSession } from "./session";

const answer = vi.fn<(path: string, options: { body: string }) => Promise<Response>>();
const sendBeacon = vi.fn<(path: string, body: Blob) => boolean>();
let seen: Control[];
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  seen = [];
  answer.mockReset().mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
  vi.stubGlobal("fetch", answer);
  Object.defineProperty(navigator, "sendBeacon", { value: sendBeacon, configurable: true });
  sendBeacon.mockReset();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function hold(videoId: string | null = null) {
  stop = holdSession("client-one", videoId, (control) => seen.push(control));
}

it("claims control at once and renews it", async () => {
  hold("abcdefghi-_");
  await vi.advanceTimersByTimeAsync(10_000);
  expect(answer).toHaveBeenCalledTimes(3);
  expect(JSON.parse(answer.mock.calls[0]?.[1].body ?? "")).toEqual({
    clientId: "client-one",
    videoId: "abcdefghi-_",
  });
  expect(seen).toEqual(["active", "active", "active"]);
});

it("waits while another tab has control and takes over afterwards", async () => {
  answer.mockResolvedValueOnce(new Response(null, { status: 409 }));
  hold();
  await vi.advanceTimersByTimeAsync(5000);
  expect(seen).toEqual(["busy", "active"]);
});

it("keeps control while the application is unreachable", async () => {
  hold();
  await vi.advanceTimersByTimeAsync(0);
  answer.mockRejectedValueOnce(new TypeError("offline"));
  await vi.advanceTimersByTimeAsync(5000);
  expect(seen).toEqual(["active"]);
});

it("releases control when the page closes, but not when the song changes", async () => {
  hold();
  await vi.advanceTimersByTimeAsync(0);
  window.dispatchEvent(new Event("pagehide"));
  expect(sendBeacon).toHaveBeenCalledOnce();
  expect(sendBeacon.mock.calls[0]?.[0]).toBe("/api/session/release");
  stop();
  window.dispatchEvent(new Event("pagehide"));
  expect(sendBeacon).toHaveBeenCalledOnce();
});
