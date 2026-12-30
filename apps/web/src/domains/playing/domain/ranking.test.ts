import { expect, it } from "vitest";

import { rank } from "./ranking";
import type { Slot } from "./singers";

const result = (slot: Slot, points: number) => ({
  singer: { slot, name: `P${String(slot)}`, deviceId: null, difficulty: "normal" as const },
  score: { points, hitRate: 0, goldenHit: 0, goldenTotal: 0 },
});

it("orders by points and shares ranks on a tie", () => {
  const ranked = rank([result(0, 10), result(1, 30), result(2, 30), result(3, 0)]);
  expect(ranked.map((place) => [place.singer.slot, place.rank])).toEqual([
    [1, 1],
    [2, 1],
    [0, 3],
    [3, 4],
  ]);
});
