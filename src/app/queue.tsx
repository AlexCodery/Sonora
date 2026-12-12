import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { ArtworkTile } from '@/components/ArtworkTile';
import { EmptyState } from '@/components/EmptyState';
import { getPlaybackController } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatDuration, formatTrackCount } from '@/utils/format';

export default function QueueScreen() {
  const router = useRouter();
  const { queue, currentIndex } = usePlayerStore(
    useShallow((state) => ({
      queue: state.queue,
      currentIndex: state.currentIndex,
    }))
  );

  const controller = getPlaybackController();

  return (
    <SafeAreaView className="flex-1 bg-sonora-bg" edges={['top', 'bottom']}>
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pt-3 pb-3 border-b border-sonora-border/70">
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Close Playback Queue"
          className="w-9 h-9 rounded-full bg-sonora-surface border border-sonora-border items-center justify-center active:opacity-75"
        >
          <Ionicons name="chevron-down" size={20} color={SONORA_COLORS.text} />
        </Pressable>

        <View className="items-center">
          <Text className="text-sonora-text text-base font-bold">Playback Queue</Text>
          <Text className="text-sonora-muted text-xs mt-0.5">
            {formatTrackCount(queue.length)}
          </Text>
        </View>

        <View className="w-9" />
      </View>

      <FlatList
        data={queue}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        contentContainerClassName="pb-10 pt-2"
        renderItem={({ item, index }) => {
          const isCurrent = index === currentIndex;
          const isFirst = index === 0;
          const isLast = index === queue.length - 1;

          return (
            <View
              className={`mx-4 my-1 rounded-xl flex-row items-center px-3 py-2.5 ${
                isCurrent
                  ? 'bg-sonora-accentSoft/60 border border-sonora-accent/40'
                  : 'bg-sonora-surface/50 border border-transparent'
              }`}
            >
              <Pressable
                onPress={() => controller.skipToIndex(index)}
                className="flex-1 flex-row items-center pr-2 active:opacity-75"
                accessibilityRole="button"
                accessibilityLabel={`Play ${item.title} from queue`}
              >
                <ArtworkTile
                  uri={item.artworkUri}
                  seed={`${item.album}:${item.artist}`}
                  size={44}
                  rounded="sm"
                />
                <View className="ml-3 flex-1">
                  <View className="flex-row items-center gap-2">
                    <Text
                      className={`text-sm font-semibold flex-shrink ${
                        isCurrent ? 'text-sonora-accent' : 'text-sonora-text'
                      }`}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    {isCurrent ? (
                      <View className="px-2 py-0.5 rounded-full bg-sonora-accent/20 border border-sonora-accent/40">
                        <Text className="text-sonora-accent text-[10px] font-semibold">
                          Now Playing
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
                    {item.artist} · {formatDuration(item.durationMs)}
                  </Text>
                </View>
              </Pressable>

              <View className="flex-row items-center">
                <Pressable
                  onPress={() => void controller.reorderQueue(index, index - 1)}
                  disabled={isFirst}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} up`}
                  className="p-1.5"
                  style={{ opacity: isFirst ? 0.25 : 1 }}
                >
                  <Ionicons name="chevron-up" size={18} color={SONORA_COLORS.muted} />
                </Pressable>

                <Pressable
                  onPress={() => void controller.reorderQueue(index, index + 1)}
                  disabled={isLast}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} down`}
                  className="p-1.5"
                  style={{ opacity: isLast ? 0.25 : 1 }}
                >
                  <Ionicons name="chevron-down" size={18} color={SONORA_COLORS.muted} />
                </Pressable>

                <Pressable
                  onPress={() => void controller.removeFromQueueAt(index)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.title} from queue`}
                  className="p-1.5 ml-0.5"
                >
                  <Ionicons name="close" size={18} color={SONORA_COLORS.subtle} />
                </Pressable>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View className="mt-12">
            <EmptyState
              icon="list-outline"
              title="Queue is empty"
              description="Play a song or add tracks from your library to build a playback queue."
              actionLabel="Browse Library"
              onAction={() => router.replace('/(tabs)/library')}
            />
          </View>
        }
      />
    </SafeAreaView>
  );
}
