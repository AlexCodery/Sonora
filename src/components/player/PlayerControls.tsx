import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { SONORA_COLORS } from '@/theme/tokens';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface IconButtonProps {
  icon: IconName;
  onPress: () => void;
  label: string;
  size?: number;
  color?: string;
  disabled?: boolean;
  /** Small accent dot under the icon, used for active shuffle/repeat states. */
  showActiveDot?: boolean;
  badge?: string;
  testID?: string;
}

export function IconButton({
  icon,
  onPress,
  label,
  size = 24,
  color = SONORA_COLORS.text,
  disabled = false,
  showActiveDot = false,
  badge,
  testID,
}: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: showActiveDot }}
      testID={testID}
      className="items-center justify-center p-2 active:opacity-60"
      style={{ opacity: disabled ? 0.35 : 1 }}
    >
      <View>
        <Ionicons name={icon} size={size} color={color} />
        {badge ? (
          <View
            className="absolute -top-1 -right-2 rounded-full items-center justify-center px-1"
            style={{ backgroundColor: SONORA_COLORS.accent, minWidth: 14, height: 14 }}
          >
            <Text className="text-sonora-bg text-[9px] font-bold leading-3">{badge}</Text>
          </View>
        ) : null}
      </View>
      {showActiveDot ? (
        <View
          className="mt-1 rounded-full"
          style={{ width: 4, height: 4, backgroundColor: SONORA_COLORS.accent }}
        />
      ) : (
        <View className="mt-1" style={{ width: 4, height: 4 }} />
      )}
    </Pressable>
  );
}

interface PlayPauseButtonProps {
  isPlaying: boolean;
  isBuffering?: boolean;
  onPress: () => void;
  size?: number;
  variant?: 'solid' | 'ghost';
  testID?: string;
}

export function PlayPauseButton({
  isPlaying,
  isBuffering = false,
  onPress,
  size = 64,
  variant = 'solid',
  testID,
}: PlayPauseButtonProps) {
  const solid = variant === 'solid';
  const iconSize = Math.round(size * (solid ? 0.44 : 0.62));
  const iconColor = solid ? SONORA_COLORS.bg : SONORA_COLORS.text;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
      testID={testID}
      className="items-center justify-center active:opacity-75"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: solid ? SONORA_COLORS.text : 'transparent',
      }}
    >
      {isBuffering && isPlaying ? (
        <ActivityIndicator size="small" color={iconColor} />
      ) : (
        <Ionicons
          name={isPlaying ? 'pause' : 'play'}
          size={iconSize}
          color={iconColor}
          // The play glyph is optically left-heavy; nudge it to look centered.
          style={{ marginLeft: isPlaying ? 0 : Math.round(size * 0.05) }}
        />
      )}
    </Pressable>
  );
}
