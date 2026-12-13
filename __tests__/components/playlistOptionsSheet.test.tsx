import { fireEvent, render } from '@testing-library/react-native';

import { PlaylistOptionsSheet } from '@/components/playlists';

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

function renderSheet(overrides: Partial<Parameters<typeof PlaylistOptionsSheet>[0]> = {}) {
  const props = {
    visible: true,
    playlistName: 'jawir',
    trackCount: 1,
    onRename: jest.fn(),
    onDelete: jest.fn(),
    onClose: jest.fn(),
    ...overrides,
  };
  return { props, screenPromise: render(<PlaylistOptionsSheet {...props} />) };
}

describe('PlaylistOptionsSheet', () => {
  it('shows the playlist name with a singular track count and all actions', async () => {
    const { screenPromise } = renderSheet({ trackCount: 1 });
    const screen = await screenPromise;

    expect(screen.getByText('jawir')).toBeTruthy();
    expect(screen.getByText('1 song')).toBeTruthy();
    expect(screen.getByTestId('playlist-options-rename')).toBeTruthy();
    expect(screen.getByTestId('playlist-options-delete')).toBeTruthy();
    expect(screen.getByTestId('playlist-options-cancel')).toBeTruthy();
  });

  it.each([
    [0, '0 songs'],
    [2, '2 songs'],
    [27, '27 songs'],
  ])('uses the plural form for %i tracks', async (count, label) => {
    const { screenPromise } = renderSheet({ trackCount: count });
    const screen = await screenPromise;
    expect(screen.getByText(label)).toBeTruthy();
  });

  it('calls onRename without deleting', async () => {
    const { props, screenPromise } = renderSheet();
    const screen = await screenPromise;

    await fireEvent.press(screen.getByTestId('playlist-options-rename'));

    expect(props.onRename).toHaveBeenCalledTimes(1);
    expect(props.onDelete).not.toHaveBeenCalled();
  });

  it('requires a second confirmation before deleting', async () => {
    const { props, screenPromise } = renderSheet();
    const screen = await screenPromise;

    await fireEvent.press(screen.getByTestId('playlist-options-delete'));
    expect(props.onDelete).not.toHaveBeenCalled();
    expect(screen.getByText('Delete "jawir"?')).toBeTruthy();
    expect(screen.queryByTestId('playlist-options-rename')).toBeNull();

    // Backing out of the confirmation returns to the action list without deleting.
    await fireEvent.press(screen.getByTestId('playlist-options-keep'));
    expect(props.onDelete).not.toHaveBeenCalled();
    expect(screen.getByTestId('playlist-options-rename')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('playlist-options-delete'));
    await fireEvent.press(screen.getByTestId('playlist-options-confirm-delete'));
    expect(props.onDelete).toHaveBeenCalledTimes(1);
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('closes via Cancel, the close button, and tapping outside', async () => {
    const { props, screenPromise } = renderSheet();
    const screen = await screenPromise;

    await fireEvent.press(screen.getByTestId('playlist-options-cancel'));
    await fireEvent.press(screen.getByTestId('playlist-options-close'));
    await fireEvent.press(screen.getByTestId('playlist-options-backdrop'));

    expect(props.onClose).toHaveBeenCalledTimes(3);
    expect(props.onDelete).not.toHaveBeenCalled();
    expect(props.onRename).not.toHaveBeenCalled();
  });

  it('closes on the Android back button, even from the delete confirmation', async () => {
    const { props, screenPromise } = renderSheet();
    const screen = await screenPromise;

    await fireEvent.press(screen.getByTestId('playlist-options-delete'));
    await fireEvent(screen.getByTestId('playlist-options-modal'), 'requestClose');

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(props.onDelete).not.toHaveBeenCalled();
  });

  it('resets the delete confirmation when reopened', async () => {
    const { props, screenPromise } = renderSheet();
    const screen = await screenPromise;

    await fireEvent.press(screen.getByTestId('playlist-options-delete'));
    expect(screen.getByTestId('playlist-options-confirm')).toBeTruthy();

    await screen.rerender(<PlaylistOptionsSheet {...props} visible={false} />);
    await screen.rerender(<PlaylistOptionsSheet {...props} visible={true} />);

    expect(screen.queryByTestId('playlist-options-confirm')).toBeNull();
    expect(screen.getByTestId('playlist-options-rename')).toBeTruthy();
  });

  it('renders nothing interactive when hidden', async () => {
    const { screenPromise } = renderSheet({ visible: false });
    const screen = await screenPromise;
    expect(screen.queryByTestId('playlist-options-rename')).toBeNull();
    expect(screen.queryByText('jawir')).toBeNull();
  });
});
