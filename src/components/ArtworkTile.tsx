import { Ionicons } from '@expo/vector-icons';
import { Image, Text, View } from 'react-native';

import { getFallbackArtTint } from '@/theme/tokens';

interface ArtworkTileProps {
  uri?: string | null;
  seed?: string;
  size?: number;
  rounded?: 'sm' | 'md' | 'lg' | 'full';
  monogram?: string | null;
}

const RADIUS_CLASS = {
  sm: 'rounded-md',
  md: 'rounded-xl',
  lg: 'rounded-2xl',
  full: 'rounded-full',
} as const;

export function ArtworkTile({
  uri,
  seed = 'sonora',
  size = 52,
  rounded = 'md',
  monogram,
}: ArtworkTileProps) {
  const radiusClass = RADIUS_CLASS[rounded];

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size }}
        className={`${radiusClass} bg-sonora-elevated`}
        resizeMode="cover"
      />
    );
  }

  const tint = getFallbackArtTint(seed);
  const iconSize = Math.max(16, Math.round(size * 0.42));
  const cleanMonogram = monogram?.trim().slice(0, 2).toUpperCase();

  return (
    <View
      style={{ width: size, height: size, backgroundColor: tint.bg }}
      className={`${radiusClass} border border-sonora-border items-center justify-center overflow-hidden`}
    >
      {cleanMonogram && size >= 96 ? (
        <Text
          style={{ color: tint.icon, fontSize: Math.round(size * 0.24) }}
          className="font-semibold tracking-wider"
        >
          {cleanMonogram}
        </Text>
      ) : (
        <Ionicons name="musical-notes" size={iconSize} color={tint.icon} />
      )}
    </View>
  );
}
