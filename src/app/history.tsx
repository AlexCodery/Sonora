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
  clearPlayHistory,
  getDatabase,
  getRecentlyPlayedTracks,
  playHistory,
  toggleTrackFavorite,
  tracks,
  type TrackRow as TrackEntity,
} from '@/db';
import { getPlaybackController } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatTrackCount } from '@/utils/format';

export default function HistoryScreen() {
  const router = useRouter();
  const db = getDatabase();
  const currentTrackId = usePlayerStore((state) => state.currentTrack?.id ?? null);
  const { openForTrack: openPlaylistSheet, modals: playlistModals } = useAddToPlaylistFlow();

  const { data: liveHistory } = useLiveQuery(
    db.select({ id: playHistory.id, playedAt: playHistory.playedAt }).from(playHistory)
  );
  const { data: liveTracks } = useLiveQuery(
    db.select({ id: tracks.id, isFavorite: tracks.isFavorite }).from(tracks)
  );

  const recentTracks = useMemo(
    () => getRecentlyPlayedTracks(db, 50),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, liveHistory, liveTracks]
  );

  const controller = getPlaybackController();

  const handlePlayAll = (shuffle: boolean) => {
    if (recentTracks.length === 0) return;
    void controller.playQueue(recentTracks, 0, { forceShuffle: shuffle });
  };

  const handleTrackPress = (track: TrackEntity) => {
    const startIndex = recentTracks.findIndex((t) => t.id === track.id);
    void controller.playQueue(recentTracks, Math.max(0, startIndex));
  };

  const handleTrackMore = (track: TrackEntity) => {
    Alert.alert(track.title, `${track.artist} · ${track.album}`, [
      { text: 'Play Next', onPress: () => void controller.playNext(track) },
      { text: 'Add to Queue', onPress: () => void controller.addToQueue(track) },
      { text: 'Add to Playlist', onPress: () => openPlaylistSheet(track) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleClearHistory = () => {
    Alert.alert(
      'Clear Listening History',
      'Remove all recently played entries? Your songs and playlists will not be affected.',
      [
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => clearPlayHistory(db),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-sonora-bg" edges={['top']}>
      <View className="flex-row items-center justify-between px-5 pt-3 pb-2">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          className="w-9 h-9 rounded-full bg-sonora-surface border border-sonora-border items-center justify-center active:opacity-80"
        >
          <Ionicons name="chevron-back" size={20} color={SONORA_COLORS.text} />
        </Pressable>

        {recentTracks.length > 0 ? (
          <Pressable
            onPress={handleClearHistory}
            accessibilityRole="button"
            accessibilityLabel="Clear history"
            className="px-3.5 py-1.5 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
          >
            <Text className="text-sonora-danger text-xs font-semibold">Clear</Text>
          </Pressable>
        ) : (
          <View className="w-9" />
        )}
      </View>

      <FlatList
        data={recentTracks}
        keyExtractor={(item) => String(item.id)}
        contentContainerClassName="pb-32"
        ListHeaderComponent={
          <View className="px-5 pt-2 pb-5">
            <Text className="text-sonora-text text-2xl font-bold">Recently Played</Text>
            <Text className="text-sonora-muted text-sm mt-1">
              {formatTrackCount(recentTracks.length)}
            </Text>

            {recentTracks.length > 0 ? (
              <View className="flex-row items-center gap-3 mt-4">
                <Pressable
                  onPress={() => handlePlayAll(false)}
                  className="flex-row items-center px-5 py-2.5 rounded-full bg-sonora-accent active:opacity-80"
                >
                  <Ionicons name="play" size={16} color={SONORA_COLORS.bg} />
                  <Text className="text-sonora-bg text-xs font-semibold ml-1.5">Play</Text>
                </Pressable>

                <Pressable
                  onPress={() => handlePlayAll(true)}
                  className="flex-row items-center px-4 py-2.5 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
                >
                  <Ionicons name="shuffle" size={16} color={SONORA_COLORS.text} />
                  <Text className="text-sonora-text text-xs font-semibold ml-1.5">Shuffle</Text>
                </Pressable>
              </View>
            ) : null}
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
            icon="time-outline"
            title="No listening history yet"
            description="Songs you play will appear here so you can jump back into them anytime."
            actionLabel="Browse Library"
            onAction={() => router.replace('/(tabs)/library')}
          />
        }
      />

      {playlistModals}
    </SafeAreaView>
  );
}
