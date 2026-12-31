import { REMOTE } from "../microphones";
import { answer, dismiss, invite, type Invitation, takeOffers, withdraw } from "./api";
import { createConnection, describe } from "./connection";
import { delayBetween, NOTHING_SENT, type Transmission } from "./domain/delay";
import { readFromPhone, type Seat } from "./domain/messages";

const POLL_MS = 1000;
/** Phones report every second. Browsers notice a vanished or locked phone much later. */
const LOST_AFTER_MS = 3000;
const UNKNOWN_DELAY = delayBetween(NOTHING_SENT, NOTHING_SENT);

export interface Phone {
  /** Works as the ID of an input. */
  id: string;
  name: string;
  muted: boolean;
  /** Null while the connection is interrupted. */
  stream: MediaStream | null;
}

interface Guest {
  phone: Phone | null;
  connection: RTCPeerConnection;
  channel: RTCDataChannel | null;
  stream: MediaStream | null;
  sink: HTMLAudioElement;
  delay: number;
  sent: Transmission;
  /** Time of the last report. */
  heard: number;
  seat: string;
}

/** Owns the connections to all phones. They outlive a round. */
export class PhoneHost {
  readonly #guests = new Map<string, Guest>();
  readonly #listeners = new Set<() => void>();
  #phones: readonly Phone[] = [];
  #inviting = false;
  #timer: ReturnType<typeof setInterval> | undefined;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Phones that told their name. */
  readonly phones = (): readonly Phone[] => this.#phones;

  async invite(): Promise<Invitation> {
    const invitation = await invite();
    this.#inviting = true;
    this.#watch();
    return invitation;
  }

  /** Accept no further phones. Connected ones stay. */
  withdraw(): void {
    this.#inviting = false;
    withdraw().catch(() => undefined);
  }

  /** Seconds between a voice and its samples, estimated from the connection. */
  delay(id: string): number {
    return this.#guests.get(id.slice(REMOTE.length))?.delay ?? UNKNOWN_DELAY;
  }

  /** Tell a phone its place. */
  assign(id: string, seat: Seat): void {
    const guest = this.#guests.get(id.slice(REMOTE.length));
    const message = JSON.stringify(seat);
    if (guest?.channel?.readyState !== "open" || guest.seat === message) return;
    guest.seat = message;
    guest.channel.send(message);
  }

  dismiss(id: string): void {
    this.assign(id, { kind: "dismissed" });
    const guestId = id.slice(REMOTE.length);
    dismiss(guestId).catch(() => undefined);
    this.#remove(guestId);
  }

  close(): void {
    for (const id of [...this.#guests.keys()]) this.#remove(id);
    clearInterval(this.#timer);
    this.#timer = undefined;
  }

  #watch(): void {
    this.#timer ??= setInterval(() => {
      if (!this.#inviting && this.#guests.size === 0) {
        clearInterval(this.#timer);
        this.#timer = undefined;
        return;
      }
      // An unreachable application changes nothing for connected phones.
      this.#poll().catch(() => undefined);
    }, POLL_MS);
  }

  async #poll(): Promise<void> {
    for (const [id, guest] of [...this.#guests]) {
      if (guest.stream && performance.now() - guest.heard > LOST_AFTER_MS) this.#lose(id);
    }
    await Promise.all([...this.#guests.values()].map((guest) => this.#measure(guest)));
    for (const { guestId, description } of await takeOffers()) {
      this.#accept(guestId, description).catch(() => {
        this.#lose(guestId);
      });
    }
  }

  /** A phone connects for the first time or again. */
  async #accept(id: string, offer: string): Promise<void> {
    const previous = this.#guests.get(id);
    if (previous) this.#disconnect(previous);
    const connection = createConnection();
    const guest: Guest = {
      phone: previous?.phone ?? null,
      connection,
      channel: null,
      stream: null,
      sink: new Audio(),
      delay: UNKNOWN_DELAY,
      sent: NOTHING_SENT,
      heard: performance.now(),
      seat: "",
    };
    this.#guests.set(id, guest);
    connection.ontrack = ({ streams: [stream], receiver }) => {
      if (!stream) return;
      // Late voices are worse than small gaps.
      if ("jitterBufferTarget" in receiver) receiver.jitterBufferTarget = 0;
      // Chromium passes on remote sound only while an element plays it, even without volume.
      guest.sink.srcObject = stream;
      guest.sink.muted = true;
      guest.sink.play().catch(() => undefined);
      guest.stream = stream;
      this.#publish();
    };
    connection.ondatachannel = ({ channel }) => {
      guest.channel = channel;
      channel.onmessage = ({ data }: MessageEvent<unknown>) => {
        if (data === "bye") {
          this.#remove(id);
          return;
        }
        const message = readFromPhone(data);
        if (!message) return;
        guest.heard = performance.now();
        const { phone } = guest;
        if (phone?.name === message.name && phone.muted === message.muted) return;
        guest.phone = { id: REMOTE + id, stream: null, ...message };
        this.#publish();
      };
      channel.onclose = () => {
        if (this.#guests.get(id) === guest) this.#lose(id);
      };
    };
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === "failed" && this.#guests.get(id) === guest) this.#lose(id);
    };
    await connection.setRemoteDescription({ type: "offer", sdp: offer });
    await connection.setLocalDescription(await connection.createAnswer());
    await answer(id, await describe(connection));
  }

  async #measure(guest: Guest): Promise<void> {
    if (guest.connection.connectionState !== "connected") return;
    const sent = { ...guest.sent, roundTripSeconds: 0 };
    (await guest.connection.getStats()).forEach((report: Record<string, unknown>) => {
      if (report.type === "candidate-pair" && typeof report.currentRoundTripTime === "number") {
        sent.roundTripSeconds = Math.max(sent.roundTripSeconds, report.currentRoundTripTime);
      }
      if (report.type === "inbound-rtp" && report.kind === "audio") {
        sent.bufferedSeconds = Number(report.jitterBufferDelay ?? 0);
        sent.bufferedSamples = Number(report.jitterBufferEmittedCount ?? 0);
      }
    });
    guest.delay = delayBetween(guest.sent, sent);
    guest.sent = sent;
  }

  #lose(id: string): void {
    const guest = this.#guests.get(id);
    if (!guest) return;
    if (!guest.phone) {
      this.#remove(id);
      return;
    }
    this.#disconnect(guest);
    guest.stream = null;
    this.#publish();
  }

  #remove(id: string): void {
    const guest = this.#guests.get(id);
    if (!guest) return;
    this.#guests.delete(id);
    // Closing at once would swallow the last message.
    setTimeout(() => {
      this.#disconnect(guest);
    }, 200);
    this.#publish();
  }

  #disconnect(guest: Guest): void {
    guest.sink.srcObject = null;
    if (guest.channel) guest.channel.onclose = null;
    guest.connection.onconnectionstatechange = null;
    guest.connection.close();
  }

  #publish(): void {
    this.#phones = [...this.#guests.values()].flatMap(({ phone, stream }) =>
      phone ? { ...phone, stream } : [],
    );
    for (const listener of this.#listeners) listener();
  }
}
