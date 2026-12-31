import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AddSong } from "./AddSong";
import { entry } from "./fakes";

const LINK = "https://youtu.be/abcdefghi-_";
let answers: (Response | Error)[];
let requests: { path: string; body: unknown }[];
const onSelect = vi.fn();

beforeEach(() => {
  answers = [];
  requests = [];
  onSelect.mockReset();
  vi.stubGlobal("fetch", (path: string, options: { body: string }) => {
    requests.push({ path, body: JSON.parse(options.body) });
    const answer = answers.shift() ?? new Error("Unexpected request");
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  });
  render(
    <AddSong
      entries={[
        entry({ title: "Running", status: "processing", stage: "retrieve", progress: 0.42 }),
        entry({ videoId: "bbbbbbbbbbb", title: "Finished", status: "ready" }),
      ]}
      onSelect={onSelect}
    />,
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function field(name: string): HTMLInputElement {
  return screen.getByLabelText(name);
}

function type(name: string, value: string) {
  fireEvent.change(field(name), { target: { value } });
}

function submit() {
  const form = field("YouTube link").form;
  if (!form) throw new Error("Missing form");
  fireEvent.submit(form);
}

function check(answer: Response | Error) {
  answers.push(answer);
  type("YouTube link", LINK);
  submit();
}

const suggested = () =>
  Response.json({
    videoId: "abcdefghi-_",
    suggestion: { title: "Suggested", artist: "Band" },
    existing: null,
  });

it("adds a song with a corrected title", async () => {
  check(suggested());
  expect((await screen.findByLabelText<HTMLInputElement>("Title")).value).toBe("Suggested");
  expect(document.activeElement).toBe(field("Title"));
  type("Title", "Corrected");
  answers.push(Response.json(entry({ title: "Corrected" }), { status: 201 }));
  submit();
  expect(await screen.findByText("“Corrected” was added.")).toBeTruthy();
  expect(requests).toEqual([
    { path: "/api/library/preview", body: { url: LINK } },
    { path: "/api/library/entries", body: { url: LINK, title: "Corrected", artist: "Band" } },
  ]);
  expect(field("YouTube link").value).toBe("");
  expect(document.activeElement).toBe(field("YouTube link"));
});

it("asks for both names without a suggestion", async () => {
  check(Response.json({ videoId: "abcdefghi-_", suggestion: null, existing: null }));
  expect(await screen.findByText(/reports no title/)).toBeTruthy();
  expect([field("Title").value, field("Artist").value]).toEqual(["", ""]);
});

it("points to a song that already exists", async () => {
  check(Response.json({ videoId: "abcdefghi-_", suggestion: null, existing: entry() }));
  expect(await screen.findByText("“Song” is already in your library.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show it" }));
  expect(onSelect).toHaveBeenCalledWith("abcdefghi-_");
});

it("points to a song that was added in the meantime", async () => {
  check(suggested());
  await screen.findByLabelText("Title");
  answers.push(Response.json(entry(), { status: 200 }));
  submit();
  expect(await screen.findByText("“Song” is already in your library.")).toBeTruthy();
});

it.each([
  [Response.json({ detail: "invalid_link" }, { status: 400 }), /not a link to a YouTube video/],
  [new TypeError("offline"), /did not work/],
  [new Response("<html>", { status: 502 }), /did not work/],
])("explains a failed check and keeps the link", async (answer, message) => {
  check(answer);
  expect((await screen.findByRole("alert")).textContent).toMatch(message);
  expect(field("YouTube link").value).toBe(LINK);
});

it("cancels without adding", async () => {
  check(suggested());
  fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
  expect(screen.queryByLabelText("Title")).toBeNull();
  expect(requests).toHaveLength(1);
});

it("shows the progress of unfinished songs only", () => {
  expect(screen.getByText("Downloading video… 42%")).toBeTruthy();
  expect(screen.queryByText("Finished")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show Running" }));
  expect(onSelect).toHaveBeenCalledWith("abcdefghi-_");
});
