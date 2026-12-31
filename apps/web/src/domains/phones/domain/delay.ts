/** Recording, encoding and sending take about this long before the network adds its part. */
const SENDER_SECONDS = 0.04;

/** What a connection reports about itself. Buffer values are totals since its start. */
export interface Transmission {
  roundTripSeconds: number;
  bufferedSeconds: number;
  bufferedSamples: number;
}

export const NOTHING_SENT: Transmission = {
  roundTripSeconds: 0,
  bufferedSeconds: 0,
  bufferedSamples: 0,
};

/** Estimate the seconds between a voice at the phone and its samples in the game. */
export function delayBetween(previous: Transmission, current: Transmission): number {
  const samples = current.bufferedSamples - previous.bufferedSamples;
  const buffer = samples > 0 ? (current.bufferedSeconds - previous.bufferedSeconds) / samples : 0;
  return SENDER_SECONDS + current.roundTripSeconds / 2 + buffer;
}
