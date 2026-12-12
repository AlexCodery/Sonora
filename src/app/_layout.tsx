import '../../global.css';

import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { PlayerOverlay } from '@/components/player/PlayerOverlay';
import { DatabaseProvider } from '@/db';
import { PlaybackLifecycleProvider } from '@/services/audio';
import { SONORA_COLORS } from '@/theme/tokens';

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View className="flex-1 bg-sonora-bg items-center justify-center px-6">
      <Text className="text-sonora-text text-lg font-bold text-center">
        Something went wrong
      </Text>
      <Text className="text-sonora-muted text-sm text-center mt-2 leading-5">
        {error.message || 'An unexpected error occurred in SONORA.'}
      </Text>
      <Pressable
        onPress={() => void retry()}
        className="mt-5 px-5 py-3 rounded-full bg-sonora-accent active:opacity-80"
      >
        <Text className="text-sonora-bg text-sm font-semibold">Try Again</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  return (
    // NativeWind does not interop GestureHandlerRootView, so it must use a plain style prop.
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: SONORA_COLORS.bg }}>
      <StatusBar style="light" />
      <DatabaseProvider>
        <PlaybackLifecycleProvider>
          <View className="flex-1 bg-sonora-bg">
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: SONORA_COLORS.bg },
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="album/[name]" />
              <Stack.Screen name="artist/[name]" />
              <Stack.Screen name="playlist/[id]" />
              <Stack.Screen name="favorites" />
              <Stack.Screen name="history" />
              <Stack.Screen
                name="player"
                options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
              />
              <Stack.Screen
                name="queue"
                options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
              />
            </Stack>
            <PlayerOverlay />
          </View>
        </PlaybackLifecycleProvider>
      </DatabaseProvider>
    </GestureHandlerRootView>
  );
}
