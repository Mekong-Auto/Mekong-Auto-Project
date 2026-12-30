// src/utils/haptics.ts
import { Platform } from 'react-native';
import { getStaffPreferencesSnapshot } from '../services/staffPreferences';

type ExpoHapticsModule = typeof import('expo-haptics');

let cachedModule: ExpoHapticsModule | null | undefined;

function getHaptics(): ExpoHapticsModule | null {
  if (Platform.OS === 'web') return null;
  if (!getStaffPreferencesSnapshot().hapticAndSoundEnabled) return null;
  if (cachedModule !== undefined) return cachedModule;
  try {
    // Lazy require keeps Node contract tests and web SSR free of native module crashes.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = require('expo-haptics') as ExpoHapticsModule;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

export function hapticSelection(): void {
  const mod = getHaptics();
  if (!mod) return;
  void mod.selectionAsync().catch(() => {});
}

export function hapticLight(): void {
  const mod = getHaptics();
  if (!mod) return;
  void mod.impactAsync(mod.ImpactFeedbackStyle.Light).catch(() => {});
}

export function hapticMedium(): void {
  const mod = getHaptics();
  if (!mod) return;
  void mod.impactAsync(mod.ImpactFeedbackStyle.Medium).catch(() => {});
}

export function hapticSuccess(): void {
  const mod = getHaptics();
  if (!mod) return;
  void mod.notificationAsync(mod.NotificationFeedbackType.Success).catch(() => {});
}

export function hapticWarning(): void {
  const mod = getHaptics();
  if (!mod) return;
  void mod.notificationAsync(mod.NotificationFeedbackType.Warning).catch(() => {});
}

export function hapticError(): void {
  const mod = getHaptics();
  if (!mod) return;
  void mod.notificationAsync(mod.NotificationFeedbackType.Error).catch(() => {});
}
