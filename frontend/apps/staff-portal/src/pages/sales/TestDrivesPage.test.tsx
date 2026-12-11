/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TestDrivesPage } from './TestDrivesPage';
import { SalesApiError } from '../../features/sales/services/sales-api';

const mockHooks = vi.hoisted(() => ({
  auth: {
    session: { accessToken: 'test-token' },
    user: {
      id: 'staff-1',
      displayName: 'Tư vấn viên',
      roles: ['CAR_SALES_STAFF'],
    },
  },
  appointments: {
    data: {
      items: [
        {
          id: 'appointment-today',
          leadId: 'lead-1',
          salesStaffId: 'staff-1',
          vin: 'MR2KUAA94N0040869',
          appointmentDate: new Date().toISOString(),
          endAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          createdAt: new Date().toISOString(),
          status: 'SCHEDULED',
        },
        {
          id: 'appointment-1',
          leadId: 'lead-1',
          salesStaffId: 'staff-1',
          vin: 'MR2KUAA94N0040869',
          appointmentDate: '2099-12-01T08:00:00+07:00',
          endAt: '2099-12-01T09:00:00+07:00',
          createdAt: '2098-12-01T00:00:00Z',
          status: 'SCHEDULED',
        },
        {
          id: 'appointment-2',
          leadId: 'lead-1',
          salesStaffId: 'staff-1',
          vin: 'MR2KUAA94N0040869',
          appointmentDate: '2099-12-01T10:00:00+07:00',
          endAt: '2099-12-01T11:00:00+07:00',
          createdAt: '2098-12-01T00:00:00Z',
          status: 'SCHEDULED',
        },
        {
          id: 'appointment-3',
          leadId: 'lead-1',
          salesStaffId: 'staff-1',
          vin: 'MR2KUAA94N0040869',
          appointmentDate: '2099-12-01T11:00:00+07:00',
          endAt: '2099-12-01T12:00:00+07:00',
          createdAt: '2098-12-01T00:00:00Z',
          status: 'SCHEDULED',
        },
      ],
    },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  },
  leads: {
    data: {
      items: [
        {
          id: 'lead-1',
          customerId: 'customer-1',
          customer: {
            id: 'customer-1',
            fullName: 'Nguyễn Văn An',
            phone: '0909123456',
            email: 'an@example.com',
          },
          contactFullName: null,
          contactPhone: null,
          contactEmail: null,
          assignedSalesStaffId: 'staff-1',
          interestedModelId: 1,
          source: 'WEB_PORTAL',
          status: 'CONTACTED',
          score: null,
          temperature: null,
          lastContactDate: null,
          nextFollowUpDate: null,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
          leadCode: 'LD-001',
          budgetMin: null,
          budgetMax: null,
          priority: 'NORMAL',
          lostReason: null,
          createdBy: 'staff-1',
          customerConvertedAt: null,
          customerConvertedBy: null,
        },
      ],
    },
    isPending: false,
    isError: false,
  },
  assignees: { data: [], isError: false },
  createMutation: {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
    reset: vi.fn(),
  },
  patchMutation: { mutate: vi.fn(), isPending: false, isError: false, error: null, reset: vi.fn() },
  uploadMutation: { mutate: vi.fn(), isPending: false, isError: false, error: null, reset: vi.fn() },
  statusMutation: { mutate: vi.fn(), isPending: false, isError: false, error: null },
  feedbackMutation: { mutate: vi.fn(), isPending: false, isError: false, error: null },
}));

vi.mock('@mekong/auth', () => ({ useAuth: () => mockHooks.auth }));
vi.mock('../../features/sales/hooks/use-lead-workflows', () => ({
  useTestDrives: () => mockHooks.appointments,
  useCreateTestDrive: () => mockHooks.createMutation,
  usePatchTestDrive: () => mockHooks.patchMutation,
  useUploadTestDriveLicenseImage: () => mockHooks.uploadMutation,
  useUpdateTestDriveStatus: () => mockHooks.statusMutation,
  useUpdateTestDriveFeedback: () => mockHooks.feedbackMutation,
}));
vi.mock('../../features/sales/hooks/use-leads', () => ({
  useLeadAssignees: () => mockHooks.assignees,
  useLeadMetrics: () => mockHooks.leads,
}));

afterEach(() => {
  cleanup();
  mockHooks.createMutation.isError = false;
  mockHooks.createMutation.error = null;
});

describe('TestDrivesPage booking form', () => {
  it('counts today appointments from the loaded Sales API rows', () => {
    render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    const overview = screen.getByRole('region', { name: 'Tổng quan lịch lái thử hôm nay' });
    expect(overview.textContent).toContain('Tổng lịch4');
    expect(overview.textContent).toContain('Hôm nay: 1 lịch');
    expect(overview.textContent).toContain('Đã lên lịch4');
  });

  it('shows selected Lead contact details and selectable future time slots', () => {
    render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Đăng ký lịch mới/ }));
    expect(
      screen.getByRole('option', { name: 'Nguyễn Văn An · 0909123456 · LD-001' }),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Lead phụ trách/), { target: { value: 'lead-1' } });

    expect((screen.getByLabelText('Họ và tên') as HTMLInputElement).value).toBe('Nguyễn Văn An');
    expect((screen.getByLabelText('Số điện thoại') as HTMLInputElement).value).toBe('0909123456');
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('an@example.com');

    fireEvent.change(screen.getByLabelText(/Ngày lái thử/), { target: { value: '2099-12-01' } });
    const timeSlots = screen.getAllByRole('button').filter((button) =>
      /^\d{2}:\d{2} – \d{2}:\d{2}$/.test(button.textContent ?? ''),
    );
    expect(timeSlots).toHaveLength(40);
    expect(
      (screen.getByRole('button', { name: '08:00 – 08:15' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: '08:15 – 08:30' })).toBeTruthy();
    const slot = screen.getByRole('button', { name: '09:00 – 09:15' });
    fireEvent.click(slot);
    expect(slot.getAttribute('aria-pressed')).toBe('true');
  });

  it('explains the backend reason when a booked slot conflicts', () => {
    mockHooks.createMutation.isError = true;
    mockHooks.createMutation.error = new SalesApiError(
      'Test drive request could not be completed',
      409,
      'TEST_DRIVE_CONFLICT',
    );

    render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Đăng ký lịch mới/ }));

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Xe hoặc nhân viên phụ trách đã có lịch');
    expect(alert.textContent).toContain('TEST_DRIVE_CONFLICT');
  });
});
