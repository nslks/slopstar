import { type ReactNode, useEffect, useRef, useState } from "react";

import { Cover } from "./Cover";
import { formatDuration, isReady, type Order, pickRandom, search, sort } from "./domain/catalog";
import type { Entry } from "./domain/entry";
import { describeStatus } from "./messages";

/** Resting on a song for this long starts its preview. */
const PREVIEW_AFTER_MS = 2000;

interface Props {
  entries: readonly Entry[] | null;
  /** What choosing a song does, such as "Sing". */
  action: string;
  onChoose: (entry: Entry) => void;
  /** Offer ready songs only, together with a random choice. */
  playable?: boolean;
  /** Song that receives the focus at first. */
  focused?: string | null;
  preview: (videoId: string) => ReactNode;
}

export function SongGrid({ entries, action, onChoose, playable, focused, preview }: Props) {
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<Order>("newest");
  const [resting, setResting] = useState<string | null>(null);
  const [previewed, setPreviewed] = useState<string | null>(null);
  const initial = useRef(focused ?? null);

  useEffect(() => {
    if (resting === null) return;
    const timer = setTimeout(() => {
      setPreviewed(resting);
    }, PREVIEW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setPreviewed(null);
    };
  }, [resting]);

  if (entries === null) return <p role="status">Loading songs…</p>;
  const offered = playable ? entries.filter(isReady) : entries;
  const shown = sort(search(offered, query), order);

  return (
    <>
      <div className="toolbar">
        <label>
          Search
          <input
            type="search"
            value={query}
            placeholder="Title or artist"
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </label>
        <label>
          Sort by
          <select
            value={order}
            onChange={(event) => {
              setOrder(event.target.value as Order);
            }}
          >
            <option value="newest">Newest</option>
            <option value="title">Title</option>
            <option value="artist">Artist</option>
          </select>
        </label>
        {playable && (
          <button
            type="button"
            disabled={offered.length === 0}
            onClick={() => {
              const song = pickRandom(entries, Math.random());
              if (song) onChoose(song);
            }}
          >
            Random song
          </button>
        )}
      </div>
      {offered.length === 0 && (
        <p>{playable ? "No song is ready yet. Add one first." : "No songs yet."}</p>
      )}
      {offered.length > 0 && shown.length === 0 && <p role="status">No song matches.</p>}
      <ul className="grid">
        {shown.map((entry) => (
          <li key={entry.videoId}>
            <button
              type="button"
              className="tile"
              aria-label={`${action} ${entry.title} by ${entry.artist}`}
              ref={(tile) => {
                if (tile && initial.current === entry.videoId) {
                  initial.current = null;
                  tile.focus();
                }
              }}
              onFocus={() => {
                setResting(isReady(entry) ? entry.videoId : null);
              }}
              onBlur={() => {
                setResting(null);
              }}
              onPointerEnter={(event) => {
                event.currentTarget.focus();
              }}
              onClick={() => {
                onChoose(entry);
              }}
            >
              <Cover entry={entry} />
              {previewed === entry.videoId && preview(entry.videoId)}
              <strong>{entry.title}</strong>
              <span className="artist">{entry.artist}</span>
              <span className="state" data-status={entry.status}>
                {isReady(entry) && entry.durationMs !== null
                  ? formatDuration(entry.durationMs)
                  : describeStatus(entry)}
              </span>
              {entry.progress !== null && <progress max={1} value={entry.progress} />}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
