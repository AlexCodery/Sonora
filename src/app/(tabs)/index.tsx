import { Ionicons } from '@expo/vector-icons';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TrackRow } from '@/components/TrackRow';
import {
  PlaylistCard,
  QuickAccessCard,
  SectionHeader,
  TrackCard,
} from '@/components/home';
import { formatSleepTimerLabel, SleepTimerSheet } from '@/components/player';
import { useAddToPlaylistFlow } from '@/components/playlists';
import {
  getAllPlaylistsWithCounts,
  getDatabase,
  getFavoriteTracks,
  getRecentlyAddedTracks,
  getRecentlyPlayedTracks,
  playHistory,
  playlists,
  playlistTracks,
  toggleTrackFavorite,
  tracks,
  type TrackRow as TrackEntity,
} from '@/db';
import { getPlaybackController } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatTrackCount, getGreeting } from '@/utils/format';

export default function HomeScreen() {
  const router = useRouter();
  const db = getDatabase();
  const [sleepSheetVisible, setSleepSheetVisible] = useState(false);

  const { openForTrack: openPlaylistSheet, modals: playlistModals } = useAddToPlaylistFlow();

  const { currentTrackId, sleepTimerRemainingMs, sleepTimerEndOfTrack } = usePlayerStore(
    useShallow((state) => ({
      currentTrackId: state.currentTrack?.id ?? null,
      sleepTimerRemainingMs: state.sleepTimerRemainingMs,
      sleepTimerEndOfTrack: state.sleepTimerEndOfTrack,
    }))
  );

  // Reactive triggers across library, history, and playlists tables
  const { data: liveTracks } = useLiveQuery(
    db
      .select({ id: tracks.id, isFavorite: tracks.isFavorite, addedAt: tracks.addedAt })
      .from(tracks)
  );
  const { data: liveHistory } = useLiveQuery(
    db.select({ id: playHistory.id, playedAt: playHistory.playedAt }).from(playHistory)
  );
  const { data: livePlaylists } = useLiveQuery(
    db.select({ id: playlists.id, updatedAt: playlists.updatedAt }).from(playlists)
  );
  const { data: liveLinks } = useLiveQuery(
    db.select({ id: playlistTracks.id }).from(playlistTracks)
  );

  const recentlyAdded = useMemo(
    () => getRecentlyAddedTracks(db, 12),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, liveTracks]
  );

  const favorites = useMemo(
    () => getFavoriteTracks(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, liveTracks]
  );

  const recentlyPlayed = useMemo(
    () => getRecentlyPlayedTracks(db, 12),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, liveHistory, liveTracks]
  );

  const userPlaylists = useMemo(
    () => getAllPlaylistsWithCounts(db),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, livePlaylists, liveLinks, liveTracks]
  );

  const hasMusic = (liveTracks?.length ?? 0) > 0;
  const controller = getPlaybackController();
  const sleepLabel = formatSleepTimerLabel(sleepTimerRemainingMs, sleepTimerEndOfTrack);
  const quickPlaylists = userPlaylists.slice(0, 2);
  const topFavorites = favorites.slice(0, 5);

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
      <ScrollView className="flex-1" contentContainerClassName="pb-32">
        <ScreenHeader
          title={getGreeting()}
          subtitle="SONORA · Offline personal music"
          rightSlot={
            <Pressable
              onPress={() => setSleepSheetVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Sleep timer"
              className={`flex-row items-center px-3 py-2 rounded-full border active:opacity-80 ${
                sleepLabel
                  ? 'bg-sonora-accentSoft border-sonora-accent'
                  : 'bg-sonora-surface border-sonora-border'
              }`}
            >
              <Ionicons
                name={sleepLabel ? 'moon' : 'moon-outline'}
                size={15}
                color={sleepLabel ? SONORA_COLORS.accent : SONORA_COLORS.muted}
              />
              {sleepLabel ? (
                <Text className="text-sonora-accent text-xs font-semibold ml-1.5">
                  {sleepLabel}
                </Text>
              ) : null}
            </Pressable>
          }
        />

        {!hasMusic ? (
          <EmptyState
            icon="headset-outline"
            title="Your personal library is empty"
            description="Import local audio files from your Android device in the Library tab to start listening offline."
            actionLabel="Go to Library"
            onAction={() => router.push('/(tabs)/library')}
          />
        ) : (
          <View className="pt-1">
            {/* Quick Access 2-Column Grid */}
            <View className="px-5 gap-2.5 mb-6">
              <View className="flex-row gap-2.5">
                <QuickAccessCard
                  title="Favorites"
                  subtitle={formatTrackCount(favorites.length)}
                  icon="heart"
                  accentTile
                  onPress={() => router.push('/favorites')}
                />
                <QuickAccessCard
                  title="Recently Played"
                  subtitle={formatTrackCount(recentlyPlayed.length)}
                  icon="time-outline"
                  onPress={() => router.push('/history')}
                />
              </View>

              {quickPlaylists.length > 0 ? (
                <View className="flex-row gap-2.5">
                  {quickPlaylists.map((playlist) => (
                    <QuickAccessCard
                      key={playlist.id}
                      title={playlist.name}
                      subtitle={formatTrackCount(playlist.trackCount)}
                      artworkUri={playlist.previewArtUri}
                      seed={playlist.name}
                      onPress={() =>
                        router.push({
                          pathname: '/playlist/[id]',
                          params: { id: String(playlist.id) },
                        })
                      }
                    />
                  ))}
                  {quickPlaylists.length === 1 ? <View className="flex-1" /> : null}
                </View>
              ) : null}
            </View>

            {/* Recently Played Shelf */}
            {recentlyPlayed.length > 0 ? (
              <View className="mb-6">
                <SectionHeader
                  title="Recently Played"
                  actionLabel="See all"
                  onAction={() => router.push('/history')}
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="px-5 gap-3.5"
                >
                  {recentlyPlayed.map((item, idx) => (
                    <TrackCard
                      key={item.id}
                      track={item}
                      isActive={currentTrackId === item.id}
                      onPress={() => void controller.playQueue(recentlyPlayed, idx)}
                    />
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {/* Favorite Songs Section */}
            {topFavorites.length > 0 ? (
              <View className="mb-6">
                <SectionHeader
                  title="Favorite Songs"
                  actionLabel="See all"
                  onAction={() => router.push('/favorites')}
                />
                {topFavorites.map((item, idx) => (
                  <TrackRow
                    key={item.id}
                    track={item}
                    isActive={currentTrackId === item.id}
                    onPress={() => void controller.playQueue(favorites, idx)}
                    onToggleFavorite={(t) => {
                      const nextFav = toggleTrackFavorite(db, t.id);
                      controller.syncFavoriteState(t.id, nextFav);
                    }}
                    onMorePress={handleTrackMore}
                  />
                ))}
              </View>
            ) : null}

            {/* Your Playlists Shelf */}
            <View className="mb-6">
              <SectionHeader
                title="Your Playlists"
                actionLabel={userPlaylists.length > 0 ? 'See all' : 'Create'}
                onAction={() => router.push('/(tabs)/playlists')}
              />
              {userPlaylists.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="px-5 gap-3.5"
                >
                  {userPlaylists.map((playlist) => (
                    <PlaylistCard
                      key={playlist.id}
                      playlist={playlist}
                      onPress={(pl) =>
                        router.push({
                          pathname: '/playlist/[id]',
                          params: { id: String(pl.id) },
                        })
                      }
                    />
                  ))}
                </ScrollView>
              ) : (
                <Pressable
                  onPress={() => router.push('/(tabs)/playlists')}
                  className="mx-5 p-4 rounded-2xl bg-sonora-surface border border-sonora-border flex-row items-center active:opacity-80"
                >
                  <View className="w-11 h-11 rounded-xl bg-sonora-accentSoft items-center justify-center">
                    <Ionicons name="add" size={22} color={SONORA_COLORS.accent} />
                  </View>
                  <View className="ml-3.5 flex-1">
                    <Text className="text-sonora-text text-sm font-semibold">
                      Create your first playlist
                    </Text>
                    <Text className="text-sonora-muted text-xs mt-0.5">
                      Group favorite local tracks for offline listening
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={SONORA_COLORS.subtle} />
                </Pressable>
              )}
            </View>

            {/* Recently Added Shelf */}
            {recentlyAdded.length > 0 ? (
              <View className="mb-2">
                <SectionHeader
                  title="Recently Added"
                  actionLabel="Library"
                  onAction={() => router.push('/(tabs)/library')}
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="px-5 gap-3.5"
                >
                  {recentlyAdded.map((item, idx) => (
                    <TrackCard
                      key={item.id}
                      track={item}
                      isActive={currentTrackId === item.id}
                      onPress={() => void controller.playQueue(recentlyAdded, idx)}
                    />
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      <SleepTimerSheet
        visible={sleepSheetVisible}
        remainingMs={sleepTimerRemainingMs}
        endOfTrack={sleepTimerEndOfTrack}
        onSelectMinutes={(minutes) => controller.setSleepTimerMinutes(minutes)}
        onSelectEndOfTrack={() => controller.setSleepTimerEndOfTrack()}
        onCancelTimer={() => controller.cancelSleepTimer()}
        onClose={() => setSleepSheetVisible(false)}
      />

      {playlistModals}
    </SafeAreaView>
  );
}
