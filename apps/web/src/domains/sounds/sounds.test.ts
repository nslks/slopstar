import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { CUES, MUSIC, MUSIC_SECONDS } from "./domain/score";
import { Sounds } from "./sounds";

/** Test doubles, because jsdom has no Web Audio. */
class FakeParam {
  value = 1;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
  setTargetAtTime = vi.fn((value: number) => {
    this.value = value;
  });
}

class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  start = vi.fn();
  stop = vi.fn();
  connect = <T>(target: T): T => target;
}

let oscillators: FakeNode[];
let gains: FakeNode[];
let sources: FakeNode[];
let contexts: FakeContext[];

class FakeContext {
  state = "suspended";
  currentTime = 1;
  sampleRate = 48_000;
  destination = {};
  resume = vi.fn(() => {
    this.state = "running";
    return Promise.resolve();
  });
  startRendering = () => Promise.resolve({});
  constructor(channels?: number) {
    if (channels === undefined) contexts.push(this);
  }
  #add(list: FakeNode[]) {
    const node = new FakeNode();
    list.push(node);
    return node;
  }
  createOscillator = () => this.#add(oscillators);
  createGain = () => this.#add(gains);
  createBiquadFilter = () => new FakeNode();
  createBufferSource = () => this.#add(sources);
}

beforeEach(() => {
  [oscillators, gains, sources, contexts] = [[], [], [], []];
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("OfflineAudioContext", FakeContext);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it("stays silent until the first interaction and merges repeated triggers", () => {
  const sounds = new Sounds();
  sounds.cue("golden");
  expect(oscillators).toHaveLength(0);
  sounds.wake();
  sounds.cue("golden");
  sounds.cue("golden");
  expect(oscillators).toHaveLength(CUES.golden.length);
  for (const context of contexts) context.currentTime += 0.1;
  sounds.cue("golden");
  expect(oscillators).toHaveLength(2 * CUES.golden.length);
});

it("renders the music once and only when it is audible", async () => {
  const sounds = new Sounds();
  const music = () => gains[1]?.gain.value;
  sounds.setVolume(0.5, 0);
  sounds.setMusic(true);
  expect(oscillators).toHaveLength(0);
  sounds.setVolume(0.5, 0.3);
  expect(music()).toBe(0.3);
  sounds.setMusic(false);
  expect(music()).toBe(0);
  sounds.setMusic(true);
  await vi.waitFor(() => {
    expect(sources[0]?.start).toHaveBeenCalledOnce();
  });
  expect(sources).toHaveLength(1);
  expect(gains[0]?.gain.value).toBe(0.5);
});

it("keeps every note inside the loop", () => {
  for (const { at, seconds } of MUSIC) expect(at + seconds).toBeLessThanOrEqual(MUSIC_SECONDS);
});
