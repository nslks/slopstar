// Aggregate signal statistics only. Never copy or retain sample buffers.
export class Meter {
  constructor(rate) {
    this.window = Math.round(rate / 20);
    this.reset();
  }

  reset() {
    this.frames = 0;
    this.missing = 0;
    this.energy = 0;
    this.peak = 0;
  }

  push(channel, frames, firstFrame) {
    if (!channel) this.missing += frames;
    else {
      for (const sample of channel) {
        this.energy += sample * sample;
        this.peak = Math.max(this.peak, Math.abs(sample));
      }
    }

    this.frames += frames;
    if (this.frames < this.window) return null;
    const result = {
      frame: firstFrame + frames,
      missing: this.missing,
      rms: Math.sqrt(this.energy / this.frames),
      peak: this.peak,
    };
    this.reset();
    return result;
  }
}
