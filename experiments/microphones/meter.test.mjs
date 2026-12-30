import { test } from "node:test";
import assert from "node:assert/strict";
import { Meter } from "./meter.mjs";

test("one 50 ms window of 440 Hz at half amplitude", () => {
  const meter = new Meter(48000);
  const sine = Float32Array.from({ length: 2400 }, (_, i) =>
    0.5 * Math.sin((2 * Math.PI * 440 * i) / 48000),
  );
  const { rms, peak, frame, missing } = meter.push(sine, 2400, 1000);
  assert.ok(Math.abs(rms - 0.5 / Math.SQRT2) < 1e-6);
  assert.equal(peak, 0.5);
  assert.equal(frame, 3400);
  assert.equal(missing, 0);
});

test("separate inputs distinguish digital silence from absent channels", () => {
  const meters = Array.from({ length: 4 }, () => new Meter(44100));
  const channels = [0, 0.5, -1].map((v) => new Float32Array(128).fill(v));
  for (let i = 0; i < 17; i++) {
    meters.forEach((meter, j) => assert.equal(meter.push(channels[j], 128, i * 128), null));
  }
  const results = meters.map((meter, j) => meter.push(channels[j], 128, 2176));
  assert.deepEqual(results.map((r) => r.rms), [0, 0.5, 1, 0]);
  assert.deepEqual(results.map((r) => r.missing), [0, 0, 0, 2304]);
  for (const meter of meters) {
    assert.deepEqual(meter.push(new Float32Array(2205), 2205, 2304),
      { rms: 0, peak: 0, missing: 0, frame: 4509 });
  }
});
