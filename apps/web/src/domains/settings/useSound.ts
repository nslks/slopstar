import { useCallback, useEffect, useRef, useState } from "react";

import { fetchSound, saveSound } from "./api";
import { DEFAULTS, type Sound } from "./domain/sound";

/** Moving a slider changes the volume at once but stores only where it stops. */
const SAVE_AFTER_MS = 300;

export interface SoundSettings {
  sound: Sound;
  change: (changes: Partial<Sound>) => void;
  /** The last change is lost after a restart. */
  unsaved: boolean;
}

export function useSound(): SoundSettings {
  const [sound, setSound] = useState(DEFAULTS);
  const [unsaved, setUnsaved] = useState(false);
  const latest = useRef(DEFAULTS);
  const changed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    fetchSound(controller.signal).then(
      (stored) => {
        // A change made in the meantime wins.
        if (changed.current) return;
        latest.current = stored;
        setSound(stored);
      },
      () => undefined,
    );
    return () => {
      controller.abort();
    };
  }, []);

  const change = useCallback((changes: Partial<Sound>) => {
    changed.current = true;
    latest.current = { ...latest.current, ...changes };
    setSound(latest.current);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      saveSound(latest.current).then(
        () => {
          setUnsaved(false);
        },
        () => {
          setUnsaved(true);
        },
      );
    }, SAVE_AFTER_MS);
  }, []);

  return { sound, change, unsaved };
}
