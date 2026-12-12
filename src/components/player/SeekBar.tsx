import { useRef, useState } from 'react';
import { Text, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { SONORA_COLORS } from '@/theme/tokens';
import { formatDuration } from '@/utils/format';
import {
  clampRatio,
  positionFromRatio,
  progressRatio,
  ratioFromOffset,
  steppedPosition,
} from './seekMath';

interface SeekBarProps {
  positionMs: number;
  durationMs: number;
  onSeek: (positionMs: number) => void;
  disabled?: boolean;
}

const THUMB_SIZE = 14;

/**
 * Dependency-free scrubber built on RN responder props. While dragging, the bar follows
 * the finger locally using pageX delta and only commits a single seek on release.
 */
export function SeekBar({ positionMs, durationMs, onSeek, disabled = false }: SeekBarProps) {
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const widthRef = useRef(0);
  const startRatioRef = useRef(0);
  const startPageXRef = useRef(0);

  const canInteract = !disabled && durationMs > 0;

  const computeDragRatio = (evt: GestureResponderEvent) => {
    const width = widthRef.current;
    if (width <= 0) return startRatioRef.current;
    const dx = evt.nativeEvent.pageX - startPageXRef.current;
    return clampRatio(startRatioRef.current + dx / width);
  };

  const handleResponderGrant = (evt: GestureResponderEvent) => {
    startPageXRef.current = evt.nativeEvent.pageX;
    const ratio = ratioFromOffset(evt.nativeEvent.locationX, widthRef.current);
    startRatioRef.current = ratio;
    setDragRatio(ratio);
  };

  const handleResponderMove = (evt: GestureResponderEvent) => {
    if (widthRef.current <= 0) return;
    setDragRatio(computeDragRatio(evt));
  };

  const handleResponderRelease = (evt: GestureResponderEvent) => {
    const finalRatio = computeDragRatio(evt);
    onSeek(positionFromRatio(finalRatio, durationMs));
    setDragRatio(null);
  };

  const handleLayout = (event: LayoutChangeEvent) => {
    widthRef.current = event.nativeEvent.layout.width;
  };

  const ratio = dragRatio ?? progressRatio(positionMs, durationMs);
  const displayedPosition =
    dragRatio !== null ? positionFromRatio(dragRatio, durationMs) : positionMs;
  const isDragging = dragRatio !== null;

  return (
    <View>
      <View
        onLayout={handleLayout}
        onStartShouldSetResponder={() => canInteract}
        onMoveShouldSetResponder={() => canInteract}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleResponderGrant}
        onResponderMove={handleResponderMove}
        onResponderRelease={handleResponderRelease}
        onResponderTerminate={() => setDragRatio(null)}
        className="h-7 justify-center"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Seek"
        accessibilityValue={{
          min: 0,
          max: Math.max(0, Math.round(durationMs / 1000)),
          now: Math.round(displayedPosition / 1000),
          text: `${formatDuration(displayedPosition)} of ${formatDuration(durationMs)}`,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          if (!canInteract) return;
          const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1;
          onSeek(steppedPosition(positionMs, durationMs, direction));
        }}
      >
        {/* Children ignore touches so locationX is always relative to this container. */}
        <View pointerEvents="none" className="h-1 rounded-full bg-sonora-border overflow-visible">
          <View
            className="h-1 rounded-full"
            style={{
              width: `${ratio * 100}%`,
              backgroundColor: isDragging ? SONORA_COLORS.accent : SONORA_COLORS.text,
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: -(THUMB_SIZE - 4) / 2,
              left: `${ratio * 100}%`,
              marginLeft: -THUMB_SIZE / 2,
              width: THUMB_SIZE,
              height: THUMB_SIZE,
              borderRadius: THUMB_SIZE / 2,
              backgroundColor: isDragging ? SONORA_COLORS.accent : SONORA_COLORS.text,
              transform: [{ scale: isDragging ? 1.25 : 1 }],
            }}
          />
        </View>
      </View>
      <View pointerEvents="none" className="flex-row justify-between mt-0.5">
        <Text className="text-sonora-muted text-xs" style={{ fontVariant: ['tabular-nums'] }}>
          {formatDuration(displayedPosition)}
        </Text>
        <Text className="text-sonora-muted text-xs" style={{ fontVariant: ['tabular-nums'] }}>
          {formatDuration(durationMs)}
        </Text>
      </View>
    </View>
  );
}
