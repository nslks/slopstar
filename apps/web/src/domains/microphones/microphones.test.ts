import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Microphones } from "./microphones";

/** Test doubles, because jsdom has no media devices and no Web Audio. */
class FakeTrack {
  readyState = "live";
  onended: (() => void) | null = null;
  stop = vi.fn();
  getSettings = () => ({ latency: 0.01 });
}

class FakeNode {
  static instances: FakeNode[] = [];
  gain = {
    value: 0,
    setTargetAtTime: (value: number) => {
      this.gain.value = value;
    },
  };
  port: { onmessage: ((event: { data: unknown }) => void) | null } = { onmessage: null };
  constructor() {
    FakeNode.instances.push(this);
  }
  connect = <T>(target: T): T => target;
  disconnect = vi.fn();
}

const addModule = vi.fn<() => Promise<void>>();
const closeContext = vi.fn(() => Promise.resolve());

class FakeContext {
  currentTime = 5;
  destination = {};
  audioWorklet = { addModule };
  createMediaStreamSource = () => new FakeNode();
  baseLatency = 0.005;
  outputLatency = 0.02;
  createGain = () => new FakeNode();
  resume = () => Promise.resolve();
  close = closeContext;
}

const getUserMedia = vi.fn<(constraints: MediaStreamConstraints) => Promise<unknown>>();
const enumerateDevices = vi.fn<() => Promise<unknown[]>>();
let tracks: FakeTrack[];

function input(deviceId: string, label = deviceId) {
  return { kind: "audioinput", deviceId, label };
}

beforeEach(() => {
  tracks = [];
  FakeNode.instances = [];
  addModule.mockReset().mockResolvedValue();
  closeContext.mockClear();
  getUserMedia.mockReset().mockImplementation(() => {
    const track = new FakeTrack();
    tracks.push(track);
    return Promise.resolve({ getTracks: () => [track], getAudioTracks: () => [track] });
  });
  enumerateDevices.mockReset().mockResolvedValue([input("a"), input("b")]);
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("AudioWorkletNode", FakeNode);
  vi.stubGlobal("DynamicsCompressorNode", FakeNode);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia, enumerateDevices } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function opened(...ids: string[]): Promise<Microphones> {
  const microphones = new Microphones();
  microphones.select(ids);
  await vi.waitFor(() => {
    expect(Object.values(microphones.snapshot().inputs)).toEqual(ids.map(() => "open"));
  });
  return microphones;
}

it("asks for access, releases the test input and lists real inputs only", async () => {
  enumerateDevices.mockResolvedValue([
    input("default", "Default"),
    input("a", "USB"),
    { kind: "videoinput", deviceId: "camera", label: "Camera" },
  ]);
  const microphones = new Microphones();
  await microphones.requestAccess();
  expect(tracks[0]?.stop).toHaveBeenCalled();
  expect(microphones.snapshot()).toMatchObject({
    access: "granted",
    devices: [{ id: "a", label: "USB" }],
  });
});

it.each([
  ["NotAllowedError", "denied"],
  ["NotFoundError", "missing"],
])("explains %s and recovers", async (name, access) => {
  getUserMedia.mockRejectedValueOnce(new DOMException("", name));
  const microphones = new Microphones();
  await microphones.requestAccess();
  expect(microphones.snapshot().access).toBe(access);
  await microphones.requestAccess();
  expect(microphones.snapshot().access).toBe("granted");
});

it("does not claim access while the browser hides the names", async () => {
  enumerateDevices.mockResolvedValue([input("", "")]);
  const microphones = new Microphones();
  await microphones.refresh();
  expect(microphones.snapshot()).toMatchObject({ access: "unknown", devices: [] });
});

it("opens inputs without voice processing and passes on their readings", async () => {
  const microphones = await opened("a", "b");
  expect(getUserMedia).toHaveBeenCalledWith({
    audio: {
      deviceId: { exact: "a" },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  expect(addModule).toHaveBeenCalledOnce();
  const heard = vi.fn();
  const stop = microphones.listen(heard);
  const data = { start: 4, end: 4.5, pitch: 60, level: 0.5 };
  const node = FakeNode.instances.find(({ port }) => port.onmessage);
  node?.port.onmessage?.({ data });
  stop();
  node?.port.onmessage?.({ data });
  expect(heard).toHaveBeenCalledExactlyOnceWith("a", { ...data, start: 3.99, end: 4.49 }, 5);
  expect([microphones.level("a"), microphones.level("b")]).toEqual([0.5, 0]);
});

it("closes inputs that are no longer selected", async () => {
  const microphones = await opened("a", "b");
  microphones.select(["b"]);
  expect(tracks.map(({ stop }) => stop.mock.calls.length > 0)).toEqual([true, false]);
  expect(microphones.snapshot().inputs).toEqual({ b: "open" });
  microphones.close();
  await vi.waitFor(() => {
    expect(closeContext).toHaveBeenCalledOnce();
  });
  expect(tracks[1]?.stop).toHaveBeenCalled();
});

it("releases an input that was deselected while it was opening", async () => {
  const microphones = new Microphones();
  microphones.select(["a"]);
  microphones.select([]);
  await vi.waitFor(() => {
    expect(tracks[0]?.stop).toHaveBeenCalled();
  });
  expect(microphones.snapshot().inputs).toEqual({});
});

it("reports a lost input, keeps the others and reconnects", async () => {
  const microphones = await opened("a", "b");
  tracks[0]?.onended?.();
  expect(microphones.snapshot().inputs).toEqual({ a: "lost", b: "open" });
  getUserMedia.mockRejectedValueOnce(new DOMException("", "NotFoundError"));
  microphones.reconnect("a");
  expect(microphones.snapshot().inputs["a"]).toBe("opening");
  await vi.waitFor(() => {
    expect(microphones.snapshot().inputs["a"]).toBe("lost");
  });
  microphones.reconnect("a");
  await vi.waitFor(() => {
    expect(microphones.snapshot().inputs).toEqual({ a: "open", b: "open" });
  });
});

it("can start again after the analysis failed to load", async () => {
  addModule.mockRejectedValueOnce(new Error("offline"));
  const microphones = new Microphones();
  microphones.select(["a"]);
  await vi.waitFor(() => {
    expect(microphones.snapshot().inputs).toEqual({ a: "lost" });
  });
  expect(tracks[0]?.stop).toHaveBeenCalled();
  microphones.reconnect("a");
  await vi.waitFor(() => {
    expect(microphones.snapshot().inputs).toEqual({ a: "open" });
  });
});

it("plays voices with their own volume and mutes one that howls", async () => {
  const microphones = await opened("a", "b");
  microphones.setVolume("a", 0.5);
  microphones.setVolume("b", 0.3);
  const monitors = () => FakeNode.instances.map(({ gain }) => gain.value).filter(Boolean);
  expect(monitors()).toEqual([0.5, 0.3]);
  expect(microphones.snapshot().delay).toBeCloseTo(0.035);

  const howling = FakeNode.instances.find(({ port }) => port.onmessage !== null);
  for (let start = 0; start < 3; start += 0.01) {
    howling?.port.onmessage?.({ data: { start, end: start + 0.01, pitch: 80, level: 0.6 } });
  }
  expect(microphones.snapshot().muted).toEqual(["a"]);
  expect(monitors()).toEqual([0.3]);
  // Applying the same volume again changes nothing, a new one ends the mute.
  microphones.setVolume("a", 0.5);
  expect(microphones.snapshot().muted).toEqual(["a"]);
  microphones.setVolume("a", 0.2);
  expect(microphones.snapshot().muted).toEqual([]);
  expect(monitors()).toEqual([0.2, 0.3]);
});

it("treats a remote input like a device without asking for permission", async () => {
  const microphones = new Microphones();
  const heard: number[] = [];
  microphones.listen((_, { start }) => heard.push(start));
  const track = new FakeTrack();
  const stream = {
    getTracks: () => [track],
    getAudioTracks: () => [track],
  } as unknown as MediaStream;
  const remote = { id: "remote:1", label: "Phone", stream, delay: () => 0.2 };
  const state = () => microphones.snapshot().inputs["remote:1"];
  microphones.select(["remote:1"]);
  await vi.waitFor(() => {
    expect(state()).toBe("lost");
  });
  microphones.attach(remote);
  await vi.waitFor(() => {
    expect(state()).toBe("open");
  });
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(microphones.snapshot().devices).toEqual([{ id: "remote:1", label: "Phone" }]);
  const node = FakeNode.instances.findLast(({ port }) => port.onmessage !== null);
  node?.port.onmessage?.({ data: { start: 1, end: 1.01, pitch: 60, level: 0.1 } });
  expect(heard).toEqual([0.8]);
  // It arrives too late to be heard, so there is no delay to warn about.
  microphones.setVolume("remote:1", 1);
  expect(microphones.snapshot().delay).toBeNull();
  microphones.detach("remote:1");
  expect(state()).toBe("lost");
  // The phone still needs its stream to connect again.
  expect(track.stop).not.toHaveBeenCalled();
});
