import { advance, type LyricView, lyricsAt, type Song } from "@slopstar/game-engine";
import { useEffect, useReducer, useRef, useState } from "react";

import type { Entry } from "../library";
import { fetchSong, mediaUrl } from "./api";
import { Lyrics } from "./Lyrics";
import { Playback } from "./playback";

const COUNTDOWN = 3;

interface Props {
  entry: Pick<Entry, "videoId" | "title" | "artist">;
  onLeave: () => void;
}

/** Load a song, then run one round of it. */
export function Round({ entry, onLeave }: Props) {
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
  onLeave: () => void;
  onFailure: () => void;
}

function sameView(a: LyricView, b: LyricView): boolean {
  return a.current === b.current && a.next === b.next && a.sung === b.sung;
}

function Stage({ song, onLeave, onFailure }: StageProps) {
  const [phase, send] = useReducer(advance, "lobby");
  const [seconds, setSeconds] = useState(COUNTDOWN);
  const [view, setView] = useState(() => lyricsAt(song.lines, 0));
  const backing = useRef<HTMLAudioElement>(null);
  const vocals = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const progress = useRef<HTMLProgressElement>(null);
  const playback = useRef<Playback>(null);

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
      <Lyrics view={view} language={song.language} />
      <div className="actions">
        {phase === "lobby" && <Action label="Start" event="start" send={send} />}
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

function Action(props: { label: string; event: Event; send: (event: Event) => void }) {
  return (
    <button
      type="button"
      onClick={() => {
        props.send(props.event);
      }}
    >
      {props.label}
    </button>
  );
}
