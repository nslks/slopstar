import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Entry } from "./domain/entry";
import { entry } from "./fakes";
import { Library } from "./Library";
import { SongGrid } from "./SongGrid";

const READY = entry({ videoId: "r", title: "Ready", status: "ready", durationMs: 61_000 });
const FAILED = entry({ videoId: "f", title: "Broken", status: "failed", error: "network_error" });
let answers: Response[];
let requests: { method: string; path: string; body: unknown }[];
const choose = vi.fn();

beforeEach(() => {
  answers = [];
  requests = [];
  choose.mockReset();
  // jsdom knows the element but not its methods.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("fetch", (path: string, { method, body }: { method: string; body: string }) => {
    requests.push({ method, path, body: JSON.parse(body) });
    return Promise.resolve(answers.shift() ?? new Response(null, { status: 500 }));
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const preview = (videoId: string) => <span>Preview of {videoId}</span>;

function grid(entries: Entry[] | null) {
  return <SongGrid entries={entries} action="Sing" playable preview={preview} onChoose={choose} />;
}

function library(...entries: Entry[]) {
  return <Library entries={entries} preview={preview} onSing={choose} />;
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function fill(name: string, value: string) {
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
}

function wait(milliseconds: number) {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
}

const tiles = () => screen.queryAllByRole("listitem").map((item) => item.textContent);

it("offers only ready songs for singing and picks one at random", () => {
  render(grid([READY, FAILED]));
  expect(tiles()).toEqual(["ReadyBand1:01"]);
  click("Sing Ready by Band");
  click("Random song");
  expect(choose.mock.calls).toEqual([[READY], [READY]]);
});

it("explains loading, an empty library and a search without results", () => {
  const { rerender } = render(grid(null));
  expect(screen.getByText("Loading songs…")).toBeTruthy();
  rerender(grid([FAILED]));
  expect(screen.getByText("No song is ready yet. Add one first.")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Random song" }).disabled).toBe(
    true,
  );
  rerender(grid([READY]));
  fill("Search", "nothing like it");
  expect(screen.getByText("No song matches.")).toBeTruthy();
});

it("sorts the shown songs", () => {
  render(library(READY, FAILED));
  fill("Sort by", "title");
  expect(tiles().map((text) => text.slice(0, 5))).toEqual(["BBrok", "Ready"]);
});

it("previews a song only while the focus rests on it", () => {
  vi.useFakeTimers();
  render(library(READY, FAILED));
  const tile = screen.getByRole("button", { name: "Manage Ready by Band" });
  fireEvent.focus(tile);
  wait(1900);
  expect(screen.queryByText("Preview of r")).toBeNull();
  wait(200);
  expect(screen.getByText("Preview of r")).toBeTruthy();
  fireEvent.blur(tile);
  expect(screen.queryByText("Preview of r")).toBeNull();
  fireEvent.focus(screen.getByRole("button", { name: "Manage Broken by Band" }));
  wait(3000);
  expect(screen.queryByText("Preview of f")).toBeNull();
});

it("corrects the names of a song", async () => {
  render(library(READY));
  click("Manage Ready by Band");
  click("Swap title and artist");
  fill("Artist", "Singer");
  answers.push(Response.json(READY));
  click("Save");
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(requests).toEqual([
    { method: "PATCH", path: "/api/library/entries/r", body: { title: "Band", artist: "Singer" } },
  ]);
});

it("deletes a song only after a confirmation", async () => {
  render(library(READY));
  click("Manage Ready by Band");
  click("Delete");
  click("Keep song");
  expect(requests).toEqual([]);
  click("Delete");
  answers.push(Response.json({ detail: "now_playing" }, { status: 409 }));
  click("Delete permanently");
  expect((await screen.findByRole("alert")).textContent).toMatch(/being played/);
  answers.push(new Response(null, { status: 204 }));
  click("Delete permanently");
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(requests.map(({ method }) => method)).toEqual(["DELETE", "DELETE"]);
});

it("explains a failure and retries the song", async () => {
  render(library(FAILED));
  click("Manage Broken by Band");
  expect(screen.queryByRole("button", { name: "Sing" })).toBeNull();
  answers.push(Response.json(entry(), { status: 202 }));
  click("Try again");
  await waitFor(() => {
    expect(requests.map(({ path }) => path)).toEqual(["/api/library/entries/f/retry"]);
  });
});

it("sings a ready song from the library", () => {
  render(library(READY));
  click("Manage Ready by Band");
  click("Sing");
  expect(choose).toHaveBeenCalledWith(READY);
});
