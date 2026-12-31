import { type Difficulty, type Note, type Observation, Scorer } from "@slopstar/game-engine";

import type { Singer, Slot } from "./singers";

/** Converts times of the audio clock to song positions without passing on jitter. */
export class Timeline {
  static readonly #JUMP_MS = 50;
  static readonly #SMOOTHING = 0.05;
  #offset: number | null = null;

  /** Compare both clocks at the same moment. Call for every reading. */
  align(positionMs: number, clockMs: number): void {
    const measured = positionMs - clockMs;
    const change = this.#offset === null ? Infinity : measured - this.#offset;
    this.#offset =
      this.#offset === null || Math.abs(change) > Timeline.#JUMP_MS
        ? measured
        : this.#offset + change * Timeline.#SMOOTHING;
  }

  reset(): void {
    this.#offset = null;
  }

  positionAt(clockMs: number): number {
    return clockMs + (this.#offset ?? 0);
  }
}

/** How much of the sung pitch stays visible. */
const TRACE_MS = 4000;
/** Smaller holes come from the measurement, not from the singer. */
const GAP_MS = 5;

/** The score and the visible pitch of one singer in one round. */
export class Performance {
  readonly scorer: Scorer;
  #trace: Observation[] = [];
  #from = 0;

  constructor(notes: readonly Note[], difficulty: Difficulty) {
    this.scorer = new Scorer(notes, difficulty);
  }

  get trace(): readonly Observation[] {
    return this.#trace;
  }

  /** Ignore everything sung before this position, such as sound from before a pause. */
  continueFrom(positionMs: number): void {
    this.#from = positionMs;
  }

  hear(heard: Observation): void {
    if (heard.startMs < this.#from) return;
    const last = this.#trace.at(-1);
    const joins = last !== undefined && Math.abs(heard.startMs - last.endMs) <= GAP_MS;
    const observation = joins ? { ...heard, startMs: last.endMs } : heard;
    if (observation.endMs <= observation.startMs) return;
    this.scorer.observe(observation);
    this.#trace.push(observation);
    const oldest = observation.endMs - TRACE_MS;
    while ((this.#trace[0]?.endMs ?? Infinity) < oldest) this.#trace.shift();
  }
}

/** Performances belong to a place, so a singer keeps the points after changing the input. */
export type Performances = ReadonlyMap<Slot, Performance>;

export interface Act {
  singer: Singer;
  performance: Performance;
}

/** Every round starts with fresh scores. */
export function startPerformances(
  singers: readonly Singer[],
  notes: readonly Note[],
): Performances {
  return new Map(singers.map(({ slot, difficulty }) => [slot, new Performance(notes, difficulty)]));
}

export function actsOf(singers: readonly Singer[], performances: Performances): Act[] {
  return singers.flatMap((singer) => {
    const performance = performances.get(singer.slot);
    return performance ? [{ singer, performance }] : [];
  });
}
