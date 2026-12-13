/**
 * Test double for the parts of `expo-audio` used by ExpoAudioEngineAdapter.
 *
 * It models the native lifecycle that matters for overlapping playback:
 * - `destroy()` mirrors the Android implementation in expo-audio (AudioModule.kt, Function("destroy")):
 *   it clears lock-screen controls and unregisters the playlist, but does NOT pause or release the
 *   underlying ExoPlayer. A destroyed-but-unreleased playlist therefore keeps producing audio.
 * - `release()` (SharedObject) frees the native player, which stops audio for good.
 *
 * A playlist is "audible" when it is playing and has not been released.
 */
import type { AudioPlaylistLoopMode, AudioSource } from 'expo-audio';

type Listener = (payload: unknown) => void;

interface Deferred {
  resolve: () => void;
}

export const fakeAudioControl = {
  /** When set, setAudioModeAsync waits for this promise (simulates a slow first session setup). */
  sessionGate: null as Promise<void> | null,
  /** When true, playlist.seekTo() stays pending until resolved through `pendingSeeks`. */
  holdSeeks: false,
  pendingSeeks: [] as Deferred[],
  reset(): void {
    this.sessionGate = null;
    this.holdSeeks = false;
    this.pendingSeeks = [];
    FakeNativePlaylist.instances = [];
  },
};

export class FakeNativePlaylist {
  static instances: FakeNativePlaylist[] = [];

  readonly sources: AudioSource[];
  loop: AudioPlaylistLoopMode;
  volume = 1;
  currentIndex = 0;
  playing = false;
  destroyed = false;
  released = false;
  lockScreenActive = false;
  private listeners = new Map<string, Set<Listener>>();

  constructor(options: { sources?: AudioSource[]; loop?: AudioPlaylistLoopMode }) {
    this.sources = [...(options.sources ?? [])];
    this.loop = options.loop ?? 'none';
    FakeNativePlaylist.instances.push(this);
  }

  get currentUri(): string | null {
    const source = this.sources[this.currentIndex];
    return source && typeof source === 'object' && 'uri' in source ? (source.uri ?? null) : null;
  }

  get audible(): boolean {
    return this.playing && !this.released;
  }

  play(): void {
    // A released native object cannot produce sound.
    if (this.released) return;
    this.playing = true;
  }

  pause(): void {
    this.playing = false;
  }

  next(): void {
    this.currentIndex = Math.min(this.currentIndex + 1, this.sources.length - 1);
  }

  previous(): void {
    this.currentIndex = Math.max(this.currentIndex - 1, 0);
  }

  skipTo(index: number): void {
    this.currentIndex = index;
  }

  seekTo(_seconds: number): Promise<void> {
    if (!fakeAudioControl.holdSeeks) return Promise.resolve();
    return new Promise<void>((resolve) => {
      fakeAudioControl.pendingSeeks.push({ resolve });
    });
  }

  add(source: AudioSource): void {
    this.sources.push(source);
  }

  insert(source: AudioSource, index: number): void {
    this.sources.splice(index, 0, source);
  }

  remove(index: number): void {
    this.sources.splice(index, 1);
  }

  clear(): void {
    this.sources.length = 0;
    this.playing = false;
  }

  addListener(event: string, listener: Listener): { remove: () => void } {
    const set = this.listeners.get(event) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(event, set);
    return { remove: () => set.delete(listener) };
  }

  setActiveForLockScreen(active: boolean): void {
    this.lockScreenActive = active;
  }

  updateLockScreenMetadata(): void {}

  clearLockScreenControls(): void {
    this.lockScreenActive = false;
  }

  /** Mirrors Android expo-audio: unregisters + clears lock screen, but the player keeps running. */
  destroy(): void {
    this.destroyed = true;
    this.lockScreenActive = false;
  }

  /** SharedObject.release(): frees the native player. */
  release(): void {
    this.released = true;
    this.playing = false;
  }
}

export function setAudioModeAsync(): Promise<void> {
  return fakeAudioControl.sessionGate ?? Promise.resolve();
}

export async function requestNotificationPermissionsAsync(): Promise<{ granted: boolean }> {
  return { granted: true };
}

export function createAudioPlaylist(options: {
  sources?: AudioSource[];
  loop?: AudioPlaylistLoopMode;
}): FakeNativePlaylist {
  return new FakeNativePlaylist(options);
}

/** Playlists that still own a native player (not released). */
export function activePlaylists(): FakeNativePlaylist[] {
  return FakeNativePlaylist.instances.filter((p) => !p.released);
}

/** Playlists currently producing sound. */
export function audiblePlaylists(): FakeNativePlaylist[] {
  return FakeNativePlaylist.instances.filter((p) => p.audible);
}
