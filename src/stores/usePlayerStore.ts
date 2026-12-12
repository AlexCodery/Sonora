import { create } from 'zustand';

import type { RepeatMode, TrackRow } from '@/db';

export interface PlayerStoreState {
  currentTrack: TrackRow | null;
  queue: TrackRow[];
  originalQueue: TrackRow[];
  currentIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  isLoaded: boolean;
  positionMs: number;
  durationMs: number;
  shuffleEnabled: boolean;
  repeatMode: RepeatMode;
  sleepTimerRemainingMs: number | null;
  sleepTimerEndOfTrack: boolean;
  error: string | null;
  isRestored: boolean;
  setStateSlice: (partial: Partial<Omit<PlayerStoreState, 'setStateSlice' | 'reset'>>) => void;
  reset: () => void;
}

const INITIAL_STATE = {
  currentTrack: null,
  queue: [] as TrackRow[],
  originalQueue: [] as TrackRow[],
  currentIndex: 0,
  isPlaying: false,
  isBuffering: false,
  isLoaded: false,
  positionMs: 0,
  durationMs: 0,
  shuffleEnabled: false,
  repeatMode: 'off' as RepeatMode,
  sleepTimerRemainingMs: null as number | null,
  sleepTimerEndOfTrack: false,
  error: null as string | null,
  isRestored: false,
};

export const usePlayerStore = create<PlayerStoreState>((set) => ({
  ...INITIAL_STATE,
  setStateSlice: (partial) => set((state) => ({ ...state, ...partial })),
  reset: () => set({ ...INITIAL_STATE }),
}));
