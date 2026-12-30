# Audio and playback

The browser owns the live path. Map each USB device to at most one singer. Web Audio routes monitoring separately from analysis. AudioWorklets handle time-critical sample processing. Evaluate existing pitch detectors before writing one. Timestamp observations at capture and map them to the playback timeline.

The TypeScript engine consumes timed observations and song targets. Playback position is authoritative. Render Canvas 2D lanes, lyrics and feedback from the same clock. React owns navigation and the lobby. CSS handles transitions. Decorative Three.js remains optional.

    Idle → Selection → Lobby → Countdown → Playing → Results
                                            ↕
                                          Paused

Use a typed transition table without a state library. Pause freezes playback and scoring. Dropped audio must be detected and handled explicitly. Device loss pauses the game. A reconnect must discard stale samples. Restart clears the current score and resets timing. Abort exits without retaining results. See [round behavior](../game-mechanics.md).

Measure scoring sensitivity separately from monitoring delay. Compare silence, octave shifts, early and late inputs, audio gaps and four concurrent streams. Target 60 FPS at 1080p while preparation runs. Reference hardware, latency thresholds and detailed scoring formulas still require evidence or owner review.
