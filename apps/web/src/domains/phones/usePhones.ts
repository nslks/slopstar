import { useEffect, useState, useSyncExternalStore } from "react";

import { type Phone, PhoneHost } from "./host";

export interface Phones {
  host: PhoneHost;
  phones: readonly Phone[];
}

/** Keep the phones of this page connected while it is open. */
export function usePhones(): Phones {
  const [host] = useState(() => new PhoneHost());
  const phones = useSyncExternalStore(host.subscribe, host.phones);
  useEffect(
    () => () => {
      host.close();
    },
    [host],
  );
  return { host, phones };
}
