/** Runs on the audio thread. Samples never leave it, only readings do. */
import { Analyzer } from "./analyzer";

// TypeScript ships no types for the global scope of audio worklets.
declare const sampleRate: number;
declare const currentFrame: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

class PitchProcessor extends AudioWorkletProcessor {
  readonly #analyzer = new Analyzer(sampleRate);

  process([input]: Float32Array[][]): boolean {
    const block = input?.[0];
    if (block) {
      const reading = this.#analyzer.push(block, currentFrame + block.length);
      if (reading) this.port.postMessage(reading);
    }
    return true;
  }
}

registerProcessor("pitch", PitchProcessor);
