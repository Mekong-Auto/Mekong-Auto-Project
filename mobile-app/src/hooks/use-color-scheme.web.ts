import { useSyncExternalStore } from 'react';
import type { ColorSchemeName } from 'react-native';

const darkModeQuery = '(prefers-color-scheme: dark)';

function subscribe(onChange: () => void) {
  const preference = window.matchMedia(darkModeQuery);
  preference.addEventListener('change', onChange);
  return () => preference.removeEventListener('change', onChange);
}

function getColorScheme(): ColorSchemeName {
  return window.matchMedia(darkModeQuery).matches ? 'dark' : 'light';
}

function getServerColorScheme(): ColorSchemeName {
  return 'light';
}

export function useColorScheme() {
  return useSyncExternalStore(subscribe, getColorScheme, getServerColorScheme);
}
