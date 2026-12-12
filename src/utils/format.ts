/**
 * Formats millisecond durations into mm:ss or hh:mm:ss for track rows and scrubbers.
 */
export function formatDuration(durationMs: number | null | undefined): string {
  if (!durationMs || durationMs <= 0 || !Number.isFinite(durationMs)) {
    return '0:00';
  }
  const totalSeconds = Math.floor(durationMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Normalizes blank metadata strings to a consistent display fallback.
 */
export function normalizeMetadataText(value: string | null | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

/**
 * Formats track count labels consistently.
 */
export function formatTrackCount(count: number): string {
  return count === 1 ? '1 song' : `${count} songs`;
}

/**
 * Returns a time-of-day greeting for the Home screen header.
 */
export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}
