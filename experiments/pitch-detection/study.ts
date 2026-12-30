import assert from "node:assert/strict";
import { PitchDetector } from "pitchy";

// Independent mono buffers only. No audio files, playback or microphone access.
const cases = [
  { hz: 110, startMs: 120, gain: 0.5 },
  { hz: 220, startMs: 143, gain: 0.1 },
  { hz: 317, startMs: 171, gain: 0.5 },
  { hz: 541, startMs: 188, gain: 0.2 },
];

function measure(rate: number, size: number, count: number) {
  const hop = Math.round(rate / 100);
  const channels = cases.slice(0, count).map(({ hz, startMs, gain }) => {
    const samples = new Float32Array(rate);
    const start = Math.round((startMs * rate) / 1000);
    const stop = start + rate / 2;
    for (let i = start; i < stop; i++) {
      samples[i] = gain * Math.sin((2 * Math.PI * hz * (i - start)) / rate);
    }
    return {
      hz, start, stop, samples,
      detector: PitchDetector.forFloat32Array(size),
      first: -1,
      voiced: 0,
      misses: 0,
      silent: 0,
      falsePositives: 0,
      worstCents: 0,
    };
  });

  // Process all channels in the same hop before advancing the model clock.
  for (let end = size; end <= rate; end += hop) {
    for (const c of channels) {
      const frame = c.samples.subarray(end - size, end);
      const [hz, clarity] = c.detector.findPitch(frame, rate);
      const accepted = Number.isFinite(hz) && hz > 0 && clarity >= 0.9;
      const error = accepted ? Math.abs(1200 * Math.log2(hz / c.hz)) : Infinity;
      if (end <= c.start || end - size >= c.stop) {
        c.silent++;
        if (accepted) c.falsePositives++;
      } else {
        if (c.first < 0 && error <= 10) c.first = end;
        if (end - size >= c.start && end <= c.stop) {
          c.voiced++;
          if (!accepted) c.misses++;
          else c.worstCents = Math.max(c.worstCents, error);
        }
      }
    }
  }

  return channels.map((c) => ({
    rate, size, count, hz: c.hz,
    voiced: c.voiced,
    misses: c.misses,
    silent: c.silent,
    falsePositives: c.falsePositives,
    worstCents: c.worstCents,
    onsetMs: c.first < 0 ? null : ((c.first - c.start) * 1000) / rate,
  }));
}

const rows = [44100, 48000].flatMap((rate) =>
  [2048, 4096].flatMap((size) =>
    [1, 2, 4].flatMap((count) => measure(rate, size, count)),
  ),
);
console.log(JSON.stringify({ node: process.version, arch: process.arch, rows }, null, 2));
for (const row of rows) {
  const details = JSON.stringify(row);
  assert.ok(row.silent > 0 && row.voiced > 0, details);
  assert.equal(row.falsePositives, 0, details);
  assert.equal(row.misses, 0, details);
  assert.ok(row.worstCents <= 10, details);
  assert.ok(row.onsetMs !== null && row.onsetMs <= (1000 * row.size) / row.rate + 10, details);
}
