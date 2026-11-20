import { describe, expect, it } from 'vitest';
import { customersDemo } from './customers-demo';
import { leadsDemo } from './leads-demo';
import {
  buildTestDriveDemoAppointment,
  createTestDriveDemoAppointments,
  hasTestDriveScheduleConflict,
  transitionTestDriveStatus,
  updateCompletedTestDriveFeedback,
} from './test-drives-demo';

describe('sales test drive demo data', () => {
  it('uses only linked Lead and Customer records and SQL-supported statuses', () => {
    const appointments = createTestDriveDemoAppointments(new Date(2026, 10, 15));

    expect(appointments.length).toBeGreaterThan(0);
    for (const appointment of appointments) {
      const lead = leadsDemo.find((item) => item.id === appointment.leadId);
      expect(lead?.customerId).toBe(appointment.customerId);
      expect(customersDemo.some((customer) => customer.id === appointment.customerId)).toBe(true);
      expect(['SCHEDULED', 'COMPLETED', 'CANCELLED']).toContain(appointment.status);
    }
  });

  it('builds a scheduled appointment only for the Lead’s linked Customer', () => {
    const lead = leadsDemo.find((item) => item.id === 'LD-2026-007');
    const customer = customersDemo.find((item) => item.id === lead?.customerId);
    expect(lead).toBeDefined();
    expect(customer).toBeDefined();
    if (!lead || !customer) return;

    const existingAppointments = createTestDriveDemoAppointments(new Date(2026, 10, 15));
    const result = buildTestDriveDemoAppointment({
      leadId: lead.id,
      customerId: customer.id,
      vehicle: lead.interestedVehicle,
      date: '2026-11-17',
      time: '09:00',
      durationMinutes: 60,
    }, leadsDemo, customersDemo, () => 'TD-TEST-1');
    const invalidLink = buildTestDriveDemoAppointment({
      leadId: lead.id,
      customerId: customersDemo.find((item) => item.id !== customer.id)?.id ?? '',
      vehicle: lead.interestedVehicle,
      date: '2026-11-17',
      time: '09:00',
      durationMinutes: 60,
    }, leadsDemo, customersDemo, () => 'TD-TEST-2');

    expect(result?.id).toBe('TD-TEST-1');
    expect(result?.status).toBe('SCHEDULED');
    expect(hasTestDriveScheduleConflict(result!, existingAppointments)).toBe(false);
    expect(invalidLink).toBeNull();
  });

  it('rejects overlapping active bookings for the same Lead or vehicle', () => {
    const appointment = createTestDriveDemoAppointments(new Date(2026, 10, 15))
      .find((item) => item.status === 'SCHEDULED');
    expect(appointment).toBeDefined();
    if (!appointment) return;

    const overlapping = {
      leadId: appointment.leadId,
      customerId: appointment.customerId,
      vehicle: appointment.vehicle,
      date: appointment.date,
      time: '10:00',
      durationMinutes: 60,
    };
    const adjacent = { ...overlapping, time: '10:30', leadId: 'another-lead', vehicle: 'Another model' };

    expect(hasTestDriveScheduleConflict(overlapping, [appointment])).toBe(true);
    expect(hasTestDriveScheduleConflict(overlapping, [appointment], appointment.id)).toBe(false);
    expect(hasTestDriveScheduleConflict(adjacent, [appointment])).toBe(false);
    expect(hasTestDriveScheduleConflict(
      { ...overlapping, time: '10:30' },
      [{ ...appointment, status: 'CANCELLED' }],
    )).toBe(false);
  });

  it('allows only scheduled appointments to transition to terminal states', () => {
    const scheduled = createTestDriveDemoAppointments(new Date(2026, 10, 15))
      .find((appointment) => appointment.status === 'SCHEDULED');
    expect(scheduled).toBeDefined();
    if (!scheduled) return;

    const completed = transitionTestDriveStatus(scheduled, 'COMPLETED', 'Khách phản hồi tốt.');
    expect(completed?.feedbackNotes).toBe('Khách phản hồi tốt.');
    expect(completed && transitionTestDriveStatus(completed, 'CANCELLED')).toBeNull();
    expect(updateCompletedTestDriveFeedback(completed!, 'Đã lưu phản hồi.')).toMatchObject({
      feedbackNotes: 'Đã lưu phản hồi.',
    });
  });
});
