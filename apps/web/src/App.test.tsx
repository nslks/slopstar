import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { App } from "./App";

const state = vi.hoisted(() => ({ control: "active", connected: true }));
vi.mock("./domains/session", () => ({ useSession: () => state.control }));
vi.mock("./domains/library", () => ({
  useLibrary: () => ({ entries: [], connected: state.connected }),
  Library: ({ focused }: { focused: string | null }) => <p>Library at {focused ?? "start"}</p>,
  SongGrid: ({ onChoose }: { onChoose: (entry: object) => void }) => (
    <button
      onClick={() => {
        onChoose({ videoId: "song" });
      }}
    >
      Song
    </button>
  ),
  AddSong: ({ onSelect }: { onSelect: (videoId: string) => void }) => (
    <button
      onClick={() => {
        onSelect("added");
      }}
    >
      Show
    </button>
  ),
}));
vi.mock("./domains/phones", () => ({ usePhones: () => ({}), InvitePhones: () => null }));
vi.mock("./domains/sounds", () => ({ useSounds: () => vi.fn() }));
vi.mock("./domains/settings", () => ({
  useSound: () => ({ sound: {} }),
  mixOf: () => ({}),
  SoundPanel: () => <p>Volumes</p>,
}));
vi.mock("./domains/playing", () => ({
  addSinger: () => [],
  SongPreview: () => null,
  Round: ({ onLeave, onMenu }: { onLeave: () => void; onMenu: () => void }) => (
    <>
      <button onClick={onLeave}>Leave</button>
      <button onClick={onMenu}>Menu</button>
    </>
  ),
}));

beforeEach(() => {
  state.control = "active";
  state.connected = true;
  respondWith(() => Promise.resolve(Response.json({ queue: true, worker: true })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function respondWith(response: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(response));
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}

it.each([
  [{ queue: true, worker: false }, "The worker is not running. New songs cannot be prepared."],
  [{ queue: false, worker: false }, "The job queue is unavailable. New songs cannot be prepared."],
])("describes %o", async (health, message) => {
  respondWith(() => Promise.resolve(Response.json(health)));
  render(<App />);
  expect((await screen.findByRole("alert")).textContent).toBe(message);
});

it.each([
  ["a network failure", () => Promise.reject(new TypeError("offline"))],
  ["a server error", () => Promise.resolve(new Response(null, { status: 500 }))],
])("reports %s", async (_name, response) => {
  respondWith(response);
  render(<App />);
  expect(await screen.findByText("The application does not respond.")).toBeTruthy();
});

it("reports a lost connection", () => {
  state.connected = false;
  render(<App />);
  expect(screen.getByText("Connection lost. Reconnecting…")).toBeTruthy();
});

it("steps back while another tab controls the game", () => {
  state.control = "busy";
  render(<App />);
  expect(screen.getByRole("status").textContent).toMatch(/already open in another tab/);
  expect(screen.queryByRole("navigation")).toBeNull();
});

it("starts on the first menu item and returns with Escape", () => {
  render(<App />);
  const play = screen.getByRole("button", { name: /^Play/ });
  expect(document.activeElement).toBe(play);
  click(/^Add song/);
  expect(screen.getByRole("heading", { name: "Add song" })).toBeTruthy();
  click("Show");
  expect(screen.getByText("Library at added")).toBeTruthy();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByRole("navigation")).toBeTruthy();
});

it("returns to the song choice after a round", () => {
  render(<App />);
  click(/^Play/);
  click("Song");
  click("Leave");
  expect(screen.getByRole("heading", { name: "Choose a song" })).toBeTruthy();
  click("Song");
  click("Menu");
  expect(screen.getByRole("navigation")).toBeTruthy();
  click(/^Settings/);
  expect(screen.getByText("Volumes")).toBeTruthy();
});
