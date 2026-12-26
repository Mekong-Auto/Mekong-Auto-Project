// src/services/staffPreferences.ts
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export type ThemeMode = 'day' | 'dusk' | 'night';
export type TextScaleMode = 'normal' | 'large';
export type StaffDeviceMode = 'personal' | 'shared';

export interface StaffPreferences {
  themeMode: ThemeMode;
  hapticAndSoundEnabled: boolean;
  textScaleMode: TextScaleMode;
  deviceMode: StaffDeviceMode;
}

const PREFS_STORAGE_KEY = 'mekong.staff.preferences.v1';
const PREFS_DIR_KEY = 'mekong.staff.preferences';
const PREFS_FILE_NAME = 'prefs.v1.json';

export const DEFAULT_STAFF_PREFERENCES: StaffPreferences = {
  themeMode: 'day',
  hapticAndSoundEnabled: true,
  textScaleMode: 'normal',
  deviceMode: 'personal',
};

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'day' || value === 'dusk' || value === 'night';
}

function isTextScaleMode(value: unknown): value is TextScaleMode {
  return value === 'normal' || value === 'large';
}

function isDeviceMode(value: unknown): value is StaffDeviceMode {
  return value === 'personal' || value === 'shared';
}

export function normalizeStaffPreferences(raw: unknown): StaffPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_STAFF_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    themeMode: isThemeMode(obj.themeMode) ? obj.themeMode : DEFAULT_STAFF_PREFERENCES.themeMode,
    hapticAndSoundEnabled:
      typeof obj.hapticAndSoundEnabled === 'boolean'
        ? obj.hapticAndSoundEnabled
        : DEFAULT_STAFF_PREFERENCES.hapticAndSoundEnabled,
    textScaleMode: isTextScaleMode(obj.textScaleMode)
      ? obj.textScaleMode
      : DEFAULT_STAFF_PREFERENCES.textScaleMode,
    deviceMode: isDeviceMode(obj.deviceMode)
      ? obj.deviceMode
      : DEFAULT_STAFF_PREFERENCES.deviceMode,
  };
}

function readPersistedPreferences(): StaffPreferences {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      raw = globalThis.localStorage?.getItem(PREFS_STORAGE_KEY) ?? null;
    } else {
      const directory = new Directory(Paths.document, PREFS_DIR_KEY);
      if (!directory.exists) return { ...DEFAULT_STAFF_PREFERENCES };
      const target = new File(directory, PREFS_FILE_NAME);
      if (!target.exists) return { ...DEFAULT_STAFF_PREFERENCES };
      raw = target.textSync();
    }
    if (!raw) return { ...DEFAULT_STAFF_PREFERENCES };
    return normalizeStaffPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_STAFF_PREFERENCES };
  }
}

function writePersistedPreferences(prefs: StaffPreferences): void {
  const serialized = JSON.stringify(prefs);
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(PREFS_STORAGE_KEY, serialized);
      return;
    }
    const directory = new Directory(Paths.document, PREFS_DIR_KEY);
    directory.create({ idempotent: true });
    const target = new File(directory, PREFS_FILE_NAME);
    const temporary = new File(directory, `${PREFS_FILE_NAME}.tmp`);
    if (temporary.exists) temporary.delete();
    temporary.create();
    temporary.writeSync(serialized);
    if (target.exists) target.delete();
    temporary.moveSync(target);
  } catch {
    // Non-fatal: keep in-memory state if storage is unavailable.
  }
}

let cachedPreferences: StaffPreferences | null = null;
let themeTransitionSeq = 0;
const listeners = new Set<() => void>();
const transitionListeners = new Set<(seq: number, mode: ThemeMode) => void>();

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

export function getStaffPreferencesSnapshot(): StaffPreferences {
  if (!cachedPreferences) {
    cachedPreferences = readPersistedPreferences();
  }
  return cachedPreferences;
}

export function subscribeStaffPreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeThemeTransition(
  listener: (seq: number, mode: ThemeMode) => void,
): () => void {
  transitionListeners.add(listener);
  return () => {
    transitionListeners.delete(listener);
  };
}

export function updateStaffPreferences(
  patch: Partial<StaffPreferences>,
  options?: { triggerThemeTransition?: boolean },
): StaffPreferences {
  const prev = getStaffPreferencesSnapshot();
  const next = normalizeStaffPreferences({ ...prev, ...patch });
  const changed =
    prev.themeMode !== next.themeMode ||
    prev.hapticAndSoundEnabled !== next.hapticAndSoundEnabled ||
    prev.textScaleMode !== next.textScaleMode ||
    prev.deviceMode !== next.deviceMode;

  if (!changed) return prev;

  cachedPreferences = next;
  writePersistedPreferences(next);
  notifyListeners();

  if (options?.triggerThemeTransition && prev.themeMode !== next.themeMode) {
    themeTransitionSeq += 1;
    transitionListeners.forEach((listener) => listener(themeTransitionSeq, next.themeMode));
  }
  return next;
}

export function setThemeModePreference(mode: ThemeMode): StaffPreferences {
  return updateStaffPreferences({ themeMode: mode }, { triggerThemeTransition: true });
}

export function resetStaffPreferencesCacheForTests(): void {
  cachedPreferences = null;
  themeTransitionSeq = 0;
}

export function themeModeLabelVi(mode: ThemeMode): string {
  if (mode === 'day') return 'Sáng';
  if (mode === 'dusk') return 'Chiều dịu';
  return 'Tối';
}

export function textScaleMultiplierFor(mode: TextScaleMode): number {
  return mode === 'large' ? 1.12 : 1;
}
