import { Pressable, Text } from 'react-native';

import { ArtworkTile } from '@/components/ArtworkTile';
import type { TrackRow } from '@/db';

interface TrackCardProps {
  track: TrackRow;
  isActive?: boolean;
  onPress: (track: TrackRow) => void;
}

export function TrackCard({ track, isActive = false, onPress }: TrackCardProps) {
  return (
    <Pressable
      onPress={() => onPress(track)}
      accessibilityRole="button"
      accessibilityLabel={`Play ${track.title} by ${track.artist}`}
      className="active:opacity-80"
      style={{ width: 132 }}
    >
      <ArtworkTile
        uri={track.artworkUri}
        seed={`${track.album}:${track.artist}`}
        size={132}
        rounded="md"
        monogram={track.album || track.title}
      />
      <Text
        className={`text-sm font-semibold mt-2 ${
          isActive ? 'text-sonora-accent' : 'text-sonora-text'
        }`}
        numberOfLines={1}
      >
        {track.title}
      </Text>
      <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
        {track.artist}
      </Text>
    </Pressable>
  );
}
