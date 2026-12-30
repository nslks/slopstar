import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Playback, type Tracks } from "./playback";

let tracks: Tracks;
let playback: Playback;

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
  tracks = {
    backing: document.createElement("audio"),
    vocals: document.createElement("audio"),
    video: document.createElement("video"),
  };
  playback = new Playback(tracks);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function place(backing: number, vocals: number, video: number) {
  tracks.backing.currentTime = backing;
  tracks.vocals.currentTime = vocals;
  tracks.video.currentTime = video;
}

it("leaves small differences alone", () => {
  place(10, 10.02, 9.95);
  playback.follow(1000);
  expect([tracks.vocals.currentTime, tracks.video.currentTime]).toEqual([10.02, 9.95]);
});

it("corrects drift towards the backing track and waits before correcting again", () => {
  place(10, 10.2, 9);
  playback.follow(1000);
  expect([tracks.vocals.currentTime, tracks.video.currentTime]).toEqual([10, 10]);
  place(10, 10.2, 10);
  playback.follow(1100);
  expect(tracks.vocals.currentTime).toBe(10.2);
  playback.follow(1600);
  expect(tracks.vocals.currentTime).toBe(10);
});

it("aligns every track on pause and rewind", () => {
  place(10, 10.02, 9.95);
  playback.pause();
  expect([tracks.vocals.currentTime, tracks.video.currentTime]).toEqual([10, 10]);
  playback.rewind();
  const { backing, vocals, video } = tracks;
  expect([backing, vocals, video].map((track) => track.currentTime)).toEqual([0, 0, 0]);
});
