import { useEffect, useState } from "react";

import { watchLibrary } from "./api";
import type { Entry } from "./domain/entry";

export interface LibraryState {
  /** Null until the first answer arrives. */
  entries: readonly Entry[] | null;
  connected: boolean;
}

export function useLibrary(): LibraryState {
  const [entries, setEntries] = useState<readonly Entry[] | null>(null);
  const [connected, setConnected] = useState(true);
  useEffect(() => watchLibrary({ onEntries: setEntries, onConnection: setConnected }), []);
  return { entries, connected };
}
