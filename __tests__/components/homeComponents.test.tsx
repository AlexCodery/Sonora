import { fireEvent, render } from '@testing-library/react-native';

import {
  PlaylistCard,
  QuickAccessCard,
  SectionHeader,
  TrackCard,
} from '@/components/home';
import type { PlaylistWithSummary, TrackRow } from '@/db';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

const SAMPLE_TRACK: TrackRow = {
  id: 5,
  uri: 'file:///music/canopy.mp3',
  sourceType: 'imported',
  title: 'Canopy Light',
  artist: 'Kira Sol',
  album: 'Evergreen',
  albumArtist: null,
  durationMs: 210_000,
  trackNumber: 1,
  genre: null,
  year: 2026,
  artworkUri: null,
  mimeType: 'audio/mpeg',
  fileSize: 4096,
  isFavorite: true,
  playCount: 4,
  addedAt: 1000,
  lastPlayedAt: 2000,
};

const SAMPLE_PLAYLIST: PlaylistWithSummary = {
  id: 3,
  name: 'Focus Beats',
  coverUri: null,
  createdAt: 1000,
  updatedAt: 2000,
  trackCount: 6,
  previewArtUri: null,
};

describe('Home components', () => {
  it('renders SectionHeader and invokes action callback', async () => {
    const onAction = jest.fn();
    const screen = await render(
      <SectionHeader title="Recently Played" actionLabel="See all" onAction={onAction} />
    );

    expect(screen.getByText('Recently Played')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('See all'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('renders TrackCard and invokes onPress with the track', async () => {
    const onPress = jest.fn();
    const screen = await render(<TrackCard track={SAMPLE_TRACK} onPress={onPress} />);

    expect(screen.getByText('Canopy Light')).toBeTruthy();
    expect(screen.getByText('Kira Sol')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Play Canopy Light by Kira Sol'));
    expect(onPress).toHaveBeenCalledWith(SAMPLE_TRACK);
  });

  it('renders PlaylistCard and invokes onPress with the playlist', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <PlaylistCard playlist={SAMPLE_PLAYLIST} onPress={onPress} />
    );

    expect(screen.getByText('Focus Beats')).toBeTruthy();
    expect(screen.getByText('6 songs')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Open playlist Focus Beats'));
    expect(onPress).toHaveBeenCalledWith(SAMPLE_PLAYLIST);
  });

  it('renders QuickAccessCard and invokes onPress', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <QuickAccessCard
        title="Favorites"
        subtitle="4 songs"
        icon="heart"
        accentTile
        onPress={onPress}
      />
    );

    expect(screen.getByText('Favorites')).toBeTruthy();
    expect(screen.getByText('4 songs')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Favorites'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
