import { useEffect, useRef, useState } from "react";

import { AddSong } from "./AddSong";
import { type Entry, retryEntry, watchLibrary } from "./api";
import { describeProblem, describeStatus } from "./messages";

export function Library({ onSing }: { onSing: (entry: Entry) => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [connected, setConnected] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());

  useEffect(() => watchLibrary({ onEntries: setEntries, onConnection: setConnected }), []);

  function retry(videoId: string) {
    setProblem(null);
    retryEntry(videoId).catch((error: unknown) => {
      setProblem(describeProblem(error));
    });
  }

  return (
    <>
      <AddSong
        onSelect={(videoId) => {
          rows.current.get(videoId)?.focus();
        }}
      />
      <section aria-labelledby="library-heading">
        <h2 id="library-heading">Library</h2>
        {!connected && <p role="alert">Connection lost. Reconnecting…</p>}
        {problem && <p role="alert">{problem}</p>}
        {entries?.length === 0 && <p>No songs yet.</p>}
        <ul>
          {entries?.map((entry) => (
            <li
              key={entry.videoId}
              tabIndex={-1}
              ref={(row) => {
                if (row) rows.current.set(entry.videoId, row);
                else rows.current.delete(entry.videoId);
              }}
            >
              <span>
                <strong>{entry.title}</strong> · {entry.artist}
              </span>
              <span>{describeStatus(entry)}</span>
              {entry.status === "ready" && (
                <button
                  type="button"
                  aria-label={`Sing ${entry.title}`}
                  onClick={() => {
                    onSing(entry);
                  }}
                >
                  Sing
                </button>
              )}
              {entry.status === "failed" && (
                <button
                  type="button"
                  aria-label={`Try ${entry.title} again`}
                  onClick={() => {
                    retry(entry.videoId);
                  }}
                >
                  Try again
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
