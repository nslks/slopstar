import type { Act } from "./domain/performance";
import { rank } from "./domain/ranking";
import { DIFFICULTIES } from "./Lobby";

export function Results({ acts }: { acts: readonly Act[] }) {
  const places = rank(
    acts.map(({ singer, performance }) => ({ singer, score: performance.scorer.score })),
  );
  return (
    <section className="results" aria-labelledby="results-heading">
      <h2 id="results-heading">Results</h2>
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Name</th>
            <th>Points</th>
            <th>Hit rate</th>
            <th>Golden notes</th>
            <th>Difficulty</th>
          </tr>
        </thead>
        <tbody>
          {places.map(({ rank, singer, score }) => (
            <tr key={singer.slot} data-slot={singer.slot} data-winner={rank === 1}>
              <td>{rank}</td>
              <td>
                {singer.name}
                {rank === 1 && places.length > 1 && " · Winner"}
              </td>
              <td>{score.points}</td>
              <td>{Math.round(score.hitRate * 100)}%</td>
              <td>
                {score.goldenHit} of {score.goldenTotal}
              </td>
              <td>{DIFFICULTIES[singer.difficulty]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
