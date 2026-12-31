import { useEffect, useRef } from "react";

const QUIETEST = -60;

interface Props {
  label: string;
  /** Current root mean square from 0 to 1. */
  read: () => number;
}

/** Show a level in decibels. Draws outside React, because it changes with every frame. */
export function LevelMeter({ label, read }: Props) {
  const meter = useRef<HTMLMeterElement>(null);

  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      if (meter.current) meter.current.value = Math.max(QUIETEST, 20 * Math.log10(read()));
      frame = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [read]);

  return <meter ref={meter} min={QUIETEST} max={0} value={QUIETEST} aria-label={label} />;
}
