import { advance, type LyricView, lyricsAt, type Song } from "@slopstar/game-engine";
import { useEffect, useReducer, useRef, useState } from "react";

import type { Entry } from "../library";
import { useMicrophones } from "../microphones";
import { fetchSong, mediaUrl } from "./api";
import { obstacle, type Singer } from "./domain/singers";
import { Lobby } from "./Lobby";
import { Lyrics } from "./Lyrics";
import { Playback } from "./playback";

const COUNTDOWN = 3;

const OBSTACLES = {
  singer: "Add at least one singer.",
  name: "Every singer needs a name.",
  microphone: "Every singer needs a working microphone.",
};

interface Props {
  entry: Pick<Entry, "videoId" | "title" | "artist">;
  singers: readonly Singer[];
  onSingers: (singers: Singer[]) => void;
  onLeave: () => void;
}

/** Load a song, then run one round of it. */
export function Round({ entry, singers, onSingers, onLeave }: Props) {
  const [song, setSong] = useState<Song | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchSong(entry.videoId, controller.signal).then(setSong, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
    };
  }, [entry.videoId]);

  return (
    <main className="round">
      <h1>
        {entry.title} · {entry.artist}
      </h1>
      {failed && <p role="alert">This song cannot be played.</p>}
      {!failed && !song && <p role="status">Loading…</p>}
      {!failed && song ? (
        <Stage
          song={song}
          singers={singers}
          onSingers={onSingers}
          onLeave={onLeave}
          onFailure={() => {
            setFailed(true);
          }}
        />
      ) : (
        <button type="button" onClick={onLeave}>
          Back to the library
        </button>
      )}
    </main>
  );
}

interface StageProps {
  song: Song;
  singers: readonly Singer[];
  onSingers: (singers: Singer[]) => void;
  onLeave: () => void;
  onFailure: () => void;
}

function sameView(a: LyricView, b: LyricView): boolean {
  return a.current === b.current && a.next === b.next && a.sung === b.sung;
}

function Stage({ song, singers, onSingers, onLeave, onFailure }: StageProps) {
  const [phase, send] = useReducer(advance, "lobby");
  const [microphones, snapshot] = useMicrophones();
  const missing = obstacle(singers, (id) => snapshot.inputs[id] === "open");
  const [seconds, setSeconds] = useState(COUNTDOWN);
  const [view, setView] = useState(() => lyricsAt(song.lines, 0));
  const backing = useRef<HTMLAudioElement>(null);
  const vocals = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const playback = useRef<Playback>(null);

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
  }, []);

  useEffect(() => {
    if (phase !== "countdown") return;
    playback.current?.rewind();
    setView(lyricsAt(song.lines, 0));
    setSeconds(COUNTDOWN);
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
  }, [phase, song]);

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
    if (phase === "left") onLeave();
  }, [phase, onLeave]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") send(phase === "paused" ? "resume" : "pause");
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [phase]);

  return (
    <>
      <div className="stage">
        <video
          ref={video}
          src={mediaUrl(song, "video")}
          muted
          playsInline
          preload="auto"
          onError={onFailure}
        />
        {phase === "countdown" && (
          <p className="countdown" role="timer">
            {seconds}
          </p>
        )}
        {phase === "paused" && <p role="status">Paused</p>}
        {phase === "results" && <p role="status">Finished</p>}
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
      <progress ref={progress} aria-label="Song progress" max={song.durationMs} value={0} />
      {phase !== "lobby" && <Lyrics view={view} language={song.language} />}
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
      <div className="actions">
        {phase === "lobby" && (
          <Action label="Start" event="start" send={send} disabled={missing !== null} />
        )}
        {phase === "playing" && <Action label="Pause" event="pause" send={send} />}
        {phase === "paused" && <Action label="Resume" event="resume" send={send} />}
        {(phase === "playing" || phase === "paused") && (
          <Action label="Restart" event="restart" send={send} />
        )}
        {phase === "results" && <Action label="Sing again" event="restart" send={send} />}
        <Action label="Back to the library" event="leave" send={send} />
      </div>
    </>
  );
}

type Event = Parameters<typeof advance>[1];

interface ActionProps {
  label: string;
  event: Event;
  send: (event: Event) => void;
  disabled?: boolean;
}

function Action(props: ActionProps) {
  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={() => {
        props.send(props.event);
      }}
    >
      {props.label}
    </button>
  );
}
