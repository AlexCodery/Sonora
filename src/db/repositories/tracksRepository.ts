import { and, asc, desc, eq, gte, inArray, like, or, sql } from 'drizzle-orm';

import type { SonoraDatabase } from '../client';
import { tracks, type TrackRow } from '../schema';

export type TrackSortOption = 'recent' | 'title' | 'artist' | 'album' | 'duration';

export interface UpsertTrackInput {
  uri: string;
  sourceType: 'imported' | 'mediastore';
  title: string;
  artist?: string;
  album?: string;
  albumArtist?: string | null;
  durationMs?: number;
  trackNumber?: number | null;
  genre?: string | null;
  year?: number | null;
  artworkUri?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  addedAt?: number;
}

export interface TrackQueryOptions {
  search?: string;
  sortBy?: TrackSortOption;
}

export interface AlbumSummary {
  album: string;
  artist: string;
  trackCount: number;
  artworkUri: string | null;
}

export interface ArtistSummary {
  artist: string;
  trackCount: number;
  albumCount: number;
  artworkUri: string | null;
}

function getOrderBy(sortBy: TrackSortOption = 'recent') {
  switch (sortBy) {
    case 'title':
      return [asc(sql`lower(${tracks.title})`), asc(tracks.id)];
    case 'artist':
      return [asc(sql`lower(${tracks.artist})`), asc(sql`lower(${tracks.title})`)];
    case 'album':
      return [
        asc(sql`lower(${tracks.album})`),
        asc(tracks.trackNumber),
        asc(sql`lower(${tracks.title})`),
      ];
    case 'duration':
      return [desc(tracks.durationMs), asc(sql`lower(${tracks.title})`)];
    case 'recent':
    default:
      return [desc(tracks.addedAt), desc(tracks.id)];
  }
}

export function upsertTracks(db: SonoraDatabase, items: UpsertTrackInput[]): number {
  if (items.length === 0) return 0;

  return db.transaction((tx) => {
    const now = Date.now();
    for (const item of items) {
      const title = item.title.trim() || 'Untitled Track';
      const artist = item.artist?.trim() || 'Unknown Artist';
      const album = item.album?.trim() || 'Unknown Album';

      tx.insert(tracks)
        .values({
          uri: item.uri,
          sourceType: item.sourceType,
          title,
          artist,
          album,
          albumArtist: item.albumArtist ?? null,
          durationMs: Math.max(0, Math.round(item.durationMs ?? 0)),
          trackNumber: item.trackNumber ?? null,
          genre: item.genre ?? null,
          year: item.year ?? null,
          artworkUri: item.artworkUri ?? null,
          mimeType: item.mimeType ?? null,
          fileSize: item.fileSize ?? null,
          addedAt: item.addedAt ?? now,
        })
        .onConflictDoUpdate({
          target: tracks.uri,
          set: {
            sourceType: item.sourceType,
            title,
            artist,
            album,
            albumArtist: item.albumArtist ?? null,
            durationMs: Math.max(0, Math.round(item.durationMs ?? 0)),
            trackNumber: item.trackNumber ?? null,
            genre: item.genre ?? null,
            year: item.year ?? null,
            artworkUri: sql`coalesce(${item.artworkUri ?? null}, ${tracks.artworkUri})`,
            mimeType: item.mimeType ?? null,
            fileSize: item.fileSize ?? null,
          },
        })
        .run();
    }
    return items.length;
  });
}

export function queryTracks(db: SonoraDatabase, options: TrackQueryOptions = {}): TrackRow[] {
  const search = options.search?.trim();
  const orderBy = getOrderBy(options.sortBy);

  if (search) {
    const pattern = `%${search}%`;
    return db
      .select()
      .from(tracks)
      .where(
        or(like(tracks.title, pattern), like(tracks.artist, pattern), like(tracks.album, pattern))
      )
      .orderBy(...orderBy)
      .all();
  }

  return db
    .select()
    .from(tracks)
    .orderBy(...orderBy)
    .all();
}

export function getTrackById(db: SonoraDatabase, trackId: number): TrackRow | undefined {
  return db.select().from(tracks).where(eq(tracks.id, trackId)).get();
}

export function getTracksByIds(db: SonoraDatabase, ids: number[]): TrackRow[] {
  if (ids.length === 0) return [];
  const rows = db.select().from(tracks).where(inArray(tracks.id, ids)).all();
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => byId.get(id)).filter((row): row is TrackRow => Boolean(row));
}

export function getRecentlyAddedTracks(db: SonoraDatabase, limit = 12): TrackRow[] {
  return db
    .select()
    .from(tracks)
    .orderBy(desc(tracks.addedAt), desc(tracks.id))
    .limit(limit)
    .all();
}

export function getFavoriteTracks(db: SonoraDatabase): TrackRow[] {
  return db
    .select()
    .from(tracks)
    .where(eq(tracks.isFavorite, true))
    .orderBy(asc(sql`lower(${tracks.title})`))
    .all();
}

export function toggleTrackFavorite(db: SonoraDatabase, trackId: number): boolean {
  const existing = getTrackById(db, trackId);
  if (!existing) {
    throw new Error(`Track ${trackId} not found`);
  }
  const nextValue = !existing.isFavorite;
  db.update(tracks).set({ isFavorite: nextValue }).where(eq(tracks.id, trackId)).run();
  return nextValue;
}

export function getTracksByAlbum(db: SonoraDatabase, albumName: string): TrackRow[] {
  return db
    .select()
    .from(tracks)
    .where(eq(tracks.album, albumName))
    .orderBy(asc(tracks.trackNumber), asc(sql`lower(${tracks.title})`))
    .all();
}

export function getTracksByArtist(db: SonoraDatabase, artistName: string): TrackRow[] {
  return db
    .select()
    .from(tracks)
    .where(eq(tracks.artist, artistName))
    .orderBy(asc(sql`lower(${tracks.album})`), asc(tracks.trackNumber), asc(sql`lower(${tracks.title})`))
    .all();
}

export function getAlbumsSummary(db: SonoraDatabase): AlbumSummary[] {
  return db
    .select({
      album: tracks.album,
      artist: sql<string>`coalesce(max(${tracks.albumArtist}), min(${tracks.artist}))`,
      trackCount: sql<number>`count(*)`,
      artworkUri: sql<string | null>`max(${tracks.artworkUri})`,
    })
    .from(tracks)
    .groupBy(tracks.album)
    .orderBy(asc(sql`lower(${tracks.album})`))
    .all();
}

export function getArtistsSummary(db: SonoraDatabase): ArtistSummary[] {
  return db
    .select({
      artist: tracks.artist,
      trackCount: sql<number>`count(*)`,
      albumCount: sql<number>`count(distinct ${tracks.album})`,
      artworkUri: sql<string | null>`max(${tracks.artworkUri})`,
    })
    .from(tracks)
    .groupBy(tracks.artist)
    .orderBy(asc(sql`lower(${tracks.artist})`))
    .all();
}

export function getAllTrackUris(db: SonoraDatabase): Set<string> {
  const rows = db.select({ uri: tracks.uri }).from(tracks).all();
  return new Set(rows.map((r) => r.uri));
}

export function isArtworkReferenced(db: SonoraDatabase, artworkUri: string): boolean {
  const match = db
    .select({ id: tracks.id })
    .from(tracks)
    .where(eq(tracks.artworkUri, artworkUri))
    .limit(1)
    .get();
  return Boolean(match);
}

export function deleteTrack(db: SonoraDatabase, trackId: number): void {
  db.delete(tracks).where(eq(tracks.id, trackId)).run();
}

const MEDIASTORE_DURATION_REPAIR_VERSION = 1;
const MIN_INFLATED_MEDIASTORE_DURATION_MS = 3_600_000;

/**
 * One-time SQLite repair for MediaStore tracks scanned while `info.duration` (already in ms)
 * was mistakenly multiplied by 1000. Guarded by `PRAGMA user_version` so it only runs once.
 */
export function repairInflatedMediaStoreDurations(db: SonoraDatabase): number {
  const versionRow = db.get<{ user_version?: number }>(sql`PRAGMA user_version`);
  if ((versionRow?.user_version ?? 0) >= MEDIASTORE_DURATION_REPAIR_VERSION) {
    return 0;
  }

  const result = db
    .update(tracks)
    .set({ durationMs: sql`${tracks.durationMs} / 1000` })
    .where(
      and(
        eq(tracks.sourceType, 'mediastore'),
        gte(tracks.durationMs, MIN_INFLATED_MEDIASTORE_DURATION_MS),
        sql`(${tracks.durationMs} % 1000) = 0`
      )
    )
    .run();

  db.run(sql`PRAGMA user_version = 1`);
  return result.changes;
}
