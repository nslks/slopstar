export type EntryStatus = "queued" | "processing" | "ready" | "failed";

/** One song of the library. */
export interface Entry {
  videoId: string;
  title: string;
  artist: string;
  addedAt: string;
  status: EntryStatus;
  /** Running step while processing. */
  stage: string | null;
  /** From 0 to 1 if the step can measure it. */
  progress: number | null;
  /** Reason of a failure. */
  error: string | null;
  durationMs: number | null;
}
