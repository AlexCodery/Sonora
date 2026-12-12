import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';

import { SONORA_COLORS } from '@/theme/tokens';

interface PlaylistNameModalProps {
  visible: boolean;
  mode: 'create' | 'rename';
  initialName?: string;
  onSubmit: (trimmedName: string) => void;
  onClose: () => void;
}

interface PlaylistNameDialogProps {
  mode: 'create' | 'rename';
  initialName: string;
  onSubmit: (trimmedName: string) => void;
  onClose: () => void;
}

function PlaylistNameDialog({
  mode,
  initialName,
  onSubmit,
  onClose,
}: PlaylistNameDialogProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a playlist name.');
      return;
    }
    onSubmit(trimmed);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 justify-center px-6"
    >
      <Pressable
        onPress={onClose}
        className="absolute inset-0 bg-black/70"
        accessibilityLabel="Dismiss playlist dialog"
      />
      <View className="bg-sonora-surface border border-sonora-border rounded-2xl p-5">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-sonora-text text-lg font-bold">
            {mode === 'create' ? 'New Playlist' : 'Rename Playlist'}
          </Text>
          <Pressable onPress={onClose} hitSlop={10} className="p-1">
            <Ionicons name="close" size={20} color={SONORA_COLORS.muted} />
          </Pressable>
        </View>

        <TextInput
          testID="playlist-name-input"
          value={name}
          onChangeText={(text) => {
            setName(text);
            if (error) setError(null);
          }}
          placeholder="Playlist name"
          placeholderTextColor={SONORA_COLORS.subtle}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={handleSubmit}
          className="bg-sonora-elevated border border-sonora-border rounded-xl px-4 py-3 text-sonora-text text-sm"
        />

        {error ? (
          <Text className="text-sonora-danger text-xs mt-2">{error}</Text>
        ) : null}

        <View className="flex-row justify-end gap-3 mt-5">
          <Pressable
            onPress={onClose}
            className="px-4 py-2.5 rounded-full bg-sonora-elevated border border-sonora-border active:opacity-80"
          >
            <Text className="text-sonora-muted text-sm font-medium">Cancel</Text>
          </Pressable>
          <Pressable
            testID="playlist-name-submit"
            onPress={handleSubmit}
            className="px-5 py-2.5 rounded-full bg-sonora-accent active:opacity-80"
          >
            <Text className="text-sonora-bg text-sm font-semibold">
              {mode === 'create' ? 'Create' : 'Save'}
            </Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function PlaylistNameModal({
  visible,
  mode,
  initialName = '',
  onSubmit,
  onClose,
}: PlaylistNameModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible ? (
        <PlaylistNameDialog
          mode={mode}
          initialName={initialName}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}
