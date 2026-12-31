import { expect, it } from "vitest";

import { delayBetween, NOTHING_SENT } from "./delay";

it("adds the way through the network and the latest buffering", () => {
  const before = { roundTripSeconds: 0.5, bufferedSeconds: 100, bufferedSamples: 1000 };
  const now = { roundTripSeconds: 0.02, bufferedSeconds: 130, bufferedSamples: 2000 };
  expect(delayBetween(before, now)).toBeCloseTo(0.04 + 0.01 + 0.03);
});

it("assumes the usual sending time while nothing arrives", () => {
  expect(delayBetween(NOTHING_SENT, NOTHING_SENT)).toBeCloseTo(0.04);
});
