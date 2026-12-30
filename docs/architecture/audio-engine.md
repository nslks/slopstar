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

In Chromium the vocals stayed within 1 ms of the backing track and the page kept 60 frames per second, also with a separation running next to it. Seeking in the video takes up to half a second to settle. The round has no players, microphones or scores yet.
