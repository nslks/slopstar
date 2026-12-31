import type { Sound } from "./domain/sound";
import type { SoundSettings } from "./useSound";

type Volume = Exclude<keyof Sound, "effectsEnabled" | "menuMusicEnabled">;

const VOLUMES: Record<Volume, string> = {
  master: "Everything",
  backing: "Music",
  vocals: "Original singer",
  microphone1: "Microphone 1",
  microphone2: "Microphone 2",
  microphone3: "Microphone 3",
  microphone4: "Microphone 4",
  effects: "Effects",
  menuMusic: "Menu music",
};

const SWITCHES = { effectsEnabled: "Play effects", menuMusicEnabled: "Play menu music" } as const;

const keys = <T extends string>(record: Record<T, string>) => Object.keys(record) as T[];

/** All volumes. Changes are audible at once. */
export function SoundPanel({ sound, change, unsaved }: SoundSettings) {
  return (
    <div className="sound">
      {keys(VOLUMES).map((name) => (
        <label key={name}>
          <span>{VOLUMES[name]}</span>
          <input
            type="range"
            aria-label={VOLUMES[name]}
            min={0}
            max={100}
            step={5}
            value={sound[name]}
            onChange={(event) => {
              change({ [name]: Number(event.target.value) });
            }}
          />
          <span className="percent">{sound[name] === 0 ? "Off" : `${String(sound[name])}%`}</span>
        </label>
      ))}
      {keys(SWITCHES).map((name) => (
        <label key={name} className="switch">
          <input
            type="checkbox"
            checked={sound[name]}
            onChange={(event) => {
              change({ [name]: event.target.checked });
            }}
          />
          {SWITCHES[name]}
        </label>
      ))}
      <p>
        Every singer hears their own voice through the speakers. Turn the microphone down if it
        whistles or echoes. This does not affect the points.
      </p>
      {unsaved && <p role="alert">The volumes could not be saved. They apply until you leave.</p>}
    </div>
  );
}
