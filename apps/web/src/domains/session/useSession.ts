import { useEffect, useState } from "react";

import { type Control, holdSession } from "./session";

export function useSession(videoId: string | null): Control {
  const [clientId] = useState(() => crypto.randomUUID());
  const [control, setControl] = useState<Control>("starting");
  useEffect(() => holdSession(clientId, videoId, setControl), [clientId, videoId]);
  return control;
}
