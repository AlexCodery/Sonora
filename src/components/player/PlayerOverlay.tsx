import { useRouter, useSegments } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { getPlaybackController } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { MINI_PLAYER_GAP, TAB_BAR_BASE_HEIGHT } from '@/theme/layout';
import { MiniPlayer } from './MiniPlayer';

/**
 * Renders the floating MiniPlayer above the tab bar or bottom safe area whenever
 * a track is loaded and the user is not already on the full-screen player or queue routes.
 */
export function PlayerOverlay() {
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();

  const { currentTrack, isPlaying, isBuffering, durationMs, queue, currentIndex, repeatMode } =
    usePlayerStore(
      useShallow((state) => ({
        currentTrack: state.currentTrack,
        isPlaying: state.isPlaying,
        isBuffering: state.isBuffering,
        durationMs: state.durationMs,
        queue: state.queue,
        currentIndex: state.currentIndex,
        repeatMode: state.repeatMode,
      }))
    );

  const topSegment = segments[0];
  const isHiddenRoute = topSegment === 'player' || topSegment === 'queue';

  if (!currentTrack || isHiddenRoute) {
    return null;
  }

  const isInTabs = topSegment === '(tabs)';
  const bottomOffset = isInTabs
    ? TAB_BAR_BASE_HEIGHT + insets.bottom + MINI_PLAYER_GAP
    : insets.bottom + MINI_PLAYER_GAP;

  const hasNext = currentIndex < queue.length - 1 || repeatMode === 'all';
  const controller = getPlaybackController();

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: bottomOffset,
      }}
    >
      <MiniPlayer
        track={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        durationMs={durationMs}
        hasNext={hasNext}
        onOpenPlayer={() => router.push('/player')}
        onTogglePlayPause={() => controller.togglePlayPause()}
        onNext={() => controller.next()}
      />
    </View>
  );
}
