export interface SleepTimerCallbacks {
  onTick: (remainingMs: number | null, endOfTrack: boolean) => void;
  onExpire: () => void;
}

/**
 * Manages countdown and end-of-track sleep timers independently of UI screens.
 */
export class SleepTimer {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private targetTimestampMs: number | null = null;
  private endOfTrackMode = false;
  private callbacks: SleepTimerCallbacks;

  constructor(callbacks: SleepTimerCallbacks) {
    this.callbacks = callbacks;
  }

  startMinutes(minutes: number): void {
    this.clearIntervalOnly();
    const clampedMinutes = Math.max(1, Math.round(minutes));
    const durationMs = clampedMinutes * 60 * 1000;
    this.endOfTrackMode = false;
    this.targetTimestampMs = Date.now() + durationMs;
    this.callbacks.onTick(durationMs, false);

    this.intervalId = setInterval(() => {
      if (this.targetTimestampMs === null) {
        this.clearIntervalOnly();
        return;
      }
      const remaining = this.targetTimestampMs - Date.now();
      if (remaining <= 0) {
        this.cancel();
        this.callbacks.onExpire();
      } else {
        this.callbacks.onTick(remaining, false);
      }
    }, 1000);
  }

  enableEndOfTrack(): void {
    this.clearIntervalOnly();
    this.targetTimestampMs = null;
    this.endOfTrackMode = true;
    this.callbacks.onTick(null, true);
  }

  isEndOfTrackEnabled(): boolean {
    return this.endOfTrackMode;
  }

  /**
   * Called by PlaybackController when the active track changes or finishes.
   * Returns true if the end-of-track timer fired and paused playback.
   */
  handleTrackBoundary(): boolean {
    if (!this.endOfTrackMode) return false;
    this.cancel();
    this.callbacks.onExpire();
    return true;
  }

  cancel(): void {
    this.clearIntervalOnly();
    this.targetTimestampMs = null;
    this.endOfTrackMode = false;
    this.callbacks.onTick(null, false);
  }

  private clearIntervalOnly(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}
