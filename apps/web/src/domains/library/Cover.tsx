import { type CSSProperties, useState } from "react";

import type { Entry } from "./domain/entry";

/** A steady color per song for the disc and for songs without a picture. */
function hueOf(videoId: string): number {
  let hue = 7;
  for (let index = 0; index < videoId.length; index++) {
    hue = (hue * 31 + videoId.charCodeAt(index)) % 360;
  }
  return hue;
}

export function Cover({ entry }: { entry: Entry }) {
  const [missing, setMissing] = useState(false);
  const picture = entry.status === "ready" && !missing;
  return (
    <span
      className="cover"
      style={{ "--hue": hueOf(entry.videoId) } as CSSProperties}
      aria-hidden="true"
    >
      <span className="disc" />
      <span className="sleeve">
        {picture ? (
          <img
            src={`/api/songs/${entry.videoId}/cover.jpg`}
            alt=""
            loading="lazy"
            onError={() => {
              setMissing(true);
            }}
          />
        ) : (
          <span className="initial">{entry.title.trim().charAt(0).toUpperCase()}</span>
        )}
      </span>
    </span>
  );
}
