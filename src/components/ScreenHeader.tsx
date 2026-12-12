import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
}

export function ScreenHeader({ title, subtitle, rightSlot }: ScreenHeaderProps) {
  return (
    <View className="flex-row items-center justify-between px-5 pt-4 pb-3">
      <View className="flex-1 pr-3">
        <Text className="text-sonora-text text-2xl font-bold tracking-tight">
          {title}
        </Text>
        {subtitle ? (
          <Text className="text-sonora-muted text-xs mt-1" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightSlot}
    </View>
  );
}
