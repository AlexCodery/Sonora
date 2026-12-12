import type { AudioPlaylistLoopMode } from 'expo-audio';

import type { RepeatMode, TrackRow } from '@/db';

/**
 * Deterministic-injectable Fisher-Yates shuffle returning a new array.
 */
export function shuffleItems<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Builds the active playback queue from an original track list.
 * When shuffle is enabled, keeps the selected track at index 0 and shuffles the rest.
 */
export function buildPlaybackQueue(
  originalQueue: readonly TrackRow[],
  startIndex: number,
  shuffleEnabled: boolean,
  rng: () => number = Math.random
): { queue: TrackRow[]; startIndex: number } {
  if (originalQueue.length === 0) {
    return { queue: [], startIndex: 0 };
  }
  const safeIndex = Math.max(0, Math.min(startIndex, originalQueue.length - 1));
  if (!shuffleEnabled) {
    return { queue: [...originalQueue], startIndex: safeIndex };
  }

  const chosen = originalQueue[safeIndex];
  const remaining = originalQueue.filter((_, idx) => idx !== safeIndex);
  return {
    queue: [chosen, ...shuffleItems(remaining, rng)],
    startIndex: 0,
  };
}

/**
 * Toggles shuffle while keeping the currently playing track active without interrupting it.
 */
export function toggleQueueShuffle(
  originalQueue: readonly TrackRow[],
  activeQueue: readonly TrackRow[],
  currentIndex: number,
  enableShuffle: boolean,
  rng: () => number = Math.random
): { queue: TrackRow[]; currentIndex: number } {
  if (originalQueue.length === 0) {
    return { queue: [], currentIndex: 0 };
  }

  const currentTrack = activeQueue[currentIndex];
  if (!currentTrack) {
    const built = buildPlaybackQueue(originalQueue, 0, enableShuffle, rng);
    return { queue: built.queue, currentIndex: built.startIndex };
  }

  if (enableShuffle) {
    const remaining = originalQueue.filter((t) => t.id !== currentTrack.id);
    return {
      queue: [currentTrack, ...shuffleItems(remaining, rng)],
      currentIndex: 0,
    };
  }

  const restoredIndex = originalQueue.findIndex((t) => t.id === currentTrack.id);
  return {
    queue: [...originalQueue],
    currentIndex: restoredIndex >= 0 ? restoredIndex : 0,
  };
}

export function cycleRepeatModeValue(mode: RepeatMode): RepeatMode {
  switch (mode) {
    case 'off':
      return 'all';
    case 'all':
      return 'one';
    case 'one':
    default:
      return 'off';
  }
}

export function toExpoLoopMode(mode: RepeatMode): AudioPlaylistLoopMode {
  switch (mode) {
    case 'all':
      return 'all';
    case 'one':
      return 'single';
    case 'off':
    default:
      return 'none';
  }
}

export function reorderQueueItems<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number
): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function computeIndexAfterReorder(
  currentIndex: number,
  fromIndex: number,
  toIndex: number
): number {
  if (fromIndex === toIndex) return currentIndex;
  if (currentIndex === fromIndex) return toIndex;
  if (fromIndex < currentIndex && toIndex >= currentIndex) return currentIndex - 1;
  if (fromIndex > currentIndex && toIndex <= currentIndex) return currentIndex + 1;
  return currentIndex;
}
