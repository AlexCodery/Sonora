import { useEffect, type PropsWithChildren } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { getPlaybackController } from './playbackSingleton';

/**
 * Initializes the singleton PlaybackController at the app root and persists playback
 * state whenever the app transitions to background/inactive.
 */
export function PlaybackLifecycleProvider({ children }: PropsWithChildren) {
  useEffect(() => {
    const controller = getPlaybackController();
    void controller.initialize();

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'background' || nextState === 'inactive') {
        controller.persistCurrentState(true);
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  return <>{children}</>;
}
