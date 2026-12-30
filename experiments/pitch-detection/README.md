# Synthetic pitch detection

[Investigation #52](https://github.com/nslks/slopstar/issues/52) · [Run record requirements](../README.md#run-record)

Compare analysis window sizes with [Pitchy 4.1.0](https://github.com/ianprime0509/pitchy/tree/v4.1.0) before testing real inputs. The fixture generates isolated mathematical tones in memory. It neither plays sound nor opens microphones. No media or external song data is required.

## Reproduce

From the repository root, record the revision and run the following commands. Docker needs network access for the build only.

```sh
git rev-parse HEAD
docker build -t slopstar-pitch-study:local experiments/pitch-detection
docker run --rm --network none slopstar-pitch-study:local
docker image rm slopstar-pitch-study:local
```

Record the run exit status before cleanup. The image uses Node 24.11.1, pnpm 10.24.0 and fft.js 4.0.4. The program prints a JSON report to stdout before asserting the checks. No report or raw sample file is written. Include the commit, machine, OS, CPU, Docker configuration and results in the issue.

## Method

Each mono channel contains a half-second sine wave surrounded by silence in a one-second buffer. Use the first one, two or four channels independently. The 110 and 220 Hz pair tests octave discrimination before scoring.

| Frequency in Hz | Start in ms | Peak amplitude |
| ---: | ---: | ---: |
| 110 | 120 | 0.5 |
| 220 | 143 | 0.1 |
| 317 | 171 | 0.5 |
| 541 | 188 | 0.2 |

Run each configuration at 44.1 and 48 kHz with windows of 2,048 and 4,096 samples. Each channel has its own detector. Process all channels in sequence per 10 ms hop. This gives 28 channel reports. Input starts are rounded to the closest sample.

- Accept a finite positive frequency with clarity at least 0.9. Count misses in fully voiced windows and false positives in fully silent windows. Exclude transition windows from both denominators.
- Measure worst absolute cents error against the input frequency without folding octaves. The synthetic checks require zero misses, zero false positives and error at most 10 cents.
- Measure onset from the first tone sample to the end of the first window within 10 cents. Include transition windows for this measurement. Expect recognition within one full window plus one hop. At 48 kHz this bound is 52.67 ms for 2,048 samples and 95.33 ms for 4,096 samples.

These are experimental thresholds. Onset uses the sample clock, so CPU scheduling, USB capture, speaker monitoring, scoring alignment and browser rendering require separate tests. Synthetic silence cannot estimate room noise or bleed. This experiment cannot demonstrate reliable detection of singers.

## Evidence

Local Docker on arm64 at e2aef56 passed all 28 channel reports. The maximum absolute error was 0.00849 cents rounded up and the longest sample-clock onset was 55.34 ms rounded up. There were no misses or false positives in the fully voiced and silent windows. No detector selection follows until the [microphone experiment](../microphones/README.md) provides real-device evidence.
