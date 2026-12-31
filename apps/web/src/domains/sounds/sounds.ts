import { type Cue, CUES, MUSIC, MUSIC_SECONDS, type Tone } from "./domain/score";

/** Triggers of the same cue in quicker succession are one. */
const REPEAT_SECONDS = 0.05;
const FADE_SECONDS = 0.25;

function play(context: BaseAudioContext, output: AudioNode, start: number, tone: Tone): void {
  const oscillator = context.createOscillator();
  const filter = context.createBiquadFilter();
  const level = context.createGain();
  oscillator.type = tone.wave;
  oscillator.frequency.value = 440 * 2 ** ((tone.pitch - 69) / 12);
  filter.type = "lowpass";
  filter.frequency.value = 2600;
  const from = start + tone.at;
  const to = from + tone.seconds;
  level.gain.setValueAtTime(0, from);
  level.gain.linearRampToValueAtTime(tone.volume, from + 0.006);
  level.gain.exponentialRampToValueAtTime(0.001, to);
  oscillator.connect(filter).connect(level).connect(output);
  oscillator.start(from);
  oscillator.stop(to);
}

/** Interface cues and menu music. Silent until the first click or key, as browsers demand. */
export class Sounds {
  readonly #context = new AudioContext();
  readonly #effects = this.#context.createGain();
  readonly #music = this.#context.createGain();
  readonly #last = new Map<Cue, number>();
  #musicVolume = 0;
  #musicWanted = false;
  #musicReady = false;

  constructor() {
    this.#effects.connect(this.#context.destination);
    this.#music.gain.value = 0;
    this.#music.connect(this.#context.destination);
  }

  /** Call from a click or a key press. */
  wake(): void {
    if (this.#context.state === "suspended") void this.#context.resume().catch(() => undefined);
  }

  /** Volumes from 0 to 1. */
  setVolume(effects: number, music: number): void {
    this.#effects.gain.setTargetAtTime(effects, this.#context.currentTime, 0.01);
    this.#musicVolume = music;
    this.#fadeMusic();
  }

  /** Start or stop the menu music softly. */
  setMusic(wanted: boolean): void {
    this.#musicWanted = wanted;
    this.#fadeMusic();
  }

  cue(cue: Cue): void {
    const now = this.#context.currentTime;
    if (this.#context.state !== "running") return;
    if (now - (this.#last.get(cue) ?? -1) < REPEAT_SECONDS) return;
    this.#last.set(cue, now);
    for (const tone of CUES[cue]) play(this.#context, this.#effects, now, tone);
  }

  close(): void {
    void this.#context.close().catch(() => undefined);
  }

  #fadeMusic(): void {
    const volume = this.#musicWanted ? this.#musicVolume : 0;
    if (volume > 0 && !this.#musicReady) {
      this.#musicReady = true;
      this.#startLoop().catch(() => {
        this.#musicReady = false;
      });
    }
    this.#music.gain.setTargetAtTime(volume, this.#context.currentTime, FADE_SECONDS / 3);
  }

  /** Compute the music once, then let it repeat without further work. */
  async #startLoop(): Promise<void> {
    const rate = this.#context.sampleRate;
    const offline = new OfflineAudioContext(1, Math.round(MUSIC_SECONDS * rate), rate);
    for (const tone of MUSIC) play(offline, offline.destination, 0, tone);
    const source = this.#context.createBufferSource();
    source.buffer = await offline.startRendering();
    source.loop = true;
    source.connect(this.#music);
    source.start();
  }
}
