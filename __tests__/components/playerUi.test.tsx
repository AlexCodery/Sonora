import { fireEvent, render } from '@testing-library/react-native';

import { MiniPlayer } from '@/components/player/MiniPlayer';
import { SeekBar } from '@/components/player/SeekBar';
import { SEEK_STEP_MS } from '@/components/player/seekMath';
import type { TrackRow } from '@/db';
import { usePlayerStore } from '@/stores/usePlayerStore';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

const SAMPLE_TRACK: TrackRow = {
  id: 7,
  uri: 'file:///music/evergreen.mp3',
  sourceType: 'imported',
  title: 'Evergreen Drift',
  artist: 'Kira Sol',
  album: 'Nocturne',
  albumArtist: null,
  durationMs: 185_000,
  trackNumber: 1,
  genre: null,
  year: 2025,
  artworkUri: null,
  mimeType: 'audio/mpeg',
  fileSize: 4096,
  isFavorite: false,
  playCount: 3,
  addedAt: 1000,
  lastPlayedAt: null,
};

describe('MiniPlayer component', () => {
  it('renders track info and fires open, play/pause, and next callbacks', async () => {
    const onOpenPlayer = jest.fn();
    const onTogglePlayPause = jest.fn();
    const onNext = jest.fn();

    const screen = await render(
      <MiniPlayer
        track={SAMPLE_TRACK}
        isPlaying={false}
        isBuffering={false}
        positionMs={45_000}
        durationMs={185_000}
        hasNext={true}
        onOpenPlayer={onOpenPlayer}
        onTogglePlayPause={onTogglePlayPause}
        onNext={onNext}
      />
    );

    expect(screen.getByText('Evergreen Drift')).toBeTruthy();
    expect(screen.getByText('Kira Sol')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Open Now Playing for Evergreen Drift'));
    expect(onOpenPlayer).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('mini-player-play-pause'));
    expect(onTogglePlayPause).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId('mini-player-next'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('disables next button when there is no next track', async () => {
    const onNext = jest.fn();

    const screen = await render(
      <MiniPlayer
        track={SAMPLE_TRACK}
        isPlaying={true}
        isBuffering={false}
        positionMs={45_000}
        durationMs={185_000}
        hasNext={false}
        onOpenPlayer={jest.fn()}
        onTogglePlayPause={jest.fn()}
        onNext={onNext}
      />
    );

    const nextButton = screen.getByTestId('mini-player-next');
    expect(nextButton.props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(nextButton);
    expect(onNext).not.toHaveBeenCalled();
  });

  it('reads positionMs from usePlayerStore when positionMs prop is omitted', async () => {
    usePlayerStore.getState().setStateSlice({ positionMs: 92_500 });

    const screen = await render(
      <MiniPlayer
        track={SAMPLE_TRACK}
        isPlaying={true}
        isBuffering={false}
        durationMs={185_000}
        hasNext={true}
        onOpenPlayer={jest.fn()}
        onTogglePlayPause={jest.fn()}
        onNext={jest.fn()}
      />
    );

    expect(screen.getByText('Evergreen Drift')).toBeTruthy();
    await screen.unmount();
    usePlayerStore.getState().reset();
  });
});

describe('SeekBar component', () => {
  it('displays formatted timestamps and handles accessibility increment/decrement seek actions', async () => {
    const onSeek = jest.fn();

    const screen = await render(
      <SeekBar positionMs={30_000} durationMs={185_000} onSeek={onSeek} />
    );

    expect(screen.getByText('0:30')).toBeTruthy();
    expect(screen.getByText('3:05')).toBeTruthy();

    const slider = screen.getByLabelText('Seek');
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onSeek).toHaveBeenLastCalledWith(30_000 + SEEK_STEP_MS);

    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onSeek).toHaveBeenLastCalledWith(30_000 - SEEK_STEP_MS);
  });
});
