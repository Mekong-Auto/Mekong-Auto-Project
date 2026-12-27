// src/services/staffPreferences.ts
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export type ThemeMode = 'day' | 'dusk' | 'night';
export type TextScaleMode = 'normal' | 'large';
export type StaffDeviceMode = 'personal' | 'shared';
export type AccentPaletteKey = 'SERVICE_ADVISOR' | 'TECHNICIAN' | 'CAR_SALES_STAFF';
export type AccentPaletteChoice = 'auto' | AccentPaletteKey;

export interface VisualPreferences {
  themeMode: ThemeMode;
  hapticAndSoundEnabled: boolean;
  textScaleMode: TextScaleMode;
  accentPaletteByRole: Record<AccentPaletteKey, AccentPaletteChoice>;
}

export interface StaffPreferences extends VisualPreferences {
  deviceMode: StaffDeviceMode;
}

interface PersistedPreferencesEnvelopeV2 {
  v: 2;
  deviceMode: StaffDeviceMode;
  guest: VisualPreferences;
  byAccount: Record<string, VisualPreferences>;
}

const PREFS_STORAGE_KEY = 'mekong.staff.preferences.v1';
const PREFS_DIR_KEY = 'mekong.staff.preferences';
const PREFS_FILE_NAME = 'prefs.v1.json';
const MAX_SAVED_ACCOUNT_PROFILES = 12;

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

export const DEFAULT_VISUAL_PREFERENCES: VisualPreferences = {
  themeMode: 'day',
  hapticAndSoundEnabled: true,
  textScaleMode: 'normal',
  accentPaletteByRole: { ...DEFAULT_ACCENT_PALETTES },
};

export const DEFAULT_STAFF_PREFERENCES: StaffPreferences = {
  ...DEFAULT_VISUAL_PREFERENCES,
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

function cloneVisualPreferences(v: VisualPreferences): VisualPreferences {
  return {
    themeMode: v.themeMode,
    hapticAndSoundEnabled: v.hapticAndSoundEnabled,
    textScaleMode: v.textScaleMode,
    accentPaletteByRole: { ...v.accentPaletteByRole },
  };
}

function normalizeAccountKey(userId?: string | null): string | null {
  if (typeof userId !== 'string') return null;
  const trimmed = userId.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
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

function normalizeVisualPreferences(
  raw: unknown,
  forceDefaultPalettes = false,
): VisualPreferences {
  if (!raw || typeof raw !== 'object') {
    return cloneVisualPreferences(DEFAULT_VISUAL_PREFERENCES);
  }
  const obj = raw as Record<string, unknown>;
  return {
    themeMode: isThemeMode(obj.themeMode) ? obj.themeMode : DEFAULT_VISUAL_PREFERENCES.themeMode,
    hapticAndSoundEnabled:
      typeof obj.hapticAndSoundEnabled === 'boolean'
        ? obj.hapticAndSoundEnabled
        : DEFAULT_VISUAL_PREFERENCES.hapticAndSoundEnabled,
    textScaleMode: isTextScaleMode(obj.textScaleMode)
      ? obj.textScaleMode
      : DEFAULT_VISUAL_PREFERENCES.textScaleMode,
    accentPaletteByRole: forceDefaultPalettes
      ? { ...DEFAULT_ACCENT_PALETTES }
      : normalizeAccentPalettes(obj.accentPaletteByRole),
  };
}

export function normalizeStaffPreferences(raw: unknown): StaffPreferences {
  if (!raw || typeof raw !== 'object') {
    return {
      ...cloneVisualPreferences(DEFAULT_VISUAL_PREFERENCES),
      deviceMode: DEFAULT_STAFF_PREFERENCES.deviceMode,
    };
  }
  const obj = raw as Record<string, unknown>;
  const deviceMode = isDeviceMode(obj.deviceMode)
    ? obj.deviceMode
    : DEFAULT_STAFF_PREFERENCES.deviceMode;
  const visual = normalizeVisualPreferences(obj, deviceMode === 'shared');
  return {
    ...visual,
    deviceMode,
  };
}

function defaultEnvelope(): PersistedPreferencesEnvelopeV2 {
  return {
    v: 2,
    deviceMode: DEFAULT_STAFF_PREFERENCES.deviceMode,
    guest: cloneVisualPreferences(DEFAULT_VISUAL_PREFERENCES),
    byAccount: {},
  };
}

function normalizeEnvelope(raw: unknown): PersistedPreferencesEnvelopeV2 {
  if (!raw || typeof raw !== 'object') return defaultEnvelope();
  const obj = raw as Record<string, unknown>;
  if (obj.v === 2) {
    const deviceMode = isDeviceMode(obj.deviceMode)
      ? obj.deviceMode
      : DEFAULT_STAFF_PREFERENCES.deviceMode;
    const guest = normalizeVisualPreferences(obj.guest, deviceMode === 'shared');
    const byAccount: Record<string, VisualPreferences> = {};
    if (obj.byAccount && typeof obj.byAccount === 'object') {
      const entries = Object.entries(obj.byAccount as Record<string, unknown>).slice(
        -MAX_SAVED_ACCOUNT_PROFILES,
      );
      for (const [k, v] of entries) {
        const cleanKey = normalizeAccountKey(k);
        if (cleanKey) {
          byAccount[cleanKey] = normalizeVisualPreferences(v, false);
        }
      }
    }
    return { v: 2, deviceMode, guest, byAccount };
  }
  // Legacy v1 flat preferences migration -> store in guest slot & keep deviceMode
  const legacy = normalizeStaffPreferences(obj);
  return {
    v: 2,
    deviceMode: legacy.deviceMode,
    guest: cloneVisualPreferences(legacy),
    byAccount: {},
  };
}

function readPersistedEnvelope(): PersistedPreferencesEnvelopeV2 {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      raw = globalThis.localStorage?.getItem(PREFS_STORAGE_KEY) ?? null;
    } else {
      const directory = new Directory(Paths.document, PREFS_DIR_KEY);
      if (!directory.exists) return defaultEnvelope();
      const target = new File(directory, PREFS_FILE_NAME);
      if (!target.exists) return defaultEnvelope();
      raw = target.textSync();
    }
    if (!raw) return defaultEnvelope();
    return normalizeEnvelope(JSON.parse(raw));
  } catch {
    return defaultEnvelope();
  }
}

function writePersistedEnvelope(envelope: PersistedPreferencesEnvelopeV2): void {
  const serialized = JSON.stringify(envelope);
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

let cachedEnvelope: PersistedPreferencesEnvelopeV2 | null = null;
let activeAccountKey: string | null = null;
let sharedSessionVisual: VisualPreferences = cloneVisualPreferences(DEFAULT_VISUAL_PREFERENCES);
let cachedSnapshot: StaffPreferences | null = null;
let themeTransitionSeq = 0;
const listeners = new Set<() => void>();
const transitionListeners = new Set<(seq: number, mode: ThemeMode) => void>();

function ensureEnvelope(): PersistedPreferencesEnvelopeV2 {
  if (!cachedEnvelope) {
    cachedEnvelope = readPersistedEnvelope();
    if (cachedEnvelope.deviceMode === 'shared') {
      sharedSessionVisual = cloneVisualPreferences(cachedEnvelope.guest);
    }
  }
  return cachedEnvelope;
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

function preferencesEqual(a: StaffPreferences, b: StaffPreferences): boolean {
  return (
    a.deviceMode === b.deviceMode &&
    a.themeMode === b.themeMode &&
    a.hapticAndSoundEnabled === b.hapticAndSoundEnabled &&
    a.textScaleMode === b.textScaleMode &&
    palettesEqual(a.accentPaletteByRole, b.accentPaletteByRole)
  );
}

function computeActivePreferences(env: PersistedPreferencesEnvelopeV2): StaffPreferences {
  if (env.deviceMode === 'shared') {
    return {
      ...cloneVisualPreferences(sharedSessionVisual),
      accentPaletteByRole: { ...DEFAULT_ACCENT_PALETTES },
      deviceMode: 'shared',
    };
  }
  const source = activeAccountKey
    ? env.byAccount[activeAccountKey] ?? DEFAULT_VISUAL_PREFERENCES
    : env.guest;
  return {
    ...cloneVisualPreferences(source),
    deviceMode: 'personal',
  };
}

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

function commitSnapshot(next: StaffPreferences, fireTransition = false): StaffPreferences {
  const prev = cachedSnapshot;
  cachedSnapshot = next;
  notifyListeners();
  if (
    fireTransition &&
    prev &&
    (prev.themeMode !== next.themeMode ||
      !palettesEqual(prev.accentPaletteByRole, next.accentPaletteByRole))
  ) {
    themeTransitionSeq += 1;
    transitionListeners.forEach((listener) => listener(themeTransitionSeq, next.themeMode));
  }
  return next;
}

export function getStaffPreferencesSnapshot(): StaffPreferences {
  if (!cachedSnapshot) {
    const env = ensureEnvelope();
    cachedSnapshot = computeActivePreferences(env);
  }
  return cachedSnapshot;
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

/**
 * Binds visual preferences to the currently signed-in Identity userId on personal devices.
 * - Same account signing back in restores their saved themeMode, accent palette, text scale, and sound.
 * - A different account signing in on the same device starts cleanly from defaults until customized.
 * - On shared devices, preferences remain ephemeral for the active shift and reset on sign-out.
 */
export function setActivePreferenceAccount(userId: string | null): StaffPreferences {
  const nextKey = normalizeAccountKey(userId);
  const env = ensureEnvelope();
  if (nextKey === activeAccountKey && cachedSnapshot) {
    return cachedSnapshot;
  }
  const prev = getStaffPreferencesSnapshot();
  activeAccountKey = nextKey;
  const next = computeActivePreferences(env);
  if (preferencesEqual(prev, next)) {
    cachedSnapshot = next;
    return next;
  }
  return commitSnapshot(next, false);
}

/**
 * Called on full sign-out (not Quick Lock):
 * - Personal device: preserves the signed-out user's profile under `byAccount[userId]`
 *   and detaches the active scope so another staff member signing in never inherits their look.
 * - Shared device: resets all visual preferences (Light mode, default role colors, normal text,
 *   sound/haptic enabled) cleanly for the next shift staff member while keeping `deviceMode: 'shared'`.
 */
export function handleStaffSignOutPreferences(): StaffPreferences {
  const env = ensureEnvelope();
  const prev = getStaffPreferencesSnapshot();
  activeAccountKey = null;

  if (env.deviceMode === 'shared') {
    sharedSessionVisual = cloneVisualPreferences(DEFAULT_VISUAL_PREFERENCES);
    env.guest = cloneVisualPreferences(DEFAULT_VISUAL_PREFERENCES);
    writePersistedEnvelope(env);
  }

  const next = computeActivePreferences(env);
  if (preferencesEqual(prev, next)) {
    cachedSnapshot = next;
    return next;
  }
  return commitSnapshot(next, false);
}

function pruneSavedAccounts(byAccount: Record<string, VisualPreferences>): void {
  const keys = Object.keys(byAccount);
  if (keys.length <= MAX_SAVED_ACCOUNT_PROFILES) return;
  for (const oldKey of keys.slice(0, keys.length - MAX_SAVED_ACCOUNT_PROFILES)) {
    delete byAccount[oldKey];
  }
}

export function updateStaffPreferences(
  patch: Partial<StaffPreferences>,
  options?: { triggerThemeTransition?: boolean },
): StaffPreferences {
  const env = ensureEnvelope();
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
  const changed = !preferencesEqual(prev, next);

  if (!changed) return prev;

  env.deviceMode = next.deviceMode;
  const visualToSave: VisualPreferences = cloneVisualPreferences(next);

  if (next.deviceMode === 'shared') {
    // Switching to shared device enforces role-default tones immediately and keeps changes
    // scoped to the active shift (persisted only in guest slot until sign-out clears it).
    sharedSessionVisual = {
      ...visualToSave,
      accentPaletteByRole: { ...DEFAULT_ACCENT_PALETTES },
    };
    env.guest = cloneVisualPreferences(sharedSessionVisual);
  } else if (activeAccountKey) {
    // Refresh insertion order for LRU pruning
    delete env.byAccount[activeAccountKey];
    env.byAccount[activeAccountKey] = visualToSave;
    pruneSavedAccounts(env.byAccount);
  } else {
    env.guest = visualToSave;
  }

  writePersistedEnvelope(env);

  const shouldTransition = Boolean(
    (options?.triggerThemeTransition && (prev.themeMode !== next.themeMode || paletteChanged)) ||
      (prev.deviceMode !== next.deviceMode && paletteChanged),
  );
  return commitSnapshot(next, shouldTransition);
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
  cachedEnvelope = null;
  activeAccountKey = null;
  sharedSessionVisual = cloneVisualPreferences(DEFAULT_VISUAL_PREFERENCES);
  cachedSnapshot = null;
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
