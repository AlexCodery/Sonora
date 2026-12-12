export interface ParsedArtwork {
  mimeType: string;
  bytes: Uint8Array;
}

export interface ParsedAudioMetadata {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  trackNumber?: number;
  genre?: string;
  year?: number;
  durationMs?: number;
  artwork?: ParsedArtwork;
}

export interface RandomAccessReader {
  size: number;
  readAt(offset: number, length: number): Promise<Uint8Array>;
}

const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.m4a',
  '.aac',
  '.wav',
  '.ogg',
  '.opus',
  '.webm',
  '.wma',
  '.amr',
]);

export function isSupportedAudioFilename(filename: string, mimeType?: string | null): boolean {
  if (mimeType && mimeType.startsWith('audio/')) {
    return true;
  }
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx === -1) return false;
  return SUPPORTED_AUDIO_EXTENSIONS.has(filename.slice(dotIdx).toLowerCase());
}

/**
 * Derives clean fallback title/artist/trackNumber from a filename when embedded tags are absent.
 */
export function parseFilenameFallback(filename: string): {
  title: string;
  artist?: string;
  trackNumber?: number;
} {
  const withoutExt = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  if (!withoutExt) {
    return { title: 'Untitled Track' };
  }

  let working = withoutExt;
  let trackNumber: number | undefined;

  const trackPrefixMatch = working.match(/^(\d{1,3})\s*[.\-)\]]\s*(.+)$/);
  if (trackPrefixMatch) {
    const parsedNum = Number.parseInt(trackPrefixMatch[1], 10);
    if (Number.isFinite(parsedNum) && parsedNum > 0 && parsedNum < 1000) {
      trackNumber = parsedNum;
      working = trackPrefixMatch[2].trim();
    }
  }

  const dashParts = working.split(/\s+-\s+/);
  if (dashParts.length >= 2) {
    const artist = dashParts[0].trim();
    const title = dashParts.slice(1).join(' - ').trim();
    if (artist && title) {
      return { title, artist, trackNumber };
    }
  }

  return { title: working, trackNumber };
}

function readUInt24BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2];
}

function readUInt32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUInt32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readSynchsafe32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function decodeAscii(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function decodeLatin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === 0) break;
    out += String.fromCharCode(bytes[i]);
  }
  return out.trim();
}

function decodeUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    const clean = trimTrailingNulls(bytes, 1);
    return new TextDecoder('utf-8').decode(clean).replace(/\0+$/, '').trim();
  }
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b1 = bytes[i++];
    if (b1 === 0) break;
    if (b1 < 0x80) {
      out += String.fromCharCode(b1);
    } else if ((b1 & 0xe0) === 0xc0 && i < bytes.length) {
      const b2 = bytes[i++];
      out += String.fromCharCode(((b1 & 0x1f) << 6) | (b2 & 0x3f));
    } else if ((b1 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      out += String.fromCharCode(((b1 & 0x0f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f));
    } else if ((b1 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const b4 = bytes[i++];
      const cp =
        ((b1 & 0x07) << 18) | ((b2 & 0x3f) << 12) | ((b3 & 0x3f) << 6) | (b4 & 0x3f);
      out += String.fromCodePoint(cp);
    }
  }
  return out.trim();
}

function decodeUtf16(bytes: Uint8Array, bigEndianDefault = false): string {
  if (bytes.length < 2) return '';
  let offset = 0;
  let bigEndian = bigEndianDefault;

  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    bigEndian = false;
    offset = 2;
  } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    bigEndian = true;
    offset = 2;
  }

  let out = '';
  for (let i = offset; i + 1 < bytes.length; i += 2) {
    const codeUnit = bigEndian
      ? (bytes[i] << 8) | bytes[i + 1]
      : bytes[i] | (bytes[i + 1] << 8);
    if (codeUnit === 0) break;
    out += String.fromCharCode(codeUnit);
  }
  return out.trim();
}

function trimTrailingNulls(bytes: Uint8Array, width: 1 | 2): Uint8Array {
  let end = bytes.length;
  if (width === 1) {
    while (end > 0 && bytes[end - 1] === 0) end -= 1;
  } else {
    while (end >= 2 && bytes[end - 1] === 0 && bytes[end - 2] === 0) end -= 2;
  }
  return bytes.subarray(0, end);
}

function decodeId3Text(encoding: number, payload: Uint8Array): string {
  switch (encoding) {
    case 0:
      return decodeLatin1(payload);
    case 1:
      return decodeUtf16(payload, false);
    case 2:
      return decodeUtf16(payload, true);
    case 3:
    default:
      return decodeUtf8(payload);
  }
}

function findNullTerminator(bytes: Uint8Array, start: number, encoding: number): number {
  const isTwoByte = encoding === 1 || encoding === 2;
  if (!isTwoByte) {
    for (let i = start; i < bytes.length; i += 1) {
      if (bytes[i] === 0) return i;
    }
    return bytes.length;
  }
  for (let i = start; i + 1 < bytes.length; i += 2) {
    if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
  }
  return bytes.length;
}

function parsePositiveIntPrefix(raw: string): number | undefined {
  const match = raw.match(/\d+/);
  if (!match) return undefined;
  const parsed = Number.parseInt(match[0], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseYear(raw: string): number | undefined {
  const match = raw.match(/\b(19\d{2}|20\d{2})\b/);
  if (!match) return undefined;
  return Number.parseInt(match[1], 10);
}

function inferImageMimeType(bytes: Uint8Array, declaredMime?: string): string {
  if (declaredMime && declaredMime.includes('/')) {
    return declaredMime.toLowerCase();
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (declaredMime?.toUpperCase() === 'PNG') return 'image/png';
  return 'image/jpeg';
}

function applyTextTag(meta: ParsedAudioMetadata, key: string, value: string): void {
  const clean = value.trim();
  if (!clean) return;

  switch (key) {
    case 'TIT2':
    case 'TT2':
    case 'TITLE':
      meta.title ??= clean;
      break;
    case 'TPE1':
    case 'TP1':
    case 'ARTIST':
      meta.artist ??= clean;
      break;
    case 'TALB':
    case 'TAL':
    case 'ALBUM':
      meta.album ??= clean;
      break;
    case 'TPE2':
    case 'TP2':
    case 'ALBUMARTIST':
    case 'ALBUM ARTIST':
      meta.albumArtist ??= clean;
      break;
    case 'TRCK':
    case 'TRK':
    case 'TRACKNUMBER':
      meta.trackNumber ??= parsePositiveIntPrefix(clean);
      break;
    case 'TCON':
    case 'TCO':
    case 'GENRE':
      meta.genre ??= clean.replace(/^\(\d+\)/, '').trim() || clean;
      break;
    case 'TYER':
    case 'TDRC':
    case 'TYE':
    case 'DATE':
    case 'YEAR':
      meta.year ??= parseYear(clean);
      break;
    case 'TLEN': {
      const len = Number.parseInt(clean, 10);
      if (Number.isFinite(len) && len > 0) {
        meta.durationMs ??= len;
      }
      break;
    }
  }
}

function parseId3v2Frames(tagBytes: Uint8Array, versionMajor: number): ParsedAudioMetadata {
  const meta: ParsedAudioMetadata = {};
  let cursor = 10;

  // Extended header present
  if ((tagBytes[5] & 0x40) !== 0 && cursor + 4 <= tagBytes.length) {
    const extSize =
      versionMajor >= 4 ? readSynchsafe32(tagBytes, cursor) : readUInt32BE(tagBytes, cursor);
    cursor += versionMajor >= 4 ? extSize : extSize + 4;
  }

  const isV22 = versionMajor === 2;
  const headerLen = isV22 ? 6 : 10;

  while (cursor + headerLen <= tagBytes.length) {
    if (tagBytes[cursor] === 0) break;

    const frameId = decodeAscii(tagBytes, cursor, cursor + (isV22 ? 3 : 4));
    if (!/^[A-Z0-9]{3,4}$/.test(frameId)) break;

    const frameSize = isV22
      ? readUInt24BE(tagBytes, cursor + 3)
      : versionMajor >= 4
        ? readSynchsafe32(tagBytes, cursor + 4)
        : readUInt32BE(tagBytes, cursor + 4);

    cursor += headerLen;
    if (frameSize <= 0 || cursor + frameSize > tagBytes.length) break;

    const frameBody = tagBytes.subarray(cursor, cursor + frameSize);
    cursor += frameSize;

    if (frameId.startsWith('T') && frameId !== 'TXXX' && frameId !== 'TXX') {
      const encoding = frameBody[0];
      const text = decodeId3Text(encoding, frameBody.subarray(1));
      applyTextTag(meta, frameId, text);
    } else if ((frameId === 'APIC' || frameId === 'PIC') && !meta.artwork) {
      const encoding = frameBody[0];
      let pos = 1;
      let mimeType: string;

      if (frameId === 'PIC') {
        mimeType = decodeAscii(frameBody, pos, Math.min(pos + 3, frameBody.length));
        pos += 3;
      } else {
        const mimeEnd = findNullTerminator(frameBody, pos, 0);
        mimeType = decodeLatin1(frameBody.subarray(pos, mimeEnd));
        pos = mimeEnd + 1;
      }

      if (pos < frameBody.length) {
        pos += 1; // picture type byte
        const descEnd = findNullTerminator(frameBody, pos, encoding);
        pos = descEnd + (encoding === 1 || encoding === 2 ? 2 : 1);
        if (pos < frameBody.length) {
          const imageBytes = frameBody.slice(pos);
          if (imageBytes.length > 16) {
            meta.artwork = {
              mimeType: inferImageMimeType(imageBytes, mimeType),
              bytes: imageBytes,
            };
          }
        }
      }
    }
  }

  return meta;
}

function parseId3v1Footer(bytes: Uint8Array): ParsedAudioMetadata {
  if (bytes.length < 128) return {};
  const start = bytes.length - 128;
  if (decodeAscii(bytes, start, start + 3) !== 'TAG') return {};

  const meta: ParsedAudioMetadata = {};
  const title = decodeLatin1(bytes.subarray(start + 3, start + 33));
  const artist = decodeLatin1(bytes.subarray(start + 33, start + 63));
  const album = decodeLatin1(bytes.subarray(start + 63, start + 93));
  const year = decodeLatin1(bytes.subarray(start + 93, start + 97));

  if (title) meta.title = title;
  if (artist) meta.artist = artist;
  if (album) meta.album = album;
  if (year) meta.year = parseYear(year);

  if (bytes[start + 125] === 0 && bytes[start + 126] > 0) {
    meta.trackNumber = bytes[start + 126];
  }
  return meta;
}

function parseFlacBlocks(bytes: Uint8Array): ParsedAudioMetadata {
  const meta: ParsedAudioMetadata = {};
  let offset = 4; // skip 'fLaC'

  while (offset + 4 <= bytes.length) {
    const headerByte = bytes[offset];
    const isLast = (headerByte & 0x80) !== 0;
    const blockType = headerByte & 0x7f;
    const blockLength = readUInt24BE(bytes, offset + 1);
    offset += 4;

    if (offset + blockLength > bytes.length) break;
    const block = bytes.subarray(offset, offset + blockLength);
    offset += blockLength;

    if (blockType === 0 && block.length >= 18) {
      // STREAMINFO sampleRate (20 bits at byte 10..12) + totalSamples (36 bits at byte 13..17)
      const sampleRate = (block[10] << 12) | (block[11] << 4) | (block[12] >> 4);
      const totalSamplesHigh = block[13] & 0x0f;
      const totalSamplesLow = readUInt32BE(block, 14);
      const totalSamples = totalSamplesHigh * 0x100000000 + totalSamplesLow;
      if (sampleRate > 0 && totalSamples > 0) {
        meta.durationMs = Math.round((totalSamples / sampleRate) * 1000);
      }
    } else if (blockType === 4 && block.length >= 8) {
      let pos = 0;
      const vendorLen = readUInt32LE(block, pos);
      pos += 4 + vendorLen;
      if (pos + 4 <= block.length) {
        const commentCount = readUInt32LE(block, pos);
        pos += 4;
        for (let i = 0; i < commentCount && pos + 4 <= block.length; i += 1) {
          const entryLen = readUInt32LE(block, pos);
          pos += 4;
          if (pos + entryLen > block.length) break;
          const entry = decodeUtf8(block.subarray(pos, pos + entryLen));
          pos += entryLen;
          const eqIdx = entry.indexOf('=');
          if (eqIdx > 0) {
            const key = entry.slice(0, eqIdx).toUpperCase();
            const val = entry.slice(eqIdx + 1);
            applyTextTag(meta, key, val);
          }
        }
      }
    } else if (blockType === 6 && !meta.artwork && block.length >= 32) {
      let pos = 4; // skip picture type
      const mimeLen = readUInt32BE(block, pos);
      pos += 4;
      if (pos + mimeLen + 4 <= block.length) {
        const mimeType = decodeAscii(block, pos, pos + mimeLen);
        pos += mimeLen;
        const descLen = readUInt32BE(block, pos);
        pos += 4 + descLen + 16; // skip desc + width + height + depth + colors
        if (pos + 4 <= block.length) {
          const dataLen = readUInt32BE(block, pos);
          pos += 4;
          if (pos + dataLen <= block.length && dataLen > 16) {
            const imageBytes = block.slice(pos, pos + dataLen);
            meta.artwork = {
              mimeType: inferImageMimeType(imageBytes, mimeType),
              bytes: imageBytes,
            };
          }
        }
      }
    }

    if (isLast) break;
  }

  return meta;
}

function findMp4Boxes(
  bytes: Uint8Array,
  start: number,
  end: number,
  targetTypes: Set<string>
): { type: string; dataStart: number; end: number }[] {
  const results: { type: string; dataStart: number; end: number }[] = [];
  let cursor = start;

  while (cursor + 8 <= end) {
    const size = readUInt32BE(bytes, cursor);
    const type = decodeAscii(bytes, cursor + 4, cursor + 8);
    if (size < 8 || cursor + size > end) break;
    if (targetTypes.has(type)) {
      results.push({ type, dataStart: cursor + 8, end: cursor + size });
    }
    cursor += size;
  }
  return results;
}

function parseMp4Header(bytes: Uint8Array): ParsedAudioMetadata {
  const meta: ParsedAudioMetadata = {};
  const topBoxes = findMp4Boxes(bytes, 0, bytes.length, new Set(['moov']));
  if (topBoxes.length === 0) return meta;

  const moov = topBoxes[0];
  const moovChildren = findMp4Boxes(
    bytes,
    moov.dataStart,
    moov.end,
    new Set(['mvhd', 'udta'])
  );

  for (const child of moovChildren) {
    if (child.type === 'mvhd' && child.dataStart + 20 <= child.end) {
      const version = bytes[child.dataStart];
      if (version === 0) {
        const timescale = readUInt32BE(bytes, child.dataStart + 12);
        const duration = readUInt32BE(bytes, child.dataStart + 16);
        if (timescale > 0 && duration > 0) {
          meta.durationMs = Math.round((duration / timescale) * 1000);
        }
      }
    } else if (child.type === 'udta') {
      const metaBoxes = findMp4Boxes(bytes, child.dataStart, child.end, new Set(['meta']));
      for (const metaBox of metaBoxes) {
        // 'meta' has 4-byte version/flags prefix before child atoms
        const ilstBoxes = findMp4Boxes(
          bytes,
          metaBox.dataStart + 4,
          metaBox.end,
          new Set(['ilst'])
        );
        for (const ilst of ilstBoxes) {
          let cursor = ilst.dataStart;
          while (cursor + 8 <= ilst.end) {
            const atomSize = readUInt32BE(bytes, cursor);
            const atomType = decodeAscii(bytes, cursor + 4, cursor + 8);
            if (atomSize < 8 || cursor + atomSize > ilst.end) break;

            const dataAtoms = findMp4Boxes(
              bytes,
              cursor + 8,
              cursor + atomSize,
              new Set(['data'])
            );
            for (const dataAtom of dataAtoms) {
              if (dataAtom.dataStart + 8 > dataAtom.end) continue;
              const dataType = readUInt32BE(bytes, dataAtom.dataStart);
              const payload = bytes.subarray(dataAtom.dataStart + 8, dataAtom.end);

              if (atomType === '\xA9nam' && dataType === 1) {
                meta.title ??= decodeUtf8(payload);
              } else if (atomType === '\xA9ART' && dataType === 1) {
                meta.artist ??= decodeUtf8(payload);
              } else if (atomType === '\xA9alb' && dataType === 1) {
                meta.album ??= decodeUtf8(payload);
              } else if (atomType === 'aART' && dataType === 1) {
                meta.albumArtist ??= decodeUtf8(payload);
              } else if (atomType === '\xA9gen' && dataType === 1) {
                meta.genre ??= decodeUtf8(payload);
              } else if (atomType === '\xA9day' && dataType === 1) {
                meta.year ??= parseYear(decodeUtf8(payload));
              } else if (atomType === 'trkn' && payload.length >= 4) {
                const trackNum = (payload[2] << 8) | payload[3];
                if (trackNum > 0) meta.trackNumber ??= trackNum;
              } else if (atomType === 'covr' && !meta.artwork && payload.length > 16) {
                const declared = dataType === 14 ? 'image/png' : 'image/jpeg';
                const imageBytes = payload.slice();
                meta.artwork = {
                  mimeType: inferImageMimeType(imageBytes, declared),
                  bytes: imageBytes,
                };
              }
            }
            cursor += atomSize;
          }
        }
      }
    }
  }

  return meta;
}

const MAX_HEADER_TAG_BYTES = 2 * 1024 * 1024; // 2 MB cap keeps tag + cover art parsing safe on Android

/**
 * Parses metadata and embedded artwork from an audio file without loading large files completely.
 */
export async function parseAudioMetadata(
  reader: RandomAccessReader,
  filename: string
): Promise<ParsedAudioMetadata> {
  const fallback = parseFilenameFallback(filename);
  const headLen = Math.min(reader.size, 64);
  if (headLen < 4) {
    return fallback;
  }

  const head = await reader.readAt(0, headLen);
  let parsed: ParsedAudioMetadata = {};

  if (head.length >= 10 && decodeAscii(head, 0, 3) === 'ID3') {
    const versionMajor = head[3];
    const tagSize = readSynchsafe32(head, 6) + 10;
    const readLen = Math.min(reader.size, tagSize, MAX_HEADER_TAG_BYTES);
    const tagBytes = await reader.readAt(0, readLen);
    parsed = parseId3v2Frames(tagBytes, versionMajor);
  } else if (decodeAscii(head, 0, 4) === 'fLaC') {
    const readLen = Math.min(reader.size, MAX_HEADER_TAG_BYTES);
    const flacBytes = await reader.readAt(0, readLen);
    parsed = parseFlacBlocks(flacBytes);
  } else if (head.length >= 8 && decodeAscii(head, 4, 8) === 'ftyp') {
    const readLen = Math.min(reader.size, MAX_HEADER_TAG_BYTES);
    const mp4Bytes = await reader.readAt(0, readLen);
    parsed = parseMp4Header(mp4Bytes);
  }

  // Fallback to ID3v1 footer when title/artist/album were not found in header tags
  if ((!parsed.title || !parsed.artist || !parsed.album) && reader.size >= 128) {
    const footer = await reader.readAt(reader.size - 128, 128);
    const id3v1 = parseId3v1Footer(footer);
    parsed.title ??= id3v1.title;
    parsed.artist ??= id3v1.artist;
    parsed.album ??= id3v1.album;
    parsed.year ??= id3v1.year;
    parsed.trackNumber ??= id3v1.trackNumber;
  }

  return {
    ...parsed,
    title: parsed.title?.trim() || fallback.title,
    artist: parsed.artist?.trim() || fallback.artist,
    trackNumber: parsed.trackNumber ?? fallback.trackNumber,
  };
}
