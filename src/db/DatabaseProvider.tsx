import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useMemo, type PropsWithChildren } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { SONORA_COLORS } from '@/theme/tokens';
import migrations from '../../drizzle/migrations';
import { getDatabase } from './client';
import { repairInflatedMediaStoreDurations } from './repositories/tracksRepository';

export function DatabaseProvider({ children }: PropsWithChildren) {
  const db = getDatabase();
  const { success, error } = useMigrations(db, migrations);

  const ready = useMemo(() => {
    if (!success) return false;
    try {
      repairInflatedMediaStoreDurations(db);
    } catch {
      // Non-fatal: playback still heals durations individually
    }
    return true;
  }, [db, success]);

  if (error) {
    return (
      <View className="flex-1 bg-sonora-bg items-center justify-center px-6">
        <Text className="text-sonora-danger text-base font-semibold text-center">
          Database initialization failed
        </Text>
        <Text className="text-sonora-muted text-sm text-center mt-2">
          {error.message}
        </Text>
      </View>
    );
  }

  if (!success || !ready) {
    return (
      <View className="flex-1 bg-sonora-bg items-center justify-center">
        <ActivityIndicator size="small" color={SONORA_COLORS.accent} />
        <Text className="text-sonora-muted text-xs mt-3">Preparing library…</Text>
      </View>
    );
  }

  return <>{children}</>;
}
