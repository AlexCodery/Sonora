import type { AudioPlaylistLoopMode } from 'expo-audio';

import type { RepeatMode, TrackRow } from '@/db';

export interface EngineStatusSnapshot {
  currentIndex: number;
  trackCount: number;
  positionMs: number;
  durationMs: number;
  playing: boolean;
  isBuffering: boolean;
  isLoaded: boolean;
  didJustFinish: boolean;
}

export interface EngineTrackChangedEvent {
  previousIndex: number;
  currentIndex: number;
}

export interface LockScreenTrackMetadata {
  title: string;
  artist: string;
  albumTitle: string;
  artworkUrl?: string;
}

export interface AudioEngineCallbacks {
  onStatusUpdate: (status: EngineStatusSnapshot) => void;
  onTrackChanged: (event: EngineTrackChangedEvent) => void;
  onError?: (message: string) => void;
}

export interface IAudioEngine {
  configureSession(): Promise<void>;
  loadQueue(
    tracks: TrackRow[],
    startIndex: number,
    options: { autoPlay: boolean; loopMode: AudioPlaylistLoopMode; initialPositionMs?: number }
  ): Promise<void>;
  play(): void;
  pause(): void;
  next(): void;
  previous(): void;
  skipTo(index: number): void;
  seekTo(positionMs: number): Promise<void>;
  setLoopMode(loopMode: AudioPlaylistLoopMode): void;
  setVolume(volume: number): void;
  addTrack(track: TrackRow): void;
  insertTrack(track: TrackRow, index: number): void;
  removeTrack(index: number): void;
  clearQueue(): void;
  updateLockScreen(track: TrackRow | null, hasMultipleTracks: boolean): void;
  subscribe(callbacks: AudioEngineCallbacks): () => void;
  destroy(): void;
}

export type PlaybackRepeatMode = RepeatMode;
