import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SONORA_COLORS } from '@/theme/tokens';

interface EmptyStateProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View className="items-center justify-center px-8 py-12">
      <View className="w-16 h-16 rounded-2xl bg-sonora-surface border border-sonora-border items-center justify-center mb-4">
        <Ionicons name={icon} size={28} color={SONORA_COLORS.accent} />
      </View>
      <Text className="text-sonora-text text-lg font-semibold text-center">
        {title}
      </Text>
      <Text className="text-sonora-muted text-sm text-center mt-2 leading-5">
        {description}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          className="mt-5 px-5 py-3 rounded-full bg-sonora-accent active:opacity-80"
        >
          <Text className="text-sonora-bg font-semibold text-sm">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
