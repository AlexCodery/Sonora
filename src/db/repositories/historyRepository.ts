import { desc, eq, sql } from 'drizzle-orm';

import type { SonoraDatabase } from '../client';
import { playbackState, playHistory, tracks, type RepeatMode, type TrackRow } from '../schema';

export interface PlaybackStateSnapshot {
  currentTrackId: number | null;
  queueTrackIds: number[];
  queueIndex: number;
  positionMs: number;
  shuffleEnabled: boolean;
  repeatMode: RepeatMode;
  updatedAt: number;
}

const MAX_PLAY_HISTORY_ROWS = 500;

export function recordTrackPlay(
  db: SonoraDatabase,
  trackId: number,
  playedAt = Date.now()
): void {
  db.transaction((tx) => {
    tx.insert(playHistory).values({ trackId, playedAt }).run();
    tx.update(tracks)
      .set({
        playCount: sql`${tracks.playCount} + 1`,
        lastPlayedAt: playedAt,
      })
      .where(eq(tracks.id, trackId))
      .run();
    tx.delete(playHistory)
      .where(
        sql`id NOT IN (SELECT id FROM play_history ORDER BY played_at DESC, id DESC LIMIT ${MAX_PLAY_HISTORY_ROWS})`
      )
      .run();
  });
}

export function getRecentlyPlayedTracks(db: SonoraDatabase, limit = 15): TrackRow[] {
  const historyRows = db
    .select({
      track: tracks,
      latestPlayedAt: sql<number>`max(${playHistory.playedAt})`.as('latest_played_at'),
    })
    .from(playHistory)
    .innerJoin(tracks, eq(playHistory.trackId, tracks.id))
    .groupBy(tracks.id)
    .orderBy(desc(sql`latest_played_at`))
    .limit(limit)
    .all();

  return historyRows.map((row) => row.track);
}

export function clearPlayHistory(db: SonoraDatabase): void {
  db.delete(playHistory).run();
}

export function getPlaybackState(db: SonoraDatabase): PlaybackStateSnapshot | null {
  const row = db.select().from(playbackState).where(eq(playbackState.id, 1)).get();
  if (!row) return null;

  let queueTrackIds: number[] = [];
  try {
    const parsed = JSON.parse(row.queueTrackIdsJson);
    if (Array.isArray(parsed)) {
      queueTrackIds = parsed.filter((item): item is number => typeof item === 'number');
    }
  } catch {
    queueTrackIds = [];
  }

  return {
    currentTrackId: row.currentTrackId ?? null,
    queueTrackIds,
    queueIndex: row.queueIndex,
    positionMs: row.positionMs,
    shuffleEnabled: row.shuffleEnabled,
    repeatMode: row.repeatMode,
    updatedAt: row.updatedAt,
  };
}

export function savePlaybackState(
  db: SonoraDatabase,
  state: Omit<PlaybackStateSnapshot, 'updatedAt'>
): void {
  const now = Date.now();
  const payload = {
    id: 1,
    currentTrackId: state.currentTrackId,
    queueTrackIdsJson: JSON.stringify(state.queueTrackIds),
    queueIndex: Math.max(0, state.queueIndex),
    positionMs: Math.max(0, Math.round(state.positionMs)),
    shuffleEnabled: state.shuffleEnabled,
    repeatMode: state.repeatMode,
    updatedAt: now,
  };

  db.insert(playbackState)
    .values(payload)
    .onConflictDoUpdate({
      target: playbackState.id,
      set: {
        currentTrackId: payload.currentTrackId,
        queueTrackIdsJson: payload.queueTrackIdsJson,
        queueIndex: payload.queueIndex,
        positionMs: payload.positionMs,
        shuffleEnabled: payload.shuffleEnabled,
        repeatMode: payload.repeatMode,
        updatedAt: payload.updatedAt,
      },
    })
    .run();
}
