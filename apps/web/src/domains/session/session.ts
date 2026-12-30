/** Keep control of the game for this tab. Rules: docs/adr/0014-session-lease.md. */
const RENEW_MS = 5000;

export type Control = "starting" | "active" | "busy";

/** Claim control until the returned function is called. The song in play cannot be deleted. */
export function holdSession(
  clientId: string,
  videoId: string | null,
  onControl: (control: Control) => void,
): () => void {
  let stopped = false;

  async function renew() {
    const response = await fetch("/api/session", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, videoId }),
    });
    if (stopped) return;
    if (response.ok) onControl("active");
    else if (response.status === 409) onControl("busy");
  }

  function request() {
    // An unreachable application changes nothing. The next attempt follows soon.
    renew().catch(() => undefined);
  }

  function release() {
    const body = new Blob([JSON.stringify({ clientId })], { type: "application/json" });
    navigator.sendBeacon("/api/session/release", body);
  }

  request();
  const timer = setInterval(request, RENEW_MS);
  window.addEventListener("pagehide", release);
  window.addEventListener("pageshow", request);
  return () => {
    stopped = true;
    clearInterval(timer);
    window.removeEventListener("pagehide", release);
    window.removeEventListener("pageshow", request);
  };
}
