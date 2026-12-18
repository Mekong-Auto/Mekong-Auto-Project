// src/theme/RoleThemeContext.tsx
import React, { createContext, useContext, type PropsWithChildren } from 'react';
import { ROLE_THEMES, type RoleThemeKey, type RoleThemePalette } from './tokens';

const RoleThemeContext = createContext<RoleThemePalette>(ROLE_THEMES.SERVICE_ADVISOR);

export function RoleThemeProvider({
  role,
  children,
}: PropsWithChildren<{ role: RoleThemeKey }>) {
  return (
    <RoleThemeContext.Provider value={ROLE_THEMES[role]}>
      {children}
    </RoleThemeContext.Provider>
  );
}

export function useRoleTheme(): RoleThemePalette {
  return useContext(RoleThemeContext);
}
