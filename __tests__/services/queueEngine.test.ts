import type { TrackRow } from '@/db';
import {
  buildPlaybackQueue,
  computeIndexAfterReorder,
  cycleRepeatModeValue,
  reorderQueueItems,
  toExpoLoopMode,
  toggleQueueShuffle,
} from '@/services/audio/queueEngine';

function makeTrack(id: number): TrackRow {
  return {
    id,
    uri: `file:///music/${id}.mp3`,
    sourceType: 'imported',
    title: `Track ${id}`,
    artist: 'Artist',
    album: 'Album',
    albumArtist: null,
    durationMs: 180_000,
    trackNumber: id,
    genre: null,
    year: null,
    artworkUri: null,
    mimeType: 'audio/mpeg',
    fileSize: 1000,
    isFavorite: false,
    playCount: 0,
    addedAt: id * 1000,
    lastPlayedAt: null,
  };
}

describe('queueEngine', () => {
  const list = [makeTrack(1), makeTrack(2), makeTrack(3), makeTrack(4)];

  it('keeps selected track first when building a shuffled queue', () => {
    const fixedRng = () => 0;
    const { queue, startIndex } = buildPlaybackQueue(list, 2, true, fixedRng);
    expect(startIndex).toBe(0);
    expect(queue[0].id).toBe(3);
    expect(queue).toHaveLength(4);
    expect(new Set(queue.map((t) => t.id))).toEqual(new Set([1, 2, 3, 4]));
  });

  it('toggles shuffle on and off while keeping the current track active', () => {
    const shuffled = toggleQueueShuffle(list, list, 1, true, () => 0.5);
    expect(shuffled.currentIndex).toBe(0);
    expect(shuffled.queue[0].id).toBe(2);

    const restored = toggleQueueShuffle(list, shuffled.queue, 0, false);
    expect(restored.queue.map((t) => t.id)).toEqual([1, 2, 3, 4]);
    expect(restored.currentIndex).toBe(1);
  });

  it('cycles repeat modes and maps to expo-audio loop modes', () => {
    expect(cycleRepeatModeValue('off')).toBe('all');
    expect(cycleRepeatModeValue('all')).toBe('one');
    expect(cycleRepeatModeValue('one')).toBe('off');

    expect(toExpoLoopMode('off')).toBe('none');
    expect(toExpoLoopMode('all')).toBe('all');
    expect(toExpoLoopMode('one')).toBe('single');
  });

  it('reorders queue items and updates active index accurately', () => {
    expect(reorderQueueItems([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
    expect(computeIndexAfterReorder(1, 0, 2)).toBe(0);
    expect(computeIndexAfterReorder(0, 0, 2)).toBe(2);
    expect(computeIndexAfterReorder(1, 3, 0)).toBe(2);
  });
});
