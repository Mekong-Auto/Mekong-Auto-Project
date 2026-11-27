import { useSyncExternalStore } from 'react';

export type SidebarMode = 'navy' | 'light';

const STORAGE_KEY = 'staff-sidebar-mode';

function readMode(): SidebarMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'navy';
  } catch {
    return 'navy';
  }
}

let current: SidebarMode = readMode();
const listeners = new Set<() => void>();

function apply(mode: SidebarMode) {
  document.documentElement.dataset.sidebarTheme = mode;
}

apply(current);

export function setSidebarMode(mode: SidebarMode) {
  current = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // bỏ qua khi trình duyệt chặn localStorage
  }
  apply(mode);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSidebarMode() {
  const mode = useSyncExternalStore(subscribe, () => current);
  return [mode, setSidebarMode] as const;
}
