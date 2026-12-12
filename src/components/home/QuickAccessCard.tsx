import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ArtworkTile } from '@/components/ArtworkTile';
import { SONORA_COLORS } from '@/theme/tokens';

interface QuickAccessCardProps {
  title: string;
  subtitle: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  artworkUri?: string | null;
  seed?: string;
  accentTile?: boolean;
  onPress: () => void;
  testID?: string;
}

export function QuickAccessCard({
  title,
  subtitle,
  icon,
  artworkUri,
  seed,
  accentTile = false,
  onPress,
  testID,
}: QuickAccessCardProps) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      className="flex-1 bg-sonora-surface border border-sonora-border/80 rounded-xl overflow-hidden flex-row items-center active:opacity-80"
    >
      {icon ? (
        <View
          style={{
            width: 48,
            height: 48,
            backgroundColor: accentTile ? SONORA_COLORS.accentSoft : SONORA_COLORS.elevated,
          }}
          className="items-center justify-center"
        >
          <Ionicons
            name={icon}
            size={20}
            color={accentTile ? SONORA_COLORS.accent : SONORA_COLORS.text}
          />
        </View>
      ) : (
        <ArtworkTile
          uri={artworkUri}
          seed={seed ?? title}
          size={48}
          rounded="sm"
          monogram={title}
        />
      )}

      <View className="flex-1 px-3 py-2">
        <Text className="text-sonora-text text-xs font-semibold" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-sonora-muted text-[11px] mt-0.5" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}
