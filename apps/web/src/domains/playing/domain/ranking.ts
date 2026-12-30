import type { Score } from "@slopstar/game-engine";

import type { Singer } from "./singers";

export interface Placement {
  rank: number;
  singer: Singer;
  score: Score;
}

/** Order by points. Equal points share a rank and the next rank is left out. */
export function rank(results: readonly Omit<Placement, "rank">[]): Placement[] {
  return results
    .map((result) => ({
      ...result,
      rank: 1 + results.filter(({ score }) => score.points > result.score.points).length,
    }))
    .sort((a, b) => a.rank - b.rank || a.singer.slot - b.singer.slot);
}
