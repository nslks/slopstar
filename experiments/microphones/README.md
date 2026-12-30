# USB input probe

[Investigation #52](https://github.com/nslks/slopstar/issues/52) · [Run record requirements](../README.md#run-record)

This isolated page asks the host browser for up to four selected inputs. Each source feeds its own mono AudioWorklet. The page shows aggregate signal measurements, keeps the output silent and discards samples immediately. Stop releases the tracks. No device mapping into Docker is needed.

## Run locally

From the repository root, use the stock images directly. There is no project image to build. Check that port 8765 is free first.

```sh
cd experiments/microphones
docker run --rm -v "$PWD:/probe:ro" -w /probe node:24-alpine \
  sh -ec 'node --check app.mjs && node --check worklet.mjs && node --test meter.test.mjs'
docker run --rm --name slopstar-usb-probe -p 127.0.0.1:8765:8765 \
  -v "$PWD:/probe:ro" -w /probe python:3.13-alpine python -m http.server 8765
```

Open [localhost](http://localhost:8765/) in the desktop browser under test. Stop capture on the page and press Ctrl+C in the terminal to remove the container. Alternatively run `docker stop slopstar-usb-probe`. The read-only mount prevents writes to the project.

## Protocol

1. Record the commit, image digests, OS and CPU, browser version, screen mode and USB topology. Start on Apple Silicon macOS and follow the [desktop matrix](../../docs/testing.md#desktop-compatibility). Use a foreground tab.
2. Connect one microphone, allow access, select it and start. Discovery opens the default input briefly for labels. During measurement each requested ID must be unique. Check the physical devices manually because aliases can refer to the same hardware. A multichannel interface exposed as one device occupies a single slot.
3. Repeat with two and four separate microphones. Observe a quiet baseline, then direct an isolated synthetic test tone to each input in turn at a fixed level and distance. Compare simultaneous RMS readings to estimate spill. Record room and gain conditions. Avoid exposing device IDs or personal labels.
4. Unplug one input. An ended track should stop the run and release all remaining streams. Record substitution, silence or mute if the browser responds differently. Reconnect, list devices again and restart. Include denied permission and recovery.
5. Repeat for the same duration during the [processing experiment](../song-processing/README.md) once available. At 1080p compare requestAnimationFrame rate with 60 FPS and note the maximum interval. This lightweight page does not reproduce game rendering.

## Reading the evidence

- RMS covers roughly 50 ms, displayed in dBFS. The bar bottoms out at −90 dBFS. Peak is the largest absolute sample since start. An ID match confirms browser settings only.
- Missing frames count worklet frames with no input channel. A browser can substitute zeros. Silence alone cannot prove a dropout. Mute events are reported separately.
- Graph frames refer to the shared audio context after browser resampling. They cannot establish hardware clock drift or end-to-end delay. Monitoring latency, scoring alignment, pitch accuracy and drift remain separate measurements. Do not infer them from UI refresh times.

## Verification status

The unit tests use a generated 440 Hz sine and four independent synthetic channels, including silence and missing blocks. Expected results include half-scale peak, RMS near 0.354 and independent counters. No external fixtures are required.

The development environment had no reachable Docker socket. Docker tests, container startup, browser behavior and physical runs with one, two or four microphones are unverified. Keep #52 open until the hardware and timing evidence is available.

## Browser smoke check

From the repository root, run the following in Docker.

```sh
docker build -t usb-smoke experiments/microphones
docker run --rm --network none --shm-size=1g usb-smoke
docker image rm usb-smoke
```

This checks Chromium discovery, duplicate prevention, worklet messages, animation and stopping with one browser-generated input. The test starts an ephemeral loopback server within the container. A pass cannot verify a physical USB device, browser permission prompts, audio quality or other browsers.
