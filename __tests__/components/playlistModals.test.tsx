import { fireEvent, render } from '@testing-library/react-native';

import {
  AddToPlaylistSheet,
  AddTracksModal,
  PlaylistNameModal,
} from '@/components/playlists';
import type { PlaylistWithSummary, TrackRow } from '@/db';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

function makeTrack(id: number, title: string, artist: string): TrackRow {
  return {
    id,
    uri: `file:///music/${id}.mp3`,
    sourceType: 'imported',
    title,
    artist,
    album: 'Sonora Sessions',
    albumArtist: null,
    durationMs: 180_000,
    trackNumber: id,
    genre: null,
    year: 2026,
    artworkUri: null,
    mimeType: 'audio/mpeg',
    fileSize: 2048,
    isFavorite: false,
    playCount: 0,
    addedAt: id * 1000,
    lastPlayedAt: null,
  };
}

const SAMPLE_PLAYLISTS: PlaylistWithSummary[] = [
  {
    id: 1,
    name: 'Late Night Focus',
    coverUri: null,
    createdAt: 1000,
    updatedAt: 2000,
    trackCount: 3,
    previewArtUri: null,
  },
  {
    id: 2,
    name: 'Morning Run',
    coverUri: null,
    createdAt: 1500,
    updatedAt: 2500,
    trackCount: 1,
    previewArtUri: null,
  },
];

describe('PlaylistNameModal', () => {
  it('blocks blank input with validation error and submits trimmed name', async () => {
    const onSubmit = jest.fn();
    const onClose = jest.fn();

    const screen = await render(
      <PlaylistNameModal
        visible={true}
        mode="create"
        onSubmit={onSubmit}
        onClose={onClose}
      />
    );

    await fireEvent.changeText(screen.getByTestId('playlist-name-input'), '   ');
    await fireEvent.press(screen.getByTestId('playlist-name-submit'));

    expect(screen.getByText('Please enter a playlist name.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('playlist-name-input'), '  Chill Beats  ');
    await fireEvent.press(screen.getByTestId('playlist-name-submit'));

    expect(onSubmit).toHaveBeenCalledWith('Chill Beats');
  });

  it('pre-populates initial name in rename mode', async () => {
    const onSubmit = jest.fn();

    const screen = await render(
      <PlaylistNameModal
        visible={true}
        mode="rename"
        initialName="Ambient Mix"
        onSubmit={onSubmit}
        onClose={jest.fn()}
      />
    );

    expect(screen.getByText('Rename Playlist')).toBeTruthy();
    expect(screen.getByTestId('playlist-name-input').props.value).toBe('Ambient Mix');
    await fireEvent.press(screen.getByTestId('playlist-name-submit'));
    expect(onSubmit).toHaveBeenCalledWith('Ambient Mix');
  });
});

describe('AddToPlaylistSheet', () => {
  it('lists playlists with track counts and handles selection and create-new', async () => {
    const onSelectPlaylist = jest.fn();
    const onCreateNew = jest.fn();

    const screen = await render(
      <AddToPlaylistSheet
        visible={true}
        trackTitle="Forest Echo"
        playlists={SAMPLE_PLAYLISTS}
        onSelectPlaylist={onSelectPlaylist}
        onCreateNew={onCreateNew}
        onClose={jest.fn()}
      />
    );

    expect(screen.getByText('Late Night Focus')).toBeTruthy();
    expect(screen.getByText('3 songs')).toBeTruthy();
    expect(screen.getByText('Morning Run')).toBeTruthy();
    expect(screen.getByText('1 song')).toBeTruthy();

    await fireEvent.press(screen.getByText('Late Night Focus'));
    expect(onSelectPlaylist).toHaveBeenCalledWith(1);

    await fireEvent.press(screen.getByTestId('add-to-playlist-new'));
    expect(onCreateNew).toHaveBeenCalledTimes(1);
  });
});

describe('AddTracksModal', () => {
  it('filters library songs by search, marks existing songs Added, and adds new songs', async () => {
    const tracks = [
      makeTrack(10, 'Moss Canopy', 'Ari Vance'),
      makeTrack(11, 'Solar Drift', 'Kira Sol'),
    ];
    const onAddTrack = jest.fn();

    const screen = await render(
      <AddTracksModal
        visible={true}
        allTracks={tracks}
        existingTrackIds={new Set([10])}
        onAddTrack={onAddTrack}
        onClose={jest.fn()}
      />
    );

    expect(screen.getByText('Added')).toBeTruthy();
    expect(screen.getByTestId('add-track-11')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('add-tracks-search'), 'Kira');
    expect(screen.queryByText('Moss Canopy')).toBeNull();
    expect(screen.getByText('Solar Drift')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('add-track-11'));
    expect(onAddTrack).toHaveBeenCalledWith(tracks[1]);
  });
});
