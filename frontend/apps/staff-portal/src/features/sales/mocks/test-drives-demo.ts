import { addDays, format, startOfWeek } from 'date-fns';
import type { CustomerCrmDemoRecord, LeadPipelineDemoRecord, TestDriveDemoRecord } from '../types';
import type { TestDriveStatus } from '../types';
import { customersDemo } from './customers-demo';
import { leadsDemo } from './leads-demo';

export type TestDriveAppointmentInput = Pick<
  TestDriveDemoRecord,
  'leadId' | 'customerId' | 'vehicle' | 'date' | 'time' | 'durationMinutes'
>;

export type TestDriveTerminalStatus = Exclude<TestDriveStatus, 'SCHEDULED'>;

let appointmentSequence = 0;

export function createTestDriveDemoAppointments(referenceDate = new Date()): TestDriveDemoRecord[] {
  const lead = leadsDemo.find((item) => item.id === 'LD-2026-006');
  const customer = customersDemo.find((item) => item.id === lead?.customerId);
  if (!lead || !customer) return [];

  const monday = startOfWeek(referenceDate, { weekStartsOn: 1 });
  const shared = {
    leadId: lead.id,
    customerId: customer.id,
    customerName: customer.fullName,
    customerPhone: customer.phone,
    vehicle: lead.interestedVehicle,
    durationMinutes: 60,
    advisor: lead.assignedTo,
  };

  return [
    {
      id: 'TD-DEMO-001',
      ...shared,
      date: format(addDays(monday, -1), 'yyyy-MM-dd'),
      time: '14:00',
      status: 'COMPLETED',
      feedbackNotes: 'Dữ liệu minh họa: khách hàng đã hoàn tất buổi lái thử.',
    },
    {
      id: 'TD-DEMO-002',
      ...shared,
      date: format(addDays(monday, 1), 'yyyy-MM-dd'),
      time: '09:30',
      status: 'SCHEDULED',
    },
    {
      id: 'TD-DEMO-003',
      ...shared,
      date: format(addDays(monday, 3), 'yyyy-MM-dd'),
      time: '15:30',
      status: 'CANCELLED',
    },
  ];
}

function createAppointmentId() {
  appointmentSequence += 1;
  return `TD-DEMO-${Date.now()}-${appointmentSequence}`;
}

export function buildTestDriveDemoAppointment(
  input: TestDriveAppointmentInput,
  leads: LeadPipelineDemoRecord[],
  customers: CustomerCrmDemoRecord[],
  idFactory: () => string = createAppointmentId,
): TestDriveDemoRecord | null {
  const lead = leads.find((item) => item.id === input.leadId);
  const customer = customers.find((item) => item.id === input.customerId);
  if (!lead || !customer || lead.customerId !== customer.id) return null;

  return {
    id: idFactory(),
    ...input,
    customerName: customer.fullName,
    customerPhone: customer.phone,
    advisor: lead.assignedTo,
    status: 'SCHEDULED',
  };
}

export function hasTestDriveScheduleConflict(
  candidate: TestDriveAppointmentInput,
  appointments: TestDriveDemoRecord[],
  excludedAppointmentId?: string,
): boolean {
  const [candidateHours, candidateMinutes] = candidate.time.split(':').map(Number);
  const candidateStart = candidateHours * 60 + candidateMinutes;
  const candidateEnd = candidateStart + candidate.durationMinutes;

  return appointments.some((appointment) => {
    if (
      appointment.id === excludedAppointmentId
      || appointment.status !== 'SCHEDULED'
      || appointment.date !== candidate.date
      || (appointment.leadId !== candidate.leadId && appointment.vehicle !== candidate.vehicle)
    ) {
      return false;
    }

    const [hours, minutes] = appointment.time.split(':').map(Number);
    const start = hours * 60 + minutes;
    const end = start + appointment.durationMinutes;
    return candidateStart < end && start < candidateEnd;
  });
}

export function transitionTestDriveStatus(
  appointment: TestDriveDemoRecord,
  status: TestDriveTerminalStatus,
  feedbackNotes = '',
): TestDriveDemoRecord | null {
  if (appointment.status !== 'SCHEDULED') return null;
  return {
    ...appointment,
    status,
    feedbackNotes: status === 'COMPLETED' ? feedbackNotes.trim() || undefined : undefined,
  };
}

export function updateCompletedTestDriveFeedback(
  appointment: TestDriveDemoRecord,
  feedbackNotes: string,
): TestDriveDemoRecord | null {
  if (appointment.status !== 'COMPLETED') return null;
  return { ...appointment, feedbackNotes: feedbackNotes.trim() || undefined };
}
