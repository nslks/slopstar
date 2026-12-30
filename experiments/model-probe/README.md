# Local model probe on synthetic speech

[Investigation #18](https://github.com/nslks/slopstar/issues/18) · [Run record requirements](../README.md#run-record)

Runs four candidate preparation stages in Docker on generated signals with known answers. eSpeak NG speaks the words one to ten and seeded noise is added. Pitch uses sine tones. No songs, recordings or video requests are involved.

| Stage | Candidate | Reference |
| --- | --- | --- |
| Separate | Demucs 4.0.1, htdemucs | Clean speech before noise |
| Transcribe | openai-whisper 20250625, tiny.en | Ten known words |
| Align | torchaudio 2.8.0, MMS_FA | Known word onsets |
| Pitch | SwiftF0 0.3.0 | 110, 220 and 440 Hz |

## Reproduce

From the repository root. The first model run downloads about 1.3 GB of weights into a named volume. Afterwards every stage also runs with `--network none`.

```sh
docker build -t slopstar-models:local experiments/model-probe
probe() {
  docker run --rm -v "$PWD/experiments/model-probe:/probe:ro" \
    -v slopstar18-model-cache:/root/.cache slopstar-models:local python "$@"
}
probe -m unittest -v
probe probe.py pitch
probe probe.py separate
probe probe.py transcribe
probe probe.py align
probe probe.py transcribe --isolated
probe probe.py align --isolated
```

`--isolated` runs Demucs first and passes on its vocal stem. Clean up with `docker volume rm slopstar18-model-cache` and `docker image rm slopstar-models:local`.

CI runs the unit tests and the pitch stage only. It does not download model weights.

## Measurements

2026-12-30, probe at e46ec4f, Apple M1, macOS 27.0.1, OrbStack with 8 CPUs and 3.9 GiB, arm64, base image digest `460ebf26…`, two model threads, cached weights, no network. Three sequential runs per stage and one per isolated variant. Quality values were identical across the repeats. Times include model loading.

| Stage | Result on 6.9 s of speech | Wall time | Peak RSS |
| --- | --- | ---: | ---: |
| Separate | SNR 9.1 dB before, 17.4 dB after | 8.6–9.7 s | 1.1 GiB |
| Transcribe | 1 of 10 words wrong, “four” heard as “or” | 1.7–2.5 s | 0.6 GiB |
| Align | Median onset error 29 ms, worst 116 ms | 7.1–8.5 s | 2.6 GiB |
| Pitch, 1 s tones | Median within 0.4 cents | 0.1–0.2 s | 0.1 GiB |
| Transcribe, isolated | 2 of 10 words wrong | 9.8 s | 1.0 GiB |
| Align, isolated | Median 28 ms, worst 375 ms early | 15.2 s | 2.7 GiB |

## Findings

- All four stages run locally on arm64 without a GPU.
- **Separation did not help the later stages here.** Despite the better SNR, transcription lost another word and two onsets moved about 300 and 375 ms early. Compare both inputs on sung material before fixing the stage order.
- The median hides those outliers. Judge alignment by its worst cases as well.
- SwiftF0 marks only 55% of frames as voiced at 220 Hz with a confidence threshold of 0.5, against 90% at 110 Hz and 85% at 440 Hz. Do not adopt that threshold unchecked.
- Alignment alone peaks at 2.6 GiB. Run stages one after another on a Docker host with 4 GiB.
- torchaudio needs the system package `libgomp1` on arm64. It also warns that `forced_align` is deprecated and will be removed in 2.9. Keep the version pinned or choose another aligner.

## Evidence boundary

Synthetic speech in noise is neither singing nor music. These numbers do not show quality on songs, syllable timing, other languages, note targets, processing time for a full song or interference with playback. #18 stays open for those.
