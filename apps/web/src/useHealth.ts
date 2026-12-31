import { useEffect, useState } from "react";

import { fetchHealth } from "./health";

const CHECK_MS = 10_000;

/** Describe a missing service, or return null while everything works. */
export function useHealth(): string | null {
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const check = () => {
      fetchHealth(controller.signal).then(
        ({ queue, worker }) => {
          if (!queue) setProblem("The job queue is unavailable. New songs cannot be prepared.");
          else if (!worker) setProblem("The worker is not running. New songs cannot be prepared.");
          else setProblem(null);
        },
        () => {
          if (!controller.signal.aborted) setProblem("The application does not respond.");
        },
      );
    };
    check();
    const timer = setInterval(check, CHECK_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);

  return problem;
}
