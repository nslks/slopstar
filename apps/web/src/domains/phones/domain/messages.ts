/** Messages between a phone and the shared screen. They travel directly, never through a server. */

export interface FromPhone {
  name: string;
  muted: boolean;
}

export type Seat =
  /** Place of the singer, which decides the color. */
  | { kind: "seated"; slot: 0 | 1 | 2 | 3; name: string }
  | { kind: "waiting" }
  | { kind: "full" }
  | { kind: "dismissed" };

export const NAME_LENGTH = 20;

function parse(data: unknown): Record<string, unknown> | null {
  if (typeof data !== "string" || data.length > 1000) return null;
  try {
    const value: unknown = JSON.parse(data);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Phones are guests, so nothing they send is trusted. */
export function readFromPhone(data: unknown): FromPhone | null {
  const message = parse(data);
  if (typeof message?.name !== "string" || typeof message.muted !== "boolean") return null;
  const name = message.name.trim().slice(0, NAME_LENGTH);
  return name ? { name, muted: message.muted } : null;
}

export function readSeat(data: unknown): Seat | null {
  const message = parse(data);
  switch (message?.kind) {
    case "waiting":
    case "full":
    case "dismissed":
      return { kind: message.kind };
    case "seated": {
      const { slot, name } = message;
      if ((slot !== 0 && slot !== 1 && slot !== 2 && slot !== 3) || typeof name !== "string") {
        return null;
      }
      return { kind: "seated", slot, name };
    }
    default:
      return null;
  }
}
