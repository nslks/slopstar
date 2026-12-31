import type { Reading } from "./analyzer";
import { FeedbackGuard } from "./feedback";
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
  /** Inputs that the speakers no longer play, because they howled. */
  muted: readonly string[];
  /** Seconds between a voice and the speakers, as far as the browser reports it. */
  delay: number | null;
}

/** Times are seconds of the audio clock, corrected by the delay that the input reports. */
export type Hear = (deviceId: string, reading: Reading, now: number) => void;

/** Remote inputs need IDs that no device of this computer has. */
export const REMOTE = "remote:";

export function isRemote(deviceId: string): boolean {
  return deviceId.startsWith(REMOTE);
}

/** An input that does not come from this computer, such as a phone. Its ID starts with REMOTE. */
export interface RemoteInput extends Device {
  stream: MediaStream;
  /** Current seconds between sound and samples. */
  delay: () => number;
}

interface Input {
  state: InputState;
  level: number;
  delay: number;
  monitor: GainNode | null;
  stop: () => void;
}

/** These entries repeat a device that is also listed by itself. */
const ALIASES = ["default", "communications"];

function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

/** Seconds between sound and samples. Not every browser reports them. */
function delayOf(stream: MediaStream): number {
  const settings = stream.getAudioTracks()[0]?.getSettings() as { latency?: number } | undefined;
  return settings?.latency ?? 0;
}

/** Owns every microphone of the page. Voices reach the speakers live, nothing is recorded. */
export class Microphones {
  #snapshot: Snapshot = { access: "unknown", devices: [], inputs: {}, muted: [], delay: null };
  readonly #inputs = new Map<string, Input>();
  readonly #listeners = new Set<() => void>();
  readonly #remotes = new Map<string, RemoteInput>();
  #local: readonly Device[] = [];
  readonly #volumes = new Map<string, number>();
  readonly #muted = new Set<string>();
  #context: Promise<{ context: AudioContext; speakers: AudioNode }> | null = null;

  #hear: Hear = () => undefined;

  /** Pass on the readings of all inputs until the returned function is called. */
  listen(hear: Hear): () => void {
    this.#hear = hear;
    return () => {
      this.#hear = () => undefined;
    };
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly snapshot = (): Snapshot => this.#snapshot;

  level(deviceId: string): number {
    return this.#inputs.get(deviceId)?.level ?? 0;
  }

  /** Play an input through the speakers with a volume from 0 to 1. This does not affect scores. */
  setVolume(deviceId: string, volume: number): void {
    // Turning a howling microphone down is the way to hear it again.
    if (volume !== this.#volumes.get(deviceId)) this.#muted.delete(deviceId);
    this.#volumes.set(deviceId, volume);
    this.#applyVolume(deviceId);
    this.#publish();
  }

  #applyVolume(id: string): void {
    const volume = this.#muted.has(id) ? 0 : (this.#volumes.get(id) ?? 0);
    const gain = this.#inputs.get(id)?.monitor?.gain;
    gain?.setTargetAtTime(volume, 0, 0.01);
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
    this.#local = devices;
    this.#publish(devices.length > 0 ? { access: "granted" } : {});
  }

  /** Offer an input from elsewhere, or replace its broken connection. */
  attach(remote: RemoteInput): void {
    this.#remotes.set(remote.id, remote);
    if (this.#inputs.has(remote.id)) this.reconnect(remote.id);
    else this.#publish();
  }

  /** The input is gone. Whoever uses it is told as for an unplugged microphone. */
  detach(id: string): void {
    this.#remotes.delete(id);
    const input = this.#inputs.get(id);
    if (input) this.#lose(input);
    else this.#publish();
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
    void this.#context?.then(({ context }) => context.close()).catch(() => undefined);
    this.#context = null;
  }

  #lose(input: Input): void {
    input.stop();
    input.state = "lost";
    input.level = 0;
    this.#publish();
  }

  /** The samples of an input, how to end them, and how late they are. */
  async #capture(
    id: string,
  ): Promise<{ stream: MediaStream; end: () => void; delay: () => number }> {
    const remote = this.#remotes.get(id);
    // Its owner ends the stream, because it can be opened again.
    if (remote) return { stream: remote.stream, end: () => undefined, delay: remote.delay };
    // Asking for a device that cannot exist here would only prompt for permission.
    if (isRemote(id)) throw new Error("The remote input is not connected");
    const stream = await navigator.mediaDevices.getUserMedia({
      // Processing meant for calls would distort singing.
      audio: {
        deviceId: { exact: id },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    const delay = delayOf(stream);
    return {
      stream,
      end: () => {
        stopTracks(stream);
      },
      delay: () => delay,
    };
  }

  async #open(id: string): Promise<void> {
    const input: Input = {
      state: "opening",
      level: 0,
      delay: 0,
      monitor: null,
      stop: () => undefined,
    };
    this.#inputs.set(id, input);
    this.#publish();
    const lose = () => {
      this.#lose(input);
    };
    try {
      const { stream, end, delay } = await this.#capture(id);
      input.stop = end;
      const { context, speakers } = await (this.#context ??= this.#start());
      if (this.#inputs.get(id) !== input) {
        input.stop();
        return;
      }
      const source = context.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(context, "pitch", {
        channelCount: 1,
        channelCountMode: "explicit",
      });
      const monitor = context.createGain();
      monitor.gain.value = 0;
      const guard = new FeedbackGuard();
      input.stop = () => {
        source.disconnect();
        monitor.disconnect();
        node.disconnect();
        node.port.onmessage = null;
        end();
      };
      node.port.onmessage = ({ data }: MessageEvent<Reading>) => {
        input.level = data.level;
        if (guard.hear(data) && monitor.gain.value > 0) {
          this.#muted.add(id);
          this.#applyVolume(id);
          this.#publish();
        }
        const late = delay();
        const reading = { ...data, start: data.start - late, end: data.end - late };
        this.#hear(id, reading, context.currentTime);
      };
      node.onprocessorerror = lose;
      for (const track of stream.getAudioTracks()) {
        // Also covers an input that disappeared while it was being opened.
        if (track.readyState === "ended") throw new Error("Input ended");
        track.onended = lose;
      }
      // The node outputs silence. Browsers only run nodes that lead to an output.
      source.connect(node).connect(context.destination);
      source.connect(monitor).connect(speakers);
      input.monitor = monitor;
      this.#applyVolume(id);
      await context.resume();
      input.state = "open";
      input.delay = delay() + (context.baseLatency || 0) + (context.outputLatency || 0);
      this.#publish();
    } catch {
      if (this.#inputs.get(id) === input) lose();
      else input.stop();
    }
  }

  async #start(): Promise<{ context: AudioContext; speakers: AudioNode }> {
    const context = new AudioContext({ latencyHint: "interactive" });
    try {
      await context.audioWorklet.addModule(processorUrl);
    } catch (error) {
      this.#context = null;
      throw error;
    }
    // Four voices together must not distort, and feedback must not grow without limit.
    const speakers = new DynamicsCompressorNode(context, {
      threshold: -12,
      knee: 0,
      ratio: 20,
      attack: 0.003,
      release: 0.1,
    });
    speakers.connect(context.destination);
    return { context, speakers };
  }

  #publish(changes: Partial<Snapshot> = {}): void {
    const inputs = Object.fromEntries([...this.#inputs].map(([id, { state }]) => [id, state]));
    // Only voices that the speakers play are heard late.
    const delays = [...this.#inputs].flatMap(([id, { state, delay }]) =>
      state === "open" && delay > 0 && (this.#volumes.get(id) ?? 0) > 0 ? delay : [],
    );
    const muted = [...this.#muted].filter((id) => this.#inputs.has(id));
    const delay = delays.length > 0 ? Math.max(...delays) : null;
    const devices = [...this.#local, ...this.#remotes.values()].map(({ id, label }) => ({
      id,
      label,
    }));
    this.#snapshot = { ...this.#snapshot, ...changes, devices, inputs, muted, delay };
    for (const listener of this.#listeners) listener();
  }
}
