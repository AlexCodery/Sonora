import type { AudioPlaylistLoopMode } from 'expo-audio';

import {
  getPlaybackState,
  getRecentlyPlayedTracks,
  getTrackById,
  queryTracks,
  upsertTracks,
  type SonoraDatabase,
  type TrackRow,
} from '@/db';
import { ExpoAudioEngineAdapter } from '@/services/audio/ExpoAudioEngineAdapter';
import { PlaybackController } from '@/services/audio/PlaybackController';
import type {
  AudioEngineCallbacks,
  EngineStatusSnapshot,
  IAudioEngine,
} from '@/services/audio/types';
import { usePlayerStore } from '@/stores/usePlayerStore';

import { createTestDatabase } from '../db/testDb';
import {
  activePlaylists,
  audiblePlaylists,
  fakeAudioControl,
  FakeNativePlaylist,
} from './fakeExpoAudio';

// The real ExpoAudioEngineAdapter is exercised against a fake native layer (see fakeExpoAudio.ts).
jest.mock('expo-audio', () => require('./fakeExpoAudio'));
jest.mock('expo-file-system', () => ({
  File: class {
    readonly exists = true;
  },
}));

function seedSampleTracks(db: SonoraDatabase): TrackRow[] {
  upsertTracks(db, [
    {
      uri: 'file:///music/1.mp3',
      sourceType: 'imported',
      title: 'First Light',
      artist: 'Nora',
      album: 'Dawn',
      durationMs: 200_000,
      addedAt: 1000,
    },
    {
      uri: 'file:///music/2.mp3',
      sourceType: 'imported',
      title: 'Green Horizon',
      artist: 'Nora',
      album: 'Dawn',
      durationMs: 0, // intentionally 0 to verify backfill from engine
      addedAt: 2000,
    },
    {
      uri: 'file:///music/3.mp3',
      sourceType: 'imported',
      title: 'Silent Pine',
      artist: 'Nora',
      album: 'Dawn',
      durationMs: 180_000,
      addedAt: 3000,
    },
  ]);
  return queryTracks(db, { sortBy: 'title' });
}

const flushAsync = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

class FakeAudioEngine implements IAudioEngine {
  configured = false;
  queue: TrackRow[] = [];
  currentIndex = 0;
  playing = false;
  positionMs = 0;
  loopMode: AudioPlaylistLoopMode = 'none';
  lockScreenTrack: TrackRow | null = null;
  lastLoadOptions: { autoPlay: boolean; loopMode: AudioPlaylistLoopMode; initialPositionMs?: number } | null =
    null;
  private callbacks = new Set<AudioEngineCallbacks>();

  async configureSession(): Promise<void> {
    this.configured = true;
  }

  async loadQueue(
    tracks: TrackRow[],
    startIndex: number,
    options: { autoPlay: boolean; loopMode: AudioPlaylistLoopMode; initialPositionMs?: number }
  ): Promise<void> {
    this.queue = [...tracks];
    this.currentIndex = startIndex;
    this.loopMode = options.loopMode;
    this.positionMs = options.initialPositionMs ?? 0;
    this.playing = options.autoPlay;
    this.lastLoadOptions = options;
    this.lockScreenTrack = tracks[startIndex] ?? null;
  }

  play(): void {
    this.playing = true;
    this.emitStatus();
  }

  pause(): void {
    this.playing = false;
    this.emitStatus();
  }

  next(): void {
    if (this.queue.length === 0) return;
    const prev = this.currentIndex;
    const nextIdx =
      this.currentIndex + 1 < this.queue.length
        ? this.currentIndex + 1
        : this.loopMode === 'all'
          ? 0
          : this.currentIndex;
    this.currentIndex = nextIdx;
    this.positionMs = 0;
    this.emitTrackChanged(prev, nextIdx);
  }

  previous(): void {
    if (this.queue.length === 0) return;
    const prev = this.currentIndex;
    const prevIdx =
      this.currentIndex > 0
        ? this.currentIndex - 1
        : this.loopMode === 'all'
          ? this.queue.length - 1
          : 0;
    this.currentIndex = prevIdx;
    this.positionMs = 0;
    this.emitTrackChanged(prev, prevIdx);
  }

  skipTo(index: number): void {
    const prev = this.currentIndex;
    this.currentIndex = index;
    this.positionMs = 0;
    this.emitTrackChanged(prev, index);
  }

  async seekTo(positionMs: number): Promise<void> {
    this.positionMs = positionMs;
    this.emitStatus();
  }

  setLoopMode(loopMode: AudioPlaylistLoopMode): void {
    this.loopMode = loopMode;
  }

  setVolume(_volume: number): void {}

  addTrack(track: TrackRow): void {
    this.queue.push(track);
  }

  insertTrack(track: TrackRow, index: number): void {
    this.queue.splice(index, 0, track);
  }

  removeTrack(index: number): void {
    this.queue.splice(index, 1);
  }

  clearQueue(): void {
    this.queue = [];
    this.playing = false;
    this.lockScreenTrack = null;
  }

  updateLockScreen(track: TrackRow | null): void {
    this.lockScreenTrack = track;
  }

  subscribe(callbacks: AudioEngineCallbacks): () => void {
    this.callbacks.add(callbacks);
    return () => this.callbacks.delete(callbacks);
  }

  destroy(): void {
    this.callbacks.clear();
  }

  emitStatus(overrides?: Partial<EngineStatusSnapshot>): void {
    const snapshot: EngineStatusSnapshot = {
      currentIndex: this.currentIndex,
      trackCount: this.queue.length,
      positionMs: this.positionMs,
      durationMs: this.queue[this.currentIndex]?.durationMs ?? 0,
      playing: this.playing,
      isBuffering: false,
      isLoaded: true,
      didJustFinish: false,
      ...overrides,
    };
    for (const cb of this.callbacks) {
      cb.onStatusUpdate(snapshot);
    }
  }

  emitTrackChanged(previousIndex: number, currentIndex: number): void {
    for (const cb of this.callbacks) {
      cb.onTrackChanged({ previousIndex, currentIndex });
    }
  }
}

describe('PlaybackController', () => {
  let db: SonoraDatabase;
  let close: () => void;
  let engine: FakeAudioEngine;
  let controller: PlaybackController;
  let sampleTracks: TrackRow[];

  beforeEach(() => {
    usePlayerStore.getState().reset();
    const setup = createTestDatabase();
    db = setup.db;
    close = setup.close;
    sampleTracks = seedSampleTracks(db);
    engine = new FakeAudioEngine();
    controller = new PlaybackController(db, engine, usePlayerStore);
  });

  afterEach(() => {
    controller.dispose();
    close();
  });

  it('plays a queue, logs history, handles 3-second previous rule, and backfills duration', async () => {
    await controller.initialize();
    await controller.playQueue(sampleTracks, 0);

    expect(engine.configured).toBe(true);
    expect(usePlayerStore.getState().currentTrack?.title).toBe('First Light');
    expect(usePlayerStore.getState().isPlaying).toBe(true);
    expect(getRecentlyPlayedTracks(db, 5).map((t) => t.title)).toEqual(['First Light']);

    // Advance to second track ("Green Horizon") whose DB duration is 0
    controller.next();
    expect(usePlayerStore.getState().currentTrack?.title).toBe('Green Horizon');
    expect(engine.lockScreenTrack?.title).toBe('Green Horizon');

    // Engine reports real decoded duration -> backfills into SQLite
    engine.emitStatus({ positionMs: 5000, durationMs: 242_000, playing: true });
    expect(getTrackById(db, sampleTracks[1].id)?.durationMs).toBe(242_000);

    // Pressing previous after > 3s restarts current track to 0 instead of skipping back
    await controller.previous();
    expect(usePlayerStore.getState().currentTrack?.title).toBe('Green Horizon');
    expect(usePlayerStore.getState().positionMs).toBe(0);

    // Pressing previous while at 0ms navigates to previous track
    await controller.previous();
    expect(usePlayerStore.getState().currentTrack?.title).toBe('First Light');
  });

  it('persists playback state and restores it paused in a fresh controller', async () => {
    await controller.initialize();
    await controller.playQueue(sampleTracks, 1);
    controller.setRepeatMode('all');
    await controller.seekTo(37_000);
    controller.pause();

    const persisted = getPlaybackState(db);
    expect(persisted).toMatchObject({
      currentTrackId: sampleTracks[1].id,
      positionMs: 37_000,
      repeatMode: 'all',
    });

    // Simulate app restart with fresh store & controller
    controller.dispose();
    usePlayerStore.getState().reset();
    const freshEngine = new FakeAudioEngine();
    const freshController = new PlaybackController(db, freshEngine, usePlayerStore);

    await freshController.initialize();
    expect(usePlayerStore.getState().currentTrack?.id).toBe(sampleTracks[1].id);
    expect(usePlayerStore.getState().positionMs).toBe(37_000);
    expect(usePlayerStore.getState().repeatMode).toBe('all');
    expect(usePlayerStore.getState().isPlaying).toBe(false);
    expect(freshEngine.lastLoadOptions).toMatchObject({
      autoPlay: false,
      loopMode: 'all',
      initialPositionMs: 37_000,
    });
    freshController.dispose();
  });

  it('supports shuffle toggle, queue edits, and end-of-track sleep timer', async () => {
    await controller.initialize();
    await controller.playQueue(sampleTracks, 0);

    await controller.toggleShuffle();
    expect(usePlayerStore.getState().shuffleEnabled).toBe(true);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(sampleTracks[0].id);

    await controller.toggleShuffle();
    expect(usePlayerStore.getState().shuffleEnabled).toBe(false);
    expect(usePlayerStore.getState().currentIndex).toBe(0);

    // Arm end-of-track sleep timer -> advancing to next track pauses immediately
    controller.setSleepTimerEndOfTrack();
    expect(usePlayerStore.getState().sleepTimerEndOfTrack).toBe(true);
    controller.next();
    expect(usePlayerStore.getState().isPlaying).toBe(false);
    expect(usePlayerStore.getState().sleepTimerEndOfTrack).toBe(false);

    // Queue removal adjusts active queue cleanly
    await controller.removeFromQueueAt(2);
    expect(usePlayerStore.getState().queue).toHaveLength(2);
  });

  it('removes deleted tracks cleanly by ID and surfaces loadQueue errors', async () => {
    await controller.initialize();
    await controller.playQueue(sampleTracks, 0);

    await controller.removeTrackById(sampleTracks[1].id);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual([
      sampleTracks[0].id,
      sampleTracks[2].id,
    ]);

    await controller.removeTrackById(sampleTracks[0].id);
    expect(usePlayerStore.getState().currentTrack?.id).toBe(sampleTracks[2].id);

    await controller.removeTrackById(sampleTracks[2].id);
    expect(usePlayerStore.getState().queue).toHaveLength(0);
    expect(usePlayerStore.getState().currentTrack).toBeNull();
    expect(usePlayerStore.getState().isPlaying).toBe(false);

    // Engine failure on missing file surfaces error cleanly without crashing
    jest
      .spyOn(engine, 'loadQueue')
      .mockRejectedValueOnce(new Error('Audio file is missing from device storage.'));

    await controller.playQueue([sampleTracks[0]], 0);
    expect(usePlayerStore.getState().isPlaying).toBe(false);
    expect(usePlayerStore.getState().error).toBe('Audio file is missing from device storage.');
  });

  it('ignores the late failure of a superseded play request', async () => {
    await controller.initialize();

    let rejectFirst!: (error: Error) => void;
    jest.spyOn(engine, 'loadQueue').mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectFirst = reject;
        })
    );

    const first = controller.playQueue(sampleTracks, 0);
    await controller.playQueue(sampleTracks, 1);
    rejectFirst(new Error('Audio file is missing from device storage.'));
    await first;

    const state = usePlayerStore.getState();
    expect(state.currentTrack?.title).toBe('Green Horizon');
    expect(state.isPlaying).toBe(true);
    expect(state.error).toBeNull();
  });

  it('self-heals inflated stored durations when the loaded audio engine reports true duration', async () => {
    upsertTracks(db, [
      {
        uri: 'file:///music/inflated.mp3',
        sourceType: 'mediastore',
        title: 'Inflated Track',
        artist: 'Nora',
        album: 'Dawn',
        durationMs: 226_011_000,
        addedAt: 4000,
      },
    ]);
    const inflatedTrack = queryTracks(db, { sortBy: 'title' }).find(
      (t) => t.title === 'Inflated Track'
    )!;

    await controller.initialize();
    await controller.playQueue([inflatedTrack], 0);

    engine.emitStatus({ positionMs: 1000, durationMs: 226_011, playing: true, isLoaded: true });

    expect(getTrackById(db, inflatedTrack.id)?.durationMs).toBe(226_011);
    const state = usePlayerStore.getState();
    expect(state.durationMs).toBe(226_011);
    expect(state.currentTrack?.durationMs).toBe(226_011);
  });
});

describe('PlaybackController single active player (real ExpoAudioEngineAdapter)', () => {
  let db: SonoraDatabase;
  let close: () => void;
  let controller: PlaybackController;
  let sampleTracks: TrackRow[];

  const titleOf = (playlist: FakeNativePlaylist) =>
    sampleTracks.find((t) => t.uri === playlist.currentUri)?.title ?? null;
  const audibleTitles = () => audiblePlaylists().map(titleOf);

  beforeEach(() => {
    fakeAudioControl.reset();
    usePlayerStore.getState().reset();
    const setup = createTestDatabase();
    db = setup.db;
    close = setup.close;
    sampleTracks = seedSampleTracks(db);
    controller = new PlaybackController(db, new ExpoAudioEngineAdapter(), usePlayerStore);
  });

  afterEach(() => {
    controller.dispose();
    close();
  });

  it('selecting track B while track A plays results in only B playing', async () => {
    await controller.initialize();

    await controller.playQueue(sampleTracks, 0);
    expect(audibleTitles()).toEqual(['First Light']);
    const playerA = FakeNativePlaylist.instances[0];

    await controller.playQueue(sampleTracks, 1);

    expect(audibleTitles()).toEqual(['Green Horizon']);
    expect(activePlaylists()).toHaveLength(1);
    expect(playerA.playing).toBe(false);
    expect(playerA.released).toBe(true);
    expect(usePlayerStore.getState().currentTrack?.title).toBe('Green Horizon');
  });

  it('rapid selection of A, B, C results in only C playing', async () => {
    await controller.initialize();

    // Fire all three taps without awaiting, as rapid taps on the list do.
    const taps = [
      controller.playQueue(sampleTracks, 0),
      controller.playQueue(sampleTracks, 1),
      controller.playQueue(sampleTracks, 2),
    ];
    await Promise.all(taps);

    expect(audibleTitles()).toEqual(['Silent Pine']);
    expect(activePlaylists()).toHaveLength(1);

    const state = usePlayerStore.getState();
    expect(state.currentTrack?.title).toBe('Silent Pine');
    expect(state.error).toBeNull();
    expect(getPlaybackState(db)?.currentTrackId).toBe(sampleTracks[2].id);
    // Superseded requests never actually played, so they must not be logged to history.
    expect(getRecentlyPlayedTracks(db, 5).map((t) => t.title)).toEqual(['Silent Pine']);
  });

  it('rapid selection of A, B, C during a slow first audio-session setup still plays only C', async () => {
    // Not initialized: the audio session is configured lazily by the first load.
    let openSession!: () => void;
    fakeAudioControl.sessionGate = new Promise<void>((resolve) => {
      openSession = resolve;
    });

    const taps = [
      controller.playQueue(sampleTracks, 0),
      controller.playQueue(sampleTracks, 1),
      controller.playQueue(sampleTracks, 2),
    ];
    await flushAsync();
    openSession();
    await Promise.all(taps);

    expect(audibleTitles()).toEqual(['Silent Pine']);
    expect(activePlaylists()).toHaveLength(1);
    expect(usePlayerStore.getState().currentTrack?.title).toBe('Silent Pine');
  });

  it('repeated shuffle leaves exactly one active player', async () => {
    await controller.initialize();
    await controller.playQueue(sampleTracks, 0);

    // Playlist screen "Shuffle" button tapped repeatedly.
    const shuffleTaps = Array.from({ length: 5 }, () =>
      controller.playQueue(sampleTracks, 0, { forceShuffle: true })
    );
    await Promise.all(shuffleTaps);

    expect(activePlaylists()).toHaveLength(1);
    expect(audiblePlaylists()).toHaveLength(1);
    expect(audibleTitles()[0]).toBe(usePlayerStore.getState().currentTrack?.title);

    // Player screen shuffle toggle tapped repeatedly while playing. Each toggle reloads with an
    // initial seek; make the seeks slow and complete newest-first to force out-of-order finishes.
    fakeAudioControl.holdSeeks = true;
    const toggles = [controller.toggleShuffle(), controller.toggleShuffle(), controller.toggleShuffle()];
    await flushAsync();
    [...fakeAudioControl.pendingSeeks].reverse().forEach((seek) => seek.resolve());
    await Promise.all(toggles);

    expect(activePlaylists()).toHaveLength(1);
    expect(audiblePlaylists()).toHaveLength(1);
    expect(audibleTitles()[0]).toBe(usePlayerStore.getState().currentTrack?.title);
  });
});
