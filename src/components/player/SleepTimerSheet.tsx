import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, Text, View } from 'react-native';

import { SONORA_COLORS } from '@/theme/tokens';
import { formatSleepTimerLabel } from './seekMath';

interface SleepTimerSheetProps {
  visible: boolean;
  remainingMs: number | null;
  endOfTrack: boolean;
  onSelectMinutes: (minutes: number) => void;
  onSelectEndOfTrack: () => void;
  onCancelTimer: () => void;
  onClose: () => void;
}

const PRESET_MINUTES = [5, 10, 15, 30, 45, 60] as const;

export function SleepTimerSheet({
  visible,
  remainingMs,
  endOfTrack,
  onSelectMinutes,
  onSelectEndOfTrack,
  onCancelTimer,
  onClose,
}: SleepTimerSheetProps) {
  const activeLabel = formatSleepTimerLabel(remainingMs, endOfTrack);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        className="flex-1 bg-black/60 justify-end"
      >
        <Pressable
          onPress={(event) => event.stopPropagation()}
          className="bg-sonora-surface border-t border-sonora-border rounded-t-3xl px-5 pt-4 pb-8"
        >
          <View className="w-10 h-1 rounded-full bg-sonora-border self-center mb-4" />

          <View className="flex-row items-center justify-between mb-4">
            <View>
              <Text className="text-sonora-text text-lg font-bold">Sleep Timer</Text>
              <Text className="text-sonora-muted text-xs mt-0.5">
                {activeLabel
                  ? `Playback will pause in ${activeLabel}`
                  : 'Automatically pause playback after a duration'}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} className="p-1">
              <Ionicons name="close" size={20} color={SONORA_COLORS.muted} />
            </Pressable>
          </View>

          <View className="flex-row flex-wrap gap-2.5 mb-3">
            {PRESET_MINUTES.map((mins) => (
              <Pressable
                key={mins}
                onPress={() => {
                  onSelectMinutes(mins);
                  onClose();
                }}
                className="px-4 py-3 rounded-xl bg-sonora-elevated border border-sonora-border active:opacity-75"
                style={{ width: '31%' }}
              >
                <Text className="text-sonora-text text-sm font-semibold text-center">
                  {mins} min
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={() => {
              onSelectEndOfTrack();
              onClose();
            }}
            className={`flex-row items-center justify-between px-4 py-3.5 rounded-xl border mb-2.5 active:opacity-80 ${
              endOfTrack
                ? 'bg-sonora-accentSoft border-sonora-accent'
                : 'bg-sonora-elevated border-sonora-border'
            }`}
          >
            <View className="flex-row items-center">
              <Ionicons
                name="hourglass-outline"
                size={18}
                color={endOfTrack ? SONORA_COLORS.accent : SONORA_COLORS.text}
              />
              <Text
                className={`text-sm font-medium ml-3 ${
                  endOfTrack ? 'text-sonora-accent' : 'text-sonora-text'
                }`}
              >
                End of current track
              </Text>
            </View>
            {endOfTrack ? (
              <Ionicons name="checkmark" size={18} color={SONORA_COLORS.accent} />
            ) : null}
          </Pressable>

          {activeLabel ? (
            <Pressable
              onPress={() => {
                onCancelTimer();
                onClose();
              }}
              className="py-3.5 rounded-xl bg-sonora-bg border border-sonora-danger/50 items-center active:opacity-80"
            >
              <Text className="text-sonora-danger text-sm font-semibold">Turn Off Timer</Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
