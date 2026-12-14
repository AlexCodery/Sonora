import { resolveMediaStoreDurationMs } from '@/services/library/libraryImporter';
import { formatDuration } from '@/utils/format';

jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-file-system', () => ({
  Directory: class {},
  File: class {},
  FileMode: {},
  Paths: { document: '' },
}));
jest.mock('expo-media-library', () => ({
  AssetField: {},
  MediaType: {},
  Query: class {},
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));

describe('resolveMediaStoreDurationMs', () => {
  it('preserves MediaStore millisecond durations without multiplying by 1000', () => {
    const durationMs = resolveMediaStoreDurationMs(226_011, undefined);
    expect(durationMs).toBe(226_011);
    expect(formatDuration(durationMs)).toBe('3:46');
    expect(formatDuration(durationMs)).not.toBe('62:46:51');
  });

  it('rounds fractional millisecond durations and falls back to parsed metadata when missing', () => {
    expect(resolveMediaStoreDurationMs(185_432.6, 200_000)).toBe(185_433);
    expect(resolveMediaStoreDurationMs(null, 194_500)).toBe(194_500);
    expect(resolveMediaStoreDurationMs(0, 194_500)).toBe(194_500);
    expect(resolveMediaStoreDurationMs(null, undefined)).toBe(0);
    expect(resolveMediaStoreDurationMs(-50, 0)).toBe(0);
  });
});
