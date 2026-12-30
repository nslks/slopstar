import type { Reading } from "./analyzer";
import processorUrl from "./processor.ts?worker&url";

export interface Device {
  id: string;
  label: string;
}

export type InputState = "opening" | "open" | "lost";

export interface Snapshot {
  access: "unknown" | "granted" | "denied" | "missing";
  devices: readonly Device[];
  /** State of every selected input by device ID. */
  inputs: Readonly<Record<string, InputState>>;
}

interface Input {
  state: InputState;
  level: number;
  stop: () => void;
}

/** These entries repeat a device that is also listed by itself. */
const ALIASES = ["default", "communications"];

function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

/** Owns every microphone of the page. Nothing is recorded or played back. */
export class Microphones {
  #snapshot: Snapshot = { access: "unknown", devices: [], inputs: {} };
  readonly #inputs = new Map<string, Input>();
  readonly #listeners = new Set<() => void>();
  #context: Promise<AudioContext> | null = null;

  /** Receives the readings of all inputs with times of the audio clock in seconds. */
  onReading: (deviceId: string, reading: Reading, now: number) => void = () => undefined;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly snapshot = (): Snapshot => this.#snapshot;

  level(deviceId: string): number {
    return this.#inputs.get(deviceId)?.level ?? 0;
  }

  /** Ask for permission once, then list the inputs. */
  async requestAccess(): Promise<void> {
    try {
      stopTracks(await navigator.mediaDevices.getUserMedia({ audio: true }));
    } catch (error) {
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      this.#publish({ access: denied ? "denied" : "missing" });
      return;
    }
    this.#publish({ access: "granted" });
    await this.refresh();
  }

  /** List the inputs without asking. Browsers hide the names without permission. */
  async refresh(): Promise<void> {
    const found = await navigator.mediaDevices.enumerateDevices();
    const devices = found
      .filter(({ kind, deviceId }) => kind === "audioinput" && !ALIASES.includes(deviceId))
      .filter(({ deviceId, label }) => deviceId && label)
      .map(({ deviceId, label }) => ({ id: deviceId, label }));
    if (devices.length > 0) this.#publish({ access: "granted", devices });
    else this.#publish({ devices });
  }

  /** Keep exactly these inputs open. */
  select(deviceIds: readonly string[]): void {
    for (const [id, input] of this.#inputs) {
      if (deviceIds.includes(id)) continue;
      this.#inputs.delete(id);
      input.stop();
    }
    for (const id of deviceIds) if (!this.#inputs.has(id)) void this.#open(id);
    this.#publish();
  }

  /** Open an input again after it was lost. */
  reconnect(deviceId: string): void {
    this.#inputs.get(deviceId)?.stop();
    void this.#open(deviceId);
  }

  close(): void {
    this.select([]);
    void this.#context?.then((context) => context.close()).catch(() => undefined);
    this.#context = null;
  }

  async #open(id: string): Promise<void> {
    const input: Input = { state: "opening", level: 0, stop: () => undefined };
    this.#inputs.set(id, input);
    this.#publish();
    const lose = () => {
      input.stop();
      input.state = "lost";
      input.level = 0;
      this.#publish();
    };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        // Processing meant for calls would distort singing.
        audio: {
          deviceId: { exact: id },
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      input.stop = () => {
        stopTracks(stream);
      };
      const context = await (this.#context ??= this.#start());
      if (this.#inputs.get(id) !== input) {
        input.stop();
        return;
      }
      const source = context.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(context, "pitch", {
        channelCount: 1,
        channelCountMode: "explicit",
      });
      input.stop = () => {
        source.disconnect();
        node.disconnect();
        node.port.onmessage = null;
        stopTracks(stream);
      };
      node.port.onmessage = ({ data }: MessageEvent<Reading>) => {
        input.level = data.level;
        this.onReading(id, data, context.currentTime);
      };
      node.onprocessorerror = lose;
      for (const track of stream.getAudioTracks()) {
        // Also covers an input that disappeared while it was being opened.
        if (track.readyState === "ended") throw new Error("Input ended");
        track.onended = lose;
      }
      // The node outputs silence. Browsers only run nodes that lead to an output.
      source.connect(node).connect(context.destination);
      await context.resume();
      input.state = "open";
      this.#publish();
    } catch {
      if (this.#inputs.get(id) === input) lose();
      else input.stop();
    }
  }

  async #start(): Promise<AudioContext> {
    const context = new AudioContext({ latencyHint: "interactive" });
    try {
      await context.audioWorklet.addModule(processorUrl);
    } catch (error) {
      this.#context = null;
      throw error;
    }
    return context;
  }

  #publish(changes: Partial<Snapshot> = {}): void {
    const inputs = Object.fromEntries([...this.#inputs].map(([id, { state }]) => [id, state]));
    this.#snapshot = { ...this.#snapshot, ...changes, inputs };
    for (const listener of this.#listeners) listener();
  }
}
