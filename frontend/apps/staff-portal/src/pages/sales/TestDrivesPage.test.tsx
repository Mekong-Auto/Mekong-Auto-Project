/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TestDrivesPage } from '@mekong/sales/pages/TestDrivesPage';
import { SalesApiError } from '@mekong/sales/features/services/sales-api';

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
          appointmentDate: new Date(2099, 11, 1, 8).toISOString(),
          endAt: new Date(2099, 11, 1, 9).toISOString(),
          createdAt: '2098-12-01T00:00:00Z',
          status: 'SCHEDULED',
        },
        {
          id: 'appointment-2',
          leadId: 'lead-1',
          salesStaffId: 'staff-1',
          vin: 'MR2KUAA94N0040869',
          appointmentDate: new Date(2099, 11, 1, 10).toISOString(),
          endAt: new Date(2099, 11, 1, 11).toISOString(),
          createdAt: '2098-12-01T00:00:00Z',
          status: 'SCHEDULED',
        },
        {
          id: 'appointment-3',
          leadId: 'lead-1',
          salesStaffId: 'staff-1',
          vin: 'MR2KUAA94N0040869',
          appointmentDate: new Date(2099, 11, 1, 11).toISOString(),
          endAt: new Date(2099, 11, 1, 12).toISOString(),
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
    isPending: false as boolean,
    isError: false,
    error: null as Error | null,
    reset: vi.fn(),
  },
  patchMutation: {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
    reset: vi.fn(() => {
      mockHooks.patchMutation.isError = false;
      mockHooks.patchMutation.error = null;
    }),
  },
  uploadMutation: {
    mutate: vi.fn(),
    isPending: false as boolean,
    isError: false,
    error: null,
    reset: vi.fn(),
  },
  statusMutation: {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
    reset: vi.fn(() => {
      mockHooks.statusMutation.isError = false;
      mockHooks.statusMutation.error = null;
    }),
  },
  feedbackMutation: {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
    reset: vi.fn(() => {
      mockHooks.feedbackMutation.isError = false;
      mockHooks.feedbackMutation.error = null;
    }),
  },
}));

vi.mock('@mekong/auth', () => ({ useAuth: () => mockHooks.auth }));
vi.mock('@mekong/sales/features/hooks/use-lead-workflows', () => ({
  useTestDrives: () => mockHooks.appointments,
  useCreateTestDrive: () => mockHooks.createMutation,
  usePatchTestDrive: () => mockHooks.patchMutation,
  useUploadTestDriveLicenseImage: () => mockHooks.uploadMutation,
  useUpdateTestDriveStatus: () => mockHooks.statusMutation,
  useUpdateTestDriveFeedback: () => mockHooks.feedbackMutation,
  useAssignTestDriveStaff: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null, reset: vi.fn() }),
}));
vi.mock('@mekong/sales/features/hooks/use-leads', () => ({
  useLeadAssignees: () => mockHooks.assignees,
  useLeadMetrics: () => mockHooks.leads,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  mockHooks.auth.user.roles = ['CAR_SALES_STAFF'];
  mockHooks.createMutation.isError = false;
  mockHooks.createMutation.error = null;
  mockHooks.createMutation.isPending = false;
  mockHooks.patchMutation.isError = false;
  mockHooks.patchMutation.error = null;
  mockHooks.statusMutation.isError = false;
  mockHooks.statusMutation.error = null;
  mockHooks.feedbackMutation.isError = false;
  mockHooks.feedbackMutation.error = null;
  mockHooks.statusMutation.reset.mockClear();
  mockHooks.feedbackMutation.reset.mockClear();
  mockHooks.patchMutation.mutate.mockReset();
  mockHooks.patchMutation.reset.mockClear();
  mockHooks.uploadMutation.isPending = false;
  mockHooks.uploadMutation.mutate.mockReset();
  mockHooks.createMutation.mutate.mockReset();
  mockHooks.appointments.data.items = mockHooks.appointments.data.items.filter(
    (row) => row.id !== 'appointment-overlap',
  );
  const appointment = mockHooks.appointments.data.items.find((row) => row.id === 'appointment-1');
  if (appointment) {
    Object.assign(appointment, {
      status: 'SCHEDULED',
      salesStaffId: 'staff-1',
      licenseImageUrl: undefined,
    });
  }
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
    expect(timeSlots).toHaveLength(10);
    expect(
      (screen.getByRole('button', { name: '08:00 – 09:00' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: '09:00 – 10:00' })).toBeTruthy();
    expect(screen.getByText(/Mỗi khung giờ kéo dài 60 phút/)).toBeTruthy();
    const timeInput = screen.getByLabelText(/Giờ lái thử/) as HTMLInputElement;
    fireEvent.change(timeInput, { target: { value: '09:15' } });
    expect(timeInput.value).toBe('09:15');
    const slot = screen.getByRole('button', { name: '09:00 – 10:00' });
    fireEvent.click(slot);
    expect(slot.getAttribute('aria-pressed')).toBe('true');
    expect(timeInput.value).toBe('09:00');
  });

  it('rounds the default slot forward and preserves a chosen time while entering a VIN', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 0, 1, 9, 20));
    render(
      <MemoryRouter initialEntries={['/staff/sales/test-drives?new=1']}>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('button', { name: '10:00 – 11:00' }).getAttribute('aria-pressed'),
    ).toBe('true');

    fireEvent.change(screen.getByLabelText(/Ngày lái thử/), { target: { value: '2099-12-01' } });
    const selectedSlot = screen.getByRole('button', { name: '13:00 – 14:00' });
    fireEvent.click(selectedSlot);
    fireEvent.change(screen.getByLabelText(/VIN xe lái thử/), {
      target: { value: 'MR2KUAA94N0040869' },
    });

    expect(selectedSlot.getAttribute('aria-pressed')).toBe('true');
  });

  it('resets the default slot to opening time when rounding before business hours', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 0, 1, 7, 20));
    render(
      <MemoryRouter initialEntries={['/staff/sales/test-drives?new=1']}>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('button', { name: '08:00 – 09:00' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('does not open the create form for a read-only manager on the new route', () => {
    mockHooks.auth.user.roles = ['GENERAL_MANAGER'];
    render(
      <MemoryRouter initialEntries={['/staff/sales/test-drives?new=1']}>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('dialog', { name: 'Đăng ký lịch lái thử' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Đăng ký lịch mới/ })).toBeNull();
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

  it('rejects manually entered appointment times outside business hours', () => {
    render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Đăng ký lịch mới/ }));
    fireEvent.change(screen.getByLabelText(/Lead phụ trách/), { target: { value: 'lead-1' } });
    fireEvent.change(screen.getByLabelText(/Ngày lái thử/), { target: { value: '2099-12-01' } });
    fireEvent.change(screen.getByLabelText(/VIN xe lái thử/), {
      target: { value: 'MR2KUAA94N0040869' },
    });
    const timeInput = screen.getByLabelText(/Giờ lái thử/) as HTMLInputElement;
    expect(timeInput.min).toBe('08:00');
    expect(timeInput.max).toBe('17:59');
    fireEvent.change(timeInput, { target: { value: '18:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo lịch hẹn' }));

    expect(screen.getByRole('alert').textContent).toContain('08:00–17:59');
    expect(mockHooks.createMutation.mutate).not.toHaveBeenCalled();
  });

  it('prevents cancelling or dismissing the form while the license image is uploading', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 11, 1, 7));
    const { rerender } = render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Đăng ký lịch mới/ }));
    mockHooks.uploadMutation.isPending = true;
    rerender(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    expect((screen.getByRole('button', { name: 'Huỷ' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ' }));
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.getByText('Đăng ký lịch lái thử')).toBeTruthy();
    expect(mockHooks.createMutation.mutate).not.toHaveBeenCalled();

    mockHooks.uploadMutation.isPending = false;
    mockHooks.createMutation.isPending = true;
    rerender(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByText('Đăng ký lịch lái thử')).toBeTruthy();
  });

  it('shows status and feedback mutation errors in the drawer and resets them when closed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 11, 1, 7));
    mockHooks.statusMutation.isError = true;
    mockHooks.statusMutation.error = new SalesApiError('Conflict', 409, 'TEST_DRIVE_CONFLICT');
    mockHooks.feedbackMutation.isError = true;
    mockHooks.feedbackMutation.error = new SalesApiError('Conflict', 409, 'TEST_DRIVE_CONCURRENT_CHANGE');
    const { rerender } = render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTitle(/08:00.*MR2KUAA94N0040869/));
    expect(screen.queryByRole('alert')).toBeNull();
    mockHooks.statusMutation.isError = true;
    mockHooks.statusMutation.error = new SalesApiError('Conflict', 409, 'TEST_DRIVE_CONFLICT');
    mockHooks.feedbackMutation.isError = true;
    mockHooks.feedbackMutation.error = new SalesApiError('Conflict', 409, 'TEST_DRIVE_CONCURRENT_CHANGE');
    rerender(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Không cập nhật được lịch/).textContent).toContain('Xe hoặc nhân viên phụ trách');
    expect(screen.getByText(/Không lưu được phản hồi/).textContent).toContain('Lịch vừa thay đổi');
    expect(mockHooks.statusMutation.reset).toHaveBeenCalledTimes(1);
    expect(mockHooks.feedbackMutation.reset).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));

    expect(mockHooks.statusMutation.reset).toHaveBeenCalledTimes(2);
    expect(mockHooks.feedbackMutation.reset).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('edits appointment date and time with available slots and rejects conflicts', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 11, 1, 7));
    render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTitle(/08:00.*MR2KUAA94N0040869/));
    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh lịch' }));

    const dateInput = screen.getByLabelText(/Ngày lái thử/) as HTMLInputElement;
    const timeInput = screen.getByLabelText(/Giờ lái thử/) as HTMLInputElement;
    expect(dateInput.type).toBe('date');
    expect(dateInput.value).toBe('2099-12-01');
    expect(timeInput.type).toBe('time');
    expect(timeInput.value).toBe('08:00');

    const availableSlot = screen.getByRole('button', { name: '09:00 – 10:00' });
    const conflictingSlot = screen.getByRole('button', { name: '10:00 – 11:00' }) as HTMLButtonElement;
    expect(availableSlot.getAttribute('aria-pressed')).toBe('false');
    expect(conflictingSlot.disabled).toBe(true);

    fireEvent.change(timeInput, { target: { value: '10:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(screen.getByRole('alert').textContent).toContain('đã có lịch trong khung giờ này');
    expect(mockHooks.patchMutation.mutate).not.toHaveBeenCalled();

    fireEvent.click(availableSlot);
    expect(timeInput.value).toBe('09:00');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(mockHooks.patchMutation.mutate.mock.calls[0][0]).toEqual({
      id: 'appointment-1',
      request: {
        vin: 'MR2KUAA94N0040869',
        appointmentDate: new Date(2099, 11, 1, 9).toISOString(),
      },
    });
  });

  it('localizes edit errors and closes editing if the selected appointment is no longer scheduled', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 11, 1, 7));
    mockHooks.patchMutation.isError = true;
    mockHooks.patchMutation.error = new SalesApiError('Past date', 422, 'APPOINTMENT_IN_PAST');
    const appointment = mockHooks.appointments.data.items.find((row) => row.id === 'appointment-1');
    const originalStatus = appointment?.status;
    const { rerender } = render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTitle(/08:00.*MR2KUAA94N0040869/));
    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh lịch' }));

    expect(mockHooks.patchMutation.reset).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Khung giờ đã chọn không còn ở tương lai/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Ngày lái thử/), { target: { value: '2099-12-01' } });
    const editTimeInput = screen.getByLabelText(/Giờ lái thử/) as HTMLInputElement;
    expect(editTimeInput.min).toBe('08:00');
    expect(editTimeInput.max).toBe('17:59');
    fireEvent.change(editTimeInput, { target: { value: '18:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(screen.getByText(/Giờ lái thử phải nằm trong giờ làm việc/)).toBeTruthy();
    expect(mockHooks.patchMutation.mutate).not.toHaveBeenCalled();
    mockHooks.patchMutation.isError = true;
    mockHooks.patchMutation.error = new SalesApiError('Past date', 422, 'APPOINTMENT_IN_PAST');
    rerender(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Khung giờ đã chọn không còn ở tương lai/)).toBeTruthy();

    if (appointment) appointment.status = 'COMPLETED';
    rerender(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: 'Lưu thay đổi' })).toBeNull();
    if (appointment && originalStatus) appointment.status = originalStatus;
  });

  it('shows external license images as links to the appointment owner', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 11, 1, 7));
    const appointment = mockHooks.appointments.data.items.find((row) => row.id === 'appointment-1');
    if (appointment) {
      Object.assign(appointment, {
        licenseImageUrl: 'https://storage.mekongauto.vn/licenses/gplx_sample.jpg',
      });
    }
    render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTitle(/08:00.*MR2KUAA94N0040869/));

    const imageLink = screen.getByRole('link', { name: 'Mở ảnh giấy phép lái xe' });
    expect(imageLink.getAttribute('href')).toBe('https://storage.mekongauto.vn/licenses/gplx_sample.jpg');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not expose another sales representative’s license image', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 11, 1, 7));
    const appointment = mockHooks.appointments.data.items.find((row) => row.id === 'appointment-1');
    if (appointment) {
      Object.assign(appointment, {
        salesStaffId: 'staff-2',
        licenseImageUrl: 'https://storage.mekongauto.vn/licenses/gplx_sample.jpg',
      });
    }
    render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTitle(/08:00.*MR2KUAA94N0040869/));

    expect(screen.queryByText('ẢNH GIẤY PHÉP LÁI XE')).toBeNull();
  });

  it('splits overlapping appointments into separate calendar columns', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2099, 11, 1, 7));
    mockHooks.appointments.data.items.push({
      id: 'appointment-overlap',
      leadId: 'lead-2',
      salesStaffId: 'staff-2',
      vin: 'MR2KUAA94N0040860',
      appointmentDate: new Date(2099, 11, 1, 8, 30).toISOString(),
      endAt: new Date(2099, 11, 1, 9, 30).toISOString(),
      createdAt: '2098-12-01T00:00:00Z',
      status: 'SCHEDULED',
    });
    render(
      <MemoryRouter>
        <TestDrivesPage />
      </MemoryRouter>,
    );

    const first = screen.getByTitle(/08:00.*MR2KUAA94N0040869/);
    const second = screen.getByTitle(/08:30.*MR2KUAA94N0040860/);
    expect(first.style.width).toBe('calc(50% - 8px)');
    expect(second.style.width).toBe('calc(50% - 8px)');
    expect(first.style.left).not.toBe(second.style.left);

    mockHooks.appointments.data.items.pop();
  });
});
