/** Access to the microphones of this computer through the browser. */

export interface Device {
  id: string;
  label: string;
}

/** An open input. */
export interface Capture {
  stream: MediaStream;
  /** Current seconds between sound and samples. */
  delay: () => number;
  end: () => void;
}

/** These entries repeat a device that is also listed by itself. */
const ALIASES = ["default", "communications"];

function stopTracks(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

/** Not every browser reports the delay. */
function delayOf(stream: MediaStream): number {
  const settings = stream.getAudioTracks()[0]?.getSettings() as { latency?: number } | undefined;
  return settings?.latency ?? 0;
}

export async function askForAccess(): Promise<"granted" | "denied" | "missing"> {
  try {
    stopTracks(await navigator.mediaDevices.getUserMedia({ audio: true }));
    return "granted";
  } catch (error) {
    const denied = error instanceof DOMException && error.name === "NotAllowedError";
    return denied ? "denied" : "missing";
  }
}

/** List the inputs without asking. Browsers hide the names without permission. */
export async function listDevices(): Promise<Device[]> {
  const found = await navigator.mediaDevices.enumerateDevices();
  return found
    .filter(({ kind, deviceId }) => kind === "audioinput" && !ALIASES.includes(deviceId))
    .filter(({ deviceId, label }) => deviceId && label)
    .map(({ deviceId, label }) => ({ id: deviceId, label }));
}

export async function captureDevice(id: string): Promise<Capture> {
  const stream = await navigator.mediaDevices.getUserMedia({
    // Processing meant for calls would distort singing.
    audio: {
      deviceId: { exact: id },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  const delay = delayOf(stream);
  return {
    stream,
    delay: () => delay,
    end: () => {
      stopTracks(stream);
    },
  };
}
