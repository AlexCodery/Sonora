import { Pressable, Text, View } from 'react-native';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function SectionHeader({ title, actionLabel, onAction }: SectionHeaderProps) {
  return (
    <View className="flex-row items-center justify-between px-5 mb-3">
      <Text className="text-sonora-text text-base font-bold tracking-tight flex-1 pr-3">
        {title}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          className="py-1 px-2 active:opacity-70"
        >
          <Text className="text-sonora-accent text-xs font-semibold">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
