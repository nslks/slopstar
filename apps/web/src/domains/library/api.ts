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
