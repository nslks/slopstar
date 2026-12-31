import { type SyntheticEvent, useState } from "react";

import { Dialog } from "../../ui/Dialog";
import { deleteEntry, renameEntry, retryEntry } from "./api";
import { isReady } from "./domain/catalog";
import type { Entry } from "./domain/entry";
import { describeProblem, describeStatus } from "./messages";

interface Props {
  entry: Entry;
  onSing: (entry: Entry) => void;
  onClose: () => void;
}

/** Correct, retry or delete one song. */
export function ManageSong({ entry, onSing, onClose }: Props) {
  const [title, setTitle] = useState(entry.title);
  const [artist, setArtist] = useState(entry.artist);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function run(change: Promise<unknown>) {
    setBusy(true);
    setProblem(null);
    change.then(onClose, (error: unknown) => {
      setProblem(describeProblem(error));
      setBusy(false);
    });
  }

  function save(event: SyntheticEvent) {
    event.preventDefault();
    if (!busy) run(renameEntry(entry.videoId, title, artist));
  }

  const failure = problem && <p role="alert">{problem}</p>;
  const keep = () => {
    setConfirming(false);
    setProblem(null);
  };
  return (
    <Dialog title={entry.title} onClose={onClose}>
      <p>{describeStatus(entry)}</p>
      <form onSubmit={save}>
        <label>
          Title
          <input
            value={title}
            required
            maxLength={200}
            pattern=".*\S.*"
            onChange={(event) => {
              setTitle(event.target.value);
            }}
          />
        </label>
        <label>
          Artist
          <input
            value={artist}
            required
            maxLength={200}
            pattern=".*\S.*"
            onChange={(event) => {
              setArtist(event.target.value);
            }}
          />
        </label>
        {!confirming && failure}
        <div className="actions">
          <button type="submit" disabled={busy}>
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setTitle(artist);
              setArtist(title);
            }}
          >
            Swap title and artist
          </button>
          {isReady(entry) && (
            <button
              type="button"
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
              disabled={busy}
              onClick={() => {
                run(retryEntry(entry.videoId));
              }}
            >
              Try again
            </button>
          )}
          <button
            type="button"
            className="danger"
            onClick={() => {
              setConfirming(true);
            }}
          >
            Delete
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </form>
      {confirming && (
        <Dialog title={`Delete “${entry.title}”?`} onClose={keep}>
          <p>The song and everything prepared for it are deleted. This cannot be undone.</p>
          {failure}
          <div className="actions">
            <button type="button" onClick={keep}>
              Keep song
            </button>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() => {
                run(deleteEntry(entry.videoId));
              }}
            >
              Delete permanently
            </button>
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}
