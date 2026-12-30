# Round behavior

Follow [the baseline](product-spec.md#3-round-flow) for the controls and results. The lobby retains player names and devices between rounds. Scores belong to a round only.

| Event | Observable outcome |
| --- | --- |
| Start with valid assignments | Countdown, then full playback and scoring |
| Pause | Freeze scoring and playback together |
| Lose an input | Pause and offer reconnection, removal or abort |
| Resume | Continue at the paused position with no extra points |
| Restart | Clear scores and return to the beginning |
| Abort | Exit without results |
| Finish | Show temporary results until replay, selection or exit |

[ADR 0013](adr/0013-scoring.md) defines tolerances, points, golden notes, hit rate and ranking.
