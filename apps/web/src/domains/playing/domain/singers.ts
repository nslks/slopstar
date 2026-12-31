import type { Difficulty } from "@slopstar/game-engine";

import type { Seat } from "../../phones";

export const MAX_SINGERS = 4;

/** Place in the lobby. It also decides the color. */
export type Slot = 0 | 1 | 2 | 3;

export interface Singer {
  slot: Slot;
  name: string;
  deviceId: string | null;
  difficulty: Difficulty;
}

const SLOTS: readonly Slot[] = [0, 1, 2, 3];

export function addSinger(singers: readonly Singer[]): Singer[] {
  const slot = SLOTS.find((candidate) => singers.every((singer) => singer.slot !== candidate));
  if (slot === undefined) return [...singers];
  const added: Singer = {
    slot,
    name: `Player ${String(slot + 1)}`,
    deviceId: null,
    difficulty: "normal",
  };
  return [...singers, added].sort((a, b) => a.slot - b.slot);
}

export function changeSinger(
  singers: readonly Singer[],
  slot: Slot,
  changes: Partial<Omit<Singer, "slot">>,
): Singer[] {
  return singers.map((singer) => (singer.slot === slot ? { ...singer, ...changes } : singer));
}

export function removeSinger(singers: readonly Singer[], slot: Slot): Singer[] {
  return singers.filter((singer) => singer.slot !== slot);
}

/**
 * Give a phone a place in the lobby, or its old place back after a new start of its page.
 * Returns null if nothing changes, because it sits already or has to wait.
 */
export function seatPhone(
  singers: readonly Singer[],
  phone: { id: string; name: string },
  { inLobby, isLost }: { inLobby: boolean; isLost: (deviceId: string) => boolean },
): Singer[] | null {
  if (singers.some(({ deviceId }) => deviceId === phone.id)) return null;
  const returning = singers.find(
    ({ deviceId, name }) => deviceId !== null && isLost(deviceId) && name === phone.name,
  );
  if (returning) return changeSinger(singers, returning.slot, { deviceId: phone.id });
  if (!inLobby) return null;
  const everyone = singers.some(({ deviceId }) => deviceId === null) ? singers : addSinger(singers);
  const free = everyone.find(({ deviceId }) => deviceId === null);
  return free ? changeSinger(everyone, free.slot, { deviceId: phone.id, name: phone.name }) : null;
}

/** What a phone is told about its place. */
export function seatOf(singers: readonly Singer[], phoneId: string, inLobby: boolean): Seat {
  const singer = singers.find(({ deviceId }) => deviceId === phoneId);
  if (singer) return { kind: "seated", slot: singer.slot, name: singer.name };
  // In the lobby every free place has been given away already.
  return { kind: inLobby ? "full" : "waiting" };
}

/** Each input belongs to one singer only. */
export function isTaken(singers: readonly Singer[], slot: Slot, deviceId: string): boolean {
  return singers.some((singer) => singer.slot !== slot && singer.deviceId === deviceId);
}

/** Explain what still prevents a start, or return null. */
export function obstacle(
  singers: readonly Singer[],
  isOpen: (deviceId: string) => boolean,
): "singer" | "name" | "microphone" | null {
  if (singers.length === 0) return "singer";
  if (singers.some(({ name }) => name.trim() === "")) return "name";
  if (singers.some(({ deviceId }) => deviceId === null || !isOpen(deviceId))) return "microphone";
  return null;
}
