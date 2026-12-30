import { parseSong, type Song } from "@slopstar/game-engine";

function urlOf(videoId: string): string {
  return `/api/songs/${encodeURIComponent(videoId)}`;
}

export async function fetchSong(videoId: string, signal: AbortSignal): Promise<Song> {
  const response = await fetch(urlOf(videoId), { signal });
  if (!response.ok) throw new Error(`Request failed with status ${String(response.status)}`);
  return parseSong(await response.json());
}

export function mediaUrl(song: Song, kind: keyof Song["media"]): string {
  return `${urlOf(song.videoId)}/${song.media[kind]}`;
}
