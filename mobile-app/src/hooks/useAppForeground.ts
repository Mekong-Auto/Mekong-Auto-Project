// src/hooks/useAppForeground.ts
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Invokes `onForeground` when the app returns to `'active'` after spending at least
 * `minBackgroundMs` in `'background'` / `'inactive'`, preventing unwanted reloads
 * during brief native camera/photo-picker transitions while automatically refreshing
 * stale dealership data when staff pull their phone out of a pocket or return from a call.
 */
export function useAppForeground(
  onForeground: () => void,
  minBackgroundMs = 15_000,
) {
  const callbackRef = useRef(onForeground);
  const lastStateRef = useRef<string>(AppState.currentState ?? 'active');
  const backgroundedAtRef = useRef<number | null>(null);

  useEffect(() => {
    callbackRef.current = onForeground;
  }, [onForeground]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = lastStateRef.current;
      lastStateRef.current = nextState;

      if (prevState === 'active' && nextState !== 'active') {
        backgroundedAtRef.current = Date.now();
        return;
      }

      if (prevState !== 'active' && nextState === 'active') {
        const leftAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (leftAt === null || Date.now() - leftAt >= minBackgroundMs) {
          callbackRef.current();
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [minBackgroundMs]);
}
