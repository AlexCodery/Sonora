import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { TrackRow as TrackEntity } from '@/db';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatDuration } from '@/utils/format';
import { ArtworkTile } from './ArtworkTile';

export const TRACK_ROW_HEIGHT = 68;

interface TrackRowProps {
  track: TrackEntity;
  isActive?: boolean;
  onPress?: (track: TrackEntity) => void;
  onToggleFavorite?: (track: TrackEntity) => void;
  onMorePress?: (track: TrackEntity) => void;
}

export const TrackRow = memo(function TrackRow({
  track,
  isActive = false,
  onPress,
  onToggleFavorite,
  onMorePress,
}: TrackRowProps) {
  return (
    <Pressable
      onPress={() => onPress?.(track)}
      style={{ height: TRACK_ROW_HEIGHT }}
      className="flex-row items-center px-5 active:bg-sonora-surface/80"
    >
      <ArtworkTile
        uri={track.artworkUri}
        seed={`${track.album}:${track.artist}`}
        size={48}
        rounded="sm"
      />

      <View className="flex-1 ml-3 pr-2">
        <Text
          className={`text-sm font-medium ${isActive ? 'text-sonora-accent' : 'text-sonora-text'}`}
          numberOfLines={1}
        >
          {track.title}
        </Text>
        <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
          {track.artist} · {track.album}
        </Text>
      </View>

      <Text className="text-sonora-subtle text-xs mr-2">
        {formatDuration(track.durationMs)}
      </Text>

      {onToggleFavorite ? (
        <Pressable
          onPress={() => onToggleFavorite(track)}
          hitSlop={10}
          className="p-1.5"
          accessibilityLabel={track.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Ionicons
            name={track.isFavorite ? 'heart' : 'heart-outline'}
            size={18}
            color={track.isFavorite ? SONORA_COLORS.accent : SONORA_COLORS.subtle}
          />
        </Pressable>
      ) : null}

      {onMorePress ? (
        <Pressable
          onPress={() => onMorePress(track)}
          hitSlop={10}
          className="p-1.5 ml-0.5"
          accessibilityLabel="Track options"
        >
          <Ionicons name="ellipsis-vertical" size={16} color={SONORA_COLORS.subtle} />
        </Pressable>
      ) : null}
    </Pressable>
  );
});
