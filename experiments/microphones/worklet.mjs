import { Meter } from "./meter.mjs";

class InputMeter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.meter = new Meter(sampleRate);
  }

  process(inputs, outputs) {
    // Output stays silent to avoid feeding the microphones back to the speakers.
    const result = this.meter.push(inputs[0][0], outputs[0][0].length, currentFrame);
    if (result) this.port.postMessage(result);
    return true;
  }
}

registerProcessor("input-meter", InputMeter);
