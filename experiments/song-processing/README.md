# Synthetic synchronization and gain probe

[Investigation #18](https://github.com/nslks/slopstar/issues/18) · [Run record requirements](../README.md#run-record)

This experiment checks timing and volume arithmetic on two known, separate signals. It also provides a repeatable CPU workload during USB testing. It generates an impulse train and seeded noise in memory. It uses no files as media, opens no audio devices and requires no models.

## Reproduce

From the repository root, record the revision and the image digest. Use the stock Linux Python image directly. No build is required.

```sh
git rev-parse HEAD
docker pull python:3.13-alpine
docker image inspect python:3.13-alpine --format '{{index .RepoDigests 0}}'
docker run --rm --network none \
  -v "$PWD/experiments/song-processing:/probe:ro" -w /probe \
  python:3.13-alpine sh -ec 'python -B -m unittest -v && python -B probe.py'
```

The test suite checks all three gain settings, rejects a missing pulse and detects drift when only a fixed offset is applied. The probe exits nonzero on any failed assertion. The container removes itself after exit and leaves no project files. Use the reported image digest for exact replays.

## Expected measurements

One cycle processes one second at 48 kHz. Five impulses at 0.75 amplitude have nominal positions at 100, 300, 500, 700 and 900 ms. Their injected offsets increase from 37 to 41 ms in 1 ms steps. The other input contains uniform noise between −0.02 and 0.02. A threshold of 0.5 identifies the samples even in the combined signal.

- The detected offsets must be 1,776, 1,824, 1,872, 1,920 and 1,968 samples. Accumulated drift is 192 samples (4 ms) across the 800 ms nominal span.
- Reposition each known impulse at its reference index. At gains 0, 0.25 and 1 the impulse contributions must be 0, 0.1875 and 0.75. Verify every output sample against the unchanged noise plus the expected contribution. Maximum absolute error must be below 1e-12 with no clipping.
- JSON reports elapsed time, process CPU time, cumulative stage times and whole-process peak resident memory in KiB. Divide stage totals by cycles before comparing runs. The peak includes the interpreter. It cannot establish per-stage allocation or total Docker memory demand.

## Compare with concurrent USB capture

1. Record OS, CPU, Docker resource limits, Python version, image digest and the [USB setup](../microphones/README.md). Run at least three repeats per condition on the same laptop.
2. Run the load command below without USB capture. Separately run the USB probe for 30 seconds with no load. Keep the browser foregrounded at 1080p.
3. Start the same load command in another terminal. While it runs, repeat the 30-second USB probe with identical devices and settings. Repeat with one, two and four devices. Confirm the whole measurement window overlapped the load.
4. Compare cycles per second, stage time per cycle, process CPU time and peak RSS. Record browser frame rate, maximum frame interval, missing frames and mute events with and without load. Report the range across runs and identify untested cases.

```sh
docker run --rm --network none \
  -v "$PWD/experiments/song-processing:/probe:ro" -w /probe \
  python:3.13-alpine python -B probe.py --seconds 60
```

The repeated single-process load ends after a complete cycle. It exercises CPU contention only. Actual song preparation may involve different CPU, GPU and memory demands.

## Evidence boundary

The local Docker socket was unavailable at authoring time. Attach measured JSON and run conditions to #18. Threshold detection on ideal impulses cannot establish native video sync, arbitrary waveform alignment, source separation, lyric recognition or pitch accuracy. These require additional authorized fixtures. Real playback interference and USB timing remain unverified until measured on hardware. No claim about YouTube access or model performance follows from this experiment.
