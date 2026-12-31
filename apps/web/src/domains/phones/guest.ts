import { createConnection, describe } from "./connection";
import { readSeat, type Seat } from "./domain/messages";

const ASK_MS = 500;
const ANSWER_WITHIN_MS = 15_000;
const RETRY_MS = 1000;
/** The game takes a phone that stays silent for a few of these for lost. */
const REPORT_MS = 1000;
/** A connection that needs longer than this to recover is made anew. */
const LOST_AFTER_MS = 3000;

export type GuestState =
  | { kind: "idle" }
  | { kind: "connecting" }
  | { kind: "connected"; seat: Seat }
  | { kind: "ended"; reason: "denied" | "expired" | "crowded" | "dismissed" | "left" };

class RefusedError extends Error {
  constructor(readonly reason: "expired" | "crowded") {
    super(reason);
  }
}

interface Pass {
  guestId: string;
  secret: string;
}

async function post(path: string, body: object): Promise<Response> {
  const response = await fetch(`/guest/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 403) throw new RefusedError("expired");
  if (response.status === 409) throw new RefusedError("crowded");
  if (!response.ok) throw new Error(`Joining failed with status ${String(response.status)}`);
  return response;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The phone's side: one microphone that is sent to the shared screen. */
export class PhoneGuest {
  readonly #listeners = new Set<() => void>();
  #state: GuestState = { kind: "idle" };
  #stream: MediaStream | null = null;
  #connection: RTCPeerConnection | null = null;
  #channel: RTCDataChannel | null = null;
  #profile = { name: "", muted: false };

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly state = (): GuestState => this.#state;

  get stream(): MediaStream | null {
    return this.#stream;
  }

  async join(token: string, name: string): Promise<void> {
    this.#profile = { name, muted: false };
    this.#publish({ kind: "connecting" });
    try {
      this.#stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch {
      this.#end("denied");
      return;
    }
    for (const track of this.#stream.getTracks()) {
      // The system took the microphone away, for example for a call.
      track.onended = () => {
        this.leave();
      };
    }
    let pass: Pass | null = null;
    while (this.#active()) {
      try {
        pass ??= (await (await post("join", { token })).json()) as Pass;
        await this.#connect(pass);
      } catch (error) {
        if (error instanceof RefusedError) {
          this.#end(error.reason);
          return;
        }
      }
      await pause(RETRY_MS);
    }
  }

  /** Leaving can happen at any time while something else is awaited. */
  #active(): boolean {
    return this.#stream !== null;
  }

  setMuted(muted: boolean): void {
    this.#profile = { ...this.#profile, muted };
    for (const track of this.#stream?.getTracks() ?? []) track.enabled = !muted;
    this.#introduce();
  }

  leave(): void {
    if (this.#channel?.readyState === "open") this.#channel.send("bye");
    this.#end("left");
  }

  /** Connect and return when the connection is lost. */
  async #connect(pass: Pass): Promise<void> {
    if (!this.#stream) return;
    const connection = createConnection();
    this.#connection = connection;
    const channel = connection.createDataChannel("control");
    this.#channel = channel;
    const lost = new Promise<void>((resolve) => {
      channel.onclose = () => {
        resolve();
      };
      let timer: ReturnType<typeof setTimeout> | undefined;
      connection.onconnectionstatechange = () => {
        clearTimeout(timer);
        const state = connection.connectionState;
        if (state === "failed" || state === "closed") resolve();
        if (state === "disconnected") timer = setTimeout(resolve, LOST_AFTER_MS);
      };
    });
    const reports = setInterval(() => {
      this.#introduce();
    }, REPORT_MS);
    try {
      for (const track of this.#stream.getTracks()) connection.addTrack(track, this.#stream);
      channel.onopen = () => {
        this.#publish({ kind: "connected", seat: { kind: "waiting" } });
        this.#introduce();
      };
      channel.onmessage = ({ data }: MessageEvent<unknown>) => {
        const seat = readSeat(data);
        if (seat?.kind === "dismissed") this.#end("dismissed");
        else if (seat) this.#publish({ kind: "connected", seat });
      };
      await connection.setLocalDescription(await connection.createOffer());
      await post("offer", { ...pass, description: await describe(connection) });
      const answer = await this.#answer(pass);
      await connection.setRemoteDescription({ type: "answer", sdp: answer });
      await lost;
    } finally {
      clearInterval(reports);
      connection.onconnectionstatechange = null;
      connection.close();
      if (this.#active()) this.#publish({ kind: "connecting" });
    }
  }

  async #answer(pass: Pass): Promise<string> {
    for (let waited = 0; waited < ANSWER_WITHIN_MS && this.#active(); waited += ASK_MS) {
      await pause(ASK_MS);
      const { description } = (await (await post("answer", pass)).json()) as {
        description: string | null;
      };
      if (description) return description;
    }
    throw new Error("The game does not answer");
  }

  #introduce(): void {
    if (this.#channel?.readyState === "open") this.#channel.send(JSON.stringify(this.#profile));
  }

  #end(reason: Extract<GuestState, { kind: "ended" }>["reason"]): void {
    if (this.#state.kind === "ended") return;
    const connection = this.#connection;
    for (const track of this.#stream?.getTracks() ?? []) {
      track.onended = null;
      track.stop();
    }
    this.#stream = null;
    this.#connection = null;
    this.#publish({ kind: "ended", reason });
    // Closing at once would swallow the last message.
    setTimeout(() => {
      connection?.onconnectionstatechange?.(new Event("connectionstatechange"));
      connection?.close();
    }, 200);
  }

  #publish(state: GuestState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener();
  }
}
