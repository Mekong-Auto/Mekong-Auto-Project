// src/theme/RoleThemeContext.tsx
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';
import {
  getActiveStaffUserIdSnapshot,
  subscribeActiveStaffUser,
} from '../services/axiosClient';
import {
  getStaffPreferencesSnapshot,
  handleStaffSignOutPreferences,
  resetAllRoleAccentPalettes,
  resolveEffectivePaletteKey,
  setActivePreferenceAccount,
  setRoleAccentPalettePreference,
  setThemeModePreference,
  subscribeStaffPreferences,
  textScaleMultiplierFor,
  updateStaffPreferences,
  type AccentPaletteChoice,
  type AccentPaletteKey,
  type StaffDeviceMode,
  type StaffPreferences,
  type TextScaleMode,
  type ThemeMode,
} from '../services/staffPreferences';
import {
  COLORS,
  getRoleThemePalette,
  ROLE_THEMES,
  type RoleThemeKey,
  type RoleThemePalette,
} from './tokens';

const RoleThemeContext = createContext<RoleThemePalette>(ROLE_THEMES.SERVICE_ADVISOR);

// Synchronize per-account visual preferences with Identity session lifecycle:
//  - signIn / restore -> load that staff account's saved preferences (or clean defaults for new user)
//  - signOut          -> detach active user (and reset all visuals if deviceMode === 'shared')
//  - lock             -> keep active user's visuals intact during Quick Lock on personal devices
subscribeActiveStaffUser((userId, reason) => {
  if (reason === 'signIn' || reason === 'restore') {
    setActivePreferenceAccount(userId);
  } else if (reason === 'signOut') {
    handleStaffSignOutPreferences();
  }
});

type ActiveRoleEntry = { id: string; role: RoleThemeKey };

const activeRoleStack: ActiveRoleEntry[] = [];
const listeners = new Set<() => void>();

function notifyRoleListeners() {
  listeners.forEach((listener) => listener());
}

function getActiveRoleKeySnapshot(): RoleThemeKey {
  const current = activeRoleStack[activeRoleStack.length - 1];
  return current ? current.role : 'SERVICE_ADVISOR';
}

function subscribeActiveRole(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useStaffPreferences(): {
  preferences: StaffPreferences;
  textScaleMultiplier: number;
  setThemeMode: (mode: ThemeMode) => void;
  setHapticAndSoundEnabled: (enabled: boolean) => void;
  setTextScaleMode: (mode: TextScaleMode) => void;
  setDeviceMode: (mode: StaffDeviceMode) => void;
  setRoleAccentPalette: (role: AccentPaletteKey, choice: AccentPaletteChoice) => void;
  resetAccentPalettes: () => void;
} {
  const preferences = useSyncExternalStore(
    subscribeStaffPreferences,
    getStaffPreferencesSnapshot,
    getStaffPreferencesSnapshot,
  );

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModePreference(mode);
  }, []);

  const setHapticAndSoundEnabled = useCallback((enabled: boolean) => {
    updateStaffPreferences({ hapticAndSoundEnabled: enabled });
  }, []);

  const setTextScaleMode = useCallback((mode: TextScaleMode) => {
    updateStaffPreferences({ textScaleMode: mode });
  }, []);

  const setDeviceMode = useCallback((mode: StaffDeviceMode) => {
    updateStaffPreferences({ deviceMode: mode });
  }, []);

  const setRoleAccentPalette = useCallback(
    (role: AccentPaletteKey, choice: AccentPaletteChoice) => {
      setRoleAccentPalettePreference(role, choice);
    },
    [],
  );

  const resetAccentPalettes = useCallback(() => {
    resetAllRoleAccentPalettes();
  }, []);

  return useMemo(
    () => ({
      preferences,
      textScaleMultiplier: textScaleMultiplierFor(preferences.textScaleMode),
      setThemeMode,
      setHapticAndSoundEnabled,
      setTextScaleMode,
      setDeviceMode,
      setRoleAccentPalette,
      resetAccentPalettes,
    }),
    [
      preferences,
      resetAccentPalettes,
      setDeviceMode,
      setHapticAndSoundEnabled,
      setRoleAccentPalette,
      setTextScaleMode,
      setThemeMode,
    ],
  );
}

export function RoleThemeProvider({
  role,
  children,
}: PropsWithChildren<{ role: RoleThemeKey }>) {
  const entryId = useId();
  const { preferences } = useStaffPreferences();
  const effectivePaletteKey = resolveEffectivePaletteKey(role, preferences);
  const palette = useMemo(
    () => getRoleThemePalette(effectivePaletteKey, preferences.themeMode),
    [effectivePaletteKey, preferences.themeMode],
  );

  useEffect(() => {
    const activeUserId = getActiveStaffUserIdSnapshot();
    if (activeUserId) {
      setActivePreferenceAccount(activeUserId);
    }
  }, [role]);

  useEffect(() => {
    const existingIdx = activeRoleStack.findIndex((item) => item.id === entryId);
    if (existingIdx >= 0) {
      activeRoleStack[existingIdx] = { id: entryId, role };
    } else {
      activeRoleStack.push({ id: entryId, role });
    }
    notifyRoleListeners();
    return () => {
      const idx = activeRoleStack.findIndex((item) => item.id === entryId);
      if (idx >= 0) {
        activeRoleStack.splice(idx, 1);
        notifyRoleListeners();
      }
    };
  }, [entryId, role]);

  return (
    <RoleThemeContext.Provider value={palette}>
      {children}
    </RoleThemeContext.Provider>
  );
}

export function useRoleTheme(): RoleThemePalette {
  return useContext(RoleThemeContext);
}

/**
 * Reads the currently active dashboard role palette (plus Day/Dusk/Night mode)
 * from global overlays (e.g. LuxuryModalProvider, LiquidToastProvider, ThemeTransitionStage)
 * mounted at root layout above individual role stacks.
 */
export function useActiveRoleTheme(): RoleThemePalette {
  const activeRole = useSyncExternalStore(
    subscribeActiveRole,
    getActiveRoleKeySnapshot,
    getActiveRoleKeySnapshot,
  );
  const { preferences } = useStaffPreferences();
  const effectivePaletteKey = resolveEffectivePaletteKey(activeRole, preferences);
  return useMemo(
    () => getRoleThemePalette(effectivePaletteKey, preferences.themeMode),
    [effectivePaletteKey, preferences.themeMode],
  );
}

/**
 * Semantic color dictionary derived from the active RoleThemePalette (Day · Dusk · Night).
 * Every surface, text, border, accent, and status token stays >= 4.5:1 WCAG AA/AAA.
 * Note: `white` is strictly for light ink/icons on solid dark/primary buttons; card & input
 * backgrounds must always use `surface` / `surfaceGlass` / `surfaceSubtle` / `inputBg`.
 */
export function buildThemedColors(theme: RoleThemePalette) {
  return {
    ...COLORS,
    ink: theme.ink,
    ink2: theme.ink3,
    ink3: theme.ink3,
    text: theme.ink,
    navy: theme.ink,
    navyLine: theme.border,
    navyMuted: theme.muted,
    muted: theme.muted,
    info: theme.muted,
    placeholder: theme.placeholder,

    peacock: theme.primary,
    peacockDark: theme.interactiveAccent,
    peacockPressed: theme.primaryPressed,
    brand700: theme.primary,
    brand600: theme.interactiveAccent,
    brandBlue: theme.primary,
    blue: theme.primary,
    seaGlass: theme.accent,
    seaGlassDeep: theme.accentDeep,
    seaGlassSoft: theme.soft,
    seaGlassBorder: theme.border,
    brand50: theme.soft,
    brand200: theme.border,
    brand300: theme.accent,
    brandBlueSoft: theme.soft,
    brandBlueBorder: theme.accent,

    bg: theme.canvas,
    mist: theme.mist,
    mist2: theme.mist2,
    pillSurface: theme.mist2,
    infoBg: theme.mist2,
    line: theme.line,
    border: theme.line,
    borderInput: theme.borderInput,

    surface: theme.surface,
    surfaceGlass: theme.cardGlass,
    surfaceGlassSoft: theme.glassSoft,
    surfaceGlassBorder: theme.glassBorder,
    surfaceSubtle: theme.surfaceSubtle,
    inputBg: theme.inputBg,
    white: theme.onPrimary,

    success: theme.success,
    successStrong: theme.successStrong,
    successSoft: theme.successSoft,
    successBg: theme.successBg,

    error: theme.error,
    errorDark: theme.errorDark,
    errorBright: theme.error,
    errorSoft: theme.errorSoft,
    errorBg: theme.errorBg,

    warning: theme.warning,
    warningBright: theme.warningBright,
    warningSoft: theme.warningSoft,
    warningBg: theme.warningBg,

    accent: theme.isDark ? theme.warning : COLORS.accent,
    accentDark: theme.isDark ? theme.warning : COLORS.accentDark,
    accentSoft: theme.warningSoft,
    accentBorder: theme.warningBg,

    backdrop: theme.backdrop,
  };
}

export type ThemedColors = ReturnType<typeof buildThemedColors>;

export function useThemedColors(): ThemedColors {
  const theme = useRoleTheme();
  return useMemo(() => buildThemedColors(theme), [theme]);
}

const themedStyleCache = new WeakMap<
  (c: ThemedColors, theme: RoleThemePalette) => unknown,
  Map<string, unknown>
>();

/**
 * Builds and caches a React Native StyleSheet per `(role, mode)` pair so switching
 * Day / Dusk / Night updates every surface, border, and text token instantaneously
 * with zero per-render StyleSheet allocations.
 */
export function useThemedStyles<T>(
  factory: (c: ThemedColors, theme: RoleThemePalette) => T,
): T {
  const theme = useRoleTheme();
  const cacheKey = `${theme.key}:${theme.mode}`;

  let byMode = themedStyleCache.get(factory);
  if (!byMode) {
    byMode = new Map<string, unknown>();
    themedStyleCache.set(factory, byMode);
  }
  const existing = byMode.get(cacheKey);
  if (existing) return existing as T;

  const created = factory(buildThemedColors(theme), theme);
  byMode.set(cacheKey, created);
  return created;
}
