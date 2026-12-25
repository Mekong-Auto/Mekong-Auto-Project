// src/theme/RoleThemeContext.tsx
import React, { createContext, useContext, useEffect, useId, useSyncExternalStore, type PropsWithChildren } from 'react';
import { ROLE_THEMES, type RoleThemeKey, type RoleThemePalette } from './tokens';

const RoleThemeContext = createContext<RoleThemePalette>(ROLE_THEMES.SERVICE_ADVISOR);

type ActiveRoleEntry = { id: string; role: RoleThemeKey };

const activeRoleStack: ActiveRoleEntry[] = [];
const listeners = new Set<() => void>();

function notifyRoleListeners() {
  listeners.forEach((listener) => listener());
}

function getActiveRoleSnapshot(): RoleThemePalette {
  const current = activeRoleStack[activeRoleStack.length - 1];
  return current ? ROLE_THEMES[current.role] : ROLE_THEMES.SERVICE_ADVISOR;
}

function subscribeActiveRole(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function RoleThemeProvider({
  role,
  children,
}: PropsWithChildren<{ role: RoleThemeKey }>) {
  const entryId = useId();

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
    <RoleThemeContext.Provider value={ROLE_THEMES[role]}>
      {children}
    </RoleThemeContext.Provider>
  );
}

export function useRoleTheme(): RoleThemePalette {
  return useContext(RoleThemeContext);
}

/**
 * Reads the currently active dashboard role palette from global overlays
 * (e.g. LuxuryModalProvider mounted at root layout above individual role stacks).
 */
export function useActiveRoleTheme(): RoleThemePalette {
  return useSyncExternalStore(
    subscribeActiveRole,
    getActiveRoleSnapshot,
    getActiveRoleSnapshot,
  );
}
