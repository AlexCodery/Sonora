import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { ArtworkTile } from '@/components/ArtworkTile';
import type { TrackRow } from '@/db';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { MINI_PLAYER_HEIGHT } from '@/theme/layout';
import { SONORA_COLORS } from '@/theme/tokens';
import { PlayPauseButton } from './PlayerControls';
import { progressRatio } from './seekMath';

interface MiniPlayerProps {
  track: TrackRow;
  isPlaying: boolean;
  isBuffering: boolean;
  positionMs?: number;
  durationMs: number;
  hasNext: boolean;
  onOpenPlayer: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
}

function MiniPlayerProgressBar({
  positionMs,
  durationMs,
}: {
  positionMs?: number;
  durationMs: number;
}) {
  const storePositionMs = usePlayerStore((state) => state.positionMs);
  const effectivePositionMs = positionMs ?? storePositionMs;
  const ratio = progressRatio(effectivePositionMs, durationMs);

  return (
    <View className="h-[2px] w-full bg-sonora-border">
      <View
        className="h-full bg-sonora-accent"
        style={{ width: `${ratio * 100}%` }}
      />
    </View>
  );
}

export function MiniPlayer({
  track,
  isPlaying,
  isBuffering,
  positionMs,
  durationMs,
  hasNext,
  onOpenPlayer,
  onTogglePlayPause,
  onNext,
}: MiniPlayerProps) {
  return (
    <View
      testID="mini-player"
      className="mx-2.5 rounded-2xl bg-sonora-elevated border border-sonora-border overflow-hidden"
      style={{
        height: MINI_PLAYER_HEIGHT,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.35,
        shadowRadius: 8,
      }}
    >
      <View className="flex-1 flex-row items-center pl-2.5 pr-2">
        <Pressable
          onPress={onOpenPlayer}
          accessibilityRole="button"
          accessibilityLabel={`Open Now Playing for ${track.title}`}
          className="flex-1 flex-row items-center pr-2 py-1 active:opacity-80"
        >
          <ArtworkTile
            uri={track.artworkUri}
            seed={`${track.album}:${track.artist}`}
            size={42}
            rounded="sm"
          />
          <View className="ml-3 flex-1">
            <Text className="text-sonora-text text-sm font-semibold" numberOfLines={1}>
              {track.title}
            </Text>
            <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
              {track.artist}
            </Text>
          </View>
        </Pressable>

        <PlayPauseButton
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          onPress={onTogglePlayPause}
          size={40}
          variant="ghost"
          testID="mini-player-play-pause"
        />

        <Pressable
          onPress={onNext}
          disabled={!hasNext}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Next track"
          testID="mini-player-next"
          className="w-9 h-9 items-center justify-center active:opacity-60"
          style={{ opacity: hasNext ? 1 : 0.35 }}
        >
          <Ionicons name="play-skip-forward" size={20} color={SONORA_COLORS.text} />
        </Pressable>
      </View>

      {/* Isolated progress subscriber avoids re-rendering MiniPlayer on every tick */}
      <MiniPlayerProgressBar positionMs={positionMs} durationMs={durationMs} />
    </View>
  );
}
