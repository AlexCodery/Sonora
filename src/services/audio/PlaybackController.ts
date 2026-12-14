import { eq } from 'drizzle-orm';

import {
  getPlaybackState,
  getTracksByIds,
  recordTrackPlay,
  savePlaybackState,
  tracks as tracksTable,
  type RepeatMode,
  type SonoraDatabase,
  type TrackRow,
} from '@/db';
import { usePlayerStore, type PlayerStoreState } from '@/stores/usePlayerStore';
import {
  buildPlaybackQueue,
  computeIndexAfterReorder,
  cycleRepeatModeValue,
  reorderQueueItems,
  toExpoLoopMode,
  toggleQueueShuffle,
} from './queueEngine';
import { SleepTimer } from './SleepTimer';
import type { EngineStatusSnapshot, EngineTrackChangedEvent, IAudioEngine } from './types';

interface StoreAccessor {
  getState: () => PlayerStoreState;
}

const PREVIOUS_RESTART_THRESHOLD_MS = 3000;
const PERSIST_POSITION_INTERVAL_MS = 30000;

export class PlaybackController {
  private readonly db: SonoraDatabase;
  private readonly engine: IAudioEngine;
  private readonly store: StoreAccessor;
  private readonly sleepTimer: SleepTimer;
  private unsubscribeEngine: (() => void) | null = null;
  private initialized = false;
  private lastPersistedAt = 0;
  private lastRecordedTrackId: number | null = null;
  /** Identifies the latest player-replacing request; older requests ignore their own results. */
  private switchRequestId = 0;

  constructor(
    db: SonoraDatabase,
    engine: IAudioEngine,
    store: StoreAccessor = usePlayerStore
  ) {
    this.db = db;
    this.engine = engine;
    this.store = store;
    this.sleepTimer = new SleepTimer({
      onTick: (remainingMs, endOfTrack) => {
        this.store.getState().setStateSlice({
          sleepTimerRemainingMs: remainingMs,
          sleepTimerEndOfTrack: endOfTrack,
        });
      },
      onExpire: () => {
        this.pause();
      },
    });
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    this.unsubscribeEngine = this.engine.subscribe({
      onStatusUpdate: (status) => this.handleStatusUpdate(status),
      onTrackChanged: (event) => this.handleTrackChanged(event),
      onError: (message) => {
        this.store.getState().setStateSlice({ error: message });
      },
    });

    try {
      await this.engine.configureSession();
      await this.restorePersistedState();
    } catch (error) {
      this.store.getState().setStateSlice({
        error: error instanceof Error ? error.message : 'Unable to initialize audio session.',
        isRestored: true,
      });
    }
  }

  private async restorePersistedState(): Promise<void> {
    const saved = getPlaybackState(this.db);
    if (!saved || saved.queueTrackIds.length === 0) {
      this.store.getState().setStateSlice({ isRestored: true });
      return;
    }

    const resolvedTracks = getTracksByIds(this.db, saved.queueTrackIds);
    if (resolvedTracks.length === 0) {
      this.store.getState().setStateSlice({ isRestored: true });
      return;
    }

    let restoredIndex = Math.max(0, Math.min(saved.queueIndex, resolvedTracks.length - 1));
    if (saved.currentTrackId !== null) {
      const foundIdx = resolvedTracks.findIndex((t) => t.id === saved.currentTrackId);
      if (foundIdx >= 0) {
        restoredIndex = foundIdx;
      }
    }

    const currentTrack = resolvedTracks[restoredIndex];
    this.store.getState().setStateSlice({
      originalQueue: resolvedTracks,
      queue: resolvedTracks,
      currentIndex: restoredIndex,
      currentTrack,
      positionMs: saved.positionMs,
      durationMs: currentTrack.durationMs,
      shuffleEnabled: saved.shuffleEnabled,
      repeatMode: saved.repeatMode,
      isPlaying: false,
      error: null,
      isRestored: true,
    });

    await this.switchTrack(resolvedTracks, restoredIndex, {
      autoPlay: false,
      initialPositionMs: saved.positionMs,
    });
  }

  /**
   * The single path for every operation that replaces the native player (play a list, shuffle,
   * reorder, restore). Each call gets a request id; the engine tears down the previous player before
   * loading, and callers must skip their post-load work when this resolves to `false` because a
   * newer request has taken over. A failure of a superseded request is swallowed for the same reason.
   *
   * next/previous/skipTo intentionally do not use this path: they move within the single active
   * player and never create a new one.
   */
  private async switchTrack(
    queue: TrackRow[],
    startIndex: number,
    options: { autoPlay: boolean; initialPositionMs?: number }
  ): Promise<boolean> {
    const requestId = ++this.switchRequestId;
    try {
      await this.engine.loadQueue(queue, startIndex, {
        autoPlay: options.autoPlay,
        loopMode: toExpoLoopMode(this.store.getState().repeatMode),
        initialPositionMs: options.initialPositionMs,
      });
    } catch (error) {
      if (requestId !== this.switchRequestId) return false;
      throw error;
    }
    return requestId === this.switchRequestId;
  }

  private handleStatusUpdate(status: EngineStatusSnapshot): void {
    const state = this.store.getState();
    const activeTrack = state.queue[status.currentIndex] ?? state.currentTrack;

    // Backfill or self-heal duration in SQLite if metadata was missing or inaccurate on import
    if (
      activeTrack &&
      status.isLoaded &&
      status.durationMs > 0 &&
      (activeTrack.durationMs === 0 || Math.abs(activeTrack.durationMs - status.durationMs) > 2000)
    ) {
      try {
        this.db
          .update(tracksTable)
          .set({ durationMs: status.durationMs })
          .where(eq(tracksTable.id, activeTrack.id))
          .run();
      } catch {
        // Ignore non-critical duration backfill failure
      }
      const updatedTrack: TrackRow = { ...activeTrack, durationMs: status.durationMs };
      const updatedQueue = state.queue.map((t) => (t.id === updatedTrack.id ? updatedTrack : t));
      const updatedOriginal = state.originalQueue.map((t) =>
        t.id === updatedTrack.id ? updatedTrack : t
      );
      state.setStateSlice({
        currentTrack: state.currentTrack?.id === updatedTrack.id ? updatedTrack : state.currentTrack,
        queue: updatedQueue,
        originalQueue: updatedOriginal,
      });
    }

    state.setStateSlice({
      isPlaying: status.playing,
      isBuffering: status.isBuffering,
      isLoaded: status.isLoaded,
      positionMs: status.positionMs,
      durationMs: status.durationMs > 0 ? status.durationMs : (activeTrack?.durationMs ?? 0),
    });

    if (status.didJustFinish && state.repeatMode === 'off') {
      this.sleepTimer.handleTrackBoundary();
      this.persistCurrentState(true);
      return;
    }

    const now = Date.now();
    if (now - this.lastPersistedAt >= PERSIST_POSITION_INTERVAL_MS) {
      this.persistCurrentState(false);
    }
  }

  private handleTrackChanged(event: EngineTrackChangedEvent): void {
    const state = this.store.getState();
    const nextTrack = state.queue[event.currentIndex];
    if (!nextTrack) return;

    // If end-of-track sleep timer was armed and we advanced naturally, pause at boundary
    const timerStopped = this.sleepTimer.handleTrackBoundary();

    state.setStateSlice({
      currentIndex: event.currentIndex,
      currentTrack: nextTrack,
      positionMs: 0,
      durationMs: nextTrack.durationMs,
      error: null,
    });

    this.engine.updateLockScreen(nextTrack, state.queue.length > 1);

    if (!timerStopped) {
      this.recordPlayOnce(nextTrack.id);
    }
    this.persistCurrentState(true);
  }

  private recordPlayOnce(trackId: number): void {
    if (this.lastRecordedTrackId === trackId) return;
    this.lastRecordedTrackId = trackId;
    try {
      recordTrackPlay(this.db, trackId);
    } catch {
      // History failure should never interrupt playback
    }
  }

  async playQueue(
    trackList: TrackRow[],
    startIndex = 0,
    options?: { forceShuffle?: boolean }
  ): Promise<void> {
    if (trackList.length === 0) return;

    const state = this.store.getState();
    const shuffleEnabled = options?.forceShuffle ?? state.shuffleEnabled;
    const { queue, startIndex: activeStartIndex } = buildPlaybackQueue(
      trackList,
      startIndex,
      shuffleEnabled
    );
    const chosenTrack = queue[activeStartIndex];

    state.setStateSlice({
      originalQueue: [...trackList],
      queue,
      currentIndex: activeStartIndex,
      currentTrack: chosenTrack,
      shuffleEnabled,
      positionMs: 0,
      durationMs: chosenTrack.durationMs,
      isPlaying: true,
      error: null,
    });

    this.lastRecordedTrackId = null;

    try {
      const isLatest = await this.switchTrack(queue, activeStartIndex, { autoPlay: true });
      if (!isLatest) return;
      this.recordPlayOnce(chosenTrack.id);
      this.persistCurrentState(true);
    } catch (error) {
      state.setStateSlice({
        isPlaying: false,
        error: error instanceof Error ? error.message : 'Unable to play selected audio file.',
      });
    }
  }

  play(): void {
    const state = this.store.getState();
    if (!state.currentTrack) return;
    state.setStateSlice({ error: null, isPlaying: true });
    this.engine.play();
    this.recordPlayOnce(state.currentTrack.id);
  }

  pause(): void {
    this.engine.pause();
    this.store.getState().setStateSlice({ isPlaying: false });
    this.persistCurrentState(true);
  }

  togglePlayPause(): void {
    const state = this.store.getState();
    if (!state.currentTrack) return;
    if (state.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  next(): void {
    const state = this.store.getState();
    if (state.queue.length === 0) return;
    if (state.currentIndex >= state.queue.length - 1 && state.repeatMode === 'off') {
      return;
    }
    this.lastRecordedTrackId = null;
    this.engine.next();
  }

  async previous(): Promise<void> {
    const state = this.store.getState();
    if (state.queue.length === 0) return;

    if (state.positionMs > PREVIOUS_RESTART_THRESHOLD_MS) {
      await this.seekTo(0);
      return;
    }

    if (state.currentIndex === 0 && state.repeatMode === 'off') {
      await this.seekTo(0);
      return;
    }

    this.lastRecordedTrackId = null;
    this.engine.previous();
  }

  skipToIndex(index: number): void {
    const state = this.store.getState();
    if (index < 0 || index >= state.queue.length) return;
    const target = state.queue[index];
    this.lastRecordedTrackId = null;
    state.setStateSlice({
      currentIndex: index,
      currentTrack: target,
      positionMs: 0,
      durationMs: target.durationMs,
      error: null,
    });
    this.engine.skipTo(index);
    this.engine.updateLockScreen(target, state.queue.length > 1);
    this.recordPlayOnce(target.id);
    this.persistCurrentState(true);
  }

  async seekTo(positionMs: number): Promise<void> {
    const state = this.store.getState();
    const clamped = Math.max(0, Math.min(positionMs, state.durationMs || positionMs));
    state.setStateSlice({ positionMs: clamped });
    await this.engine.seekTo(clamped);
    this.persistCurrentState(true);
  }

  async toggleShuffle(): Promise<void> {
    const state = this.store.getState();
    const nextShuffle = !state.shuffleEnabled;

    if (state.queue.length <= 1) {
      state.setStateSlice({ shuffleEnabled: nextShuffle });
      this.persistCurrentState(true);
      return;
    }

    const { queue, currentIndex } = toggleQueueShuffle(
      state.originalQueue,
      state.queue,
      state.currentIndex,
      nextShuffle
    );
    const activeTrack = queue[currentIndex] ?? null;

    state.setStateSlice({
      shuffleEnabled: nextShuffle,
      queue,
      currentIndex,
      currentTrack: activeTrack,
    });

    const isLatest = await this.switchTrack(queue, currentIndex, {
      autoPlay: state.isPlaying,
      initialPositionMs: state.positionMs,
    });
    if (!isLatest) return;
    this.persistCurrentState(true);
  }

  cycleRepeatMode(): RepeatMode {
    const state = this.store.getState();
    const nextMode = cycleRepeatModeValue(state.repeatMode);
    this.setRepeatMode(nextMode);
    return nextMode;
  }

  setRepeatMode(mode: RepeatMode): void {
    this.store.getState().setStateSlice({ repeatMode: mode });
    this.engine.setLoopMode(toExpoLoopMode(mode));
    this.persistCurrentState(true);
  }

  async addToQueue(track: TrackRow): Promise<void> {
    const state = this.store.getState();
    if (state.queue.length === 0) {
      await this.playQueue([track], 0);
      return;
    }
    const nextQueue = [...state.queue, track];
    const nextOriginal = [...state.originalQueue, track];
    state.setStateSlice({ queue: nextQueue, originalQueue: nextOriginal });
    this.engine.addTrack(track);
    if (state.currentTrack) {
      this.engine.updateLockScreen(state.currentTrack, nextQueue.length > 1);
    }
    this.persistCurrentState(true);
  }

  async playNext(track: TrackRow): Promise<void> {
    const state = this.store.getState();
    if (state.queue.length === 0) {
      await this.playQueue([track], 0);
      return;
    }
    const insertAt = Math.min(state.currentIndex + 1, state.queue.length);
    const nextQueue = [...state.queue];
    nextQueue.splice(insertAt, 0, track);
    const nextOriginal = [...state.originalQueue];
    nextOriginal.splice(Math.min(insertAt, nextOriginal.length), 0, track);

    state.setStateSlice({ queue: nextQueue, originalQueue: nextOriginal });
    this.engine.insertTrack(track, insertAt);
    if (state.currentTrack) {
      this.engine.updateLockScreen(state.currentTrack, nextQueue.length > 1);
    }
    this.persistCurrentState(true);
  }

  async removeFromQueueAt(index: number): Promise<void> {
    const state = this.store.getState();
    if (index < 0 || index >= state.queue.length) return;

    const removed = state.queue[index];
    const nextQueue = state.queue.filter((_, idx) => idx !== index);
    const nextOriginal = state.originalQueue.filter((t) => t.id !== removed.id);

    if (nextQueue.length === 0) {
      this.engine.clearQueue();
      state.setStateSlice({
        queue: [],
        originalQueue: [],
        currentIndex: 0,
        currentTrack: null,
        isPlaying: false,
        positionMs: 0,
        durationMs: 0,
      });
      this.persistCurrentState(true);
      return;
    }

    let nextIndex = state.currentIndex;
    if (index < state.currentIndex) {
      nextIndex = state.currentIndex - 1;
    } else if (index === state.currentIndex) {
      nextIndex = Math.min(state.currentIndex, nextQueue.length - 1);
    }

    const nextTrack = nextQueue[nextIndex];
    state.setStateSlice({
      queue: nextQueue,
      originalQueue: nextOriginal,
      currentIndex: nextIndex,
      currentTrack: nextTrack,
    });
    this.engine.removeTrack(index);
    this.engine.updateLockScreen(nextTrack, nextQueue.length > 1);
    this.persistCurrentState(true);
  }

  async removeTrackById(trackId: number): Promise<void> {
    const initialQueue = this.store.getState().queue;
    for (let i = initialQueue.length - 1; i >= 0; i -= 1) {
      if (initialQueue[i].id === trackId) {
        await this.removeFromQueueAt(i);
      }
    }
    const after = this.store.getState();
    if (after.originalQueue.some((t) => t.id === trackId)) {
      after.setStateSlice({
        originalQueue: after.originalQueue.filter((t) => t.id !== trackId),
      });
    }
  }

  async reorderQueue(fromIndex: number, toIndex: number): Promise<void> {
    const state = this.store.getState();
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= state.queue.length ||
      toIndex >= state.queue.length
    ) {
      return;
    }

    const reordered = reorderQueueItems(state.queue, fromIndex, toIndex);
    const nextIndex = computeIndexAfterReorder(state.currentIndex, fromIndex, toIndex);
    const nextTrack = reordered[nextIndex] ?? null;

    state.setStateSlice({
      queue: reordered,
      originalQueue: state.shuffleEnabled ? state.originalQueue : reordered,
      currentIndex: nextIndex,
      currentTrack: nextTrack,
    });

    const isLatest = await this.switchTrack(reordered, nextIndex, {
      autoPlay: state.isPlaying,
      initialPositionMs: state.positionMs,
    });
    if (!isLatest) return;
    this.persistCurrentState(true);
  }

  setSleepTimerMinutes(minutes: number): void {
    this.sleepTimer.startMinutes(minutes);
  }

  setSleepTimerEndOfTrack(): void {
    this.sleepTimer.enableEndOfTrack();
  }

  cancelSleepTimer(): void {
    this.sleepTimer.cancel();
  }

  syncFavoriteState(trackId: number, isFavorite: boolean): void {
    const state = this.store.getState();
    const mapTrack = (t: TrackRow) => (t.id === trackId ? { ...t, isFavorite } : t);
    state.setStateSlice({
      currentTrack:
        state.currentTrack?.id === trackId
          ? { ...state.currentTrack, isFavorite }
          : state.currentTrack,
      queue: state.queue.map(mapTrack),
      originalQueue: state.originalQueue.map(mapTrack),
    });
  }

  persistCurrentState(force = true): void {
    const now = Date.now();
    if (!force && now - this.lastPersistedAt < PERSIST_POSITION_INTERVAL_MS) {
      return;
    }
    this.lastPersistedAt = now;
    const state = this.store.getState();

    try {
      savePlaybackState(this.db, {
        currentTrackId: state.currentTrack?.id ?? null,
        queueTrackIds: state.queue.map((t) => t.id),
        queueIndex: state.currentIndex,
        positionMs: state.positionMs,
        shuffleEnabled: state.shuffleEnabled,
        repeatMode: state.repeatMode,
      });
    } catch {
      // Avoid crashing playback loop if DB is transiently busy
    }
  }

  dispose(): void {
    this.switchRequestId += 1;
    this.sleepTimer.cancel();
    this.unsubscribeEngine?.();
    this.unsubscribeEngine = null;
    this.engine.destroy();
    this.initialized = false;
  }
}
