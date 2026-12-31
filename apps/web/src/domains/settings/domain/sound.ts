/** Volumes in percent, shared by everyone who uses this installation. */
export interface Sound {
  master: number;
  backing: number;
  vocals: number;
  microphone1: number;
  microphone2: number;
  microphone3: number;
  microphone4: number;
  effects: number;
  menuMusic: number;
  effectsEnabled: boolean;
  menuMusicEnabled: boolean;
}

/** Used until the stored values arrive. The application holds the same defaults. */
export const DEFAULTS: Sound = {
  master: 100,
  backing: 100,
  vocals: 25,
  microphone1: 75,
  microphone2: 75,
  microphone3: 75,
  microphone4: 75,
  effects: 50,
  menuMusic: 30,
  effectsEnabled: true,
  menuMusicEnabled: true,
};

/** Volumes from 0 to 1 that include the master volume. */
export interface Mix {
  backing: number;
  vocals: number;
  /** One per singer, in the order of the places. */
  microphones: readonly number[];
  effects: number;
  menuMusic: number;
}

export function mixOf(sound: Sound): Mix {
  const volume = (percent: number) => (sound.master * percent) / 10_000;
  return {
    backing: volume(sound.backing),
    vocals: volume(sound.vocals),
    microphones: [sound.microphone1, sound.microphone2, sound.microphone3, sound.microphone4].map(
      volume,
    ),
    effects: sound.effectsEnabled ? volume(sound.effects) : 0,
    menuMusic: sound.menuMusicEnabled ? volume(sound.menuMusic) : 0,
  };
}
