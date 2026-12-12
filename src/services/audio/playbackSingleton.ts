import { getDatabase } from '@/db';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { ExpoAudioEngineAdapter } from './ExpoAudioEngineAdapter';
import { PlaybackController } from './PlaybackController';

let singletonController: PlaybackController | null = null;

export function getPlaybackController(): PlaybackController {
  if (!singletonController) {
    singletonController = new PlaybackController(
      getDatabase(),
      new ExpoAudioEngineAdapter(),
      usePlayerStore
    );
  }
  return singletonController;
}
