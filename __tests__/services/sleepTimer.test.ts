import { SleepTimer } from '@/services/audio/SleepTimer';

describe('SleepTimer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 12, 0, 0, 0));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('counts down minute timers and invokes onExpire when finished', () => {
    const onTick = jest.fn();
    const onExpire = jest.fn();
    const timer = new SleepTimer({ onTick, onExpire });

    timer.startMinutes(2);
    expect(onTick).toHaveBeenCalledWith(120_000, false);
    expect(onExpire).not.toHaveBeenCalled();

    jest.advanceTimersByTime(60_000);
    expect(onTick).toHaveBeenLastCalledWith(60_000, false);
    expect(onExpire).not.toHaveBeenCalled();

    jest.advanceTimersByTime(60_000);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(onTick).toHaveBeenLastCalledWith(null, false);
  });

  it('cancels active countdown without firing onExpire', () => {
    const onTick = jest.fn();
    const onExpire = jest.fn();
    const timer = new SleepTimer({ onTick, onExpire });

    timer.startMinutes(1);
    jest.advanceTimersByTime(15_000);
    timer.cancel();
    jest.advanceTimersByTime(90_000);

    expect(onExpire).not.toHaveBeenCalled();
    expect(onTick).toHaveBeenLastCalledWith(null, false);
  });

  it('fires onExpire once on track boundary in end-of-track mode', () => {
    const onTick = jest.fn();
    const onExpire = jest.fn();
    const timer = new SleepTimer({ onTick, onExpire });

    expect(timer.handleTrackBoundary()).toBe(false);

    timer.enableEndOfTrack();
    expect(timer.isEndOfTrackEnabled()).toBe(true);
    expect(onTick).toHaveBeenLastCalledWith(null, true);

    expect(timer.handleTrackBoundary()).toBe(true);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(timer.isEndOfTrackEnabled()).toBe(false);
    expect(timer.handleTrackBoundary()).toBe(false);
  });
});
