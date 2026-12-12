import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArtworkTile } from '@/components/ArtworkTile';
import { EmptyState } from '@/components/EmptyState';
import type { TrackRow } from '@/db';
import { SONORA_COLORS } from '@/theme/tokens';

interface AddTracksModalProps {
  visible: boolean;
  allTracks: TrackRow[];
  existingTrackIds: Set<number>;
  onAddTrack: (track: TrackRow) => void;
  onClose: () => void;
}

function AddTracksDialog({
  allTracks,
  existingTrackIds,
  onAddTrack,
  onClose,
}: Omit<AddTracksModalProps, 'visible'>) {
  const [search, setSearch] = useState('');

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allTracks;
    return allTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
  }, [allTracks, search]);

  return (
    <SafeAreaView className="flex-1 bg-sonora-bg" edges={['top', 'bottom']}>
      <View className="flex-row items-center justify-between px-5 pt-3 pb-3 border-b border-sonora-border/70">
        <Text className="text-sonora-text text-lg font-bold">Add Songs</Text>
        <Pressable
          onPress={onClose}
          hitSlop={10}
          className="px-3.5 py-1.5 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
        >
          <Text className="text-sonora-text text-xs font-semibold">Done</Text>
        </Pressable>
      </View>

      <View className="px-5 py-3">
        <View className="flex-row items-center bg-sonora-surface border border-sonora-border rounded-xl px-3.5 py-2">
          <Ionicons name="search" size={17} color={SONORA_COLORS.subtle} />
          <TextInput
            testID="add-tracks-search"
            value={search}
            onChangeText={setSearch}
            placeholder="Search library songs"
            placeholderTextColor={SONORA_COLORS.subtle}
            autoCapitalize="none"
            autoCorrect={false}
            className="flex-1 text-sonora-text text-sm ml-2.5 py-1"
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={SONORA_COLORS.subtle} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        data={filteredTracks}
        keyExtractor={(item) => String(item.id)}
        contentContainerClassName="pb-12"
        renderItem={({ item }) => {
          const isAdded = existingTrackIds.has(item.id);
          return (
            <View className="flex-row items-center px-5 py-2.5 border-b border-sonora-border/40">
              <ArtworkTile
                uri={item.artworkUri}
                seed={`${item.album}:${item.artist}`}
                size={42}
                rounded="sm"
              />
              <View className="ml-3 flex-1 pr-3">
                <Text className="text-sonora-text text-sm font-medium" numberOfLines={1}>
                  {item.title}
                </Text>
                <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
                  {item.artist} · {item.album}
                </Text>
              </View>
              {isAdded ? (
                <View className="flex-row items-center px-3 py-1.5 rounded-full bg-sonora-accentSoft border border-sonora-accent/40">
                  <Ionicons name="checkmark" size={14} color={SONORA_COLORS.accent} />
                  <Text className="text-sonora-accent text-xs font-semibold ml-1">Added</Text>
                </View>
              ) : (
                <Pressable
                  testID={`add-track-${item.id}`}
                  onPress={() => onAddTrack(item)}
                  className="px-3.5 py-1.5 rounded-full bg-sonora-elevated border border-sonora-border active:opacity-75"
                >
                  <Text className="text-sonora-text text-xs font-semibold">Add</Text>
                </Pressable>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="musical-notes-outline"
            title={search ? 'No matching songs' : 'No songs in library'}
            description={
              search
                ? 'Try a different song, artist, or album search.'
                : 'Import audio files in the Library tab first.'
            }
          />
        }
      />
    </SafeAreaView>
  );
}

export function AddTracksModal({
  visible,
  allTracks,
  existingTrackIds,
  onAddTrack,
  onClose,
}: AddTracksModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <AddTracksDialog
          allTracks={allTracks}
          existingTrackIds={existingTrackIds}
          onAddTrack={onAddTrack}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}
