import type { Song } from "@slopstar/game-engine";
import { useEffect, useRef, useState } from "react";

import { fetchSong, mediaUrl } from "./api";
import { Playback } from "./playback";

const LENGTH_MS = 20_000;
/** Most songs have reached a chorus or a verse here. */
const START = 0.3;

/** Play a short part of a ready song. Problems stay silent, because a preview is optional. */
interface Props {
  videoId: string;
  /** Volume from 0 to 1. */
  volume: number;
  onPlaying: (playing: boolean) => void;
}

export function SongPreview({ videoId, volume, onPlaying }: Props) {
  const [song, setSong] = useState<Song | null>(null);
  const [over, setOver] = useState(false);
  const backing = useRef<HTMLAudioElement>(null);
  const vocals = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSong(videoId, controller.signal).then(setSong, () => undefined);
    return () => {
      controller.abort();
    };
  }, [videoId]);

  useEffect(() => {
    if (!song || !backing.current || !vocals.current || !video.current) return;
    const player = new Playback({
      backing: backing.current,
      vocals: vocals.current,
      video: video.current,
    });
    player.setVolume(volume, volume);
    onPlaying(true);
    player.seek(song.durationMs * START);
    player.play().catch(() => undefined);
    let frame = requestAnimationFrame(function follow(now) {
      player.follow(now);
      frame = requestAnimationFrame(follow);
    });
    const timer = setTimeout(() => {
      onPlaying(false);
      setOver(true);
    }, LENGTH_MS);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      player.pause();
      onPlaying(false);
    };
  }, [song, volume, onPlaying]);

  if (!song || over) return null;
  return (
    <span className="preview" data-testid="preview" aria-hidden="true">
      <video ref={video} src={mediaUrl(song, "video")} muted playsInline />
      <audio ref={backing} src={mediaUrl(song, "backing")} />
      <audio ref={vocals} src={mediaUrl(song, "vocals")} />
    </span>
  );
}
