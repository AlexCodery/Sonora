import { Ionicons } from '@expo/vector-icons';
import { sql } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArtworkTile } from '@/components/ArtworkTile';
import { EmptyState } from '@/components/EmptyState';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TRACK_ROW_HEIGHT, TrackRow } from '@/components/TrackRow';
import { useAddToPlaylistFlow } from '@/components/playlists';
import {
  getAlbumsSummary,
  getArtistsSummary,
  getDatabase,
  queryTracks,
  toggleTrackFavorite,
  tracks,
  type TrackRow as TrackEntity,
  type TrackSortOption,
} from '@/db';
import {
  importFromDocumentPicker,
  removeTrackFromLibrary,
  scanDeviceAudioLibrary,
  type ImportResult,
} from '@/services/library';
import { getPlaybackController } from '@/services/audio';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { SONORA_COLORS } from '@/theme/tokens';
import { formatTrackCount } from '@/utils/format';
import { useDebouncedValue } from '@/utils/useDebouncedValue';

type LibraryTab = 'songs' | 'albums' | 'artists';

const SORT_OPTIONS: { key: TrackSortOption; label: string }[] = [
  { key: 'recent', label: 'Recent' },
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'duration', label: 'Duration' },
];

export default function LibraryScreen() {
  const router = useRouter();
  const db = getDatabase();
  const currentTrackId = usePlayerStore((state) => state.currentTrack?.id ?? null);
  const { openForTrack: openPlaylistSheet, modals: playlistModals } = useAddToPlaylistFlow();

  // Single-row aggregate avoids loading 10,000 IDs and ignores playCount ticks
  const { data: libraryDigest } = useLiveQuery(
    db
      .select({
        total: sql<number>`count(*)`,
        favorites: sql<number>`coalesce(sum(case when ${tracks.isFavorite} = 1 then 1 else 0 end), 0)`,
        latestAdded: sql<number>`coalesce(max(${tracks.addedAt}), 0)`,
      })
      .from(tracks)
  );
  const totalCount = libraryDigest?.[0]?.total ?? 0;

  const [activeTab, setActiveTab] = useState<LibraryTab>('songs');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 200);
  const [sortBy, setSortBy] = useState<TrackSortOption>('recent');
  const [isBusy, setIsBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [banner, setBanner] = useState<{
    tone: 'info' | 'error';
    message: string;
    showSettings?: boolean;
  } | null>(null);

  const songList = useMemo(
    () => queryTracks(db, { search: debouncedSearch, sortBy }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, debouncedSearch, sortBy, libraryDigest]
  );

  const albumList = useMemo(() => {
    const all = getAlbumsSummary(db);
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.album.toLowerCase().includes(q) || item.artist.toLowerCase().includes(q)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, debouncedSearch, libraryDigest]);

  const artistList = useMemo(() => {
    const all = getArtistsSummary(db);
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter((item) => item.artist.toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, debouncedSearch, libraryDigest]);

  const applyImportFeedback = (result: ImportResult, actionVerb: string) => {
    if (result.status === 'canceled') return;
    if (result.status === 'permission_denied') {
      setBanner({
        tone: 'error',
        message:
          'Audio library permission is required to scan device music. You can also use Import Files without granting broad media access.',
        showSettings: result.canAskAgain === false,
      });
      return;
    }
    if (result.status === 'error') {
      setBanner({
        tone: 'error',
        message: result.errorMessage || `Failed to ${actionVerb}.`,
      });
      return;
    }
    setBanner({
      tone: 'info',
      message:
        result.importedCount > 0
          ? `Added ${formatTrackCount(result.importedCount)} to your library.`
          : 'No new supported audio files were found.',
    });
  };

  const handleImportFiles = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setBusyLabel('Importing audio files…');
    setBanner(null);
    try {
      const result = await importFromDocumentPicker(db);
      applyImportFeedback(result, 'import files');
    } finally {
      setIsBusy(false);
      setBusyLabel('');
    }
  };

  const handleScanDevice = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setBusyLabel('Scanning device audio…');
    setBanner(null);
    try {
      const result = await scanDeviceAudioLibrary(db, ({ processed }) => {
        setBusyLabel(`Scanning device audio (${processed} checked)…`);
      });
      applyImportFeedback(result, 'scan device music');
    } finally {
      setIsBusy(false);
      setBusyLabel('');
    }
  };

  const handleToggleFavorite = (track: TrackEntity) => {
    const nextFav = toggleTrackFavorite(db, track.id);
    getPlaybackController().syncFavoriteState(track.id, nextFav);
  };

  const handleTrackMore = (track: TrackEntity) => {
    Alert.alert(track.title, `${track.artist} · ${track.album}`, [
      {
        text: 'Play Next',
        onPress: () => {
          void getPlaybackController().playNext(track);
        },
      },
      {
        text: 'Add to Queue',
        onPress: () => {
          void getPlaybackController().addToQueue(track);
        },
      },
      {
        text: 'Add to Playlist',
        onPress: () => openPlaylistSheet(track),
      },
      {
        text: 'Remove from Library',
        style: 'destructive',
        onPress: () => {
          void getPlaybackController().removeTrackById(track.id);
          removeTrackFromLibrary(db, track);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleTrackPress = (track: TrackEntity) => {
    const startIndex = songList.findIndex((t) => t.id === track.id);
    void getPlaybackController().playQueue(songList, Math.max(0, startIndex));
  };

  return (
    <SafeAreaView className="flex-1 bg-sonora-bg" edges={['top']}>
      <ScreenHeader
        title="Library"
        subtitle={totalCount > 0 ? formatTrackCount(totalCount) : 'Offline local audio'}
        rightSlot={
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={handleScanDevice}
              disabled={isBusy}
              className="px-3 py-2 rounded-full bg-sonora-surface border border-sonora-border active:opacity-80"
            >
              <Text className="text-sonora-text text-xs font-medium">Scan</Text>
            </Pressable>
            <Pressable
              onPress={handleImportFiles}
              disabled={isBusy}
              className="px-3.5 py-2 rounded-full bg-sonora-accent active:opacity-80 flex-row items-center"
            >
              <Ionicons name="add" size={15} color={SONORA_COLORS.bg} />
              <Text className="text-sonora-bg text-xs font-semibold ml-1">Import</Text>
            </Pressable>
          </View>
        }
      />

      {/* Search bar */}
      <View className="px-5 mb-3">
        <View className="flex-row items-center bg-sonora-surface border border-sonora-border rounded-xl px-3.5 py-2">
          <Ionicons name="search" size={17} color={SONORA_COLORS.subtle} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search songs, artists, or albums"
            placeholderTextColor={SONORA_COLORS.subtle}
            className="flex-1 text-sonora-text text-sm ml-2.5 py-1"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={SONORA_COLORS.subtle} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Segmented tabs */}
      <View className="flex-row px-5 mb-2 gap-2">
        {(['songs', 'albums', 'artists'] as const).map((tab) => {
          const active = activeTab === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              className={`px-4 py-1.5 rounded-full border ${
                active
                  ? 'bg-sonora-accentSoft border-sonora-accent'
                  : 'bg-sonora-surface border-sonora-border'
              }`}
            >
              <Text
                className={`text-xs font-semibold capitalize ${
                  active ? 'text-sonora-accent' : 'text-sonora-muted'
                }`}
              >
                {tab}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Sort pills for Songs view */}
      {activeTab === 'songs' && totalCount > 0 ? (
        <View className="mb-2">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="px-5 gap-2"
          >
            {SORT_OPTIONS.map((option) => {
              const selected = sortBy === option.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => setSortBy(option.key)}
                  className={`px-3 py-1 rounded-lg ${
                    selected ? 'bg-sonora-elevated' : 'bg-transparent'
                  }`}
                >
                  <Text
                    className={`text-xs ${
                      selected ? 'text-sonora-text font-semibold' : 'text-sonora-subtle'
                    }`}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Busy / error / permission status */}
      {isBusy ? (
        <View className="mx-5 mb-2 px-4 py-3 rounded-xl bg-sonora-surface border border-sonora-border flex-row items-center">
          <ActivityIndicator size="small" color={SONORA_COLORS.accent} />
          <Text className="text-sonora-text text-xs ml-3">{busyLabel}</Text>
        </View>
      ) : null}

      {banner ? (
        <View
          className={`mx-5 mb-2 px-4 py-3 rounded-xl border ${
            banner.tone === 'error'
              ? 'bg-sonora-surface border-sonora-danger/60'
              : 'bg-sonora-accentSoft border-sonora-accent/50'
          }`}
        >
          <View className="flex-row items-start justify-between">
            <Text className="text-sonora-text text-xs flex-1 pr-3 leading-4">
              {banner.message}
            </Text>
            <Pressable onPress={() => setBanner(null)} hitSlop={8}>
              <Ionicons name="close" size={16} color={SONORA_COLORS.muted} />
            </Pressable>
          </View>
          {banner.showSettings ? (
            <Pressable
              onPress={() => Linking.openSettings()}
              className="mt-2 self-start px-3 py-1.5 rounded-full bg-sonora-elevated border border-sonora-border"
            >
              <Text className="text-sonora-text text-xs font-medium">Open App Settings</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Content */}
      {activeTab === 'songs' ? (
        <FlatList
          data={songList}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={currentTrackId === item.id}
              onPress={handleTrackPress}
              onToggleFavorite={handleToggleFavorite}
              onMorePress={handleTrackMore}
            />
          )}
          contentContainerClassName="pb-32"
          initialNumToRender={15}
          maxToRenderPerBatch={15}
          windowSize={7}
          removeClippedSubviews
          getItemLayout={(_data, index) => ({
            length: TRACK_ROW_HEIGHT,
            offset: TRACK_ROW_HEIGHT * index,
            index,
          })}
          ListEmptyComponent={
            <EmptyState
              icon="musical-notes-outline"
              title={search ? 'No matching tracks' : 'No local music yet'}
              description={
                search
                  ? 'Try a different song, artist, or album keyword.'
                  : 'Import audio files from your device or scan your local music folders.'
              }
              actionLabel={search ? undefined : 'Import Audio Files'}
              onAction={search ? undefined : handleImportFiles}
            />
          }
        />
      ) : null}

      {activeTab === 'albums' ? (
        <FlatList
          data={albumList}
          numColumns={2}
          keyExtractor={(item) => item.album}
          columnWrapperClassName="px-5 gap-4"
          contentContainerClassName="pb-32 pt-2 gap-4"
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/album/[name]',
                  params: { name: item.album },
                })
              }
              className="flex-1 bg-sonora-surface border border-sonora-border/70 rounded-2xl p-3 active:opacity-80"
            >
              <View className="items-center mb-2.5">
                <ArtworkTile
                  uri={item.artworkUri}
                  seed={`${item.album}:${item.artist}`}
                  size={132}
                  rounded="md"
                  monogram={item.album}
                />
              </View>
              <Text className="text-sonora-text text-sm font-semibold" numberOfLines={1}>
                {item.album}
              </Text>
              <Text className="text-sonora-muted text-xs mt-0.5" numberOfLines={1}>
                {item.artist} · {formatTrackCount(item.trackCount)}
              </Text>
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="disc-outline"
              title="No albums found"
              description="Imported tracks will appear grouped by album here."
            />
          }
        />
      ) : null}

      {activeTab === 'artists' ? (
        <FlatList
          data={artistList}
          keyExtractor={(item) => item.artist}
          contentContainerClassName="pb-32 pt-1"
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/artist/[name]',
                  params: { name: item.artist },
                })
              }
              className="flex-row items-center px-5 py-3 active:bg-sonora-surface/80"
            >
              <ArtworkTile
                uri={item.artworkUri}
                seed={item.artist}
                size={52}
                rounded="full"
              />
              <View className="ml-3.5 flex-1">
                <Text className="text-sonora-text text-sm font-semibold" numberOfLines={1}>
                  {item.artist}
                </Text>
                <Text className="text-sonora-muted text-xs mt-0.5">
                  {item.albumCount} {item.albumCount === 1 ? 'album' : 'albums'} ·{' '}
                  {formatTrackCount(item.trackCount)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={SONORA_COLORS.subtle} />
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="person-outline"
              title="No artists found"
              description="Imported tracks will appear grouped by artist here."
            />
          }
        />
      ) : null}

      {playlistModals}
    </SafeAreaView>
  );
}
