import type { Song } from "@slopstar/game-engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Snapshot } from "../microphones";
import type { Singer } from "./domain/singers";
import { Round } from "./Round";

const microphones = {
  select: vi.fn(),
  reconnect: vi.fn(),
  requestAccess: vi.fn(() => Promise.resolve()),
  level: () => 0.1,
};
let snapshot: Snapshot;
vi.mock("../microphones", () => ({ useMicrophones: () => [microphones, snapshot] }));

const SINGER: Singer = { slot: 0, name: "Ada", deviceId: "usb", difficulty: "normal" };

const ENTRY = { videoId: "abcdefghi-_", title: "Song", artist: "Band" };
const SONG: Song = {
  schemaVersion: 1,
  videoId: "abcdefghi-_",
  durationMs: 10_000,
  language: "en",
  lines: [
    {
      syllables: [
        { text: " Hel", startMs: 1000, endMs: 1500 },
        { text: "lo", startMs: 1500, endMs: 2000 },
      ],
    },
    { syllables: [{ text: " Bye", startMs: 3000, endMs: 4000 }] },
  ],
  notes: [{ startMs: 1000, endMs: 2000, pitch: 60, golden: false }],
  media: { video: "video.mp4", backing: "backing.m4a", vocals: "vocals.m4a" },
  provenance: { pipelineVersion: 1, models: {} },
};

const play = vi.fn<() => Promise<void>>();
const pause = vi.fn<() => void>();

beforeEach(() => {
  snapshot = {
    access: "granted",
    devices: [
      { id: "usb", label: "USB one" },
      { id: "usb2", label: "USB two" },
    ],
    inputs: { usb: "open" },
  };
  vi.useFakeTimers();
  play.mockReset().mockResolvedValue();
  pause.mockReset();
  // jsdom has no media playback.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(pause);
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json(SONG))),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(onLeave = vi.fn(), initial = [SINGER]) {
  function Page() {
    const [singers, setSingers] = useState(initial);
    return <Round entry={ENTRY} singers={singers} onSingers={setSingers} onLeave={onLeave} />;
  }
  const { container } = render(<Page />);
  await act(() => vi.advanceTimersByTimeAsync(0));
  const [backing] = container.querySelectorAll("audio");
  return { onLeave, backing: backing as HTMLAudioElement };
}

function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

it("counts down, plays and shows the results", async () => {
  const { backing } = await open();
  press("Start");
  expect(screen.getByRole("timer").textContent).toBe("3");
  await wait(2000);
  expect(screen.getByRole("timer").textContent).toBe("1");
  expect(play).not.toHaveBeenCalled();
  await wait(1000);
  expect(play).toHaveBeenCalledTimes(3);
  fireEvent.ended(backing);
  expect(screen.getByText("Finished")).toBeTruthy();
  press("Sing again");
  expect(screen.getByRole("timer")).toBeTruthy();
});

it("takes lyrics and progress from the playback position", async () => {
  const { backing } = await open();
  press("Start");
  await wait(3000);
  backing.currentTime = 1.6;
  await wait(50);
  expect(screen.getByTestId("current-line").querySelector("mark")?.textContent).toBe(" Hello");
  expect(screen.getByTestId("next-line").textContent).toBe(" Bye");
  expect(screen.getByRole<HTMLProgressElement>("progressbar").value).toBe(1600);
});

it("freezes at the position when paused and starts over on restart", async () => {
  const { backing } = await open();
  press("Start");
  await wait(3000);
  backing.currentTime = 1.2;
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByText("Paused")).toBeTruthy();
  expect(pause).toHaveBeenCalled();
  press("Resume");
  expect(backing.currentTime).toBe(1.2);
  press("Restart");
  expect(backing.currentTime).toBe(0);
  expect(screen.getByRole("timer").textContent).toBe("3");
});

it("leaves during the countdown without starting", async () => {
  const { onLeave } = await open();
  press("Start");
  press("Back to the library");
  expect(onLeave).toHaveBeenCalledOnce();
  await wait(5000);
  expect(play).not.toHaveBeenCalled();
});

it.each([
  ["a missing song", Response.json({ detail: "unknown_song" }, { status: 404 })],
  ["a newer song format", Response.json({ ...SONG, schemaVersion: 2 })],
])("explains %s and offers the way back", async (_, response) => {
  vi.mocked(fetch).mockResolvedValue(response);
  const { onLeave } = await open();
  expect(screen.getByRole("alert").textContent).toBe("This song cannot be played.");
  press("Back to the library");
  expect(onLeave).toHaveBeenCalledOnce();
});

it("explains playback that the browser refuses", async () => {
  play.mockRejectedValue(new Error("refused"));
  await open();
  press("Start");
  await wait(3000);
  expect(screen.getByRole("alert")).toBeTruthy();
});

function startButton(): HTMLButtonElement {
  return screen.getByRole("button", { name: "Start" });
}

it("offers every microphone to one singer only", async () => {
  await open();
  expect(startButton().disabled).toBe(false);
  press("Add singer");
  expect(startButton().disabled).toBe(true);
  expect(screen.getByText("Every singer needs a working microphone.")).toBeTruthy();
  const [, second] = screen.getAllByLabelText<HTMLSelectElement>("Microphone");
  const taken = [...(second?.options ?? [])].map(({ text, disabled }) => [text, disabled]);
  expect(taken).toEqual([
    ["Choose…", false],
    ["USB one", true],
    ["USB two", false],
  ]);
  if (second) fireEvent.change(second, { target: { value: "usb2" } });
  expect(microphones.select).toHaveBeenLastCalledWith(["usb", "usb2"]);
  press("Remove Player 2");
  expect(startButton().disabled).toBe(false);
});

it.each([
  ["denied", /blocks microphones/],
  ["missing", /No microphone was found/],
  ["unknown", /needs your permission/],
] as const)("offers a way out when access is %s", async (access, text) => {
  snapshot = { access, devices: [], inputs: {} };
  await open();
  expect(screen.getByText(text)).toBeTruthy();
  expect(startButton().disabled).toBe(true);
  press("Allow microphones");
  expect(microphones.requestAccess).toHaveBeenCalled();
});

it("keeps a disconnected microphone visible and offers to try again", async () => {
  snapshot = { ...snapshot, devices: [], inputs: { usb: "lost" } };
  await open();
  expect(screen.getByRole("option", { name: "Disconnected" })).toBeTruthy();
  expect(startButton().disabled).toBe(true);
  press("Try again");
  expect(microphones.reconnect).toHaveBeenCalledWith("usb");
});
