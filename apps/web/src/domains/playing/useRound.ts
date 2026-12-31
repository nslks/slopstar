import {
  advance,
  type LyricView,
  lyricsAt,
  type Phase,
  type RoundEvent,
} from "@slopstar/game-engine";
import type { Song } from "@slopstar/game-engine";
import {
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

import type { Microphones } from "../microphones";
import type { Cue } from "../sounds";
import {
  type Act,
  actsOf,
  type Performances,
  startPerformances,
  Timeline,
} from "./domain/performance";
import type { Singer } from "./domain/singers";
import { Playback } from "./playback";

const COUNTDOWN = 3;

interface Options {
  song: Song;
  singers: readonly Singer[];
  microphones: Microphones;
  /** A microphone is lost, so the round has to wait. */
  interrupted: boolean;
  /** Volumes from 0 to 1. */
  volumes: { backing: number; vocals: number };
  onCue: (cue: Cue) => void;
  onLeave: () => void;
  onFailure: () => void;
}

export interface RoundState {
  phase: Phase;
  /** Seconds left in the countdown. */
  seconds: number;
  view: LyricView;
  acts: readonly Act[];
  position: () => number;
  send: (event: RoundEvent) => void;
  /** Start from the beginning with fresh scores. */
  begin: (event: "start" | "restart") => void;
}

/** Elements that play the song. */
export interface Media {
  backing: RefObject<HTMLAudioElement | null>;
  vocals: RefObject<HTMLAudioElement | null>;
  video: RefObject<HTMLVideoElement | null>;
  progress: RefObject<HTMLProgressElement | null>;
}

function sameView(a: LyricView, b: LyricView): boolean {
  return a.current === b.current && a.next === b.next && a.sung === b.sung;
}

/** Run a round: phases, countdown, playback and scoring. */
export function useRound(media: Media, options: Options): RoundState {
  const { song, singers, microphones, interrupted, volumes, onCue, onLeave, onFailure } = options;
  const { backing, vocals, video, progress } = media;
  const [phase, send] = useReducer(advance, "lobby");
  const [seconds, setSeconds] = useState(COUNTDOWN);
  const [view, setView] = useState(() => lyricsAt(song.lines, 0));
  const [performances, setPerformances] = useState<Performances>(new Map());
  const acts = useMemo(() => actsOf(singers, performances), [singers, performances]);
  const playback = useRef<Playback>(null);
  const position = useCallback(() => playback.current?.positionMs ?? 0, []);

  useEffect(() => {
    if (!backing.current || !vocals.current || !video.current) return;
    playback.current = new Playback({
      backing: backing.current,
      vocals: vocals.current,
      video: video.current,
    });
  }, [backing, vocals, video]);

  useEffect(() => {
    playback.current?.setVolume(volumes.backing, volumes.vocals);
  }, [volumes]);

  useEffect(() => {
    if (phase !== "countdown") return;
    playback.current?.rewind();
    if (progress.current) progress.current.value = 0;
    let left = COUNTDOWN;
    onCue("countdown");
    const timer = setInterval(() => {
      left -= 1;
      setSeconds(left);
      onCue(left === 0 ? "go" : "countdown");
      if (left === 0) send("countdownEnded");
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [phase, progress, onCue]);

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
  }, [phase, song, progress, onFailure]);

  useEffect(() => {
    const player = playback.current;
    if (phase !== "playing" || !player) return;
    const timeline = new Timeline();
    for (const { performance } of acts) performance.continueFrom(player.positionMs);
    return microphones.listen((deviceId, { start, end, pitch }, now) => {
      timeline.align(player.positionMs, now * 1000);
      const performance = acts.find(({ singer }) => singer.deviceId === deviceId)?.performance;
      const golden = performance?.scorer.score.goldenHit;
      performance?.hear({
        startMs: timeline.positionAt(start * 1000),
        endMs: timeline.positionAt(end * 1000),
        pitch,
      });
      if (performance?.scorer.score.goldenHit !== golden) onCue("golden");
    });
  }, [phase, acts, microphones, onCue]);

  useEffect(() => {
    if (phase === "playing" && interrupted) send("pause");
  }, [phase, interrupted]);

  useEffect(() => {
    if (phase === "results") onCue("victory");
    if (phase === "left") onLeave();
  }, [phase, onCue, onLeave]);

  function begin(event: "start" | "restart") {
    setPerformances(startPerformances(singers, song.notes));
    setView(lyricsAt(song.lines, 0));
    setSeconds(COUNTDOWN);
    send(event);
  }

  return { phase, seconds, view, acts, position, send, begin };
}
