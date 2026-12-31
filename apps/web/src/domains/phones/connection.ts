/** Candidates of the local network arrive at once. Waiting longer would find nothing more. */
const GATHER_MS = 2000;

/** Both sides need no other server, because they are in the same network. */
export function createConnection(): RTCPeerConnection {
  return new RTCPeerConnection({ iceServers: [], bundlePolicy: "max-bundle" });
}

/** Wait until the description contains the network addresses of this side. */
export async function describe(connection: RTCPeerConnection): Promise<string> {
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, GATHER_MS);
    const check = () => {
      if (connection.iceGatheringState !== "complete") return;
      clearTimeout(timer);
      resolve();
    };
    connection.addEventListener("icegatheringstatechange", check);
    check();
  });
  const description = connection.localDescription?.sdp;
  if (!description) throw new Error("No connection description");
  return description;
}
