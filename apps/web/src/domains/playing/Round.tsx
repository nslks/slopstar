import type { Song } from "@slopstar/game-engine";
import { useCallback, useEffect, useState } from "react";

import type { Entry } from "../library";
import { fetchSong } from "./api";
import type { Singer } from "./domain/singers";
import { Stage } from "./Stage";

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

  const fail = useCallback(() => {
    setFailed(true);
  }, []);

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
          onFailure={fail}
        />
      ) : (
        <button type="button" onClick={onLeave}>
          Back to the library
        </button>
      )}
    </main>
  );
}
