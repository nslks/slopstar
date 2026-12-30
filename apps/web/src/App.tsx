import { useCallback, useEffect, useState } from "react";

import { type Entry, Library } from "./domains/library";
import { addSinger, Round, type Singer } from "./domains/playing";
import { fetchHealth, type Health } from "./health";

type State = { kind: "loading" } | { kind: "loaded"; health: Health } | { kind: "unreachable" };

function describe(state: State): string {
  if (state.kind === "loading") return "Checking the local services…";
  if (state.kind === "unreachable") return "The application does not respond.";
  if (!state.health.queue) return "The job queue is unavailable. New songs cannot be prepared.";
  if (!state.health.worker) return "The worker is not running. New songs cannot be prepared.";
  return "All local services are running.";
}

export function App() {
  const [state, setState] = useState<State>({ kind: "loading" });

  const [singing, setSinging] = useState<Entry | null>(null);
  // Names and microphones stay between rounds but are never stored.
  const [singers, setSingers] = useState<Singer[]>(() => addSinger([]));
  const leave = useCallback(() => {
    setSinging(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal).then(
      (health) => {
        setState({ kind: "loaded", health });
      },
      () => {
        if (!controller.signal.aborted) setState({ kind: "unreachable" });
      },
    );
    return () => {
      controller.abort();
    };
  }, []);

  if (singing) {
    return <Round entry={singing} singers={singers} onSingers={setSingers} onLeave={leave} />;
  }

  return (
    <main>
      <h1>SlopStar</h1>
      <p role="status">{describe(state)}</p>
      <Library onSing={setSinging} />
    </main>
  );
}
