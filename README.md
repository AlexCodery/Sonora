# SONORA — Personal Offline Music Player for Android

**SONORA** is a zero-advertisement, offline-first personal music player for Android built with React Native, Expo, TypeScript, Expo Router, SQLite (Drizzle ORM), `expo-audio`, and NativeWind.

SONORA does **not** provide unauthorized music streaming, bypass commercial services, collect telemetry, or upload user audio files. Users import and play their own locally stored music files.

---

## Implemented Features

1. **Home Screen & Personalization**
   - Time-of-day greeting header with **Sleep Timer** shortcut (minute presets & end-of-track mode).
   - Quick Access grid for **Favorite Songs**, **Recently Played**, and recent custom playlists.
   - Live-updating **Recently Played**, **Favorite Songs**, **Your Playlists**, and **Recently Added** shelves.
   - Dedicated [favorites.tsx](src/app/favorites.tsx) and [history.tsx](src/app/history.tsx) screens (with Play, Shuffle, and Clear History).

2. **Music Library**
   - **SAF File Picker Import** (`expo-document-picker` + `expo-file-system`): copies local audio files into app-managed storage (`Paths.document/music/`) with no broad storage permission required.
   - **Device Audio Scan** (`expo-media-library`): requests granular `READ_MEDIA_AUDIO` permission on Android 13+ (with Settings deep-link guidance if denied) and queries local `MediaStore` audio assets.
   - **Pure-TypeScript Metadata & Cover Art Parser**: extracts ID3v2.2/v2.3/v2.4, ID3v1, FLAC (`STREAMINFO`, `VORBIS_COMMENT`, `PICTURE`), and MP4/M4A (`mvhd`, `ilst`, `covr`) tags and caches embedded cover art as files under `Paths.document/artwork/`.
   - **Songs / Albums / Artists** browser, live search, sorting (`Recent`, `Title`, `Artist`, `Album`, `Duration`), and deterministic charcoal/forest fallback artwork tiles.

3. **Audio Player & Background Playback**
   - Play, pause, seek, next, previous (3-second restart threshold), shuffle, and repeat (`off` / `all` / `one`).
   - Gapless queue playback via `expo-audio` (`AudioPlaylist`) with Android Media3 foreground service (`AudioControlsService`), lock-screen media controls, headset controls, and exclusive audio focus (`doNotMixPersistent`).
   - Decoupled singleton `PlaybackController` independent of Expo Router screen navigation, persisting queue, active index, seek position, shuffle, and repeat mode in SQLite across background transitions and restarts.
   - Floating **MiniPlayer** dock, full-screen **Now Playing** view, and interactive **Playback Queue** screen (jump, move up/down, remove).

4. **Playlist Management**
   - Create, rename, and delete playlists (with confirmation).
   - Add tracks via searchable modal or track action menus across Library, Album, Artist, Home, and Now Playing.
   - Remove tracks and reorder playlist tracks persisted transactionally in SQLite.

---

## Architecture & Engineering Decisions

```text
[ Expo Router Screens (src/app/) ]
   ├── (tabs)/index.tsx      (Home)
   ├── (tabs)/library.tsx    (Songs / Albums / Artists + Import/Scan)
   ├── (tabs)/playlists.tsx  (Custom Playlists)
   ├── album/[name].tsx, artist/[name].tsx, playlist/[id].tsx
   ├── favorites.tsx, history.tsx
   └── player.tsx, queue.tsx (Full-screen modals) + PlayerOverlay (MiniPlayer)
            │
            ▼
[ State & Services (src/stores/, src/services/) ]
   ├── usePlayerStore        (Zustand ephemeral playback & sleep timer state)
   ├── PlaybackController    (Queue, shuffle, repeat, history, sleep timer, persistence)
   ├── ExpoAudioEngineAdapter(Wraps expo-audio AudioPlaylist + Media3 lock-screen)
   └── libraryImporter       (SAF copy, MediaStore scan, audioMetadataParser)
            │
            ▼
[ Persistence (src/db/ + expo-file-system) ]
   ├── Drizzle ORM + expo-sqlite (openDatabaseSync + live queries + .sql migrations)
   └── Local Files (Paths.document/music + Paths.document/artwork)
```

### Key Architectural Choices
- **Playback Independence**: `PlaybackLifecycleProvider` mounts `PlaybackController` at the root layout ([`src/app/_layout.tsx`](src/app/_layout.tsx)), completely decoupled from screen mount/unmount cycles.
- **`IAudioEngine` Abstraction**: `PlaybackController` talks to `IAudioEngine` rather than `expo-audio` directly, allowing full unit/integration testing with a fake engine in Jest and clean isolation of native Android `MediaSession` calls.
- **No Base64 Blobs in SQLite**: Embedded artwork is written once to `Paths.document/artwork/` and referenced by file URI so SQLite queries stay fast.
- **Continuous Native Generation (CNG)**: Native `android/` files are generated from [`app.json`](app.json) plugins rather than hand-edited.

---

## SQLite Database Schema

Defined in [`src/db/schema.ts`](src/db/schema.ts) and generated in [`drizzle/0000_modern_shadow_king.sql`](drizzle/0000_modern_shadow_king.sql):

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| `tracks` | Local audio catalog & metadata | `id` (PK), `uri` (UNIQUE), `source_type` (`imported` \| `mediastore`), `title`, `artist`, `album`, `album_artist`, `duration_ms`, `track_number`, `genre`, `year`, `artwork_uri`, `mime_type`, `file_size`, `is_favorite`, `play_count`, `added_at`, `last_played_at`; indexes on `title`, `artist`, `album`, `added_at` |
| `playlists` | User playlists | `id` (PK), `name`, `cover_uri`, `created_at`, `updated_at` |
| `playlist_tracks` | Ordered playlist membership | `id` (PK), `playlist_id` (FK -> `playlists.id` CASCADE), `track_id` (FK -> `tracks.id` CASCADE), `position`, `added_at`; unique index on `(playlist_id, track_id)` and index on `(playlist_id, position)` |
| `play_history` | Listening history log | `id` (PK), `track_id` (FK -> `tracks.id` CASCADE), `played_at`; index on `played_at` |
| `playback_state` | Singleton crash/restart restore | `id` (PK = `1`), `current_track_id` (FK -> `tracks.id` SET NULL), `queue_track_ids_json`, `queue_index`, `position_ms`, `shuffle_enabled`, `repeat_mode` (`off` \| `all` \| `one`), `updated_at` |

---

## Prerequisites (Windows / Android)

Because SONORA uses native Android background playback (`FOREGROUND_SERVICE_MEDIA_PLAYBACK`) and `READ_MEDIA_AUDIO`, **Expo Go is not supported**. Use an **Expo Development Build** or **APK build**.

1. **Node.js LTS** (tested with Node `v26.15.0` / npm `11.21.3`)
2. **For Local Android Builds**:
   - **JDK 17** with `JAVA_HOME` set
   - **Android Studio** + Android SDK (API 35/36), Build-Tools, and Platform-Tools (`adb`)
   - `ANDROID_HOME` configured (e.g. `%LOCALAPPDATA%\Android\Sdk`) and `%ANDROID_HOME%\platform-tools` on `PATH`
   - Physical Android device with **USB Debugging** enabled (`adb devices`)
3. **For Cloud Builds (No Local Android Studio Required)**:
   - Free Expo account + `npx eas-cli@latest login`

---

## Local Setup & Verification

```powershell
# 1. Install dependencies
npm install

# 2. Run TypeScript typecheck, ESLint, Jest tests, and Expo diagnostics
npm run typecheck
npm run lint
npm test
npx expo-doctor

# 3. Build and install Development Build onto a connected Android device
npx expo run:android
```

If you modify `src/db/schema.ts`, regenerate SQL migrations with:

```powershell
npm run db:generate
```

---

## Building an Android APK

### Option A: EAS Cloud APK (Recommended if Android Studio is not installed)

[`eas.json`](eas.json) provides `development` (dev-client APK) and `preview` (standalone installable `arm64-v8a` APK with R8 shrinking enabled via [`plugins/withAndroidReleaseOptimizations.js`](plugins/withAndroidReleaseOptimizations.js)) profiles:

```powershell
# Standalone installable APK for testing on any modern Android phone
npx eas-cli@latest build --platform android --profile preview

# Development build APK (connects to local Metro dev server)
npx eas-cli@latest build --platform android --profile development
```

### Option B: Local Offline Gradle APK Build

```powershell
# 1. Generate native Android project from app.json config plugins
#    (Optional: set $env:SONORA_ARM64_ONLY="1" first to strip emulator/32-bit ABIs for a smaller APK)
npx expo prebuild --platform android

# 2. Build debug APK (signed with debug key, ready to install via adb)
cd android
.\gradlew assembleDebug
# Output: android\app\build\outputs\apk\debug\app-debug.apk

# Or build R8-shrunk release APK (requires configuring a release signing keystore in android/app/build.gradle)
.\gradlew assembleRelease
# Output: android\app\build\outputs\apk\release\app-release.apk
```

Install an APK onto a USB-connected device:

```powershell
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

---

## Real Android Device Verification Checklist

Run these checks on a physical Android device before shipping:

1. **SAF Import**: Tap **Import** in Library, select `.mp3` / `.flac` / `.m4a` files, and verify titles, artists, albums, durations, and embedded cover art render (plus fallback tiles when art is absent).
2. **MediaStore Scan**: Tap **Scan**, grant `READ_MEDIA_AUDIO`, and confirm device audio files index cleanly; test denying permission once and verifying the **Open App Settings** prompt.
3. **Background & Lock Screen**: Start playback, press Home / lock the screen, verify audio keeps playing past 3 minutes, and test notification / lock-screen Play, Pause, Next, Previous, and ±10s Seek.
4. **Audio Interruptions & Headset**: Unplug wired/Bluetooth headphones or trigger a phone call/navigation prompt and verify audio pauses or ducks appropriately.
5. **State Persistence**: Pause mid-track, force-close the app, reopen SONORA, and confirm the MiniPlayer restores the queue, track, position, shuffle, and repeat mode.
6. **Playlists & Personalization**: Create, rename, reorder tracks, and delete playlists; toggle favorites; test the Sleep Timer countdown and end-of-track pause.
