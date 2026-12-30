import { useEffect, useState, useSyncExternalStore } from "react";

import { Microphones, type Snapshot } from "./microphones";

/** Provide the microphones while a component is shown and release them afterwards. */
export function useMicrophones(): [Microphones, Snapshot] {
  const [microphones] = useState(() => new Microphones());
  const snapshot = useSyncExternalStore(microphones.subscribe, microphones.snapshot);

  useEffect(() => {
    const refresh = () => {
      // Without a list the lobby still offers to ask for access.
      microphones.refresh().catch(() => undefined);
    };
    refresh();
    navigator.mediaDevices.addEventListener("devicechange", refresh);
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", refresh);
      microphones.close();
    };
  }, [microphones]);

  return [microphones, snapshot];
}
