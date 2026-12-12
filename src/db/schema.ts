import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const tracks = sqliteTable(
  'tracks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    uri: text('uri').notNull(),
    sourceType: text('source_type', { enum: ['imported', 'mediastore'] })
      .notNull()
      .default('imported'),
    title: text('title').notNull(),
    artist: text('artist').notNull().default('Unknown Artist'),
    album: text('album').notNull().default('Unknown Album'),
    albumArtist: text('album_artist'),
    durationMs: integer('duration_ms').notNull().default(0),
    trackNumber: integer('track_number'),
    genre: text('genre'),
    year: integer('year'),
    artworkUri: text('artwork_uri'),
    mimeType: text('mime_type'),
    fileSize: integer('file_size'),
    isFavorite: integer('is_favorite', { mode: 'boolean' }).notNull().default(false),
    playCount: integer('play_count').notNull().default(0),
    addedAt: integer('added_at').notNull(),
    lastPlayedAt: integer('last_played_at'),
  },
  (table) => [
    uniqueIndex('tracks_uri_unique').on(table.uri),
    index('tracks_title_idx').on(table.title),
    index('tracks_artist_idx').on(table.artist),
    index('tracks_album_idx').on(table.album),
    index('tracks_added_at_idx').on(table.addedAt),
  ]
);

export const playlists = sqliteTable('playlists', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  coverUri: text('cover_uri'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const playlistTracks = sqliteTable(
  'playlist_tracks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    playlistId: integer('playlist_id')
      .notNull()
      .references(() => playlists.id, { onDelete: 'cascade' }),
    trackId: integer('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    addedAt: integer('added_at').notNull(),
  },
  (table) => [
    uniqueIndex('playlist_tracks_playlist_track_unique').on(table.playlistId, table.trackId),
    index('playlist_tracks_playlist_position_idx').on(table.playlistId, table.position),
  ]
);

export const playHistory = sqliteTable(
  'play_history',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    trackId: integer('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    playedAt: integer('played_at').notNull(),
  },
  (table) => [index('play_history_played_at_idx').on(table.playedAt)]
);

export const playbackState = sqliteTable('playback_state', {
  id: integer('id').primaryKey(),
  currentTrackId: integer('current_track_id').references(() => tracks.id, {
    onDelete: 'set null',
  }),
  queueTrackIdsJson: text('queue_track_ids_json').notNull().default('[]'),
  queueIndex: integer('queue_index').notNull().default(0),
  positionMs: integer('position_ms').notNull().default(0),
  shuffleEnabled: integer('shuffle_enabled', { mode: 'boolean' }).notNull().default(false),
  repeatMode: text('repeat_mode', { enum: ['off', 'all', 'one'] }).notNull().default('off'),
  updatedAt: integer('updated_at').notNull(),
});

export type TrackRow = typeof tracks.$inferSelect;
export type NewTrackRow = typeof tracks.$inferInsert;
export type PlaylistRow = typeof playlists.$inferSelect;
export type PlayHistoryRow = typeof playHistory.$inferSelect;
export type PlaybackStateRow = typeof playbackState.$inferSelect;
export type RepeatMode = 'off' | 'all' | 'one';
