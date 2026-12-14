import {
  addTrackToPlaylist,
  clearPlayHistory,
  createPlaylist,
  deletePlaylist,
  deleteTrack,
  getAlbumsSummary,
  getAllPlaylistsWithCounts,
  getAllTrackUris,
  getArtistsSummary,
  getFavoriteTracks,
  getPlaybackState,
  getPlaylistWithTracks,
  getRecentlyAddedTracks,
  getRecentlyPlayedTracks,
  getTrackById,
  getTracksByIds,
  isArtworkReferenced,
  playHistory,
  queryTracks,
  recordTrackPlay,
  removeTrackFromPlaylist,
  renamePlaylist,
  reorderPlaylistTracks,
  repairInflatedMediaStoreDurations,
  savePlaybackState,
  toggleTrackFavorite,
  upsertTracks,
} from '@/db';
import type { SonoraDatabase } from '@/db/client';

import { createTestDatabase } from './testDb';

describe('SONORA SQLite repositories', () => {
  let db: SonoraDatabase;
  let close: () => void;

  beforeEach(() => {
    const setup = createTestDatabase();
    db = setup.db;
    close = setup.close;
  });

  afterEach(() => {
    close();
  });

  it('upserts tracks, preserves favorites on re-import, searches, and sorts', () => {
    upsertTracks(db, [
      {
        uri: 'file:///music/b.mp3',
        sourceType: 'imported',
        title: 'Midnight Echo',
        artist: 'Kira Sol',
        album: 'Nocturne',
        durationMs: 215000,
        trackNumber: 2,
        addedAt: 1000,
      },
      {
        uri: 'file:///music/a.mp3',
        sourceType: 'imported',
        title: 'Amber Glow',
        artist: 'Ari Vance',
        album: 'Sunlit',
        durationMs: 180000,
        trackNumber: 1,
        artworkUri: 'file:///art/sunlit.jpg',
        addedAt: 2000,
      },
      {
        uri: 'file:///music/c.mp3',
        sourceType: 'mediastore',
        title: 'Cedar Rain',
        artist: 'Kira Sol',
        album: 'Nocturne',
        durationMs: 245000,
        trackNumber: 1,
        addedAt: 3000,
      },
    ]);

    const byTitle = queryTracks(db, { sortBy: 'title' });
    expect(byTitle.map((t) => t.title)).toEqual(['Amber Glow', 'Cedar Rain', 'Midnight Echo']);

    const favoriteState = toggleTrackFavorite(db, byTitle[0].id);
    expect(favoriteState).toBe(true);

    // Re-importing same URI updates title while preserving favorite status & artwork fallback
    upsertTracks(db, [
      {
        uri: 'file:///music/a.mp3',
        sourceType: 'imported',
        title: 'Amber Glow (Remastered)',
        artist: 'Ari Vance',
        album: 'Sunlit',
        durationMs: 182000,
      },
    ]);

    const favorites = getFavoriteTracks(db);
    expect(favorites).toHaveLength(1);
    expect(favorites[0].title).toBe('Amber Glow (Remastered)');
    expect(favorites[0].artworkUri).toBe('file:///art/sunlit.jpg');

    const searchResult = queryTracks(db, { search: 'Kira', sortBy: 'album' });
    expect(searchResult.map((t) => t.title)).toEqual(['Cedar Rain', 'Midnight Echo']);

    const albums = getAlbumsSummary(db);
    expect(albums).toEqual([
      { album: 'Nocturne', artist: 'Kira Sol', trackCount: 2, artworkUri: null },
      { album: 'Sunlit', artist: 'Ari Vance', trackCount: 1, artworkUri: 'file:///art/sunlit.jpg' },
    ]);

    const artists = getArtistsSummary(db);
    expect(artists).toEqual([
      { artist: 'Ari Vance', trackCount: 1, albumCount: 1, artworkUri: 'file:///art/sunlit.jpg' },
      { artist: 'Kira Sol', trackCount: 2, albumCount: 1, artworkUri: null },
    ]);

    expect(getRecentlyAddedTracks(db, 2).map((t) => t.uri)).toEqual([
      'file:///music/c.mp3',
      'file:///music/a.mp3',
    ]);
  });

  it('supports full playlist lifecycle, duplicate prevention, reordering, and cascades', () => {
    upsertTracks(db, [
      { uri: 'file:///1.mp3', sourceType: 'imported', title: 'Track 1', addedAt: 10 },
      { uri: 'file:///2.mp3', sourceType: 'imported', title: 'Track 2', addedAt: 20 },
      { uri: 'file:///3.mp3', sourceType: 'imported', title: 'Track 3', addedAt: 30 },
    ]);
    const [t1, t2, t3] = queryTracks(db, { sortBy: 'title' });

    expect(() => createPlaylist(db, '   ')).toThrow('Playlist name cannot be empty.');
    const playlist = createPlaylist(db, 'Late Night Focus');

    expect(addTrackToPlaylist(db, playlist.id, t1.id)).toBe(true);
    expect(addTrackToPlaylist(db, playlist.id, t1.id)).toBe(false); // duplicate ignored
    expect(addTrackToPlaylist(db, playlist.id, t2.id)).toBe(true);
    expect(addTrackToPlaylist(db, playlist.id, t3.id)).toBe(true);

    const summary = getAllPlaylistsWithCounts(db);
    expect(summary[0].trackCount).toBe(3);

    reorderPlaylistTracks(db, playlist.id, [t3.id, t1.id, t2.id]);
    expect(getPlaylistWithTracks(db, playlist.id)?.tracks.map((t) => t.id)).toEqual([
      t3.id,
      t1.id,
      t2.id,
    ]);

    removeTrackFromPlaylist(db, playlist.id, t1.id);
    expect(getPlaylistWithTracks(db, playlist.id)?.tracks.map((t) => t.id)).toEqual([
      t3.id,
      t2.id,
    ]);

    const renamed = renamePlaylist(db, playlist.id, 'Deep Work');
    expect(renamed.name).toBe('Deep Work');

    // Deleting a track cascades cleanly from playlists
    deleteTrack(db, t3.id);
    expect(getPlaylistWithTracks(db, playlist.id)?.tracks.map((t) => t.id)).toEqual([t2.id]);

    deletePlaylist(db, playlist.id);
    expect(getPlaylistWithTracks(db, playlist.id)).toBeNull();
  });

  it('records play history and persists playback state', () => {
    upsertTracks(db, [
      { uri: 'file:///x.mp3', sourceType: 'imported', title: 'First', addedAt: 10 },
      { uri: 'file:///y.mp3', sourceType: 'imported', title: 'Second', addedAt: 20 },
    ]);
    const [first, second] = queryTracks(db, { sortBy: 'title' });

    recordTrackPlay(db, first.id, 1000);
    recordTrackPlay(db, second.id, 2000);
    recordTrackPlay(db, first.id, 3000);

    const recent = getRecentlyPlayedTracks(db, 10);
    expect(recent.map((t) => t.id)).toEqual([first.id, second.id]);
    expect(getTrackById(db, first.id)?.playCount).toBe(2);

    savePlaybackState(db, {
      currentTrackId: second.id,
      queueTrackIds: [second.id, first.id],
      queueIndex: 0,
      positionMs: 42500,
      shuffleEnabled: true,
      repeatMode: 'all',
    });

    const restored = getPlaybackState(db);
    expect(restored).toMatchObject({
      currentTrackId: second.id,
      queueTrackIds: [second.id, first.id],
      queueIndex: 0,
      positionMs: 42500,
      shuffleEnabled: true,
      repeatMode: 'all',
    });

    expect(getTracksByIds(db, [second.id, first.id]).map((t) => t.title)).toEqual([
      'Second',
      'First',
    ]);

    clearPlayHistory(db);
    expect(getRecentlyPlayedTracks(db, 10)).toEqual([]);
  });

  it('tracks URIs, artwork references, and prunes play_history at 500 rows', () => {
    upsertTracks(db, [
      {
        uri: 'file:///music/one.mp3',
        sourceType: 'imported',
        title: 'One',
        artworkUri: 'file:///art/shared.jpg',
        addedAt: 100,
      },
      {
        uri: 'file:///music/two.mp3',
        sourceType: 'imported',
        title: 'Two',
        artworkUri: 'file:///art/shared.jpg',
        addedAt: 200,
      },
    ]);

    const uris = getAllTrackUris(db);
    expect(uris.has('file:///music/one.mp3')).toBe(true);
    expect(uris.has('file:///music/two.mp3')).toBe(true);
    expect(isArtworkReferenced(db, 'file:///art/shared.jpg')).toBe(true);

    const [one, two] = queryTracks(db, { sortBy: 'title' });
    deleteTrack(db, one.id);
    expect(isArtworkReferenced(db, 'file:///art/shared.jpg')).toBe(true);

    deleteTrack(db, two.id);
    expect(isArtworkReferenced(db, 'file:///art/shared.jpg')).toBe(false);

    // Re-insert one track and verify play_history prunes at 500 entries
    upsertTracks(db, [{ uri: 'file:///music/loop.mp3', sourceType: 'imported', title: 'Loop' }]);
    const [loop] = queryTracks(db);
    for (let i = 1; i <= 505; i += 1) {
      recordTrackPlay(db, loop.id, i * 100);
    }

    const rows = db.select().from(playHistory).all();
    expect(rows).toHaveLength(500);
    const minPlayedAt = Math.min(...rows.map((r) => r.playedAt));
    expect(minPlayedAt).toBe(600);
  });

  it('repairs inflated MediaStore durations once without altering imported or valid tracks', () => {
    upsertTracks(db, [
      {
        uri: 'file:///music/inflated.mp3',
        sourceType: 'mediastore',
        title: 'Inflated Song',
        durationMs: 226_011_000,
        addedAt: 100,
      },
      {
        uri: 'file:///music/valid-mediastore.mp3',
        sourceType: 'mediastore',
        title: 'Normal Song',
        durationMs: 215_000,
        addedAt: 200,
      },
      {
        uri: 'file:///music/imported-long.mp3',
        sourceType: 'imported',
        title: 'Imported Long Mix',
        durationMs: 3_600_000,
        addedAt: 300,
      },
    ]);

    const repairedCount = repairInflatedMediaStoreDurations(db);
    expect(repairedCount).toBe(1);

    const byTitle = queryTracks(db, { sortBy: 'title' });
    expect(byTitle.find((t) => t.title === 'Inflated Song')?.durationMs).toBe(226_011);
    expect(byTitle.find((t) => t.title === 'Normal Song')?.durationMs).toBe(215_000);
    expect(byTitle.find((t) => t.title === 'Imported Long Mix')?.durationMs).toBe(3_600_000);

    // Subsequent calls are guarded by PRAGMA user_version and leave new long MediaStore tracks alone
    upsertTracks(db, [
      {
        uri: 'file:///music/two-hour-mix.mp3',
        sourceType: 'mediastore',
        title: 'Two Hour Mix',
        durationMs: 7_200_000,
        addedAt: 400,
      },
    ]);

    expect(repairInflatedMediaStoreDurations(db)).toBe(0);
    expect(queryTracks(db).find((t) => t.title === 'Two Hour Mix')?.durationMs).toBe(7_200_000);
  });
});
