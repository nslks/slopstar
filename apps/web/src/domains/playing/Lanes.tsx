import type { Song } from "@slopstar/game-engine";
import { useEffect, useRef } from "react";

import { justFinished, praise } from "./domain/lane";
import type { Performance } from "./domain/performance";
import type { Singer } from "./domain/singers";
import { drawLane } from "./drawLane";

export interface Act {
  singer: Singer;
  performance: Performance;
}

interface Props {
  acts: readonly Act[];
  song: Song;
  position: () => number;
}

/** One lane goes below the video, two to each side and four in pairs. */
export function Lanes({ acts, song, position }: Props) {
  const above = acts.length === 1 ? 0 : Math.ceil(acts.length / 2);
  const lane = (act: Act) => (
    <Lane key={act.singer.slot} act={act} song={song} position={position} />
  );
  return (
    <>
      <div className="lanes">{acts.slice(0, above).map(lane)}</div>
      <div className="lanes below">{acts.slice(above).map(lane)}</div>
    </>
  );
}

/** Draws outside React, because everything here changes with every frame. */
function Lane({ act, song, position }: Omit<Props, "acts"> & { act: Act }) {
  const { singer, performance } = act;
  const canvas = useRef<HTMLCanvasElement>(null);
  const points = useRef<HTMLSpanElement>(null);
  const feedback = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let center: number | null = null;
    let frame = requestAnimationFrame(function draw() {
      const now = position();
      if (canvas.current) {
        const color = getComputedStyle(canvas.current).color;
        center = drawLane(canvas.current, song.notes, performance, now, color, center);
      }
      setText(points.current, String(performance.scorer.score.points));
      const line = justFinished(song.lines, now);
      const share = line && performance.scorer.shareOf(line);
      setText(feedback.current, share === null ? "" : praise(share));
      frame = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [performance, song, position]);

  return (
    <section className="lane" data-slot={singer.slot} aria-label={`Lane of ${singer.name}`}>
      <p>
        <strong>{singer.name}</strong>
        <span ref={feedback} />
        <span ref={points} data-testid="points">
          0
        </span>
      </p>
      <canvas ref={canvas} />
    </section>
  );
}

function setText(element: HTMLElement | null, text: string) {
  if (element && element.textContent !== text) element.textContent = text;
}
