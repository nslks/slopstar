import { type ReactNode, useState } from "react";

import type { Entry } from "./domain/entry";
import { ManageSong } from "./ManageSong";
import { SongGrid } from "./SongGrid";

interface Props {
  entries: readonly Entry[] | null;
  focused?: string | null;
  onSing: (entry: Entry) => void;
  preview: (videoId: string) => ReactNode;
}

/** All songs in every state. Choosing one opens it for changes. */
export function Library({ entries, focused, onSing, preview }: Props) {
  const [managed, setManaged] = useState<string | null>(null);
  const entry = entries?.find(({ videoId }) => videoId === managed);
  return (
    <>
      <SongGrid
        entries={entries}
        action="Manage"
        focused={focused ?? null}
        // A dialog silences the preview behind it.
        preview={(videoId) => (entry ? null : preview(videoId))}
        onChoose={({ videoId }) => {
          setManaged(videoId);
        }}
      />
      {entry && (
        <ManageSong
          key={entry.videoId}
          entry={entry}
          onSing={onSing}
          onClose={() => {
            setManaged(null);
          }}
        />
      )}
    </>
  );
}
