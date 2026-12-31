import { type SyntheticEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { NAME_LENGTH } from "./domain/messages";
import { type GuestState, PhoneGuest } from "./guest";

const ENDINGS = {
  denied: "The browser blocks the microphone. Allow it in the settings of this page.",
  expired: "This code is no longer valid. Scan the code on the screen again.",
  crowded: "Too many phones used this code. Ask for a new one.",
  dismissed: "You were removed from the game.",
  left: "You left the game. The microphone is off.",
};

function describe(state: GuestState): string {
  if (state.kind !== "connected") return "Connecting…";
  switch (state.seat.kind) {
    case "seated":
      return "Connected. Sing!";
    case "full":
      return "Four people are singing already. You join when a place is free.";
    default:
      return "Connected. You join before the next song.";
  }
}

/** The whole page of a phone. It controls nothing but its own microphone. */
export function PhonePage({ token }: { token: string }) {
  const [guest, setGuest] = useState(() => new PhoneGuest());
  const state = useSyncExternalStore(guest.subscribe, guest.state);
  const [name, setName] = useState("");
  const [muted, setMuted] = useState(false);
  const live = state.kind === "connecting" || state.kind === "connected";
  useWakeLock(live);

  function join(event: SyntheticEvent) {
    event.preventDefault();
    const next = state.kind === "idle" ? guest : new PhoneGuest();
    setGuest(next);
    setMuted(false);
    void next.join(token, name.trim());
  }

  if (!live) {
    return (
      <main>
        <h1>SlopStar</h1>
        {state.kind === "ended" && <p role="alert">{ENDINGS[state.reason]}</p>}
        {token ? (
          <form onSubmit={join}>
            <label>
              Your name
              <input
                value={name}
                required
                maxLength={NAME_LENGTH}
                pattern=".*\S.*"
                autoComplete="off"
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            </label>
            <button type="submit">Join as a microphone</button>
            <p>Your voice goes directly to the computer that shows the game. Nothing is stored.</p>
          </form>
        ) : (
          <p role="alert">Scan the code on the screen to join.</p>
        )}
      </main>
    );
  }

  const seat = state.kind === "connected" ? state.seat : null;
  return (
    <main data-slot={seat?.kind === "seated" ? seat.slot : undefined}>
      <h1>{seat?.kind === "seated" ? seat.name : name}</h1>
      <p role="status">{describe(state)}</p>
      <Meter stream={guest.stream} />
      <button
        type="button"
        aria-pressed={muted}
        onClick={() => {
          guest.setMuted(!muted);
          setMuted(!muted);
        }}
      >
        {muted ? "Unmute" : "Mute"}
      </button>
      <button
        type="button"
        className="danger"
        onClick={() => {
          guest.leave();
        }}
      >
        Leave
      </button>
      <p>Keep this page open. A locked phone stops singing.</p>
    </main>
  );
}

const QUIETEST = -60;

function Meter({ stream }: { stream: MediaStream | null }) {
  const meter = useRef<HTMLMeterElement>(null);

  useEffect(() => {
    if (!stream) return;
    const context = new AudioContext();
    context.resume().catch(() => undefined);
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let frame = requestAnimationFrame(function draw() {
      analyser.getFloatTimeDomainData(samples);
      const level = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
      if (meter.current) meter.current.value = Math.max(QUIETEST, 20 * Math.log10(level));
      frame = requestAnimationFrame(draw);
    });
    return () => {
      cancelAnimationFrame(frame);
      void context.close().catch(() => undefined);
    };
  }, [stream]);

  return <meter ref={meter} min={QUIETEST} max={0} value={QUIETEST} aria-label="Your level" />;
}

/** Keep the screen on where the browser can, because a locked phone stops recording. */
function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let current = true;
    const request = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(
        (granted) => {
          lock = granted;
          if (!current) void granted.release();
        },
        () => undefined,
      );
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [active]);
}
