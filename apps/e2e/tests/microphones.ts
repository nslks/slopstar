import type { Page } from "@playwright/test";
import type { Note } from "@slopstar/game-engine";

/** Simulated singers. Each follows the melody of the song that plays in its own way. */
export const VOICES = {
  perfect: { semitones: 0, noise: 0 },
  octave: { semitones: -12, noise: 0 },
  // A second, quieter voice from another singer reaches this microphone.
  crosstalk: { semitones: 0, noise: 0.1 },
  // Speakers feed this microphone with a loud steady tone.
  howl: { semitones: 0, noise: 0, steady: true },
  off: { semitones: 3, noise: 0 },
  silent: null,
} as const;
export type Voice = keyof typeof VOICES;

declare global {
  interface Window {
    unplug: (voice: string) => void;
  }
}

/** Replace the microphones of the page with oscillators. No real input is opened. */
export async function installMicrophones(page: Page, videoId: string): Promise<void> {
  await page.addInitScript(
    ({ voices, videoId }) => {
      const tracks = new Map<string, MediaStreamTrack>();
      let context: AudioContext | undefined;
      let notes: Note[] = [];

      function sing(
        voice: { semitones: number; noise: number; steady?: boolean },
        output: AudioNode,
      ) {
        if (!context) return;
        const [own, other, level, otherLevel] = [
          context.createOscillator(),
          context.createOscillator(),
          context.createGain(),
          context.createGain(),
        ];
        level.gain.value = otherLevel.gain.value = 0;
        own.connect(level).connect(output);
        other.connect(otherLevel).connect(output);
        own.start();
        other.start();
        setInterval(() => {
          const song = document.querySelector("audio");
          if (!context || !song) return;
          const now = song.currentTime * 1000;
          const note = song.paused
            ? undefined
            : notes.find(({ startMs, endMs }) => startMs <= now && now < endMs);
          if (note) {
            const hertz = 440 * 2 ** ((note.pitch + voice.semitones - 69) / 12);
            own.frequency.setValueAtTime(hertz, context.currentTime);
            other.frequency.setValueAtTime(hertz * 1.33, context.currentTime);
          }
          level.gain.setTargetAtTime(note || voice.steady ? 0.4 : 0, context.currentTime, 0.005);
          otherLevel.gain.setTargetAtTime(note ? voice.noise : 0, context.currentTime, 0.005);
        }, 10);
      }

      const devices = {
        enumerateDevices: () =>
          Promise.resolve(
            Object.keys(voices).map((deviceId) => ({
              kind: "audioinput",
              deviceId,
              label: `Synthetic ${deviceId}`,
            })),
          ),
        getUserMedia: async ({ audio }: { audio: { deviceId?: { exact: string } } | true }) => {
          context ??= new AudioContext();
          await context.resume();
          const { stream } = context.createMediaStreamDestination();
          const output = context.createMediaStreamDestination();
          const id = audio === true ? undefined : audio.deviceId?.exact;
          if (id === undefined) return stream;
          const response = await fetch(`/api/songs/${videoId}`);
          notes = ((await response.json()) as { notes: Note[] }).notes;
          const voice = voices[id as keyof typeof voices];
          if (voice) sing(voice, output);
          const [track] = output.stream.getAudioTracks();
          if (track) tracks.set(id, track);
          return output.stream;
        },
      };
      // WebKit forgets changes to the object itself when it frees memory.
      Object.assign(MediaDevices.prototype, devices);
      // Stopping a track by script fires no event, so send the one of a removed device.
      window.unplug = (voice) => tracks.get(voice)?.dispatchEvent(new Event("ended"));
    },
    { voices: VOICES, videoId },
  );
}
