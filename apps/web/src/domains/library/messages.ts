import { type Entry, LibraryError } from "./api";

const STAGES: Record<string, string> = {
  retrieve: "Downloading video",
  separate: "Separating vocals",
  transcribe: "Recognizing lyrics",
  pitch: "Detecting notes",
  assemble: "Finishing",
};

const FAILURES: Record<string, string> = {
  interrupted: "Preparation was interrupted several times.",
  model_unavailable: "The recognition models could not be downloaded.",
  no_vocals: "No singing was found.",
  out_of_memory: "Docker needs more memory to prepare this song.",
  network_error: "YouTube could not be reached.",
  source_too_long: "The video is longer than 20 minutes.",
  source_unavailable: "The video is private, removed, live or otherwise unavailable.",
};

export function describeStatus(entry: Entry): string {
  if (entry.status === "queued") return "Waiting";
  if (entry.status === "ready") return "Ready";
  if (entry.status === "failed") {
    return `Failed. ${FAILURES[entry.error ?? ""] ?? "Something unexpected went wrong."}`;
  }
  const stage = STAGES[entry.stage ?? ""] ?? "Preparing";
  return entry.progress === null
    ? `${stage}…`
    : `${stage}… ${String(Math.round(entry.progress * 100))}%`;
}

export function describeProblem(error: unknown): string {
  if (error instanceof LibraryError && error.code === "invalid_link") {
    return "This is not a link to a YouTube video.";
  }
  return "That did not work. Check that SlopStar is running and try again.";
}
