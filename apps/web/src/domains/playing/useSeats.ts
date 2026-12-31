import { useEffect, useRef } from "react";

import type { Microphones, Snapshot } from "../microphones";
import type { Phones } from "../phones";
import { removeSinger, seatOf, seatPhone, type Singer } from "./domain/singers";

interface Options {
  singers: readonly Singer[];
  onSingers: (singers: Singer[]) => void;
  inLobby: boolean;
  phones: Phones;
  microphones: Microphones;
  snapshot: Snapshot;
  /** Volume of each place from 0 to 1. */
  volumes: readonly number[];
}

/** Connect singers with their inputs and phones with free places. Returns how to remove a singer. */
export function useSeats(options: Options): (singer: Singer) => void {
  const { singers, onSingers, inLobby, microphones, snapshot, volumes } = options;
  const { host, phones } = options.phones;

  // Attach phones before their inputs are selected.
  const streams = useRef(new Map<string, MediaStream>());
  useEffect(() => {
    const attached = streams.current;
    for (const id of [...attached.keys()]) {
      if (phones.some((phone) => phone.id === id && phone.stream === attached.get(id))) continue;
      attached.delete(id);
      microphones.detach(id);
    }
    for (const { id, name, stream } of phones) {
      if (!stream || attached.has(id)) continue;
      attached.set(id, stream);
      microphones.attach({ id, label: `${name}’s phone`, stream, delay: () => host.delay(id) });
    }
  }, [microphones, host, phones]);

  useEffect(() => {
    microphones.select(singers.flatMap(({ deviceId }) => deviceId ?? []));
  }, [microphones, singers]);

  useEffect(() => {
    for (const { slot, deviceId } of singers) {
      if (deviceId) microphones.setVolume(deviceId, volumes[slot] ?? 0);
    }
  }, [microphones, singers, volumes]);

  useEffect(() => {
    const isLost = (id: string) => snapshot.inputs[id] === "lost";
    for (const phone of phones) {
      const seated = phone.stream && seatPhone(singers, phone, { inLobby, isLost });
      if (seated) {
        // The remaining phones follow once this change has arrived.
        onSingers(seated);
        return;
      }
      host.assign(phone.id, seatOf(singers, phone.id, inLobby));
    }
  }, [host, phones, singers, onSingers, inLobby, snapshot]);

  return ({ slot, deviceId }) => {
    if (deviceId && phones.some(({ id }) => id === deviceId)) host.dismiss(deviceId);
    onSingers(removeSinger(singers, slot));
  };
}
