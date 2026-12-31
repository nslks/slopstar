import {
  advance,
  type LyricView,
  lyricsAt,
  type RoundEvent,
  type Song,
} from "@slopstar/game-engine";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";

import { useMicrophones } from "../microphones";
import { mediaUrl } from "./api";
import { Performance, Timeline } from "./domain/performance";
import { obstacle, removeSinger, type Singer } from "./domain/singers";
import { type Act, Lanes } from "./Lanes";
import { Lobby } from "./Lobby";
import { Lyrics } from "./Lyrics";
import { Playback } from "./playback";
import { Results } from "./Results";

const COUNTDOWN = 3;

const OBSTACLES = {
  singer: "Add at least one singer.",
  name: "Every singer needs a name.",
  microphone: "Every singer needs a working microphone.",
};

interface Props {
  song: Song;
  singers: readonly Singer[];
  onSingers: (singers: Singer[]) => void;
  onLeave: () => void;
  onFailure: () => void;
}

function sameView(a: LyricView, b: LyricView): boolean {
  return a.current === b.current && a.next === b.next && a.sung === b.sung;
}

/** Run a round from the lobby to the results. */
export function Stage({ song, singers, onSingers, onLeave, onFailure }: Props) {
  const [phase, send] = useReducer(advance, "lobby");
  const [microphones, snapshot] = useMicrophones();
  const [seconds, setSeconds] = useState(COUNTDOWN);
  const [view, setView] = useState(() => lyricsAt(song.lines, 0));
  const [acts, setActs] = useState<readonly Act[]>([]);
  const backing = useRef<HTMLAudioElement>(null);
  const vocals = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const playback = useRef<Playback>(null);
  const position = useCallback(() => playback.current?.positionMs ?? 0, []);

  const isOpen = (id: string) => snapshot.inputs[id] === "open";
  const missing = obstacle(singers, isOpen);
  const lost = singers.filter(
    ({ deviceId }) => deviceId !== null && snapshot.inputs[deviceId] === "lost",
  );
  const interrupted = lost.length > 0;

  useEffect(() => {
    microphones.select(singers.flatMap(({ deviceId }) => deviceId ?? []));
  }, [microphones, singers]);

  useEffect(() => {
    if (!backing.current || !vocals.current || !video.current) return;
    playback.current = new Playback({
      backing: backing.current,
      vocals: vocals.current,
      video: video.current,
    });
    playback.current.setVolume(1, 0.25);
  }, []);

  /** Every round starts with fresh scores. */
  function begin(event: "start" | "restart") {
    setActs(
      singers.map((singer) => ({
        singer,
        performance: new Performance(song.notes, singer.difficulty),
      })),
    );
    setView(lyricsAt(song.lines, 0));
    setSeconds(COUNTDOWN);
    send(event);
  }

  useEffect(() => {
    if (phase !== "countdown") return;
    playback.current?.rewind();
    if (progress.current) progress.current.value = 0;
    let left = COUNTDOWN;
    const timer = setInterval(() => {
      left -= 1;
      setSeconds(left);
      if (left === 0) send("countdownEnded");
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [phase]);

  useEffect(() => {
    const player = playback.current;
    if (phase !== "playing" || !player) return;
    let active = true;
    let frame = requestAnimationFrame(function draw(now) {
      player.follow(now);
      const next = lyricsAt(song.lines, player.positionMs);
      setView((previous) => (sameView(previous, next) ? previous : next));
      if (progress.current) progress.current.value = player.positionMs;
      frame = requestAnimationFrame(draw);
    });
    player.play().catch(() => {
      // Pausing at once also rejects the promise, which is no failure.
      if (active) onFailure();
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      player.pause();
    };
  }, [phase, song, onFailure]);

  useEffect(() => {
    const player = playback.current;
    if (phase !== "playing" || !player) return;
    const timeline = new Timeline();
    for (const { performance } of acts) performance.continueFrom(player.positionMs);
    return microphones.listen((deviceId, { start, end, pitch }, now) => {
      timeline.align(player.positionMs, now * 1000);
      const act = acts.find(({ singer }) => singer.deviceId === deviceId);
      act?.performance.hear({
        startMs: timeline.positionAt(start * 1000),
        endMs: timeline.positionAt(end * 1000),
        pitch,
      });
    });
  }, [phase, acts, microphones]);

  useEffect(() => {
    if (phase === "playing" && interrupted) send("pause");
  }, [phase, interrupted]);

  useEffect(() => {
    if (phase === "left") onLeave();
  }, [phase, onLeave]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (phase !== "paused") send("pause");
      else if (missing === null) send("resume");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [phase, missing]);

  function remove({ slot }: Singer) {
    onSingers(removeSinger(singers, slot));
    setActs(acts.filter(({ singer }) => singer.slot !== slot));
  }

  const onStage = phase === "countdown" || phase === "playing" || phase === "paused";
  return (
    <>
      <div className="stage" hidden={!onStage}>
        <video
          ref={video}
          src={mediaUrl(song, "video")}
          muted
          playsInline
          preload="auto"
          onError={onFailure}
        />
        {onStage && <Lanes acts={acts} song={song} position={position} />}
        {phase === "countdown" && (
          <p className="notice" role="timer">
            {seconds}
          </p>
        )}
        {phase === "paused" && (
          <p className="notice" role="status">
            Paused
          </p>
        )}
        <Lyrics view={view} language={song.language} />
        <progress ref={progress} aria-label="Song progress" max={song.durationMs} value={0} />
      </div>
      <audio
        ref={backing}
        src={mediaUrl(song, "backing")}
        preload="auto"
        onEnded={() => {
          send("songEnded");
        }}
        onError={onFailure}
      />
      <audio ref={vocals} src={mediaUrl(song, "vocals")} preload="auto" onError={onFailure} />
      {phase === "lobby" && (
        <>
          <Lobby
            singers={singers}
            onChange={onSingers}
            microphones={microphones}
            snapshot={snapshot}
          />
          {snapshot.access === "granted" && missing && <p>{OBSTACLES[missing]}</p>}
        </>
      )}
      {phase === "paused" &&
        lost.map((singer) => (
          <div key={singer.slot} role="alert" className="actions">
            <p>The microphone of {singer.name} is gone.</p>
            <Action
              label={`Reconnect ${singer.name}`}
              onClick={() => {
                if (singer.deviceId) microphones.reconnect(singer.deviceId);
              }}
            />
            {singers.length > 1 && (
              <Action
                label={`Continue without ${singer.name}`}
                onClick={() => {
                  remove(singer);
                }}
              />
            )}
          </div>
        ))}
      {phase === "results" && <Results acts={acts} />}
      <div className="actions">
        {phase === "lobby" && (
          <Action
            label="Start"
            disabled={missing !== null}
            onClick={() => {
              begin("start");
            }}
          />
        )}
        {phase === "playing" && <Send label="Pause" event="pause" send={send} />}
        {phase === "paused" && (
          <Send label="Resume" event="resume" send={send} disabled={missing !== null} />
        )}
        {(phase === "playing" || phase === "paused" || phase === "results") && (
          <Action
            label={phase === "results" ? "Sing again" : "Restart"}
            disabled={missing !== null}
            onClick={() => {
              begin("restart");
            }}
          />
        )}
        <Send label="Back to the library" event="leave" send={send} />
      </div>
    </>
  );
}

interface ActionProps {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}

function Action({ label, disabled, onClick }: ActionProps) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}

interface SendProps extends Omit<ActionProps, "onClick"> {
  event: RoundEvent;
  send: (event: RoundEvent) => void;
}

function Send({ event, send, ...action }: SendProps) {
  return (
    <Action
      {...action}
      onClick={() => {
        send(event);
      }}
    />
  );
}
