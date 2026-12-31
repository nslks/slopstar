/** Keep the video and both sound tracks together. The backing track is the game clock. */
export interface Tracks {
  backing: HTMLAudioElement;
  vocals: HTMLAudioElement;
  video: HTMLVideoElement;
}

/** Larger differences sound like an echo or look out of sync. */
const TOLERANCE = { vocals: 0.03, video: 0.08 };
/** A seek needs time to settle before its result can be judged. */
const SETTLE_MS = 500;

export class Playback {
  readonly #tracks: Tracks;
  #corrected = { vocals: 0, video: 0 };

  constructor(tracks: Tracks) {
    this.#tracks = tracks;
  }

  /** Volumes from 0 to 1. */
  setVolume(backing: number, vocals: number): void {
    this.#tracks.backing.volume = backing;
    this.#tracks.vocals.volume = vocals;
  }

  get positionMs(): number {
    return this.#tracks.backing.currentTime * 1000;
  }

  async play(): Promise<void> {
    const { backing, vocals, video } = this.#tracks;
    await Promise.all([backing.play(), vocals.play(), video.play()]);
  }

  pause(): void {
    const { backing, vocals, video } = this.#tracks;
    backing.pause();
    for (const follower of [vocals, video]) {
      follower.pause();
      follower.currentTime = backing.currentTime;
    }
  }

  rewind(): void {
    this.seek(0);
  }

  /** Stop at a position in milliseconds. */
  seek(positionMs: number): void {
    this.#tracks.backing.currentTime = positionMs / 1000;
    this.pause();
  }

  /** Move tracks that have drifted back to the clock. Call once per frame. */
  follow(now: number): void {
    const { backing } = this.#tracks;
    for (const name of ["vocals", "video"] as const) {
      const follower = this.#tracks[name];
      const drift = Math.abs(follower.currentTime - backing.currentTime);
      if (follower.ended || follower.seeking || drift <= TOLERANCE[name]) continue;
      if (now - this.#corrected[name] < SETTLE_MS) continue;
      follower.currentTime = backing.currentTime;
      this.#corrected[name] = now;
    }
  }
}
