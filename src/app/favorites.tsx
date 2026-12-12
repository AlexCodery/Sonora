import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/EmptyState';
import { TrackRow } from '@/components/TrackRow';
import { useAddToPlaylistFlow } from '@/components/playlists';
import {
  getDatabase,
  getFavoriteTracks,
  toggleTrackFavorite,
  tracks,
  type TrackRow as TrackEntity,
} from '@/db';
import { getPlaybackController } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatTrackCount } from '@/utils/format';

export default function FavoritesScreen() {
  const router = useRouter();
  const db = getDatabase();
  const currentTrackId = usePlayerStore((state) => state.currentTrack?.id ?? null);
  const { openForTrack: openPlaylistSheet, modals: playlistModals } = useAddToPlaylistFlow();

  const { data: liveTracks } = useLiveQuery(
    db.select({ id: tracks.id, isFavorite: tracks.isFavorite }).from(tracks)
  );

  const favoriteTracks = useMemo(
    () => getFavoriteTracks(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, liveTracks]
  );

  const controller = getPlaybackController();

  const handlePlayAll = (shuffle: boolean) => {
    if (favoriteTracks.length === 0) return;
    void controller.playQueue(favoriteTracks, 0, { forceShuffle: shuffle });
  };

  const handleTrackPress = (track: TrackEntity) => {
    const startIndex = favoriteTracks.findIndex((t) => t.id === track.id);
    void controller.playQueue(favoriteTracks, Math.max(0, startIndex));
  };

  const handleTrackMore = (track: TrackEntity) => {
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
          accessibilityRole="button"
          accessibilityLabel="Back"
          className="w-9 h-9 rounded-full bg-sonora-surface border border-sonora-border items-center justify-center active:opacity-80"
        >
          <Ionicons name="chevron-back" size={20} color={SONORA_COLORS.text} />
        </Pressable>
      </View>

      <FlatList
        data={favoriteTracks}
        keyExtractor={(item) => String(item.id)}
        contentContainerClassName="pb-32"
        ListHeaderComponent={
          <View className="items-center px-6 pt-2 pb-6">
            <View className="w-32 h-32 rounded-3xl bg-sonora-accentSoft border border-sonora-accent/50 items-center justify-center">
              <Ionicons name="heart" size={54} color={SONORA_COLORS.accent} />
            </View>
            <Text className="text-sonora-text text-xl font-bold mt-4">
              Favorite Songs
            </Text>
            <Text className="text-sonora-muted text-sm mt-1">
              {formatTrackCount(favoriteTracks.length)}
            </Text>

            <View className="flex-row items-center gap-3 mt-4">
              <Pressable
                onPress={() => handlePlayAll(false)}
                disabled={favoriteTracks.length === 0}
                className="flex-row items-center px-6 py-2.5 rounded-full bg-sonora-accent active:opacity-80"
                style={{ opacity: favoriteTracks.length === 0 ? 0.4 : 1 }}
              >
                <Ionicons name="play" size={16} color={SONORA_COLORS.bg} />
                <Text className="text-sonora-bg text-xs font-semibold ml-1.5">Play</Text>
              </Pressable>

              <Pressable
                onPress={() => handlePlayAll(true)}
                disabled={favoriteTracks.length === 0}
                className="flex-row items-center px-5 py-2.5 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
                style={{ opacity: favoriteTracks.length === 0 ? 0.4 : 1 }}
              >
                <Ionicons name="shuffle" size={16} color={SONORA_COLORS.text} />
                <Text className="text-sonora-text text-xs font-semibold ml-1.5">Shuffle</Text>
              </Pressable>
            </View>
          </View>
        }
        renderItem={({ item }) => (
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
        )}
        ListEmptyComponent={
          <EmptyState
            icon="heart-outline"
            title="No favorite songs yet"
            description="Tap the heart icon on any track or in Now Playing to save it here."
            actionLabel="Browse Library"
            onAction={() => router.replace('/(tabs)/library')}
          />
        }
      />

      {playlistModals}
    </SafeAreaView>
  );
}
