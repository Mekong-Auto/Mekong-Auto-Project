import { useSyncExternalStore } from 'react';

export type AppointmentReminderMark = {
  at: number;
  appointmentDate: string;
  by?: string;
};

type MarkMap = Record<string, AppointmentReminderMark>;

const STORAGE_KEY = 'staff-appointment-reminders';
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

function prune(map: MarkMap): MarkMap {
  const now = Date.now();
  return Object.fromEntries(
    Object.entries(map).filter(([, mark]) => now - mark.at < MAX_AGE_MS),
  );
}

function read(): MarkMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as MarkMap;
    return parsed && typeof parsed === 'object' ? prune(parsed) : {};
  } catch {
    return {};
  }
}

let current: MarkMap = read();
const listeners = new Set<() => void>();

function publish(next: MarkMap) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // bỏ qua khi trình duyệt chặn localStorage
  }
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    current = read();
    listeners.forEach((listener) => listener());
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function markAppointmentReminded(appointmentId: string, appointmentDate: string, by?: string) {
  publish({
    ...current,
    [appointmentId]: { at: Date.now(), appointmentDate, by },
  });
}

export function clearAppointmentReminded(appointmentId: string) {
  if (!current[appointmentId]) return;
  const next = { ...current };
  delete next[appointmentId];
  publish(next);
}

export function activeReminderMark(
  marks: MarkMap,
  appointmentId: string,
  appointmentDate: string,
): AppointmentReminderMark | null {
  const mark = marks[appointmentId];
  if (!mark) return null;
  // Lịch bị đổi giờ thì dấu nhắc cũ không còn giá trị.
  return mark.appointmentDate === appointmentDate ? mark : null;
}

export function useAppointmentReminderMarks() {
  return useSyncExternalStore(subscribe, () => current);
}
