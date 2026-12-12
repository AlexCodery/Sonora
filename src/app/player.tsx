import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { ArtworkTile } from '@/components/ArtworkTile';
import { EmptyState } from '@/components/EmptyState';
import { useAddToPlaylistFlow } from '@/components/playlists';
import {
  formatSleepTimerLabel,
  IconButton,
  PlayPauseButton,
  SeekBar,
  SleepTimerSheet,
} from '@/components/player';
import { getDatabase, toggleTrackFavorite } from '@/db';
import { getPlaybackController } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { getFallbackArtTint, SONORA_COLORS } from '@/theme/tokens';

export default function NowPlayingScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [sleepSheetVisible, setSleepSheetVisible] = useState(false);
  const { openForTrack: openPlaylistSheet, modals: playlistModals } = useAddToPlaylistFlow();

  const {
    currentTrack,
    queue,
    currentIndex,
    isPlaying,
    isBuffering,
    positionMs,
    durationMs,
    shuffleEnabled,
    repeatMode,
    sleepTimerRemainingMs,
    sleepTimerEndOfTrack,
    error,
  } = usePlayerStore(
    useShallow((state) => ({
      currentTrack: state.currentTrack,
      queue: state.queue,
      currentIndex: state.currentIndex,
      isPlaying: state.isPlaying,
      isBuffering: state.isBuffering,
      positionMs: state.positionMs,
      durationMs: state.durationMs,
      shuffleEnabled: state.shuffleEnabled,
      repeatMode: state.repeatMode,
      sleepTimerRemainingMs: state.sleepTimerRemainingMs,
      sleepTimerEndOfTrack: state.sleepTimerEndOfTrack,
      error: state.error,
    }))
  );

  const controller = getPlaybackController();

  if (!currentTrack) {
    return (
      <SafeAreaView className="flex-1 bg-sonora-bg" edges={['top', 'bottom']}>
        <View className="flex-row items-center justify-between px-5 pt-2 pb-1">
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close Now Playing"
            className="w-9 h-9 rounded-full bg-sonora-surface border border-sonora-border items-center justify-center"
          >
            <Ionicons name="chevron-down" size={20} color={SONORA_COLORS.text} />
          </Pressable>
          <Text className="text-sonora-muted text-xs font-semibold uppercase tracking-widest">
            Now Playing
          </Text>
          <View className="w-9" />
        </View>
        <View className="flex-1 justify-center">
          <EmptyState
            icon="musical-notes-outline"
            title="Nothing playing right now"
            description="Choose a song from your personal library to start playback."
            actionLabel="Go to Library"
            onAction={() => router.replace('/(tabs)/library')}
          />
        </View>
      </SafeAreaView>
    );
  }

  const artSeed = `${currentTrack.album}:${currentTrack.artist}`;
  const gradientTop = getFallbackArtTint(artSeed).bg;
  const artworkSize = Math.min(width - 64, 320);
  const hasNext = currentIndex < queue.length - 1 || repeatMode === 'all';
  const sleepLabel = formatSleepTimerLabel(sleepTimerRemainingMs, sleepTimerEndOfTrack);

  const handleToggleFavorite = () => {
    const nextFav = toggleTrackFavorite(getDatabase(), currentTrack.id);
    controller.syncFavoriteState(currentTrack.id, nextFav);
  };

  return (
    <LinearGradient
      colors={[gradientTop, SONORA_COLORS.bg, SONORA_COLORS.bg]}
      locations={[0, 0.48, 1]}
      style={{ flex: 1 }}
    >
      <SafeAreaView className="flex-1 px-6" edges={['top', 'bottom']}>
        {/* Top Bar */}
        <View className="flex-row items-center justify-between pt-2 pb-3">
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Collapse Now Playing"
            className="w-9 h-9 rounded-full bg-sonora-surface/70 border border-sonora-border items-center justify-center active:opacity-75"
          >
            <Ionicons name="chevron-down" size={20} color={SONORA_COLORS.text} />
          </Pressable>

          <View className="flex-1 items-center px-3">
            <Text className="text-sonora-muted text-[11px] font-semibold uppercase tracking-widest">
              Now Playing
            </Text>
            <Text className="text-sonora-text text-xs font-medium mt-0.5" numberOfLines={1}>
              {currentTrack.album}
            </Text>
          </View>

          <Pressable
            onPress={() => router.push('/queue')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Open Playback Queue"
            className="w-9 h-9 rounded-full bg-sonora-surface/70 border border-sonora-border items-center justify-center active:opacity-75"
          >
            <Ionicons name="list" size={18} color={SONORA_COLORS.text} />
          </Pressable>
        </View>

        {/* Centered Large Artwork */}
        <View className="flex-1 items-center justify-center py-4">
          <View
            style={{
              elevation: 16,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.45,
              shadowRadius: 18,
            }}
          >
            <ArtworkTile
              uri={currentTrack.artworkUri}
              seed={artSeed}
              size={artworkSize}
              rounded="lg"
              monogram={currentTrack.album || currentTrack.title}
            />
          </View>
        </View>

        {/* Track Title + Favorite Toggle */}
        <View className="flex-row items-center justify-between mb-4">
          <View className="flex-1 pr-3">
            <Text className="text-sonora-text text-xl font-bold" numberOfLines={1}>
              {currentTrack.title}
            </Text>
            <Text className="text-sonora-muted text-sm mt-1" numberOfLines={1}>
              {currentTrack.artist} · {currentTrack.album}
            </Text>
          </View>
          <Pressable
            onPress={handleToggleFavorite}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={
              currentTrack.isFavorite ? 'Remove from favorites' : 'Add to favorites'
            }
            className="p-2 active:opacity-70"
          >
            <Ionicons
              name={currentTrack.isFavorite ? 'heart' : 'heart-outline'}
              size={25}
              color={currentTrack.isFavorite ? SONORA_COLORS.accent : SONORA_COLORS.muted}
            />
          </Pressable>
        </View>

        {/* Error Banner */}
        {error ? (
          <View className="mb-3 px-3.5 py-2.5 rounded-xl bg-sonora-surface border border-sonora-danger/60">
            <Text className="text-sonora-danger text-xs" numberOfLines={2}>
              {error}
            </Text>
          </View>
        ) : null}

        {/* Seek Bar */}
        <View className="mb-4">
          <SeekBar
            positionMs={positionMs}
            durationMs={durationMs}
            onSeek={(ms) => void controller.seekTo(ms)}
          />
        </View>

        {/* Main Transport Controls */}
        <View className="flex-row items-center justify-between mb-6">
          <IconButton
            icon="shuffle"
            label={shuffleEnabled ? 'Disable shuffle' : 'Enable shuffle'}
            size={22}
            color={shuffleEnabled ? SONORA_COLORS.accent : SONORA_COLORS.muted}
            showActiveDot={shuffleEnabled}
            onPress={() => void controller.toggleShuffle()}
          />

          <IconButton
            icon="play-skip-back"
            label="Previous track"
            size={28}
            color={SONORA_COLORS.text}
            onPress={() => void controller.previous()}
          />

          <PlayPauseButton
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            size={68}
            variant="solid"
            onPress={() => controller.togglePlayPause()}
          />

          <IconButton
            icon="play-skip-forward"
            label="Next track"
            size={28}
            color={SONORA_COLORS.text}
            disabled={!hasNext}
            onPress={() => controller.next()}
          />

          <IconButton
            icon="repeat"
            label={`Repeat mode ${repeatMode}`}
            size={22}
            color={repeatMode !== 'off' ? SONORA_COLORS.accent : SONORA_COLORS.muted}
            showActiveDot={repeatMode !== 'off'}
            badge={repeatMode === 'one' ? '1' : undefined}
            onPress={() => {
              controller.cycleRepeatMode();
            }}
          />
        </View>

        {/* Bottom Utility Bar */}
        <View className="flex-row items-center justify-between pb-3">
          <Pressable
            onPress={() => setSleepSheetVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Sleep timer"
            className={`flex-row items-center px-3.5 py-2 rounded-full border active:opacity-80 ${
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
            <Text
              className={`text-xs font-medium ml-2 ${
                sleepLabel ? 'text-sonora-accent' : 'text-sonora-muted'
              }`}
            >
              {sleepLabel ?? 'Sleep timer'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => openPlaylistSheet(currentTrack)}
            accessibilityRole="button"
            accessibilityLabel="Add to playlist"
            className="flex-row items-center px-3.5 py-2 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
          >
            <Ionicons name="add-circle-outline" size={15} color={SONORA_COLORS.muted} />
            <Text className="text-sonora-muted text-xs font-medium ml-1.5">Playlist</Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/queue')}
            accessibilityRole="button"
            accessibilityLabel="Open queue"
            className="flex-row items-center px-3.5 py-2 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
          >
            <Ionicons name="list-outline" size={15} color={SONORA_COLORS.muted} />
            <Text className="text-sonora-muted text-xs font-medium ml-2">
              Queue ({queue.length})
            </Text>
          </Pressable>
        </View>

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
    </LinearGradient>
  );
}
