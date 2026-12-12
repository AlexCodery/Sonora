import {
  clampRatio,
  formatSleepTimerLabel,
  positionFromRatio,
  progressRatio,
  ratioFromOffset,
  SEEK_STEP_MS,
  steppedPosition,
} from '@/components/player/seekMath';

describe('seekMath helpers', () => {
  it('clamps ratios safely including non-finite values', () => {
    expect(clampRatio(-0.4)).toBe(0);
    expect(clampRatio(0.5)).toBe(0.5);
    expect(clampRatio(1.8)).toBe(1);
    expect(clampRatio(Number.NaN)).toBe(0);
    expect(clampRatio(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('converts offsets, positions, and ratios cleanly', () => {
    expect(ratioFromOffset(50, 200)).toBe(0.25);
    expect(ratioFromOffset(10, 0)).toBe(0);

    expect(progressRatio(30_000, 120_000)).toBe(0.25);
    expect(progressRatio(10_000, 0)).toBe(0);

    expect(positionFromRatio(0.5, 200_000)).toBe(100_000);
    expect(positionFromRatio(0.5, 0)).toBe(0);
  });

  it('computes accessibility stepped seek positions within bounds', () => {
    expect(steppedPosition(20_000, 100_000, 1)).toBe(20_000 + SEEK_STEP_MS);
    expect(steppedPosition(95_000, 100_000, 1)).toBe(100_000);
    expect(steppedPosition(4_000, 100_000, -1)).toBe(0);
    expect(steppedPosition(5_000, 0, -1)).toBe(0);
  });

  it('formats sleep timer countdowns and end-of-track mode', () => {
    expect(formatSleepTimerLabel(null, false)).toBeNull();
    expect(formatSleepTimerLabel(0, false)).toBeNull();
    expect(formatSleepTimerLabel(null, true)).toBe('End of track');
    expect(formatSleepTimerLabel(500, false)).toBe('0:01');
    expect(formatSleepTimerLabel(90_000, false)).toBe('1:30');
  });
});
