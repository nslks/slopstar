import { expect, it } from "vitest";

import { advance, type Phase, type RoundEvent } from "./round";

function play(...events: RoundEvent[]): Phase {
  return events.reduce<Phase>(advance, "lobby");
}

it.each<[RoundEvent[], Phase]>([
  [["start"], "countdown"],
  [["start", "countdownEnded"], "playing"],
  [["start", "countdownEnded", "pause"], "paused"],
  [["start", "countdownEnded", "pause", "resume"], "playing"],
  [["start", "countdownEnded", "pause", "restart"], "countdown"],
  [["start", "countdownEnded", "songEnded"], "results"],
  [["start", "countdownEnded", "songEnded", "restart"], "countdown"],
  [["start", "countdownEnded", "pause", "leave"], "left"],
])("%j leads to %s", (events, phase) => {
  expect(play(...events)).toBe(phase);
});

it.each<[RoundEvent[], Phase]>([
  [["pause"], "lobby"],
  [["songEnded"], "lobby"],
  [["start", "pause"], "countdown"],
  [["start", "countdownEnded", "countdownEnded"], "playing"],
  [["start", "countdownEnded", "pause", "songEnded"], "paused"],
  [["leave", "start"], "left"],
])("%j ignores the event that does not apply", (events, phase) => {
  expect(play(...events)).toBe(phase);
});
