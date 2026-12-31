import type { Entry } from "./domain/entry";

/** Test double, because jsdom has no EventSource. */
export class FakeEventSource extends EventTarget {
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readyState = 1;

  constructor(readonly url: string) {
    super();
    FakeEventSource.instances.push(this);
  }

  static get latest(): FakeEventSource {
    const latest = FakeEventSource.instances.at(-1);
    if (!latest) throw new Error("Nothing connected");
    return latest;
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  send(entries: Entry[]) {
    this.dispatchEvent(new MessageEvent("entries", { data: JSON.stringify(entries) }));
  }

  fail(readyState: number) {
    this.readyState = readyState;
    this.dispatchEvent(new Event("error"));
  }
}

export function entry(changes: Partial<Entry> = {}): Entry {
  return {
    videoId: "abcdefghi-_",
    title: "Song",
    artist: "Band",
    addedAt: "2026-12-30T20:00:00Z",
    status: "queued",
    stage: null,
    progress: null,
    error: null,
    durationMs: null,
    ...changes,
  };
}
