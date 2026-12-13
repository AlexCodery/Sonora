import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArtworkTile } from '@/components/ArtworkTile';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { PlaylistNameModal, PlaylistOptionsSheet } from '@/components/playlists';
import {
  createPlaylist,
  deletePlaylist,
  getAllPlaylistsWithCounts,
  getDatabase,
  playlists,
  playlistTracks,
  renamePlaylist,
  type PlaylistWithSummary,
} from '@/db';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatTrackCount } from '@/utils/format';

export default function PlaylistsScreen() {
  const router = useRouter();
  const db = getDatabase();

  const { data: livePlaylists } = useLiveQuery(
    db.select({ id: playlists.id, updatedAt: playlists.updatedAt }).from(playlists)
  );
  const { data: liveLinks } = useLiveQuery(
    db.select({ id: playlistTracks.id }).from(playlistTracks)
  );

  const [modalMode, setModalMode] = useState<'create' | 'rename' | null>(null);
  const [editingPlaylist, setEditingPlaylist] = useState<PlaylistWithSummary | null>(null);
  const [optionsPlaylist, setOptionsPlaylist] = useState<PlaylistWithSummary | null>(null);

  const playlistItems = useMemo(
    () => getAllPlaylistsWithCounts(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, livePlaylists, liveLinks]
  );

  const count = playlistItems.length;

  const openCreateModal = () => {
    setEditingPlaylist(null);
    setModalMode('create');
  };

  const openRenameModal = (playlist: PlaylistWithSummary) => {
    setEditingPlaylist(playlist);
    setModalMode('rename');
  };

  const handlePlaylistMore = (playlist: PlaylistWithSummary) => {
    setOptionsPlaylist(playlist);
  };

  const handleOptionsRename = () => {
    const target = optionsPlaylist;
    setOptionsPlaylist(null);
    if (target) openRenameModal(target);
  };

  const handleOptionsDelete = () => {
    if (optionsPlaylist) deletePlaylist(db, optionsPlaylist.id);
    setOptionsPlaylist(null);
  };

  const handleModalSubmit = (trimmedName: string) => {
    if (modalMode === 'create') {
      createPlaylist(db, trimmedName);
    } else if (modalMode === 'rename' && editingPlaylist) {
      renamePlaylist(db, editingPlaylist.id, trimmedName);
    }
    setModalMode(null);
    setEditingPlaylist(null);
  };

  return (
    <SafeAreaView className="flex-1 bg-sonora-bg" edges={['top']}>
      <ScreenHeader
        title="Playlists"
        subtitle={count === 1 ? '1 playlist' : `${count} playlists`}
        rightSlot={
          <Pressable
            onPress={openCreateModal}
            className="px-3.5 py-2 rounded-full bg-sonora-accent active:opacity-80 flex-row items-center"
          >
            <Ionicons name="add" size={15} color={SONORA_COLORS.bg} />
            <Text className="text-sonora-bg text-xs font-semibold ml-1">New</Text>
          </Pressable>
        }
      />

      <FlatList
        data={playlistItems}
        keyExtractor={(item) => String(item.id)}
        contentContainerClassName="pb-32 pt-1"
        renderItem={({ item }) => (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/playlist/[id]',
                params: { id: String(item.id) },
              })
            }
            onLongPress={() => handlePlaylistMore(item)}
            className="flex-row items-center px-5 py-2.5 active:bg-sonora-surface/80"
          >
            <ArtworkTile
              uri={item.previewArtUri}
              seed={item.name}
              size={56}
              rounded="md"
              monogram={item.name}
            />
            <View className="ml-3.5 flex-1 pr-2">
              <Text className="text-sonora-text text-sm font-semibold" numberOfLines={1}>
                {item.name}
              </Text>
              <Text className="text-sonora-muted text-xs mt-0.5">
                {formatTrackCount(item.trackCount)}
              </Text>
            </View>
            <Pressable
              onPress={() => handlePlaylistMore(item)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`Options for ${item.name}`}
              className="p-2"
            >
              <Ionicons name="ellipsis-vertical" size={18} color={SONORA_COLORS.subtle} />
            </Pressable>
          </Pressable>
        )}
        ListEmptyComponent={
          <View className="mt-4">
            <EmptyState
              icon="albums-outline"
              title="No playlists yet"
              description="Organize your local tracks into custom offline playlists."
              actionLabel="Create Playlist"
              onAction={openCreateModal}
            />
          </View>
        }
      />

      <PlaylistOptionsSheet
        visible={optionsPlaylist !== null}
        playlistName={optionsPlaylist?.name ?? ''}
        trackCount={optionsPlaylist?.trackCount ?? 0}
        artworkUri={optionsPlaylist?.previewArtUri ?? null}
        onRename={handleOptionsRename}
        onDelete={handleOptionsDelete}
        onClose={() => setOptionsPlaylist(null)}
      />

      <PlaylistNameModal
        visible={modalMode !== null}
        mode={modalMode ?? 'create'}
        initialName={editingPlaylist?.name ?? ''}
        onSubmit={handleModalSubmit}
        onClose={() => {
          setModalMode(null);
          setEditingPlaylist(null);
        }}
      />
    </SafeAreaView>
  );
}
