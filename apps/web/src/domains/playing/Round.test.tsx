import type { Song } from "@slopstar/game-engine";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Reading, Snapshot } from "../microphones";
import type { Phone, PhoneHost } from "../phones";
import type { Mix } from "../settings";
import type { Cue } from "../sounds";
import type { Singer } from "./domain/singers";
import { Round } from "./Round";

const microphones = {
  select: vi.fn(),
  setVolume: vi.fn(),
  attach: vi.fn(),
  detach: vi.fn(),
  reconnect: vi.fn(),
  requestAccess: vi.fn(() => Promise.resolve()),
  level: () => 0.1,
  listen: vi.fn<(hear: Hear) => () => void>(),
};
type Hear = (deviceId: string, reading: Reading, now: number) => void;
let hear: Hear | null;

let snapshot: Snapshot;
const host = { assign: vi.fn(), dismiss: vi.fn(), delay: () => 0.1 };
let phones: Phone[];
vi.mock("../microphones", () => ({
  useMicrophones: () => [microphones, snapshot],
  isRemote: (id: string) => id.startsWith("remote:"),
}));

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

const onCue = vi.fn<(cue: Cue) => void>();
const onMenu = vi.fn();
let mix: Mix;

const play = vi.fn<() => Promise<void>>();
const pause = vi.fn<() => void>();

beforeEach(() => {
  hear = null;
  phones = [];
  host.assign.mockReset();
  host.dismiss.mockReset();
  microphones.attach.mockReset();
  microphones.detach.mockReset();
  onCue.mockReset();
  mix = { backing: 0.8, vocals: 0.2, microphones: [0.5, 0, 0.1, 0.1], effects: 0, menuMusic: 0 };
  // jsdom knows the element but not its methods.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  microphones.listen.mockImplementation((listener) => {
    hear = listener;
    return () => {
      hear = null;
    };
  });
  snapshot = {
    access: "granted",
    devices: [
      { id: "usb", label: "USB one" },
      { id: "usb2", label: "USB two" },
    ],
    inputs: { usb: "open" },
    muted: [],
    delay: 0.03,
  };
  vi.useFakeTimers();
  play.mockReset().mockResolvedValue();
  pause.mockReset();
  // jsdom has no media playback and no canvas.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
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
    return (
      <Round
        entry={ENTRY}
        singers={singers}
        mix={mix}
        sound={<input aria-label="Volume" />}
        phones={{ host: host as unknown as PhoneHost, phones }}
        invitePhones={null}
        onSingers={setSingers}
        onCue={onCue}
        onLeave={onLeave}
        onMenu={onMenu}
      />
    );
  }
  const { container, rerender } = render(<Page />);
  await act(() => vi.advanceTimersByTimeAsync(0));
  const [backing] = container.querySelectorAll("audio");
  return {
    onLeave,
    backing: backing as HTMLAudioElement,
    update: (next: Snapshot) => {
      snapshot = next;
      rerender(<Page />);
    },
  };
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
  expect(screen.getByRole("heading", { name: "Results" })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Sing again" }));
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
  press("Choose another song");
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
  press("Choose another song");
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
  snapshot = { ...snapshot, access, devices: [], inputs: {} };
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

/** Sing for one second from a position. The audio clock runs 100 seconds ahead. */
function sing(backing: HTMLAudioElement, from: number, pitch: number | null, deviceId = "usb") {
  for (let step = 0; step < 100; step += 1) {
    const start = from + step / 100;
    backing.currentTime = start + 0.01;
    act(() => {
      hear?.(
        deviceId,
        { start: start + 100, end: start + 100.01, pitch, level: 0.3 },
        start + 100.01,
      );
    });
  }
}

const points = () => screen.getAllByTestId("points").map(({ textContent }) => textContent);

it("scores while playing, keeps the points over a pause and clears them on restart", async () => {
  const { backing } = await open();
  press("Start");
  await wait(3000);
  sing(backing, 1, 72);
  await wait(50);
  expect(points()).toEqual(["10"]);
  press("Pause");
  expect(hear).toBeNull();
  press("Resume");
  sing(backing, 1, 72);
  await wait(50);
  expect(points()).toEqual(["10"]);
  fireEvent.ended(backing);
  const cells = screen.getAllByRole("cell").map(({ textContent }) => textContent);
  expect(cells).toEqual(["1", "Ada", "10", "100%", "0 of 0", "Normal"]);
  press("Sing again");
  await wait(3050);
  expect(points()).toEqual(["0"]);
});

const DUET: Singer[] = [SINGER, { slot: 1, name: "Bob", deviceId: "usb2", difficulty: "hard" }];

it("ranks several singers by their own microphone", async () => {
  snapshot = { ...snapshot, inputs: { usb: "open", usb2: "open" } };
  const { backing } = await open(vi.fn(), DUET);
  press("Start");
  await wait(3000);
  sing(backing, 1, 60, "usb2");
  fireEvent.ended(backing);
  const rows = screen.getAllByRole("row").slice(1);
  expect(rows.map(({ textContent }) => textContent)).toEqual([
    "1Bob · Winner10100%0 of 0Hard",
    "2Ada00%0 of 0Normal",
  ]);
});

it("pauses when a microphone is lost and continues without its singer", async () => {
  const both: Snapshot = { ...snapshot, inputs: { usb: "open", usb2: "open" } };
  snapshot = both;
  const { backing, update } = await open(vi.fn(), DUET);
  press("Start");
  await wait(3000);
  sing(backing, 1, 60);
  update({ ...both, inputs: { usb: "open", usb2: "lost" } });
  expect(screen.getByText("Paused")).toBeTruthy();
  const resume = () => screen.getByRole<HTMLButtonElement>("button", { name: "Resume" });
  expect(resume().disabled).toBe(true);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByText("Paused")).toBeTruthy();
  press("Reconnect Bob");
  expect(microphones.reconnect).toHaveBeenCalledWith("usb2");
  press("Continue without Bob");
  expect(resume().disabled).toBe(false);
  press("Resume");
  await wait(50);
  expect(points()).toEqual(["10"]);
});

it("does not offer to continue without the last singer", async () => {
  const { update } = await open();
  press("Start");
  await wait(3000);
  update({ ...snapshot, inputs: { usb: "lost" } });
  expect(screen.getByRole("button", { name: "Reconnect Ada" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Continue without Ada" })).toBeNull();
  update({ ...snapshot, inputs: { usb: "open" } });
  press("Resume");
  expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
});

it("plays cues for the countdown, golden notes and the end", async () => {
  const golden = { ...SONG, notes: SONG.notes.map((note) => ({ ...note, golden: true })) };
  vi.mocked(fetch).mockResolvedValue(Response.json(golden));
  const { backing } = await open();
  press("Start");
  await wait(3000);
  expect(onCue.mock.calls.flat()).toEqual(["countdown", "countdown", "countdown", "go"]);
  sing(backing, 1, 60);
  fireEvent.ended(backing);
  expect(onCue.mock.calls.flat().slice(4)).toEqual(["golden", "victory"]);
  press("Main menu");
  expect(onMenu).toHaveBeenCalledOnce();
});

it("applies volumes at once and keeps the pause while the sound dialog is open", async () => {
  const { backing, update } = await open();
  expect(backing.volume).toBe(0.8);
  expect(microphones.setVolume).toHaveBeenLastCalledWith("usb", 0.5);
  press("Start");
  await wait(3000);
  press("Pause");
  press("Sound");
  mix = { ...mix, backing: 0.1, microphones: [0] };
  update(snapshot);
  expect(backing.volume).toBe(0.1);
  expect(microphones.setVolume).toHaveBeenLastCalledWith("usb", 0);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByText("Paused")).toBeTruthy();
  press("Close");
  expect(screen.queryByLabelText("Volume")).toBeNull();
  expect(screen.getByText("Paused")).toBeTruthy();
});

it("explains why a voice is no longer audible", async () => {
  snapshot = { ...snapshot, muted: ["usb"] };
  await open();
  expect(screen.getByRole("alert").textContent).toMatch(/no longer play Ada.*Microphone 1/);
  expect(screen.getByText(/about 30 ms late/)).toBeTruthy();
});

it("keeps one timer and one listener over repeated pauses and restarts", async () => {
  let listeners = 0;
  microphones.listen.mockImplementation((listener) => {
    hear = listener;
    listeners += 1;
    return () => {
      listeners -= 1;
    };
  });
  await open();
  press("Start");
  await wait(1500);
  press("Choose another song");
  cleanup();
  await open();
  press("Start");
  await wait(3000);
  for (let round = 0; round < 5; round += 1) {
    press("Pause");
    expect(listeners).toBe(0);
    await wait(2000);
    press("Resume");
    expect(listeners).toBe(1);
  }
  for (let round = 0; round < 3; round += 1) {
    onCue.mockReset();
    press("Restart");
    await wait(3000);
    expect(onCue.mock.calls.flat()).toEqual(["countdown", "countdown", "countdown", "go"]);
    expect(listeners).toBe(1);
  }
});

const stream = {} as MediaStream;
const PHONE: Phone = { id: "remote:1", name: "Cleo", muted: false, stream };

it("seats phones in free places and keeps their voices off the speakers", async () => {
  phones = [PHONE, { ...PHONE, id: "remote:2", name: "Dan" }];
  await open();
  expect(microphones.attach).toHaveBeenCalledTimes(2);
  const names = screen.getAllByLabelText<HTMLInputElement>("Name").map(({ value }) => value);
  expect(names).toEqual(["Ada", "Cleo", "Dan"]);
  expect(host.assign).toHaveBeenCalledWith("remote:1", { kind: "seated", slot: 1, name: "Cleo" });
  expect(microphones.setVolume).toHaveBeenCalledWith("usb", 0.5);
  expect(microphones.setVolume).toHaveBeenCalledWith("remote:1", 0);
  press("Remove Cleo");
  expect(host.dismiss).toHaveBeenCalledWith("remote:1");
});

it("tells a phone when all places are taken", async () => {
  phones = [PHONE];
  const all = ([0, 1, 2, 3] as const).map((slot) => ({
    ...SINGER,
    slot,
    deviceId: `usb${String(slot)}`,
  }));
  await open(vi.fn(), all);
  expect(host.assign).toHaveBeenCalledWith("remote:1", { kind: "full" });
});

it("pauses for a lost phone and gives its place back after a new start of its page", async () => {
  phones = [PHONE];
  snapshot = { ...snapshot, inputs: { "remote:1": "open" } };
  const { backing, update } = await open(vi.fn(), [
    { ...SINGER, name: "Cleo", deviceId: "remote:1" },
  ]);
  press("Start");
  await wait(3000);
  sing(backing, 1, 60, "remote:1");
  phones = [{ ...PHONE, stream: null }];
  update({ ...snapshot, inputs: { "remote:1": "lost" } });
  expect(microphones.detach).toHaveBeenCalledWith("remote:1");
  expect(screen.getByText("Paused")).toBeTruthy();
  phones = [
    { ...PHONE, stream: null },
    { ...PHONE, id: "remote:2" },
  ];
  update({ ...snapshot, inputs: { "remote:1": "lost", "remote:2": "open" } });
  expect(microphones.select).toHaveBeenLastCalledWith(["remote:2"]);
  press("Resume");
  await wait(50);
  expect(points()).toEqual(["10"]);
  sing(backing, 1, 60, "remote:2");
  expect(host.assign).toHaveBeenLastCalledWith("remote:2", {
    kind: "seated",
    slot: 0,
    name: "Cleo",
  });
});
