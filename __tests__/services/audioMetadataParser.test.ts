import {
  isSupportedAudioFilename,
  parseAudioMetadata,
  parseFilenameFallback,
  type RandomAccessReader,
} from '@/services/library/audioMetadataParser';

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function asciiBytes(str: string): Uint8Array {
  return Uint8Array.from([...str].map((ch) => ch.charCodeAt(0)));
}

function encodeSynchsafe32(value: number): Uint8Array {
  return new Uint8Array([
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f,
  ]);
}

function encodeUInt32BE(value: number): Uint8Array {
  return new Uint8Array([
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ]);
}

function encodeUInt32LE(value: number): Uint8Array {
  return new Uint8Array([
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff,
  ]);
}

function encodeUInt24BE(value: number): Uint8Array {
  return new Uint8Array([(value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff]);
}

function makeMemoryReader(bytes: Uint8Array): RandomAccessReader {
  return {
    size: bytes.length,
    async readAt(offset: number, length: number) {
      return bytes.slice(offset, Math.min(bytes.length, offset + length));
    },
  };
}

function buildId3v23TextFrame(id: string, text: string): Uint8Array {
  const utf8 = new TextEncoder().encode(text);
  const body = concatBytes(new Uint8Array([3]), utf8);
  return concatBytes(asciiBytes(id), encodeUInt32BE(body.length), new Uint8Array([0, 0]), body);
}

describe('audioMetadataParser', () => {
  it('detects supported audio extensions and mime types', () => {
    expect(isSupportedAudioFilename('song.mp3')).toBe(true);
    expect(isSupportedAudioFilename('track.FLAC')).toBe(true);
    expect(isSupportedAudioFilename('voice.m4a')).toBe(true);
    expect(isSupportedAudioFilename('cover.jpg')).toBe(false);
    expect(isSupportedAudioFilename('unknown', 'audio/mpeg')).toBe(true);
  });

  it('derives clean filename fallbacks', () => {
    expect(parseFilenameFallback('03 - Kira Sol - Night Drive.mp3')).toEqual({
      trackNumber: 3,
      artist: 'Kira Sol',
      title: 'Night Drive',
    });
    expect(parseFilenameFallback('07. morning_rain.flac')).toEqual({
      trackNumber: 7,
      title: 'morning rain',
    });
  });

  it('parses ID3v2.3 text frames and embedded APIC artwork', async () => {
    const fakePng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 1, 2, 3,
    ]);
    const apicBody = concatBytes(
      new Uint8Array([0]), // encoding latin1
      asciiBytes('image/png'),
      new Uint8Array([0]), // null terminator for mime
      new Uint8Array([3]), // front cover
      new Uint8Array([0]), // empty description
      fakePng
    );
    const apicFrame = concatBytes(
      asciiBytes('APIC'),
      encodeUInt32BE(apicBody.length),
      new Uint8Array([0, 0]),
      apicBody
    );

    const frames = concatBytes(
      buildId3v23TextFrame('TIT2', 'Forest Canopy'),
      buildId3v23TextFrame('TPE1', 'Moss & Mist'),
      buildId3v23TextFrame('TALB', 'Evergreen'),
      buildId3v23TextFrame('TRCK', '4/10'),
      buildId3v23TextFrame('TDRC', '2025'),
      apicFrame
    );

    const id3Header = concatBytes(
      asciiBytes('ID3'),
      new Uint8Array([3, 0, 0]),
      encodeSynchsafe32(frames.length)
    );
    const fileBytes = concatBytes(id3Header, frames, new Uint8Array(128));

    const meta = await parseAudioMetadata(makeMemoryReader(fileBytes), 'fallback.mp3');
    expect(meta.title).toBe('Forest Canopy');
    expect(meta.artist).toBe('Moss & Mist');
    expect(meta.album).toBe('Evergreen');
    expect(meta.trackNumber).toBe(4);
    expect(meta.year).toBe(2025);
    expect(meta.artwork?.mimeType).toBe('image/png');
    expect(Array.from(meta.artwork?.bytes ?? [])).toEqual(Array.from(fakePng));
  });

  it('parses ID3v1 footer tags when header tags are absent', async () => {
    const body = new Uint8Array(256);
    const tag = new Uint8Array(128);
    tag.set(asciiBytes('TAG'), 0);
    tag.set(asciiBytes('Old Tape'), 3);
    tag.set(asciiBytes('Mono Band'), 33);
    tag.set(asciiBytes('Sessions'), 63);
    tag.set(asciiBytes('1998'), 93);
    tag[125] = 0;
    tag[126] = 9;

    const full = concatBytes(body, tag);
    const meta = await parseAudioMetadata(makeMemoryReader(full), 'unknown.mp3');
    expect(meta).toMatchObject({
      title: 'Old Tape',
      artist: 'Mono Band',
      album: 'Sessions',
      year: 1998,
      trackNumber: 9,
    });
  });

  it('parses FLAC STREAMINFO duration, Vorbis comments, and embedded picture', async () => {
    // STREAMINFO: 44100 Hz, 441000 samples => 10,000 ms
    const streamInfo = new Uint8Array(34);
    const sampleRate = 44100;
    const totalSamples = 441000;
    streamInfo[10] = (sampleRate >> 12) & 0xff;
    streamInfo[11] = (sampleRate >> 4) & 0xff;
    streamInfo[12] = (sampleRate & 0x0f) << 4;
    streamInfo[13] = 0;
    streamInfo.set(encodeUInt32BE(totalSamples), 14);

    const comments = ['TITLE=Glass River', 'ARTIST=Sora', 'ALBUM=Drift', 'TRACKNUMBER=2'];
    const vendor = asciiBytes('sonora');
    const commentChunks = [
      encodeUInt32LE(vendor.length),
      vendor,
      encodeUInt32LE(comments.length),
    ];
    for (const c of comments) {
      const encoded = new TextEncoder().encode(c);
      commentChunks.push(encodeUInt32LE(encoded.length), encoded);
    }
    const vorbisBlock = concatBytes(...commentChunks);

    const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    const mime = asciiBytes('image/jpeg');
    const picBlock = concatBytes(
      encodeUInt32BE(3),
      encodeUInt32BE(mime.length),
      mime,
      encodeUInt32BE(0), // desc
      new Uint8Array(16), // dims
      encodeUInt32BE(fakeJpg.length),
      fakeJpg
    );

    const flacFile = concatBytes(
      asciiBytes('fLaC'),
      new Uint8Array([0]),
      encodeUInt24BE(streamInfo.length),
      streamInfo,
      new Uint8Array([4]),
      encodeUInt24BE(vorbisBlock.length),
      vorbisBlock,
      new Uint8Array([0x80 | 6]),
      encodeUInt24BE(picBlock.length),
      picBlock
    );

    const meta = await parseAudioMetadata(makeMemoryReader(flacFile), '01_raw.flac');
    expect(meta.title).toBe('Glass River');
    expect(meta.artist).toBe('Sora');
    expect(meta.album).toBe('Drift');
    expect(meta.trackNumber).toBe(2);
    expect(meta.durationMs).toBe(10000);
    expect(meta.artwork?.mimeType).toBe('image/jpeg');
  });

  it('parses MP4/M4A mvhd duration, ilst atoms, and covr artwork', async () => {
    const makeBox = (typeBytes: Uint8Array, payload: Uint8Array) =>
      concatBytes(encodeUInt32BE(8 + payload.length), typeBytes, payload);

    const makeTextAtom = (atomFourCc: number[], value: string) => {
      const encoded = new TextEncoder().encode(value);
      const dataPayload = concatBytes(
        encodeUInt32BE(1), // UTF-8 data type
        encodeUInt32BE(0),
        encoded
      );
      return makeBox(new Uint8Array(atomFourCc), makeBox(asciiBytes('data'), dataPayload));
    };

    const ftypBox = makeBox(asciiBytes('ftyp'), asciiBytes('M4A \0\0\0\0'));

    // mvhd: 1000 timescale, 15000 duration => 15,000 ms
    const mvhdPayload = new Uint8Array(24);
    mvhdPayload.set(encodeUInt32BE(1000), 12);
    mvhdPayload.set(encodeUInt32BE(15000), 16);
    const mvhdBox = makeBox(asciiBytes('mvhd'), mvhdPayload);

    const trknData = concatBytes(
      encodeUInt32BE(0),
      encodeUInt32BE(0),
      new Uint8Array([0, 0, 0, 5, 0, 12, 0, 0])
    );
    const trknAtom = makeBox(asciiBytes('trkn'), makeBox(asciiBytes('data'), trknData));

    const fakeJpg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
    ]);
    const covrData = concatBytes(encodeUInt32BE(13), encodeUInt32BE(0), fakeJpg);
    const covrAtom = makeBox(asciiBytes('covr'), makeBox(asciiBytes('data'), covrData));

    const ilstBox = makeBox(
      asciiBytes('ilst'),
      concatBytes(
        makeTextAtom([0xa9, 0x6e, 0x61, 0x6d], 'Solstice'),
        makeTextAtom([0xa9, 0x41, 0x52, 0x54], 'Nora Vale'),
        makeTextAtom([0xa9, 0x61, 0x6c, 0x62], 'Timber'),
        makeTextAtom([0xa9, 0x64, 0x61, 0x79], '2026-04-01'),
        trknAtom,
        covrAtom
      )
    );

    const metaBox = makeBox(asciiBytes('meta'), concatBytes(new Uint8Array(4), ilstBox));
    const udtaBox = makeBox(asciiBytes('udta'), metaBox);
    const moovBox = makeBox(asciiBytes('moov'), concatBytes(mvhdBox, udtaBox));
    const m4aFile = concatBytes(ftypBox, moovBox);

    const meta = await parseAudioMetadata(makeMemoryReader(m4aFile), 'track.m4a');
    expect(meta.title).toBe('Solstice');
    expect(meta.artist).toBe('Nora Vale');
    expect(meta.album).toBe('Timber');
    expect(meta.year).toBe(2026);
    expect(meta.trackNumber).toBe(5);
    expect(meta.durationMs).toBe(15000);
    expect(meta.artwork?.mimeType).toBe('image/jpeg');
  });
});
