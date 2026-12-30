# ADR 0012 — Prepare songs with Demucs, Whisper and SwiftF0

Proposed · 2026-12-30 · Related issues [#18](https://github.com/nslks/slopstar/issues/18), [#24](https://github.com/nslks/slopstar/issues/24)

The owner asked for the implementation before reviewing this selection, so the code already follows it. Every model sits behind a stage and can be replaced.

## Context

A YouTube video offers neither separate vocals nor reliable lyrics with word times nor note targets. Everything has to come from the audio, on a desktop computer without a graphics card, within the memory that Docker gets. The measured virtual machine has 8 CPUs and 3.9 GiB.

## Decision

| Stage | Model | Result |
| --- | --- | --- |
| Separate | Demucs 4.0.1, `htdemucs`, one pass | Vocals. The backing track is the mix minus the vocals. |
| Transcribe | faster-whisper 1.2.1, `large-v3-turbo`, 8-bit | Language, words and word times from the vocals |
| Pitch | SwiftF0 0.3.0, confidence from 0.3 | Pitch every 16 ms from the vocals |
| Assemble | Own rules and Pyphen 0.19.0 | Lines, syllables, notes and golden notes |

- Each model runs in its own process at low priority, one after another. Its memory is free before the next one starts.
- The worker downloads the weights on first use into the data volume. Nothing else leaves the computer.
- Pyphen splits words into syllables. Longer parts get proportionally more of the word's time.
- A note is a stable semitone of at least 100 ms within a syllable. Shorter wobbles join their neighbor. A syllable that only glides gets one note at its median pitch. Notes more than an octave off their surroundings move by octaves.
- Text over parts without singing is dropped.
- The longest note of each 30 seconds is golden if it lasts at least 400 ms. This rule is provisional until [#32](https://github.com/nslks/slopstar/issues/32).

## Alternatives and consequences

On one approved song of 305 seconds, sung in English, separation took about 170 seconds and 2.0 GiB. The `small` Whisper model took 150 seconds, found 439 words and left out sung passages. `large-v3-turbo` took 127 seconds and found 588 words with higher confidence. It holds about 1 GiB, briefly 1.7 GiB while loading, because the worker image returns freed memory at once.

In the finished application the same song took 7 minutes from the request to the ready entry, and the worker peaked at 2.7 GiB including file caches. A song played at 60 frames per second in Chromium while a separation was running.

Aligning phonemes with MMS would give real syllable times. In the [synthetic probe](../../experiments/model-probe/README.md) it needed 2.6 GiB and placed two of ten words about 300 ms early on separated vocals, so it is left out for now. Consequences: syllables inside long words are estimates, and a held last syllable gets too little time.

Backing vocals, duets, rap and strong effects can produce wrong text and notes. Users cannot correct them, since [the specification](../product-spec.md) excludes an editor.

The worker image grows to about 1.9 GB and the weights need about 1.7 GB. Docker needs 4 GB of memory.

## Verification

Test charting with synthetic words and pitch, stages with generated media, and model failures with substitute processes. The models themselves are checked by hand, because tests have no internet access. Musical quality on more songs and by listening stays open in [#18](https://github.com/nslks/slopstar/issues/18).
