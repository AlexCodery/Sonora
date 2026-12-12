import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { eq } from 'drizzle-orm';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArtworkTile } from '@/components/ArtworkTile';
import { EmptyState } from '@/components/EmptyState';
import { TrackRow } from '@/components/TrackRow';
import { useAddToPlaylistFlow } from '@/components/playlists';
import { getDatabase, getTracksByAlbum, toggleTrackFavorite, tracks, type TrackRow as TrackEntity } from '@/db';
import { getPlaybackController } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatTrackCount } from '@/utils/format';

export default function AlbumDetailScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const albumName = typeof name === 'string' ? name : 'Unknown Album';
  const router = useRouter();
  const db = getDatabase();
  const currentTrackId = usePlayerStore((state) => state.currentTrack?.id ?? null);
  const { openForTrack: openPlaylistSheet, modals: playlistModals } = useAddToPlaylistFlow();

  const { data: liveRows } = useLiveQuery(
    db.select({ id: tracks.id }).from(tracks).where(eq(tracks.album, albumName))
  );

  const albumTracks = useMemo(
    () => getTracksByAlbum(db, albumName),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, albumName, liveRows]
  );

  const primaryArtist = albumTracks[0]?.albumArtist || albumTracks[0]?.artist || 'Unknown Artist';
  const artworkUri = albumTracks.find((t) => t.artworkUri)?.artworkUri ?? null;

  const handleTrackPress = (track: TrackEntity) => {
    const startIndex = albumTracks.findIndex((t) => t.id === track.id);
    void getPlaybackController().playQueue(albumTracks, Math.max(0, startIndex));
  };

  const handleTrackMore = (track: TrackEntity) => {
    const controller = getPlaybackController();
    Alert.alert(track.title, `${track.artist} · ${track.album}`, [
      { text: 'Play Next', onPress: () => void controller.playNext(track) },
      { text: 'Add to Queue', onPress: () => void controller.addToQueue(track) },
      { text: 'Add to Playlist', onPress: () => openPlaylistSheet(track) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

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

      <FlatList
        data={albumTracks}
        keyExtractor={(item) => String(item.id)}
        contentContainerClassName="pb-32"
        ListHeaderComponent={
          <View className="items-center px-6 pt-2 pb-6">
            <ArtworkTile
              uri={artworkUri}
              seed={`${albumName}:${primaryArtist}`}
              size={168}
              rounded="lg"
              monogram={albumName}
            />
            <Text className="text-sonora-text text-xl font-bold mt-4 text-center">
              {albumName}
            </Text>
            <Text className="text-sonora-muted text-sm mt-1">
              {primaryArtist} · {formatTrackCount(albumTracks.length)}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TrackRow
            track={item}
            isActive={currentTrackId === item.id}
            onPress={handleTrackPress}
            onToggleFavorite={(t) => {
              const nextFav = toggleTrackFavorite(db, t.id);
              getPlaybackController().syncFavoriteState(t.id, nextFav);
            }}
            onMorePress={handleTrackMore}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="disc-outline"
            title="Album is empty"
            description="No tracks remain in this album."
          />
        }
      />

      {playlistModals}
    </SafeAreaView>
  );
}
