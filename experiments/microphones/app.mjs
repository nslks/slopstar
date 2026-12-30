const discover = document.querySelector("#discover");
const start = document.querySelector("#start");
const stop = document.querySelector("#stop");
const status = document.querySelector("#status");
const timing = document.querySelector("#timing");
const list = document.querySelector("main");
const rows = [];
let active;

function controls() {
  const ids = rows.map((row) => row.select.value).filter(Boolean);
  discover.disabled = Boolean(active);
  stop.disabled = !active;
  start.disabled = Boolean(active) || !ids.length || new Set(ids).size !== ids.length;
  for (const { select } of rows) {
    select.disabled = Boolean(active);
    for (const option of select.options) {
      option.disabled = option.value !== select.value && ids.includes(option.value);
    }
  }
}

function finish(message) {
  const run = active;
  if (!run) return;
  active = null;
  cancelAnimationFrame(run.animation);
  for (const stream of run.streams) {
    for (const track of stream.getTracks()) track.stop();
  }
  run.context?.close();
  for (const row of rows) row.meter.value = -90;
  status.textContent = message;
  controls();
}

discover.onclick = async () => {
  discover.disabled = start.disabled = true;
  rows.length = 0;
  list.replaceChildren();
  timing.textContent = "";
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error("Open in a supported browser on localhost.");
    const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
    let devices;
    try {
      devices = (await navigator.mediaDevices.enumerateDevices()).filter(
        (device) => device.kind === "audioinput" && device.deviceId &&
          !["default", "communications"].includes(device.deviceId),
      );
    } finally {
      probe.getTracks().forEach((track) => track.stop());
    }
    if (!devices.length) throw Error("No individually selectable inputs found.");
    for (let i = 1; i <= 4; i++) {
      const row = document.createElement("section");
      const label = document.createElement("label");
      label.textContent = "Input " + i + " ";
      const select = document.createElement("select");
      select.add(new Option("Unused", ""));
      devices.forEach((d, index) => select.add(new Option(d.label || "Device " + (index + 1), d.deviceId)));
      select.onchange = controls;
      label.append(select);
      const meter = document.createElement("meter");
      meter.min = -90;
      meter.max = 0;
      meter.value = -90;
      meter.setAttribute("aria-label", "Input " + i + " RMS in dBFS");
      const output = document.createElement("output");
      row.append(label, meter, output);
      list.append(row);
      rows.push({ select, meter, output });
    }
    status.textContent = "Choose each physical USB input once. Avoid aliases.";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    controls();
  }
};

function measureFrames(run) {
  let first, previous, count = 0, longest = 0;
  function tick(now) {
    if (run !== active) return;
    if (previous !== undefined) {
      count++;
      longest = Math.max(longest, now - previous);
      if (count % 15 === 0) {
        timing.textContent = [
          run.context.state,
          run.context.sampleRate + " Hz",
          (count * 1000 / (now - first)).toFixed(1) + " FPS",
          "max frame gap " + longest.toFixed(1) + " ms",
        ].join(" · ");
      }
    } else first = now;
    previous = now;
    run.animation = requestAnimationFrame(tick);
  }
  run.animation = requestAnimationFrame(tick);
}

async function attach(run, row) {
  const id = row.select.value;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { deviceId: { exact: id }, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  if (run !== active) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  run.streams.push(stream);
  const [track] = stream.getAudioTracks();
  const actual = track.getSettings().deviceId;
  if (actual && actual !== id) throw Error("Device substitution detected. List inputs again.");
  const name = row.select.selectedOptions[0].text;
  const abort = (reason) => {
    if (active === run) finish(name + " " + reason + ". Reconnect and list inputs again.");
  };
  track.onended = () => abort("disconnected");
  if (track.readyState === "ended") return abort("unavailable");
  let missing = 0, muted = 0, peak = 0;
  track.onmute = () => { muted++; };
  const source = run.context.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(run.context, "input-meter", { channelCount: 1, channelCountMode: "explicit" });
  node.onprocessorerror = () => abort("processor failed");
  node.port.onmessage = ({ data }) => {
    if (run !== active) return;
    missing += data.missing;
    peak = Math.max(peak, data.peak);
    const db = 20 * Math.log10(data.rms);
    row.meter.value = Math.max(-90, Math.min(0, db));
    row.output.textContent = [
      track.muted ? "Muted" : db.toFixed(1) + " dBFS",
      "max peak " + peak.toFixed(3),
      "missing frames " + missing,
      "mute events " + muted,
      "graph frame " + data.frame,
      actual ? "ID matched" : "ID unverified",
    ].join(" · ");
  };
  source.connect(node).connect(run.context.destination);
}

start.onclick = async () => {
  const run = { streams: [] };
  active = run;
  controls();
  timing.textContent = "";
  for (const row of rows) row.output.textContent = "";
  status.textContent = "Opening selected inputs…";
  try {
    run.context = new AudioContext();
    await run.context.resume();
    await run.context.audioWorklet.addModule("./worklet.mjs");
    for (const row of rows) {
      if (active !== run) return;
      if (row.select.value) await attach(run, row);
    }
    if (active !== run) return;
    status.textContent = "Measuring. Stop to freeze the final readings.";
    measureFrames(run);
  } catch (error) {
    if (active === run) finish(error.name + " — " + error.message);
  }
};
stop.onclick = () => finish("Stopped. Last readings retained on screen.");
window.addEventListener("pagehide", () => finish("Stopped."));
