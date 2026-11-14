import { describe, expect, it } from 'vitest';
import { customersDemo } from './customers-demo';
import { leadsDemo } from './leads-demo';
import {
  buildTestDriveDemoAppointment,
  createTestDriveDemoAppointments,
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
    const lead = leadsDemo.find((item) => item.id === 'LD-2026-006');
    const customer = customersDemo.find((item) => item.id === lead?.customerId);
    expect(lead).toBeDefined();
    expect(customer).toBeDefined();
    if (!lead || !customer) return;

    const result = buildTestDriveDemoAppointment({
      leadId: lead.id,
      customerId: customer.id,
      vehicle: lead.interestedVehicle,
      date: '2026-11-17',
      time: '09:30',
      durationMinutes: 60,
    }, leadsDemo, customersDemo, () => 'TD-TEST-1');
    const invalidLink = buildTestDriveDemoAppointment({
      leadId: lead.id,
      customerId: customersDemo[0].id,
      vehicle: lead.interestedVehicle,
      date: '2026-11-17',
      time: '09:30',
      durationMinutes: 60,
    }, leadsDemo, customersDemo, () => 'TD-TEST-2');

    expect(result?.id).toBe('TD-TEST-1');
    expect(result?.status).toBe('SCHEDULED');
    expect(invalidLink).toBeNull();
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
