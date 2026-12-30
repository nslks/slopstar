import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { App } from "./App";

vi.mock("./domains/library", () => ({ Library: () => null }));
const control = vi.hoisted(() => ({ current: "active" }));
vi.mock("./domains/session", () => ({ useSession: () => control.current }));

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

it("steps back while another tab controls the game", () => {
  respondWith(() => Promise.resolve(Response.json({ queue: true, worker: true })));
  control.current = "busy";
  render(<App />);
  expect(screen.getByRole("status").textContent).toMatch(/already open in another tab/);
  control.current = "active";
});
