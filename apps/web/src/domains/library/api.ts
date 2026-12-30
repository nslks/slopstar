import type { components } from "@slopstar/shared/api";

export type Entry = components["schemas"]["Entry"];

const RECONNECT_DELAY = 3000;

export interface LibraryListener {
  onEntries: (entries: Entry[]) => void;
  onConnection: (connected: boolean) => void;
}

/** Follow the library until the returned function is called. Each event replaces the last state. */
export function watchLibrary({ onEntries, onConnection }: LibraryListener): () => void {
  let source: EventSource;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function connect() {
    source = new EventSource("/api/library/events");
    source.addEventListener("entries", (event: MessageEvent<string>) => {
      onEntries(JSON.parse(event.data) as Entry[]);
      onConnection(true);
    });
    source.addEventListener("error", () => {
      onConnection(false);
      // Browsers retry lost connections themselves but give up after an HTTP error.
      if (source.readyState === EventSource.CLOSED) timer = setTimeout(connect, RECONNECT_DELAY);
    });
  }

  connect();
  return () => {
    clearTimeout(timer);
    source.close();
  };
}

export type Preview = components["schemas"]["Preview"];
type ProblemCode = components["schemas"]["Problem"]["detail"];

/** The application answered with a known problem. */
export class LibraryError extends Error {
  constructor(readonly code: ProblemCode) {
    super(code);
  }
}

async function post<T>(path: string, body?: object): Promise<{ status: number; data: T }> {
  const response = await fetch(`/api/library/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data: unknown = await response.json();
  if (!response.ok) {
    const detail = (data as { detail?: unknown }).detail;
    if (typeof detail === "string") throw new LibraryError(detail as ProblemCode);
    throw new Error(`Request failed with status ${String(response.status)}`);
  }
  return { status: response.status, data: data as T };
}

export async function previewLink(url: string): Promise<Preview> {
  return (await post<Preview>("preview", { url })).data;
}

export async function addEntry(
  url: string,
  title: string,
  artist: string,
): Promise<{ entry: Entry; created: boolean }> {
  const { status, data } = await post<Entry>("entries", { url, title, artist });
  return { entry: data, created: status === 201 };
}

export async function retryEntry(videoId: string): Promise<void> {
  await post<Entry>(`entries/${videoId}/retry`);
}
