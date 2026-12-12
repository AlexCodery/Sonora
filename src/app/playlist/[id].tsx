import { Ionicons } from '@expo/vector-icons';
import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArtworkTile } from '@/components/ArtworkTile';
import { EmptyState } from '@/components/EmptyState';
import { TrackRow } from '@/components/TrackRow';
import { AddTracksModal, PlaylistNameModal } from '@/components/playlists';
import {
  addTrackToPlaylist,
  deletePlaylist,
  getDatabase,
  getPlaylistWithTracks,
  playlists,
  playlistTracks,
  queryTracks,
  removeTrackFromPlaylist,
  renamePlaylist,
  reorderPlaylistTracks,
  toggleTrackFavorite,
  tracks,
  type TrackRow as TrackEntity,
} from '@/db';
import { getPlaybackController, reorderQueueItems } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatDuration, formatTrackCount } from '@/utils/format';

export default function PlaylistDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const playlistId = Number.parseInt(typeof id === 'string' ? id : '', 10);
  const validId = Number.isFinite(playlistId) && playlistId > 0 ? playlistId : -1;

  const router = useRouter();
  const db = getDatabase();
  const currentTrackId = usePlayerStore((state) => state.currentTrack?.id ?? null);

  const { data: livePlaylistRows } = useLiveQuery(
    db
      .select({ id: playlists.id, name: playlists.name, updatedAt: playlists.updatedAt })
      .from(playlists)
      .where(eq(playlists.id, validId))
  );
  const { data: liveLinks } = useLiveQuery(
    db
      .select({ id: playlistTracks.id, position: playlistTracks.position })
      .from(playlistTracks)
      .where(eq(playlistTracks.playlistId, validId))
  );
  const { data: liveTracks } = useLiveQuery(
    db.select({ id: tracks.id, isFavorite: tracks.isFavorite }).from(tracks)
  );

  const [isReordering, setIsReordering] = useState(false);
  const [renameVisible, setRenameVisible] = useState(false);
  const [addTracksVisible, setAddTracksVisible] = useState(false);

  const detail = useMemo(
    () => (validId > 0 ? getPlaylistWithTracks(db, validId) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, validId, livePlaylistRows, liveLinks, liveTracks]
  );

  const allLibraryTracks = useMemo(
    () => queryTracks(db, { sortBy: 'title' }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, liveTracks]
  );

  const existingTrackIds = useMemo(
    () => new Set(detail?.tracks.map((t) => t.id) ?? []),
    [detail]
  );

  if (!detail) {
    return (
      <SafeAreaView className="flex-1 bg-sonora-bg" edges={['top']}>
        <View className="px-5 pt-3 pb-2">
          <Pressable
            onPress={() => router.back()}
            className="w-9 h-9 rounded-full bg-sonora-surface border border-sonora-border items-center justify-center"
          >
            <Ionicons name="chevron-back" size={20} color={SONORA_COLORS.text} />
          </Pressable>
        </View>
        <EmptyState
          icon="albums-outline"
          title="Playlist not found"
          description="This playlist may have been deleted."
          actionLabel="Back to Playlists"
          onAction={() => router.back()}
        />
      </SafeAreaView>
    );
  }

  const { playlist, tracks: playlistTrackList } = detail;
  const heroArtUri =
    playlistTrackList.find((t) => t.artworkUri)?.artworkUri ?? playlist.coverUri ?? null;
  const controller = getPlaybackController();

  const handlePlayAll = (shuffle: boolean) => {
    if (playlistTrackList.length === 0) return;
    void controller.playQueue(playlistTrackList, 0, { forceShuffle: shuffle });
  };

  const handleTrackPress = (track: TrackEntity) => {
    const startIndex = playlistTrackList.findIndex((t) => t.id === track.id);
    void controller.playQueue(playlistTrackList, Math.max(0, startIndex));
  };

  const handleTrackMore = (track: TrackEntity) => {
    Alert.alert(track.title, `${track.artist} · ${track.album}`, [
      {
        text: 'Play Next',
        onPress: () => void controller.playNext(track),
      },
      {
        text: 'Add to Queue',
        onPress: () => void controller.addToQueue(track),
      },
      {
        text: 'Remove from Playlist',
        style: 'destructive',
        onPress: () => removeTrackFromPlaylist(db, playlist.id, track.id),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleOverflowMenu = () => {
    Alert.alert(playlist.name, formatTrackCount(playlistTrackList.length), [
      { text: 'Rename Playlist', onPress: () => setRenameVisible(true) },
      {
        text: 'Delete Playlist',
        style: 'destructive',
        onPress: () => {
          Alert.alert(
            'Delete Playlist',
            `Delete "${playlist.name}"? Songs remain in your library.`,
            [
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => {
                  deletePlaylist(db, playlist.id);
                  router.back();
                },
              },
              { text: 'Cancel', style: 'cancel' },
            ]
          );
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleMoveTrack = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= playlistTrackList.length) return;
    const nextOrder = reorderQueueItems(playlistTrackList, fromIndex, toIndex).map((t) => t.id);
    reorderPlaylistTracks(db, playlist.id, nextOrder);
  };

  return (
    <SafeAreaView className="flex-1 bg-sonora-bg" edges={['top']}>
      {/* Top Bar */}
      <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          className="w-9 h-9 rounded-full bg-sonora-surface border border-sonora-border items-center justify-center active:opacity-80"
        >
          <Ionicons name="chevron-back" size={20} color={SONORA_COLORS.text} />
        </Pressable>

        <View className="flex-row items-center gap-2">
          {playlistTrackList.length > 1 ? (
            <Pressable
              onPress={() => setIsReordering((prev) => !prev)}
              className={`px-3.5 py-2 rounded-full border active:opacity-80 ${
                isReordering
                  ? 'bg-sonora-accentSoft border-sonora-accent'
                  : 'bg-sonora-surface border-sonora-border'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  isReordering ? 'text-sonora-accent' : 'text-sonora-text'
                }`}
              >
                {isReordering ? 'Done' : 'Reorder'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={handleOverflowMenu}
            accessibilityRole="button"
            accessibilityLabel="Playlist options"
            className="w-9 h-9 rounded-full bg-sonora-surface border border-sonora-border items-center justify-center active:opacity-80"
          >
            <Ionicons name="ellipsis-vertical" size={18} color={SONORA_COLORS.text} />
          </Pressable>
        </View>
      </View>

      <FlatList
        data={playlistTrackList}
        keyExtractor={(item) => String(item.id)}
        contentContainerClassName="pb-32"
        ListHeaderComponent={
          <View className="items-center px-6 pt-2 pb-5">
            <ArtworkTile
              uri={heroArtUri}
              seed={playlist.name}
              size={156}
              rounded="lg"
              monogram={playlist.name}
            />
            <Text className="text-sonora-text text-xl font-bold mt-4 text-center">
              {playlist.name}
            </Text>
            <Text className="text-sonora-muted text-sm mt-1">
              {formatTrackCount(playlistTrackList.length)}
            </Text>

            <View className="flex-row items-center gap-3 mt-4">
              <Pressable
                onPress={() => handlePlayAll(false)}
                disabled={playlistTrackList.length === 0}
                className="flex-row items-center px-5 py-2.5 rounded-full bg-sonora-accent active:opacity-80"
                style={{ opacity: playlistTrackList.length === 0 ? 0.4 : 1 }}
              >
                <Ionicons name="play" size={16} color={SONORA_COLORS.bg} />
                <Text className="text-sonora-bg text-xs font-semibold ml-1.5">Play</Text>
              </Pressable>

              <Pressable
                onPress={() => handlePlayAll(true)}
                disabled={playlistTrackList.length === 0}
                className="flex-row items-center px-4 py-2.5 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
                style={{ opacity: playlistTrackList.length === 0 ? 0.4 : 1 }}
              >
                <Ionicons name="shuffle" size={16} color={SONORA_COLORS.text} />
                <Text className="text-sonora-text text-xs font-semibold ml-1.5">Shuffle</Text>
              </Pressable>

              <Pressable
                onPress={() => setAddTracksVisible(true)}
                className="flex-row items-center px-4 py-2.5 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
              >
                <Ionicons name="add" size={16} color={SONORA_COLORS.text} />
                <Text className="text-sonora-text text-xs font-semibold ml-1">Add Songs</Text>
              </Pressable>
            </View>
          </View>
        }
        renderItem={({ item, index }) => {
          if (isReordering) {
            const isFirst = index === 0;
            const isLast = index === playlistTrackList.length - 1;
            return (
              <View className="mx-4 my-1 rounded-xl bg-sonora-surface border border-sonora-border/70 flex-row items-center px-3 py-2.5">
                <ArtworkTile
                  uri={item.artworkUri}
                  seed={`${item.album}:${item.artist}`}
                  size={44}
                  rounded="sm"
                />
                <View className="ml-3 flex-1 pr-2">
                  <Text className="text-sonora-text text-sm font-medium" numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
                    {item.artist} · {formatDuration(item.durationMs)}
                  </Text>
                </View>

                <Pressable
                  onPress={() => handleMoveTrack(index, index - 1)}
                  disabled={isFirst}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} up`}
                  className="p-1.5"
                  style={{ opacity: isFirst ? 0.25 : 1 }}
                >
                  <Ionicons name="chevron-up" size={18} color={SONORA_COLORS.muted} />
                </Pressable>

                <Pressable
                  onPress={() => handleMoveTrack(index, index + 1)}
                  disabled={isLast}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} down`}
                  className="p-1.5"
                  style={{ opacity: isLast ? 0.25 : 1 }}
                >
                  <Ionicons name="chevron-down" size={18} color={SONORA_COLORS.muted} />
                </Pressable>

                <Pressable
                  onPress={() => removeTrackFromPlaylist(db, playlist.id, item.id)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.title} from playlist`}
                  className="p-1.5 ml-0.5"
                >
                  <Ionicons name="close" size={18} color={SONORA_COLORS.subtle} />
                </Pressable>
              </View>
            );
          }

          return (
            <TrackRow
              track={item}
              isActive={currentTrackId === item.id}
              onPress={handleTrackPress}
              onToggleFavorite={(t) => {
                const nextFav = toggleTrackFavorite(db, t.id);
                controller.syncFavoriteState(t.id, nextFav);
              }}
              onMorePress={handleTrackMore}
            />
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="musical-notes-outline"
            title="This playlist is empty"
            description="Add songs from your local music library to start building this playlist."
            actionLabel="Add Songs"
            onAction={() => setAddTracksVisible(true)}
          />
        }
      />

      <PlaylistNameModal
        visible={renameVisible}
        mode="rename"
        initialName={playlist.name}
        onSubmit={(trimmed) => {
          renamePlaylist(db, playlist.id, trimmed);
          setRenameVisible(false);
        }}
        onClose={() => setRenameVisible(false)}
      />

      <AddTracksModal
        visible={addTracksVisible}
        allTracks={allLibraryTracks}
        existingTrackIds={existingTrackIds}
        onAddTrack={(track) => {
          addTrackToPlaylist(db, playlist.id, track.id);
        }}
        onClose={() => setAddTracksVisible(false)}
      />
    </SafeAreaView>
  );
}
