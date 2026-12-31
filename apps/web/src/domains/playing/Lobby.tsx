import type { Difficulty } from "@slopstar/game-engine";
import { useEffect, useRef } from "react";

import type { Microphones, Snapshot } from "../microphones";
import { addSinger, changeSinger, isTaken, MAX_SINGERS, type Singer } from "./domain/singers";

export const DIFFICULTIES: Record<Difficulty, string> = {
  easy: "Easy",
  normal: "Normal",
  hard: "Hard",
};

const ACCESS: Record<Snapshot["access"], string | null> = {
  unknown: "SlopStar needs your permission to use microphones.",
  denied: "The browser blocks microphones. Allow them in the site settings, then try again.",
  missing: "No microphone was found. Connect one, then try again.",
  granted: null,
};

interface Props {
  singers: readonly Singer[];
  onChange: (singers: Singer[]) => void;
  onRemove: (singer: Singer) => void;
  microphones: Microphones;
  snapshot: Snapshot;
}

export function Lobby({ singers, onChange, onRemove, microphones, snapshot }: Props) {
  const access = ACCESS[snapshot.access];
  const permission = access && (
    <section aria-label="Microphones">
      <p role="status">{access}</p>
      <button type="button" onClick={() => void microphones.requestAccess()}>
        Allow microphones
      </button>
    </section>
  );
  // Phones work without permission for the microphones of this computer.
  if (access && snapshot.devices.length === 0) return permission;
  return (
    <section aria-label="Singers">
      {permission}
      <ul className="singers">
        {singers.map((singer) => {
          const { slot, deviceId } = singer;
          const change = (changes: Partial<Omit<Singer, "slot">>) => {
            onChange(changeSinger(singers, slot, changes));
          };
          const known = snapshot.devices.some(({ id }) => id === deviceId);
          const lost = deviceId !== null && snapshot.inputs[deviceId] === "lost";
          return (
            <li key={slot} data-slot={slot}>
              <label>
                Name
                <input
                  value={singer.name}
                  maxLength={20}
                  onChange={(event) => {
                    change({ name: event.target.value });
                  }}
                />
              </label>
              <label>
                Microphone
                <select
                  value={deviceId ?? ""}
                  onChange={(event) => {
                    change({ deviceId: event.target.value || null });
                  }}
                >
                  <option value="">Choose…</option>
                  {deviceId && !known && <option value={deviceId}>Disconnected</option>}
                  {snapshot.devices.map(({ id, label }) => (
                    <option key={id} value={id} disabled={isTaken(singers, slot, id)}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Difficulty
                <select
                  value={singer.difficulty}
                  onChange={(event) => {
                    change({ difficulty: event.target.value as Difficulty });
                  }}
                >
                  {Object.entries(DIFFICULTIES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <Level microphones={microphones} deviceId={deviceId} name={singer.name} />
              {lost && <p role="alert">This microphone does not respond.</p>}
              <div className="actions">
                {lost && (
                  <button
                    type="button"
                    onClick={() => {
                      microphones.reconnect(deviceId);
                    }}
                  >
                    Try again
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${singer.name}`}
                  onClick={() => {
                    onRemove(singer);
                  }}
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {snapshot.delay !== null && (
        <p>
          You hear yourself about {Math.round(snapshot.delay * 1000)} ms late. The points take this
          into account.
        </p>
      )}
      {singers.length < MAX_SINGERS && (
        <button
          type="button"
          onClick={() => {
            onChange(addSinger(singers));
          }}
        >
          Add singer
        </button>
      )}
    </section>
  );
}

interface LevelProps {
  microphones: Microphones;
  deviceId: string | null;
  name: string;
}

const QUIETEST = -60;

function Level({ microphones, deviceId, name }: LevelProps) {
  const meter = useRef<HTMLMeterElement>(null);

  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      const level = deviceId === null ? 0 : microphones.level(deviceId);
      if (meter.current) meter.current.value = Math.max(QUIETEST, 20 * Math.log10(level));
      frame = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [microphones, deviceId]);

  return (
    <meter ref={meter} min={QUIETEST} max={0} value={QUIETEST} aria-label={`Level of ${name}`} />
  );
}
