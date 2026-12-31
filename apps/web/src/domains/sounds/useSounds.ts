import { useCallback, useEffect, useRef } from "react";

import type { Cue } from "./domain/score";
import { Sounds } from "./sounds";

interface Options {
  /** Volumes from 0 to 1. */
  effects: number;
  menuMusic: number;
  /** Play the menu music. */
  music: boolean;
}

/** Connect the sounds to the interface. Returns a function that plays a single cue. */
export function useSounds({ effects, menuMusic, music }: Options): (cue: Cue) => void {
  const sounds = useRef<Sounds>(null);

  useEffect(() => {
    const created = new Sounds();
    sounds.current = created;
    const wake = () => {
      created.wake();
    };
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      created.close();
      sounds.current = null;
    };
  }, []);

  useEffect(() => {
    sounds.current?.setVolume(effects, menuMusic);
  }, [effects, menuMusic]);

  useEffect(() => {
    sounds.current?.setMusic(music);
  }, [music]);

  // Accompany moving the focus and pressing buttons.
  useEffect(() => {
    const move = () => sounds.current?.cue("move");
    const confirm = ({ target }: MouseEvent) => {
      if (target instanceof Element && target.closest("button")) sounds.current?.cue("confirm");
    };
    window.addEventListener("focusin", move);
    window.addEventListener("click", confirm, true);
    return () => {
      window.removeEventListener("focusin", move);
      window.removeEventListener("click", confirm, true);
    };
  }, []);

  return useCallback((cue) => sounds.current?.cue(cue), []);
}
