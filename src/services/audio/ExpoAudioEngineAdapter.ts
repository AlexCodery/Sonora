import {
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlaylist,
  type AudioPlaylistLoopMode,
  type AudioPlaylistStatus,
  type AudioSource,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import type { TrackRow } from '@/db';
import type { AudioEngineCallbacks, IAudioEngine } from './types';

function toAudioSource(track: TrackRow): AudioSource {
  return {
    uri: track.uri,
    name: track.title,
  };
}

function toLockScreenMetadata(track: TrackRow): AudioMetadata {
  return {
    title: track.title,
    artist: track.artist,
    albumTitle: track.album,
    artworkUrl: track.artworkUri ?? undefined,
  };
}

export class ExpoAudioEngineAdapter implements IAudioEngine {
  private playlist: AudioPlaylist | null = null;
  private lockScreenActive = false;
  private statusSubscription: { remove: () => void } | null = null;
  private trackChangedSubscription: { remove: () => void } | null = null;
  private listeners = new Set<AudioEngineCallbacks>();
  private sessionConfigured = false;

  async configureSession(): Promise<void> {
    if (this.sessionConfigured) return;

    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMixPersistent',
      allowsRecording: false,
      shouldRouteThroughEarpiece: false,
    });

    if (Platform.OS === 'android') {
      try {
        await requestNotificationPermissionsAsync();
      } catch {
        // Non-fatal: playback continues even if Android notification permission was not granted
      }
    }

    this.sessionConfigured = true;
  }

  private detachPlaylistListeners(): void {
    this.statusSubscription?.remove();
    this.statusSubscription = null;
    this.trackChangedSubscription?.remove();
    this.trackChangedSubscription = null;
  }

  private attachPlaylistListeners(playlist: AudioPlaylist): void {
    this.detachPlaylistListeners();

    this.statusSubscription = playlist.addListener(
      'playlistStatusUpdate',
      (status: AudioPlaylistStatus) => {
        const snapshot = {
          currentIndex: status.currentIndex,
          trackCount: status.trackCount,
          positionMs: Math.max(0, Math.round((status.currentTime || 0) * 1000)),
          durationMs: Math.max(0, Math.round((status.duration || 0) * 1000)),
          playing: Boolean(status.playing),
          isBuffering: Boolean(status.isBuffering),
          isLoaded: Boolean(status.isLoaded),
          didJustFinish: Boolean(status.didJustFinish),
        };
        for (const cb of this.listeners) {
          cb.onStatusUpdate(snapshot);
        }
      }
    );

    this.trackChangedSubscription = playlist.addListener(
      'trackChanged',
      (event: { previousIndex: number; currentIndex: number }) => {
        for (const cb of this.listeners) {
          cb.onTrackChanged(event);
        }
      }
    );
  }

  async loadQueue(
    tracks: TrackRow[],
    startIndex: number,
    options: { autoPlay: boolean; loopMode: AudioPlaylistLoopMode; initialPositionMs?: number }
  ): Promise<void> {
    await this.configureSession();

    // Dispose any prior playlist cleanly so Android only ever owns one active MediaSession
    if (this.playlist) {
      this.detachPlaylistListeners();
      try {
        if (this.lockScreenActive) {
          this.playlist.clearLockScreenControls();
        }
      } catch {
        // Ignore teardown errors
      }
      this.playlist.destroy();
      this.playlist = null;
      this.lockScreenActive = false;
    }

    if (tracks.length === 0) {
      return;
    }

    const safeIndex = Math.max(0, Math.min(startIndex, tracks.length - 1));
    const startTrack = tracks[safeIndex];
    if (startTrack.uri.startsWith('file://')) {
      const targetFile = new File(startTrack.uri);
      if (!targetFile.exists) {
        throw new Error(
          'Audio file is missing from device storage. Re-import or remove it from your library.'
        );
      }
    }

    const sources = tracks.map(toAudioSource);

    const playlist = createAudioPlaylist({
      sources,
      updateInterval: 500,
      loop: options.loopMode,
    });

    this.playlist = playlist;
    this.attachPlaylistListeners(playlist);

    if (safeIndex > 0) {
      playlist.skipTo(safeIndex);
    }

    if (options.initialPositionMs && options.initialPositionMs > 0) {
      try {
        await playlist.seekTo(options.initialPositionMs / 1000);
      } catch {
        // Initial seek can fail before native decoder finishes preparing; non-fatal
      }
    }

    this.updateLockScreen(tracks[safeIndex], tracks.length > 1);

    if (options.autoPlay) {
      playlist.play();
    }
  }

  play(): void {
    this.playlist?.play();
  }

  pause(): void {
    this.playlist?.pause();
  }

  next(): void {
    this.playlist?.next();
  }

  previous(): void {
    this.playlist?.previous();
  }

  skipTo(index: number): void {
    this.playlist?.skipTo(index);
  }

  async seekTo(positionMs: number): Promise<void> {
    if (!this.playlist) return;
    await this.playlist.seekTo(Math.max(0, positionMs) / 1000);
  }

  setLoopMode(loopMode: AudioPlaylistLoopMode): void {
    if (this.playlist) {
      this.playlist.loop = loopMode;
    }
  }

  setVolume(volume: number): void {
    if (this.playlist) {
      this.playlist.volume = Math.max(0, Math.min(1, volume));
    }
  }

  addTrack(track: TrackRow): void {
    this.playlist?.add(toAudioSource(track));
  }

  insertTrack(track: TrackRow, index: number): void {
    this.playlist?.insert(toAudioSource(track), index);
  }

  removeTrack(index: number): void {
    this.playlist?.remove(index);
  }

  clearQueue(): void {
    if (!this.playlist) return;
    try {
      if (this.lockScreenActive) {
        this.playlist.clearLockScreenControls();
        this.lockScreenActive = false;
      }
    } catch {
      // Ignore cleanup issues
    }
    this.playlist.clear();
  }

  updateLockScreen(track: TrackRow | null, hasMultipleTracks: boolean): void {
    if (!this.playlist) return;

    if (!track) {
      if (this.lockScreenActive) {
        this.playlist.clearLockScreenControls();
        this.lockScreenActive = false;
      }
      return;
    }

    const metadata = toLockScreenMetadata(track);
    try {
      if (!this.lockScreenActive) {
        this.playlist.setActiveForLockScreen(true, metadata, {
          showNextTrack: hasMultipleTracks,
          showPreviousTrack: hasMultipleTracks,
          showSeekForward: true,
          showSeekBackward: true,
          seekForwardIntervalSeconds: 10,
          seekBackwardIntervalSeconds: 10,
        });
        this.lockScreenActive = true;
      } else {
        this.playlist.updateLockScreenMetadata(metadata);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to update lock-screen media controls.';
      for (const cb of this.listeners) {
        cb.onError?.(message);
      }
    }
  }

  subscribe(callbacks: AudioEngineCallbacks): () => void {
    this.listeners.add(callbacks);
    return () => {
      this.listeners.delete(callbacks);
    };
  }

  destroy(): void {
    this.detachPlaylistListeners();
    if (this.playlist) {
      try {
        if (this.lockScreenActive) {
          this.playlist.clearLockScreenControls();
        }
      } catch {
        // Ignore teardown issues
      }
      this.playlist.destroy();
      this.playlist = null;
      this.lockScreenActive = false;
    }
    this.listeners.clear();
  }
}
