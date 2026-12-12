import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_BAR_BASE_HEIGHT } from '@/theme/layout';
import { SONORA_COLORS } from '@/theme/tokens';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: SONORA_COLORS.bg },
        tabBarActiveTintColor: SONORA_COLORS.accent,
        tabBarInactiveTintColor: SONORA_COLORS.subtle,
        tabBarStyle: {
          backgroundColor: '#101312',
          borderTopColor: SONORA_COLORS.border,
          borderTopWidth: 1,
          // Android SDK 58 is edge-to-edge: include the gesture/nav bar inset explicitly.
          height: TAB_BAR_BASE_HEIGHT + insets.bottom,
          paddingTop: 6,
          paddingBottom: 6 + insets.bottom,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={22}
              color={focused ? SONORA_COLORS.accent : SONORA_COLORS.subtle}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: 'Library',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'musical-notes' : 'musical-notes-outline'}
              size={22}
              color={focused ? SONORA_COLORS.accent : SONORA_COLORS.subtle}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="playlists"
        options={{
          title: 'Playlists',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'albums' : 'albums-outline'}
              size={22}
              color={focused ? SONORA_COLORS.accent : SONORA_COLORS.subtle}
            />
          ),
        }}
      />
    </Tabs>
  );
}
