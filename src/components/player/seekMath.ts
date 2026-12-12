import { formatDuration } from '@/utils/format';

export function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Converts a horizontal touch offset within a track of `width` pixels into a 0..1 ratio. */
export function ratioFromOffset(offsetX: number, width: number): number {
  if (width <= 0) return 0;
  return clampRatio(offsetX / width);
}

/** Ratio of the current position within the track, safe for zero/unknown durations. */
export function progressRatio(positionMs: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  return clampRatio(positionMs / durationMs);
}

export function positionFromRatio(ratio: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  return Math.round(clampRatio(ratio) * durationMs);
}

/** Accessibility step used by the seek bar's increment/decrement actions. */
export const SEEK_STEP_MS = 10_000;

export function steppedPosition(positionMs: number, durationMs: number, direction: 1 | -1): number {
  const target = positionMs + direction * SEEK_STEP_MS;
  if (durationMs <= 0) return Math.max(0, target);
  return Math.min(durationMs, Math.max(0, target));
}

/** Human label for the sleep timer chip, or null when no timer is armed. */
export function formatSleepTimerLabel(
  remainingMs: number | null,
  endOfTrack: boolean
): string | null {
  if (endOfTrack) return 'End of track';
  if (remainingMs === null || remainingMs <= 0) return null;
  // Round up so the label never shows 0:00 while the timer is still running.
  return formatDuration(Math.ceil(remainingMs / 1000) * 1000);
}
