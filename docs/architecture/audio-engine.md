# Audio and playback

The browser owns the live path. Map each USB device to at most one singer. Web Audio routes monitoring separately from analysis. AudioWorklets handle time-critical sample processing. Evaluate existing pitch detectors before writing one. Timestamp observations at capture and map them to the playback timeline.

The TypeScript engine consumes timed observations and song targets. Playback position is authoritative. Render Canvas 2D lanes, lyrics and feedback from the same clock. React owns navigation and the lobby. CSS handles transitions. Decorative Three.js remains optional.

    Idle → Selection → Lobby → Countdown → Playing → Results
                                            ↕
                                          Paused

Use a typed transition table without a state library. Pause freezes playback and scoring. Dropped audio must be detected and handled explicitly. Device loss pauses the game. A reconnect must discard stale samples. Restart clears the current score and resets timing. Abort exits without retaining results. See [round behavior](../game-mechanics.md).

Measure scoring sensitivity separately from monitoring delay. Compare silence, octave shifts, early and late inputs, audio gaps and four concurrent streams. Target 60 FPS at 1080p while preparation runs. Reference hardware, latency thresholds and detailed scoring formulas still require evidence or owner review.

## Current implementation

`packages/game-engine` holds the transition table in `round.ts` and the choice of lyric lines in `lyrics.ts`. The web context `playing` connects both to the media.

The position of the backing track is the only game clock. The browser plays the backing track, the vocals and the silent video as three elements. Every frame compares the other two with the clock and seeks them if they are off by more than 30 ms for the vocals or 80 ms for the video. Pausing aligns all of them.

In Chromium the vocals stayed within 1 ms of the backing track and the page kept 60 frames per second, also with a separation running next to it. Seeking in the video takes up to half a second to settle.

Every microphone reading carries the time of the audio clock minus the input delay that the browser reports. `Timeline` maps it to the song and smooths differences below 50 ms. Pausing stops the readings, and sound from before the resume position never scores. Losing a microphone pauses the round. The lanes are drawn on one canvas per singer outside React.

The web context `microphones` owns every input. Each one feeds its own AudioWorklet, which analyzes 2,048 samples every 512 and posts only pitch, level and time. Samples never leave the audio thread and nothing is stored. Voice processing meant for calls is switched off.

[Pitchy 4.1.0](https://github.com/ianprime0509/pitchy) detects the pitch. It was compared with YIN from pitchfinder 2.3.4, which is licensed under the GPL, on 90 seconds of separated singing from an approved song. The reference is SwiftF0 where its confidence exceeds 0.8.

| Detector at 48 kHz | Singing found | Of that within half a semitone | Time per window |
| --- | ---: | ---: | ---: |
| Pitchy, 2,048 samples, clarity 0.5 | 93% | 97.7% | 0.13 ms |
| Pitchy, 2,048 samples, clarity 0.7 | 88% | 98.8% | 0.12 ms |
| Pitchy, 2,048 samples, clarity 0.9 | 59% | 99.9% | 0.13 ms |
| Pitchy, 4,096 samples, clarity 0.8 | 69% | 97.4% | 0.27 ms |
| YIN, 2,048 samples | 73% | 91.8% | 1.4 ms |

The analysis uses clarity 0.5 and holds the last pitch for up to 100 ms while the input stays loud, because consonants interrupt the tone. Scoring the original vocals of the same 89 seconds against the prepared notes shows the effect. The best result lies at a time shift of 0 ms.

| Hit rate of the original vocals | Easy | Normal | Hard |
| --- | ---: | ---: | ---: |
| Clarity 0.7 without holding | 55% | 51% | 46% |
| Clarity 0.5, holding 100 ms | 76% | 68% | 60% |

After a correction in the preparation removed notes that spanned silence, the same settings reach 83%, 75% and 66%. The rest comes from effects and rap in this song and from notes that the preparation got wrong. Octaves are ignored in this comparison, as in scoring. Results on real microphones with music from speakers stay open in [#52](https://github.com/nslks/slopstar/issues/52).
