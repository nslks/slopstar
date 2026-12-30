import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { entry, FakeEventSource } from "./fakes";
import { Library } from "./Library";

const LINK = "https://youtu.be/abcdefghi-_";
let answers: (Response | Error)[];
let requests: { path: string; body: unknown }[];

const onSing = vi.fn();

beforeEach(() => {
  answers = [];
  requests = [];
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  vi.stubGlobal("fetch", (path: string, options: { body: string }) => {
    requests.push({ path, body: JSON.parse(options.body) });
    const answer = answers.shift() ?? new Error("Unexpected request");
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  });
  render(<Library onSing={onSing} />);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(...entries: ReturnType<typeof entry>[]) {
  act(() => {
    FakeEventSource.latest.send(entries);
  });
}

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
  show(entry());
  check(Response.json({ videoId: "abcdefghi-_", suggestion: null, existing: entry() }));
  expect(await screen.findByText("“Song” is already in your library.")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("listitem"));
});

it("points to a song that was added in the meantime", async () => {
  show(entry());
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

it("shows live progress, failures and a lost connection", () => {
  show();
  expect(screen.getByText("No songs yet.")).toBeTruthy();
  show(entry({ status: "processing", stage: "retrieve", progress: 0.42 }));
  expect(screen.getByText("Downloading video… 42%")).toBeTruthy();
  show(entry({ status: "failed", error: "something_new" }));
  expect(screen.getByText("Failed. Something unexpected went wrong.")).toBeTruthy();
  act(() => {
    FakeEventSource.latest.fail(0);
  });
  expect(screen.getByText("Connection lost. Reconnecting…")).toBeTruthy();
  expect(screen.getByText("Song")).toBeTruthy();
});

it("retries a failed song", async () => {
  show(entry({ status: "failed", error: "network_error" }));
  answers.push(Response.json(entry(), { status: 202 }));
  fireEvent.click(screen.getByRole("button", { name: "Try Song again" }));
  await waitFor(() => {
    expect(requests.map(({ path }) => path)).toEqual(["/api/library/entries/abcdefghi-_/retry"]);
  });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("offers only ready songs for singing", () => {
  show(entry());
  expect(screen.queryByRole("button", { name: "Sing Song" })).toBeNull();
  const ready = entry({ status: "ready" });
  show(ready);
  fireEvent.click(screen.getByRole("button", { name: "Sing Song" }));
  expect(onSing).toHaveBeenCalledWith(ready);
});
