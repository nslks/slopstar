import type { Note } from "@slopstar/game-engine";

import {
  AHEAD_MS,
  BEHIND_MS,
  centerOf,
  nearestOctave,
  placeNote,
  REACH,
  visibleNotes,
} from "./domain/lane";
import type { Performance } from "./domain/performance";

const GOLD = "#ffc400";
const TARGET = "rgb(255 255 255 / 45%)";
const CURSOR = "rgb(255 255 255 / 80%)";

/** Draw the targets, hits and sung pitch of one singer. Returns the smoothed center. */
export function drawLane(
  canvas: HTMLCanvasElement,
  notes: readonly Note[],
  performance: Performance,
  positionMs: number,
  color: string,
  previousCenter: number | null,
): number | null {
  const context = canvas.getContext("2d");
  if (!context) return previousCenter;
  const scale = window.devicePixelRatio;
  const width = Math.round(canvas.clientWidth * scale);
  const height = Math.round(canvas.clientHeight * scale);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  context.clearRect(0, 0, width, height);

  const x = (ms: number) => ((ms - positionMs + BEHIND_MS) / (BEHIND_MS + AHEAD_MS)) * width;
  context.fillStyle = CURSOR;
  context.fillRect(x(positionMs) - scale, 0, 2 * scale, height);

  const [first, end] = visibleNotes(notes, positionMs);
  const target = centerOf(notes.slice(first, end));
  if (target === null) return previousCenter;
  // Glide to a new center, so the lane does not jump between phrases.
  const center = previousCenter === null ? target : previousCenter + (target - previousCenter) / 20;
  const row = height / (2 * REACH + 1);
  const y = (pitch: number) => height / 2 - (pitch - center) * row;
  const bar = Math.max(row * 1.6, 6 * scale);

  const box = (startMs: number, endMs: number, pitch: number) => {
    context.beginPath();
    const left = x(startMs);
    context.roundRect(left, y(pitch) - bar / 2, Math.max(x(endMs) - left, 1), bar, bar / 3);
  };
  for (let index = first; index < end; index += 1) {
    const note = notes[index];
    if (!note) continue;
    const pitch = placeNote(note.pitch, center);
    box(note.startMs, note.endMs, pitch);
    context.fillStyle = note.golden ? "rgb(255 196 0 / 45%)" : TARGET;
    context.fill();
    context.fillStyle = note.golden ? GOLD : color;
    for (const hit of performance.scorer.hitsOf(index)) {
      box(hit.startMs, hit.endMs, pitch);
      context.fill();
    }
    if (note.golden) {
      box(note.startMs, note.endMs, pitch);
      context.strokeStyle = GOLD;
      context.lineWidth = 2 * scale;
      context.stroke();
    }
  }

  context.fillStyle = color;
  let current = first;
  for (const { startMs, endMs, pitch } of performance.trace) {
    if (pitch === null || endMs < positionMs - BEHIND_MS) continue;
    while (current < end - 1 && (notes[current]?.endMs ?? Infinity) <= startMs) current += 1;
    const reference = placeNote(notes[current]?.pitch ?? center, center);
    const sung = nearestOctave(pitch, reference);
    const left = x(startMs);
    context.fillRect(left, y(sung) - 1.5 * scale, x(endMs) - left + scale, 3 * scale);
  }
  return center;
}
