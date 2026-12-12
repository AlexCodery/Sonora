import { Pressable, Text } from 'react-native';

import { ArtworkTile } from '@/components/ArtworkTile';
import type { PlaylistWithSummary } from '@/db';
import { formatTrackCount } from '@/utils/format';

interface PlaylistCardProps {
  playlist: PlaylistWithSummary;
  onPress: (playlist: PlaylistWithSummary) => void;
}

export function PlaylistCard({ playlist, onPress }: PlaylistCardProps) {
  return (
    <Pressable
      onPress={() => onPress(playlist)}
      accessibilityRole="button"
      accessibilityLabel={`Open playlist ${playlist.name}`}
      className="active:opacity-80"
      style={{ width: 132 }}
    >
      <ArtworkTile
        uri={playlist.previewArtUri}
        seed={playlist.name}
        size={132}
        rounded="md"
        monogram={playlist.name}
      />
      <Text className="text-sonora-text text-sm font-semibold mt-2" numberOfLines={1}>
        {playlist.name}
      </Text>
      <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
        {formatTrackCount(playlist.trackCount)}
      </Text>
    </Pressable>
  );
}
