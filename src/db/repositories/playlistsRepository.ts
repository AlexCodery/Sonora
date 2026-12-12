import { and, asc, desc, eq, sql } from 'drizzle-orm';

import type { SonoraDatabase } from '../client';
import { playlists, playlistTracks, tracks, type PlaylistRow, type TrackRow } from '../schema';

export interface PlaylistWithSummary extends PlaylistRow {
  trackCount: number;
  previewArtUri: string | null;
}

export interface PlaylistDetail {
  playlist: PlaylistRow;
  tracks: TrackRow[];
}

function validatePlaylistName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Playlist name cannot be empty.');
  }
  return trimmed;
}

export function createPlaylist(db: SonoraDatabase, name: string): PlaylistRow {
  const cleanName = validatePlaylistName(name);
  const now = Date.now();
  const created = db
    .insert(playlists)
    .values({
      name: cleanName,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();

  return created;
}

export function renamePlaylist(db: SonoraDatabase, playlistId: number, name: string): PlaylistRow {
  const cleanName = validatePlaylistName(name);
  const updated = db
    .update(playlists)
    .set({ name: cleanName, updatedAt: Date.now() })
    .where(eq(playlists.id, playlistId))
    .returning()
    .get();

  if (!updated) {
    throw new Error(`Playlist ${playlistId} not found.`);
  }
  return updated;
}

export function deletePlaylist(db: SonoraDatabase, playlistId: number): void {
  db.delete(playlists).where(eq(playlists.id, playlistId)).run();
}

export function getAllPlaylistsWithCounts(db: SonoraDatabase): PlaylistWithSummary[] {
  const allPlaylists = db
    .select()
    .from(playlists)
    .orderBy(desc(playlists.updatedAt), desc(playlists.id))
    .all();

  if (allPlaylists.length === 0) return [];

  const rows = db
    .select({
      playlistId: playlistTracks.playlistId,
      position: playlistTracks.position,
      artworkUri: tracks.artworkUri,
    })
    .from(playlistTracks)
    .innerJoin(tracks, eq(playlistTracks.trackId, tracks.id))
    .orderBy(asc(playlistTracks.position))
    .all();

  const stats = new Map<number, { count: number; previewArtUri: string | null }>();
  for (const row of rows) {
    const current = stats.get(row.playlistId) ?? { count: 0, previewArtUri: null };
    current.count += 1;
    if (!current.previewArtUri && row.artworkUri) {
      current.previewArtUri = row.artworkUri;
    }
    stats.set(row.playlistId, current);
  }

  return allPlaylists.map((pl) => {
    const entry = stats.get(pl.id);
    return {
      ...pl,
      trackCount: entry?.count ?? 0,
      previewArtUri: pl.coverUri ?? entry?.previewArtUri ?? null,
    };
  });
}

export function getPlaylistWithTracks(db: SonoraDatabase, playlistId: number): PlaylistDetail | null {
  const playlist = db.select().from(playlists).where(eq(playlists.id, playlistId)).get();
  if (!playlist) return null;

  const items = db
    .select({ track: tracks })
    .from(playlistTracks)
    .innerJoin(tracks, eq(playlistTracks.trackId, tracks.id))
    .where(eq(playlistTracks.playlistId, playlistId))
    .orderBy(asc(playlistTracks.position), asc(playlistTracks.id))
    .all()
    .map((row) => row.track);

  return { playlist, tracks: items };
}

export function addTrackToPlaylist(db: SonoraDatabase, playlistId: number, trackId: number): boolean {
  return db.transaction((tx) => {
    const existing = tx
      .select({ id: playlistTracks.id })
      .from(playlistTracks)
      .where(and(eq(playlistTracks.playlistId, playlistId), eq(playlistTracks.trackId, trackId)))
      .get();

    if (existing) return false;

    const maxRow = tx
      .select({ maxPos: sql<number | null>`max(${playlistTracks.position})` })
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, playlistId))
      .get();

    const nextPosition = (maxRow?.maxPos ?? -1) + 1;
    const now = Date.now();

    tx.insert(playlistTracks)
      .values({
        playlistId,
        trackId,
        position: nextPosition,
        addedAt: now,
      })
      .run();

    tx.update(playlists).set({ updatedAt: now }).where(eq(playlists.id, playlistId)).run();
    return true;
  });
}

export function removeTrackFromPlaylist(db: SonoraDatabase, playlistId: number, trackId: number): void {
  db.transaction((tx) => {
    tx.delete(playlistTracks)
      .where(and(eq(playlistTracks.playlistId, playlistId), eq(playlistTracks.trackId, trackId)))
      .run();

    const remaining = tx
      .select({ id: playlistTracks.id })
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, playlistId))
      .orderBy(asc(playlistTracks.position), asc(playlistTracks.id))
      .all();

    remaining.forEach((row, index) => {
      tx.update(playlistTracks)
        .set({ position: index })
        .where(eq(playlistTracks.id, row.id))
        .run();
    });

    tx.update(playlists).set({ updatedAt: Date.now() }).where(eq(playlists.id, playlistId)).run();
  });
}

export function reorderPlaylistTracks(
  db: SonoraDatabase,
  playlistId: number,
  orderedTrackIds: number[]
): void {
  db.transaction((tx) => {
    orderedTrackIds.forEach((trackId, index) => {
      tx.update(playlistTracks)
        .set({ position: index })
        .where(and(eq(playlistTracks.playlistId, playlistId), eq(playlistTracks.trackId, trackId)))
        .run();
    });
    tx.update(playlists).set({ updatedAt: Date.now() }).where(eq(playlists.id, playlistId)).run();
  });
}
