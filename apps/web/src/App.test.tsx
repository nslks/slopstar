import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { App } from "./App";

vi.mock("./domains/library", () => ({ Library: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function respondWith(response: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(response));
}

it.each([
  [{ queue: true, worker: true }, "All local services are running."],
  [{ queue: true, worker: false }, "The worker is not running. New songs cannot be prepared."],
  [{ queue: false, worker: false }, "The job queue is unavailable. New songs cannot be prepared."],
])("describes %o", async (health, message) => {
  respondWith(() => Promise.resolve(Response.json(health)));
  render(<App />);
  expect(await screen.findByText(message)).toBeTruthy();
});

it.each([
  ["a network failure", () => Promise.reject(new TypeError("offline"))],
  ["a server error", () => Promise.resolve(new Response(null, { status: 500 }))],
])("reports %s", async (_name, response) => {
  respondWith(response);
  render(<App />);
  expect(await screen.findByText("The application does not respond.")).toBeTruthy();
});
