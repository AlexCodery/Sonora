import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import {
  AssetField,
  getPermissionsAsync,
  MediaType,
  Query,
  requestPermissionsAsync,
} from 'expo-media-library';

import {
  deleteTrack,
  getAllTrackUris,
  isArtworkReferenced,
  upsertTracks,
  type SonoraDatabase,
  type TrackRow,
  type UpsertTrackInput,
} from '@/db';
import {
  isSupportedAudioFilename,
  parseAudioMetadata,
  type ParsedArtwork,
  type RandomAccessReader,
} from './audioMetadataParser';

export interface ImportResult {
  status: 'success' | 'canceled' | 'permission_denied' | 'error';
  importedCount: number;
  skippedCount: number;
  canAskAgain?: boolean;
  errorMessage?: string;
}

export interface ScanProgress {
  processed: number;
  totalEstimate?: number;
}

function getMusicDirectory(): Directory {
  const dir = new Directory(Paths.document, 'music');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function getArtworkDirectory(): Directory {
  const dir = new Directory(Paths.document, 'artwork');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'audio_track.mp3';
}

function createFileReader(file: File): RandomAccessReader {
  const size = Math.max(0, file.size || 0);
  return {
    size,
    async readAt(offset: number, length: number): Promise<Uint8Array> {
      const handle = file.open(FileMode.ReadOnly);
      try {
        handle.offset = offset;
        return await handle.readBytes(length);
      } finally {
        handle.close();
      }
    },
  };
}

async function cacheArtwork(
  artwork: ParsedArtwork | undefined,
  seedKey: string
): Promise<string | null> {
  if (!artwork || artwork.bytes.length === 0) return null;
  try {
    const ext = artwork.mimeType.includes('png') ? 'png' : 'jpg';
    const artDir = getArtworkDirectory();
    const targetFile = new File(artDir, `art_${hashString(seedKey)}.${ext}`);
    if (!targetFile.exists) {
      targetFile.create({ intermediates: true, overwrite: true });
      await targetFile.write(artwork.bytes);
    }
    return targetFile.uri;
  } catch {
    return null;
  }
}

async function safeParseMetadata(file: File, filename: string) {
  try {
    if (!file.exists || file.size <= 0) {
      return await parseAudioMetadata({ size: 0, readAt: async () => new Uint8Array(0) }, filename);
    }
    const reader = createFileReader(file);
    return await parseAudioMetadata(reader, filename);
  } catch {
    return await parseAudioMetadata({ size: 0, readAt: async () => new Uint8Array(0) }, filename);
  }
}

/**
 * Opens Android's SAF document picker to import local audio files into app-managed storage.
 */
export async function importFromDocumentPicker(db: SonoraDatabase): Promise<ImportResult> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: ['audio/*', 'application/ogg', 'application/x-flac'],
      multiple: true,
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { status: 'canceled', importedCount: 0, skippedCount: 0 };
    }

    const musicDir = getMusicDirectory();
    const toUpsert: UpsertTrackInput[] = [];
    let skippedCount = 0;

    for (const asset of result.assets) {
      if (!isSupportedAudioFilename(asset.name, asset.mimeType)) {
        skippedCount += 1;
        continue;
      }

      const sourceFile = new File(asset.uri);
      if (!sourceFile.exists) {
        skippedCount += 1;
        continue;
      }

      const cleanName = sanitizeFilename(asset.name);
      const uniquePrefix = hashString(`${asset.name}:${asset.size ?? sourceFile.size}`);
      const destFile = new File(musicDir, `${uniquePrefix}_${cleanName}`);

      if (!destFile.exists) {
        await sourceFile.copy(destFile);
      }

      const meta = await safeParseMetadata(destFile, asset.name);
      const artSeed = meta.album && meta.artist ? `${meta.album}:${meta.artist}` : destFile.uri;
      const artworkUri = await cacheArtwork(meta.artwork, artSeed);

      // Remove temporary DocumentPicker cache copy once safely persisted in Paths.document/music
      if (sourceFile.uri !== destFile.uri) {
        try {
          if (sourceFile.exists) {
            sourceFile.delete();
          }
        } catch {
          // Non-fatal: Android cache directory is purged by OS when needed
        }
      }

      toUpsert.push({
        uri: destFile.uri,
        sourceType: 'imported',
        title: meta.title || asset.name,
        artist: meta.artist,
        album: meta.album,
        albumArtist: meta.albumArtist ?? null,
        durationMs: meta.durationMs ?? 0,
        trackNumber: meta.trackNumber ?? null,
        genre: meta.genre ?? null,
        year: meta.year ?? null,
        artworkUri,
        mimeType: asset.mimeType ?? null,
        fileSize: asset.size ?? destFile.size ?? null,
      });
    }

    const importedCount = upsertTracks(db, toUpsert);
    return {
      status: 'success',
      importedCount,
      skippedCount,
    };
  } catch (error) {
    return {
      status: 'error',
      importedCount: 0,
      skippedCount: 0,
      errorMessage: error instanceof Error ? error.message : 'Failed to import audio files.',
    };
  }
}

/**
 * Resolves track duration in milliseconds from an expo-media-library AssetInfo record, falling
 * back to metadata parsed from the file header.
 *
 * `expo-media-library` v58 (`next`) already returns `AssetInfo.duration` in milliseconds on both
 * Android (`MediaStore.MediaColumns.DURATION`) and iOS (`Int(duration * 1000)`), so multiplying by
 * 1000 again inflates durations by 1000x.
 */
export function resolveMediaStoreDurationMs(
  infoDuration: number | null | undefined,
  parsedDurationMs?: number
): number {
  if (typeof infoDuration === 'number' && Number.isFinite(infoDuration) && infoDuration > 0) {
    return Math.round(infoDuration);
  }
  if (
    typeof parsedDurationMs === 'number' &&
    Number.isFinite(parsedDurationMs) &&
    parsedDurationMs > 0
  ) {
    return Math.round(parsedDurationMs);
  }
  return 0;
}

/**
 * Checks or requests Android READ_MEDIA_AUDIO permission and scans device MediaStore audio assets.
 */
export async function scanDeviceAudioLibrary(
  db: SonoraDatabase,
  onProgress?: (progress: ScanProgress) => void
): Promise<ImportResult> {
  try {
    let permission = await getPermissionsAsync(false, ['audio']);
    if (!permission.granted && permission.canAskAgain) {
      permission = await requestPermissionsAsync(false, ['audio']);
    }

    if (!permission.granted) {
      return {
        status: 'permission_denied',
        importedCount: 0,
        skippedCount: 0,
        canAskAgain: permission.canAskAgain,
      };
    }

    const existingUris = getAllTrackUris(db);
    const pageSize = 150;
    let offset = 0;
    let importedCount = 0;
    let skippedCount = 0;

    while (true) {
      const assets = await new Query()
        .eq(AssetField.MEDIA_TYPE, MediaType.AUDIO)
        .limit(pageSize)
        .offset(offset)
        .exe();

      if (assets.length === 0) {
        break;
      }

      const batch: UpsertTrackInput[] = [];

      for (const asset of assets) {
        try {
          if (existingUris.has(asset.id)) {
            skippedCount += 1;
            continue;
          }

          const info = await asset.getInfo();
          if (existingUris.has(info.uri) || !isSupportedAudioFilename(info.filename)) {
            skippedCount += 1;
            continue;
          }

          const file = new File(info.uri);
          const meta = await safeParseMetadata(file, info.filename);
          const artSeed = meta.album && meta.artist ? `${meta.album}:${meta.artist}` : info.uri;
          const artworkUri = await cacheArtwork(meta.artwork, artSeed);

          const durationMs = resolveMediaStoreDurationMs(info.duration, meta.durationMs);

          batch.push({
            uri: info.uri,
            sourceType: 'mediastore',
            title: meta.title || info.filename,
            artist: meta.artist,
            album: meta.album,
            albumArtist: meta.albumArtist ?? null,
            durationMs,
            trackNumber: meta.trackNumber ?? null,
            genre: meta.genre ?? null,
            year: meta.year ?? null,
            artworkUri,
            fileSize: file.exists ? file.size : null,
          });
        } catch {
          skippedCount += 1;
        }
      }

      importedCount += upsertTracks(db, batch);
      offset += assets.length;
      onProgress?.({ processed: offset });

      if (assets.length < pageSize) {
        break;
      }
    }

    return {
      status: 'success',
      importedCount,
      skippedCount,
    };
  } catch (error) {
    return {
      status: 'error',
      importedCount: 0,
      skippedCount: 0,
      errorMessage:
        error instanceof Error ? error.message : 'Unable to scan device audio library.',
    };
  }
}

/**
 * Deletes a track from SQLite and removes app-managed audio files imported via document picker.
 */
export function removeTrackFromLibrary(db: SonoraDatabase, track: TrackRow): void {
  deleteTrack(db, track.id);
  if (track.sourceType === 'imported') {
    try {
      const musicDir = getMusicDirectory();
      if (track.uri.startsWith(musicDir.uri)) {
        const file = new File(track.uri);
        if (file.exists) {
          file.delete();
        }
      }
    } catch {
      // File cleanup failure should not block library metadata removal
    }
  }
  if (track.artworkUri) {
    try {
      const artDir = getArtworkDirectory();
      if (
        track.artworkUri.startsWith(artDir.uri) &&
        !isArtworkReferenced(db, track.artworkUri)
      ) {
        const artFile = new File(track.artworkUri);
        if (artFile.exists) {
          artFile.delete();
        }
      }
    } catch {
      // Artwork cleanup failure should not block library metadata removal
    }
  }
}
