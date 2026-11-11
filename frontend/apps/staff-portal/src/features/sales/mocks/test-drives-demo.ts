import { addDays, format, startOfWeek } from 'date-fns';
import { customersDemo } from './customers-demo';
import type { TestDriveDemoRecord } from '../types';

export function createTestDriveDemoAppointments(referenceDate = new Date()): TestDriveDemoRecord[] {
  const monday = startOfWeek(referenceDate, { weekStartsOn: 1 });
  const entries = [
    { customerIndex: 0, day: 1, time: '09:30', status: 'CONFIRMED' },
    { customerIndex: 1, day: 1, time: '10:30', status: 'PENDING_CONFIRMATION' },
    { customerIndex: 2, day: 1, time: '14:00', status: 'COMPLETED' },
    { customerIndex: 3, day: 2, time: '11:00', status: 'CONFIRMED' },
    { customerIndex: 4, day: 4, time: '15:30', status: 'PENDING_CONFIRMATION' },
    { customerIndex: 5, day: 5, time: '09:00', status: 'CONFIRMED' },
  ] as const;

  return entries.map((entry, index) => {
    const customer = customersDemo[entry.customerIndex];
    return {
      id: `TD-DEMO-${index + 1}`,
      customerId: customer.id,
      customerName: customer.fullName,
      customerPhone: customer.phone,
      vehicle: customer.interestedVehicle,
      date: format(addDays(monday, entry.day), 'yyyy-MM-dd'),
      time: entry.time,
      durationMinutes: 60,
      advisor: customer.assignedSalesperson,
      status: entry.status,
    };
  });
}
