import type { Song } from "@slopstar/game-engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Round } from "./Round";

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

async function open(onLeave = vi.fn()) {
  const { container } = render(<Round entry={ENTRY} onLeave={onLeave} />);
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
