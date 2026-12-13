import { Ionicons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { ArtworkTile } from '@/components/ArtworkTile';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatTrackCount } from '@/utils/format';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface PlaylistOptionsSheetProps {
  visible: boolean;
  playlistName: string;
  trackCount: number;
  artworkUri?: string | null;
  /** Called when the user picks Rename. The parent should close this sheet and open PlaylistNameModal. */
  onRename: () => void;
  /** Called only after the user confirms deletion inside the sheet. */
  onDelete: () => void;
  onClose: () => void;
}

interface ActionRowProps {
  testID: string;
  icon: IoniconName;
  label: string;
  description?: string;
  tone?: 'default' | 'danger';
  onPress: () => void;
}

function ActionRow({ testID, icon, label, description, tone = 'default', onPress }: ActionRowProps) {
  const isDanger = tone === 'danger';
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`flex-row items-center min-h-[60px] px-4 py-3 rounded-2xl border mb-2.5 active:opacity-80 ${
        isDanger
          ? 'bg-sonora-danger/10 border-sonora-danger/40'
          : 'bg-sonora-elevated border-sonora-border'
      }`}
    >
      <View
        className={`w-10 h-10 rounded-full items-center justify-center ${
          isDanger ? 'bg-sonora-danger/15' : 'bg-sonora-accentSoft'
        }`}
      >
        <Ionicons
          name={icon}
          size={20}
          color={isDanger ? SONORA_COLORS.danger : SONORA_COLORS.accent}
        />
      </View>
      <View className="ml-3.5 flex-1">
        <Text
          className={`text-base font-semibold ${isDanger ? 'text-sonora-danger' : 'text-sonora-text'}`}
        >
          {label}
        </Text>
        {description ? (
          <Text className="text-sonora-muted text-xs mt-0.5">{description}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

interface SheetBodyProps {
  playlistName: string;
  trackCount: number;
  artworkUri: string | null;
  onRename: () => void;
  onDelete: () => void;
  onClose: () => void;
}

function PlaylistOptionsBody({
  playlistName,
  trackCount,
  artworkUri,
  onRename,
  onDelete,
  onClose,
}: SheetBodyProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <Pressable
      testID="playlist-options-backdrop"
      onPress={onClose}
      accessibilityLabel="Dismiss playlist options"
      className="flex-1 bg-black/60 justify-end"
    >
      <Pressable
        onPress={(event) => event.stopPropagation()}
        className="bg-sonora-surface border-t border-sonora-border rounded-t-3xl px-5 pt-4 pb-8"
      >
        <View className="w-10 h-1 rounded-full bg-sonora-border self-center mb-4" />

        <View className="flex-row items-center mb-5">
          <ArtworkTile
            uri={artworkUri}
            seed={playlistName}
            size={52}
            rounded="md"
            monogram={playlistName}
          />
          <View className="ml-3.5 flex-1 pr-3">
            <Text className="text-sonora-text text-lg font-bold" numberOfLines={1}>
              {playlistName}
            </Text>
            <Text className="text-sonora-muted text-xs mt-0.5">
              {formatTrackCount(trackCount)}
            </Text>
          </View>
          <Pressable
            testID="playlist-options-close"
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Close"
            className="w-10 h-10 rounded-full bg-sonora-elevated border border-sonora-border items-center justify-center active:opacity-80"
          >
            <Ionicons name="close" size={20} color={SONORA_COLORS.muted} />
          </Pressable>
        </View>

        {confirmingDelete ? (
          <View testID="playlist-options-confirm">
            <View className="flex-row items-start px-4 py-3.5 rounded-2xl bg-sonora-danger/10 border border-sonora-danger/40 mb-4">
              <Ionicons name="warning-outline" size={22} color={SONORA_COLORS.danger} />
              <View className="ml-3 flex-1">
                <Text className="text-sonora-text text-base font-semibold">
                  Delete &quot;{playlistName}&quot;?
                </Text>
                <Text className="text-sonora-muted text-xs mt-1">
                  Songs stay in your library. This can&apos;t be undone.
                </Text>
              </View>
            </View>

            <Pressable
              testID="playlist-options-confirm-delete"
              onPress={onDelete}
              accessibilityRole="button"
              accessibilityLabel={`Confirm delete ${playlistName}`}
              className="flex-row items-center justify-center min-h-[56px] rounded-2xl bg-sonora-danger mb-2.5 active:opacity-80"
            >
              <Ionicons name="trash" size={18} color={SONORA_COLORS.text} />
              <Text className="text-sonora-text text-base font-semibold ml-2">
                Delete Playlist
              </Text>
            </Pressable>
            <Pressable
              testID="playlist-options-keep"
              onPress={() => setConfirmingDelete(false)}
              accessibilityRole="button"
              accessibilityLabel="Keep playlist"
              className="flex-row items-center justify-center min-h-[56px] rounded-2xl bg-sonora-elevated border border-sonora-border active:opacity-80"
            >
              <Text className="text-sonora-text text-base font-medium">Keep Playlist</Text>
            </Pressable>
          </View>
        ) : (
          <View>
            <ActionRow
              testID="playlist-options-rename"
              icon="pencil-outline"
              label="Rename"
              description="Give this playlist a new name"
              onPress={onRename}
            />
            <ActionRow
              testID="playlist-options-delete"
              icon="trash-outline"
              label="Delete"
              description="Songs stay in your library"
              tone="danger"
              onPress={() => setConfirmingDelete(true)}
            />
            <Pressable
              testID="playlist-options-cancel"
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              className="flex-row items-center justify-center min-h-[56px] mt-1 rounded-2xl active:bg-sonora-elevated"
            >
              <Ionicons name="close-outline" size={20} color={SONORA_COLORS.muted} />
              <Text className="text-sonora-muted text-base font-medium ml-1.5">Cancel</Text>
            </Pressable>
          </View>
        )}
      </Pressable>
    </Pressable>
  );
}

/**
 * Bottom sheet with playlist actions (Rename / Delete / Cancel). Delete asks for a second
 * confirmation inside the sheet. Closes on backdrop tap and on the Android back button.
 */
export function PlaylistOptionsSheet({
  visible,
  playlistName,
  trackCount,
  artworkUri = null,
  onRename,
  onDelete,
  onClose,
}: PlaylistOptionsSheetProps) {
  return (
    <Modal
      testID="playlist-options-modal"
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      {/* Mounted only while visible so the delete-confirmation step resets on every open. */}
      {visible ? (
        <PlaylistOptionsBody
          playlistName={playlistName}
          trackCount={trackCount}
          artworkUri={artworkUri}
          onRename={onRename}
          onDelete={onDelete}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}
