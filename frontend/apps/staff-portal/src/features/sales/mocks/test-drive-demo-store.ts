import { useSyncExternalStore } from 'react';
import type { TestDriveDemoRecord } from '../types';
import {
  createTestDriveDemoAppointments,
  transitionTestDriveStatus,
  updateCompletedTestDriveFeedback,
  type TestDriveAppointmentInput,
  type TestDriveTerminalStatus,
} from './test-drives-demo';

interface TestDriveDemoState {
  appointments: TestDriveDemoRecord[];
}

let state: TestDriveDemoState = { appointments: createTestDriveDemoAppointments() };
const listeners = new Set<() => void>();

function publish(appointments: TestDriveDemoRecord[]) {
  state = { appointments };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTestDriveDemoStore() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function addTestDriveDemoAppointment(appointment: TestDriveDemoRecord) {
  publish([appointment, ...state.appointments]);
}

export function rescheduleTestDriveDemoAppointment(
  appointmentId: string,
  values: TestDriveAppointmentInput,
  customerName: string,
  customerPhone: string,
  advisor: string,
) {
  const current = state.appointments.find((appointment) => appointment.id === appointmentId);
  if (!current || current.status !== 'SCHEDULED') return null;

  const updated = { ...current, ...values, customerName, customerPhone, advisor };
  publish(state.appointments.map((appointment) => appointment.id === appointmentId ? updated : appointment));
  return updated;
}

export function setTestDriveDemoStatus(
  appointmentId: string,
  status: TestDriveTerminalStatus,
  feedbackNotes = '',
) {
  const current = state.appointments.find((appointment) => appointment.id === appointmentId);
  if (!current) return null;
  const updated = transitionTestDriveStatus(current, status, feedbackNotes);
  if (!updated) return null;
  publish(state.appointments.map((appointment) => appointment.id === appointmentId ? updated : appointment));
  return updated;
}

export function saveTestDriveDemoFeedback(appointmentId: string, feedbackNotes: string) {
  const current = state.appointments.find((appointment) => appointment.id === appointmentId);
  if (!current) return null;
  const updated = updateCompletedTestDriveFeedback(current, feedbackNotes);
  if (!updated) return null;
  publish(state.appointments.map((appointment) => appointment.id === appointmentId ? updated : appointment));
  return updated;
}
