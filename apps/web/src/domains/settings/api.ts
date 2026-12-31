import type { components } from "@slopstar/shared/api";

import type { Sound } from "./domain/sound";

type StoredSound = components["schemas"]["Sound"];

const PATH = "/api/settings/sound";

export async function fetchSound(signal: AbortSignal): Promise<Sound> {
  const response = await fetch(PATH, { signal });
  if (!response.ok) throw new Error(`Settings failed with status ${String(response.status)}`);
  return (await response.json()) as StoredSound;
}

export async function saveSound(sound: Sound): Promise<void> {
  const response = await fetch(PATH, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sound satisfies StoredSound),
    // A change right before closing the tab still arrives.
    keepalive: true,
  });
  if (!response.ok) throw new Error(`Settings failed with status ${String(response.status)}`);
}
