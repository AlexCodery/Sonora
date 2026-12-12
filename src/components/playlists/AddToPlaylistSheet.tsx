import { Ionicons } from '@expo/vector-icons';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';

import { ArtworkTile } from '@/components/ArtworkTile';
import type { PlaylistWithSummary } from '@/db';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatTrackCount } from '@/utils/format';

interface AddToPlaylistSheetProps {
  visible: boolean;
  trackTitle: string;
  playlists: PlaylistWithSummary[];
  onSelectPlaylist: (playlistId: number) => void;
  onCreateNew: () => void;
  onClose: () => void;
}

export function AddToPlaylistSheet({
  visible,
  trackTitle,
  playlists,
  onSelectPlaylist,
  onCreateNew,
  onClose,
}: AddToPlaylistSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-black/60 justify-end">
        <Pressable
          onPress={(event) => event.stopPropagation()}
          className="bg-sonora-surface border-t border-sonora-border rounded-t-3xl px-5 pt-4 pb-8 max-h-[75%]"
        >
          <View className="w-10 h-1 rounded-full bg-sonora-border self-center mb-4" />

          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 pr-3">
              <Text className="text-sonora-text text-lg font-bold">Add to Playlist</Text>
              <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
                {trackTitle}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} className="p-1">
              <Ionicons name="close" size={20} color={SONORA_COLORS.muted} />
            </Pressable>
          </View>

          <Pressable
            testID="add-to-playlist-new"
            onPress={onCreateNew}
            className="flex-row items-center px-3.5 py-3 rounded-xl bg-sonora-accentSoft border border-sonora-accent/50 mb-3 active:opacity-80"
          >
            <Ionicons name="add-circle-outline" size={20} color={SONORA_COLORS.accent} />
            <Text className="text-sonora-accent text-sm font-semibold ml-3">
              New Playlist
            </Text>
          </Pressable>

          <FlatList
            data={playlists}
            keyExtractor={(item) => String(item.id)}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => onSelectPlaylist(item.id)}
                className="flex-row items-center py-2.5 px-1 active:opacity-75"
              >
                <ArtworkTile
                  uri={item.previewArtUri}
                  seed={item.name}
                  size={40}
                  rounded="sm"
                  monogram={item.name}
                />
                <View className="ml-3 flex-1">
                  <Text className="text-sonora-text text-sm font-medium" numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text className="text-sonora-muted text-xs mt-0.5">
                    {formatTrackCount(item.trackCount)}
                  </Text>
                </View>
                <Ionicons name="add" size={20} color={SONORA_COLORS.muted} />
              </Pressable>
            )}
            ListEmptyComponent={
              <Text className="text-sonora-muted text-xs text-center py-6">
                No playlists yet. Tap New Playlist above to create one.
              </Text>
            }
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
