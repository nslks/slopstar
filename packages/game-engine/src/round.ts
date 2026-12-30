/** The phases of a round. See docs/architecture/audio-engine.md. */
export type Phase = "lobby" | "countdown" | "playing" | "paused" | "results" | "left";

export type RoundEvent =
  "start" | "countdownEnded" | "pause" | "resume" | "restart" | "songEnded" | "leave";

const TRANSITIONS: Record<Phase, Partial<Record<RoundEvent, Phase>>> = {
  lobby: { start: "countdown", leave: "left" },
  countdown: { countdownEnded: "playing", leave: "left" },
  playing: { pause: "paused", restart: "countdown", songEnded: "results", leave: "left" },
  paused: { resume: "playing", restart: "countdown", leave: "left" },
  results: { restart: "countdown", leave: "left" },
  left: {},
};

/** Return the next phase, or the same one if the event does not apply now. */
export function advance(phase: Phase, event: RoundEvent): Phase {
  return TRANSITIONS[phase][event] ?? phase;
}
