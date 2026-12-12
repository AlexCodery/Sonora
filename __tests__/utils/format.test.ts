import { formatDuration, formatTrackCount, getGreeting, normalizeMetadataText } from '@/utils/format';

describe('format utilities', () => {
  it('formats durations across seconds, minutes, and hours', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(null)).toBe('0:00');
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
  });

  it('normalizes metadata text and track count labels', () => {
    expect(normalizeMetadataText('  ', 'Unknown Artist')).toBe('Unknown Artist');
    expect(normalizeMetadataText(' Sonora ', 'Unknown Artist')).toBe('Sonora');
    expect(formatTrackCount(1)).toBe('1 song');
    expect(formatTrackCount(4)).toBe('4 songs');
  });

  it('returns time-of-day greetings across morning, afternoon, evening, and late night', () => {
    expect(getGreeting(new Date(2026, 0, 1, 8, 0))).toBe('Good morning');
    expect(getGreeting(new Date(2026, 0, 1, 14, 30))).toBe('Good afternoon');
    expect(getGreeting(new Date(2026, 0, 1, 21, 0))).toBe('Good evening');
    expect(getGreeting(new Date(2026, 0, 1, 2, 0))).toBe('Good evening');
  });
});
