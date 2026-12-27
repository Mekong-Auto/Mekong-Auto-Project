// src/services/staffPreferences.ts
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export type ThemeMode = 'day' | 'dusk' | 'night';
export type TextScaleMode = 'normal' | 'large';
export type StaffDeviceMode = 'personal' | 'shared';
export type AccentPaletteKey = 'SERVICE_ADVISOR' | 'TECHNICIAN' | 'CAR_SALES_STAFF';
export type AccentPaletteChoice = 'auto' | AccentPaletteKey;

export interface StaffPreferences {
  themeMode: ThemeMode;
  hapticAndSoundEnabled: boolean;
  textScaleMode: TextScaleMode;
  deviceMode: StaffDeviceMode;
  accentPaletteByRole: Record<AccentPaletteKey, AccentPaletteChoice>;
}

const PREFS_STORAGE_KEY = 'mekong.staff.preferences.v1';
const PREFS_DIR_KEY = 'mekong.staff.preferences';
const PREFS_FILE_NAME = 'prefs.v1.json';

export const ACCENT_PALETTE_KEYS: readonly AccentPaletteKey[] = [
  'SERVICE_ADVISOR',
  'TECHNICIAN',
  'CAR_SALES_STAFF',
] as const;

export const DEFAULT_ACCENT_PALETTES: Record<AccentPaletteKey, AccentPaletteChoice> = {
  SERVICE_ADVISOR: 'auto',
  TECHNICIAN: 'auto',
  CAR_SALES_STAFF: 'auto',
};

export const DEFAULT_STAFF_PREFERENCES: StaffPreferences = {
  themeMode: 'day',
  hapticAndSoundEnabled: true,
  textScaleMode: 'normal',
  deviceMode: 'personal',
  accentPaletteByRole: { ...DEFAULT_ACCENT_PALETTES },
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

function isAccentPaletteChoice(value: unknown): value is AccentPaletteChoice {
  return (
    value === 'auto' ||
    value === 'SERVICE_ADVISOR' ||
    value === 'TECHNICIAN' ||
    value === 'CAR_SALES_STAFF'
  );
}

function normalizeAccentPalettes(
  raw: unknown,
): Record<AccentPaletteKey, AccentPaletteChoice> {
  const result: Record<AccentPaletteKey, AccentPaletteChoice> = {
    ...DEFAULT_ACCENT_PALETTES,
  };
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;
  for (const roleKey of ACCENT_PALETTE_KEYS) {
    const val = obj[roleKey];
    if (isAccentPaletteChoice(val)) {
      result[roleKey] = val === roleKey ? 'auto' : val;
    }
  }
  return result;
}

export function normalizeStaffPreferences(raw: unknown): StaffPreferences {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_STAFF_PREFERENCES,
      accentPaletteByRole: { ...DEFAULT_ACCENT_PALETTES },
    };
  }
  const obj = raw as Record<string, unknown>;
  const deviceMode = isDeviceMode(obj.deviceMode)
    ? obj.deviceMode
    : DEFAULT_STAFF_PREFERENCES.deviceMode;
  return {
    themeMode: isThemeMode(obj.themeMode) ? obj.themeMode : DEFAULT_STAFF_PREFERENCES.themeMode,
    hapticAndSoundEnabled:
      typeof obj.hapticAndSoundEnabled === 'boolean'
        ? obj.hapticAndSoundEnabled
        : DEFAULT_STAFF_PREFERENCES.hapticAndSoundEnabled,
    textScaleMode: isTextScaleMode(obj.textScaleMode)
      ? obj.textScaleMode
      : DEFAULT_STAFF_PREFERENCES.textScaleMode,
    deviceMode,
    accentPaletteByRole:
      deviceMode === 'shared'
        ? { ...DEFAULT_ACCENT_PALETTES }
        : normalizeAccentPalettes(obj.accentPaletteByRole),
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

function palettesEqual(
  a: Record<AccentPaletteKey, AccentPaletteChoice>,
  b: Record<AccentPaletteKey, AccentPaletteChoice>,
): boolean {
  return (
    a.SERVICE_ADVISOR === b.SERVICE_ADVISOR &&
    a.TECHNICIAN === b.TECHNICIAN &&
    a.CAR_SALES_STAFF === b.CAR_SALES_STAFF
  );
}

export function updateStaffPreferences(
  patch: Partial<StaffPreferences>,
  options?: { triggerThemeTransition?: boolean },
): StaffPreferences {
  const prev = getStaffPreferencesSnapshot();
  const merged = {
    ...prev,
    ...patch,
    accentPaletteByRole: patch.accentPaletteByRole
      ? { ...prev.accentPaletteByRole, ...patch.accentPaletteByRole }
      : { ...prev.accentPaletteByRole },
  };
  const next = normalizeStaffPreferences(merged);
  const paletteChanged = !palettesEqual(prev.accentPaletteByRole, next.accentPaletteByRole);
  const changed =
    prev.themeMode !== next.themeMode ||
    prev.hapticAndSoundEnabled !== next.hapticAndSoundEnabled ||
    prev.textScaleMode !== next.textScaleMode ||
    prev.deviceMode !== next.deviceMode ||
    paletteChanged;

  if (!changed) return prev;

  cachedPreferences = next;
  writePersistedPreferences(next);
  notifyListeners();

  if (
    (options?.triggerThemeTransition && (prev.themeMode !== next.themeMode || paletteChanged)) ||
    (prev.deviceMode !== next.deviceMode && paletteChanged)
  ) {
    themeTransitionSeq += 1;
    transitionListeners.forEach((listener) => listener(themeTransitionSeq, next.themeMode));
  }
  return next;
}

export function setThemeModePreference(mode: ThemeMode): StaffPreferences {
  return updateStaffPreferences({ themeMode: mode }, { triggerThemeTransition: true });
}

export function resolveEffectivePaletteKey(
  role: AccentPaletteKey,
  prefs: StaffPreferences,
): AccentPaletteKey {
  if (prefs.deviceMode === 'shared') return role;
  const choice = prefs.accentPaletteByRole[role];
  return choice && choice !== 'auto' ? choice : role;
}

export function setRoleAccentPalettePreference(
  role: AccentPaletteKey,
  choice: AccentPaletteChoice,
): StaffPreferences {
  const prev = getStaffPreferencesSnapshot();
  if (prev.deviceMode === 'shared') return prev;
  const normalizedChoice: AccentPaletteChoice = choice === role ? 'auto' : choice;
  return updateStaffPreferences(
    {
      accentPaletteByRole: {
        ...prev.accentPaletteByRole,
        [role]: normalizedChoice,
      },
    },
    { triggerThemeTransition: true },
  );
}

export function resetAllRoleAccentPalettes(): StaffPreferences {
  return updateStaffPreferences(
    { accentPaletteByRole: { ...DEFAULT_ACCENT_PALETTES } },
    { triggerThemeTransition: true },
  );
}

export function accentPaletteNameVi(key: AccentPaletteKey): string {
  if (key === 'TECHNICIAN') return 'Đồng Thau';
  if (key === 'CAR_SALES_STAFF') return 'Lam Thép';
  return 'Ngọc Bích';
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
