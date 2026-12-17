/** @vitest-environment jsdom */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { LeadAssignee, TestDriveResponse, TestDriveStatus } from '../../features/sales/types';
import { TestDriveManagerDashboard } from './TestDriveManagerDashboard';

function appointment(
  id: string,
  status: TestDriveStatus,
  appointmentDate: string,
  feedbackNotes: string | null,
  salesStaffId = 'staff-1',
): TestDriveResponse {
  return {
    id,
    leadId: `lead-${id}`,
    customerId: `customer-${id}`,
    salesStaffId,
    vin: 'MR2KUAA94N0040869',
    appointmentDate,
    licenseImageUrl: '',
    status,
    feedbackNotes,
    endAt: new Date(new Date(appointmentDate).getTime() + 60 * 60 * 1000).toISOString(),
    createdAt: appointmentDate,
  };
}

function statText(label: string): string {
  const card = screen.getAllByText(label)[0].closest('div.rounded-2xl');
  return card?.textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-16T09:00:00+07:00'));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('TestDriveManagerDashboard', () => {
  it('summarizes live appointment statuses, upcoming schedules, and missing feedback', () => {
    const now = new Date();
    const appointments = [
      appointment('scheduled', 'SCHEDULED', new Date(now.getTime() + 60 * 60 * 1000).toISOString(), null),
      appointment('completed', 'COMPLETED', new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(), null),
      appointment('cancelled', 'CANCELLED', new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString(), null, 'staff-2'),
    ];
    const staff: LeadAssignee[] = [
      { id: 'staff-1', name: 'Nhân viên Một' },
      { id: 'staff-2', name: 'Nhân viên Hai' },
    ];

    render(
      <TestDriveManagerDashboard
        rows={appointments}
        staff={staff}
        onSelectAppointment={vi.fn()}
      />,
    );

    expect(statText('Tổng lịch')).toContain('3');
    expect(statText('Lịch hôm nay')).toContain('1');
    expect(statText('Sắp diễn ra')).toContain('1');
    expect(statText('Đã hoàn thành')).toContain('50%');
    expect(statText('Đã hủy')).toContain('1');
    expect(statText('Thiếu phản hồi')).toContain('1');
    expect(screen.getByText('Nhân viên Một')).toBeTruthy();
    expect(screen.getByText('Nhân viên Hai')).toBeTruthy();
    expect(screen.getByText('Lượt lái thử theo VIN')).toBeTruthy();
  });

  it('opens appointment details from the upcoming list and staff performance drawer', () => {
    const now = new Date();
    const appointments = [
      appointment('scheduled', 'SCHEDULED', new Date(now.getTime() + 60 * 60 * 1000).toISOString(), null),
    ];
    const onSelectAppointment = vi.fn();
    const staff: LeadAssignee[] = [{ id: 'staff-1', name: 'Nhân viên Một' }];

    render(
      <TestDriveManagerDashboard
        rows={appointments}
        staff={staff}
        onSelectAppointment={onSelectAppointment}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /MR2KUAA94N0040869/ }));
    expect(onSelectAppointment).toHaveBeenLastCalledWith(appointments[0]);

    fireEvent.click(screen.getByRole('button', { name: 'Xem chi tiết lịch của Nhân viên Một' }));
    fireEvent.click(screen.getByRole('button', { name: /Chưa có phản hồi/ }));
    expect(onSelectAppointment).toHaveBeenLastCalledWith(appointments[0]);
  });
});
