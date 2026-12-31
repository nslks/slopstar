import { type SyntheticEvent, useLayoutEffect, useRef, useState } from "react";

import { addEntry, previewLink } from "./api";
import type { Entry } from "./domain/entry";
import { isReady } from "./domain/catalog";
import { describeProblem, describeStatus } from "./messages";

type Notice = { kind: "info" | "error"; text: string };

interface Props {
  entries: readonly Entry[] | null;
  /** Show a song in the library. */
  onSelect: (videoId: string) => void;
}

/** Check a link first, then let the user correct the names before adding the song. */
export function AddSong({ entries, onSelect }: Props) {
  const [url, setUrl] = useState("");
  const [names, setNames] = useState<{ title: string; artist: string } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const [existing, setExisting] = useState<Entry | null>(null);
  const link = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const correcting = names !== null;

  useLayoutEffect(() => {
    link.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (correcting) title.current?.focus();
  }, [correcting]);

  function restart(next: Notice | null) {
    setUrl("");
    setNames(null);
    setNotice(next);
    link.current?.focus();
  }

  function pointTo(entry: Entry) {
    setExisting(entry);
    restart({ kind: "info", text: `“${entry.title}” is already in your library.` });
  }

  async function check() {
    const preview = await previewLink(url);
    if (preview.existing) {
      pointTo(preview.existing);
      return;
    }
    setNames(preview.suggestion ?? { title: "", artist: "" });
    setNotice(
      preview.suggestion
        ? null
        : { kind: "info", text: "YouTube reports no title. Please enter both names." },
    );
  }

  async function add({ title, artist }: { title: string; artist: string }) {
    const { entry, created } = await addEntry(url, title, artist);
    if (!created) {
      pointTo(entry);
      return;
    }
    restart({ kind: "info", text: `“${entry.title}” was added.` });
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    setExisting(null);
    (names ? add(names) : check())
      .catch((error: unknown) => {
        setNotice({ kind: "error", text: describeProblem(error) });
      })
      .finally(() => {
        setBusy(false);
      });
  }

  const unfinished = entries?.filter((entry) => !isReady(entry)) ?? [];
  return (
    <>
      <form className="panel" onSubmit={submit} aria-busy={busy}>
        <label>
          YouTube link
          <input
            ref={link}
            value={url}
            required
            maxLength={2000}
            readOnly={correcting}
            placeholder="https://www.youtube.com/watch?v=…"
            onChange={(event) => {
              setUrl(event.target.value);
            }}
          />
        </label>
        {names && (
          <>
            <label>
              Title
              <input
                ref={title}
                value={names.title}
                required
                maxLength={200}
                pattern=".*\S.*"
                onChange={(event) => {
                  setNames({ ...names, title: event.target.value });
                }}
              />
            </label>
            <label>
              Artist
              <input
                value={names.artist}
                required
                maxLength={200}
                pattern=".*\S.*"
                onChange={(event) => {
                  setNames({ ...names, artist: event.target.value });
                }}
              />
            </label>
          </>
        )}
        <div className="actions">
          <button type="submit">{names ? "Add song" : "Check link"}</button>
          {names && (
            <button
              type="button"
              onClick={() => {
                restart(null);
              }}
            >
              Cancel
            </button>
          )}
        </div>
        {notice && <p role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}
        {existing && (
          <button
            type="button"
            onClick={() => {
              onSelect(existing.videoId);
            }}
          >
            Show it
          </button>
        )}
      </form>
      {unfinished.length > 0 && (
        <section className="panel" aria-labelledby="unfinished-heading">
          <h2 id="unfinished-heading">In preparation</h2>
          <ul className="unfinished">
            {unfinished.map((entry) => (
              <li key={entry.videoId}>
                <span>
                  <strong>{entry.title}</strong> · {entry.artist}
                </span>
                <span>{describeStatus(entry)}</span>
                <button
                  type="button"
                  aria-label={`Show ${entry.title}`}
                  onClick={() => {
                    onSelect(entry.videoId);
                  }}
                >
                  Show
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
