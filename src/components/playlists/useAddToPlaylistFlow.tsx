import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo, useState } from 'react';
import { Alert } from 'react-native';

import {
  addTrackToPlaylist,
  createPlaylist,
  getAllPlaylistsWithCounts,
  getDatabase,
  playlists,
  playlistTracks,
  type TrackRow,
} from '@/db';
import { AddToPlaylistSheet } from './AddToPlaylistSheet';
import { PlaylistNameModal } from './PlaylistNameModal';

function AddToPlaylistSheetConnected({
  targetTrack,
  onCreateNew,
  onClose,
}: {
  targetTrack: TrackRow;
  onCreateNew: () => void;
  onClose: () => void;
}) {
  const db = getDatabase();
  const { data: livePlaylists } = useLiveQuery(
    db.select({ id: playlists.id, updatedAt: playlists.updatedAt }).from(playlists)
  );
  const { data: liveLinks } = useLiveQuery(
    db.select({ id: playlistTracks.id }).from(playlistTracks)
  );

  const playlistItems = useMemo(
    () => getAllPlaylistsWithCounts(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, livePlaylists, liveLinks]
  );

  const handleSelectPlaylist = (playlistId: number) => {
    const added = addTrackToPlaylist(db, playlistId, targetTrack.id);
    const chosen = playlistItems.find((p) => p.id === playlistId);
    onClose();
    Alert.alert(
      added ? 'Added to Playlist' : 'Already in Playlist',
      added
        ? `"${targetTrack.title}" was added to ${chosen?.name ?? 'playlist'}.`
        : `"${targetTrack.title}" is already in ${chosen?.name ?? 'this playlist'}.`
    );
  };

  return (
    <AddToPlaylistSheet
      visible={true}
      trackTitle={targetTrack.title}
      playlists={playlistItems}
      onSelectPlaylist={handleSelectPlaylist}
      onCreateNew={onCreateNew}
      onClose={onClose}
    />
  );
}

/**
 * Reusable hook & modals for adding any track to an existing or newly created playlist.
 * Live playlist queries only mount while the bottom sheet is open.
 */
export function useAddToPlaylistFlow() {
  const db = getDatabase();
  const [targetTrack, setTargetTrack] = useState<TrackRow | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);

  const openForTrack = (track: TrackRow) => {
    setTargetTrack(track);
    setSheetVisible(true);
  };

  const handleCreatePlaylist = (name: string) => {
    const created = createPlaylist(db, name);
    setCreateVisible(false);
    if (targetTrack) {
      addTrackToPlaylist(db, created.id, targetTrack.id);
      Alert.alert(
        'Playlist Created',
        `Created "${created.name}" and added "${targetTrack.title}".`
      );
    }
  };

  const modals = (
    <>
      {sheetVisible && targetTrack ? (
        <AddToPlaylistSheetConnected
          targetTrack={targetTrack}
          onCreateNew={() => {
            setSheetVisible(false);
            setCreateVisible(true);
          }}
          onClose={() => setSheetVisible(false)}
        />
      ) : null}
      <PlaylistNameModal
        visible={createVisible}
        mode="create"
        onSubmit={handleCreatePlaylist}
        onClose={() => setCreateVisible(false)}
      />
    </>
  );

  return { openForTrack, modals };
}
