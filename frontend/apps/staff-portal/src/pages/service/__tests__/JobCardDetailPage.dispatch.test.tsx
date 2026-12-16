/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '@mekong/api-client';
import type { StaffJobCard, StaffJobTask } from '@mekong/api-client';
import { JobCardDetailPage } from '../JobCardDetailPage';

const api = vi.hoisted(() => ({
  getStaffJobCard: vi.fn(),
  getStaffVehicle: vi.fn(),
  getStaffVehicleServiceHistory: vi.fn(),
  listStaffJobTasks: vi.fn(),
  listStaffQuotations: vi.fn(),
  listStaffServiceOperations: vi.fn(),
  listStaffTechnicians: vi.fn(),
  getStaffServiceBays: vi.fn(),
  listStaffJobCardChangeLogs: vi.fn(),
  listStaffJobCardBackorders: vi.fn(),
  listStaffCsat: vi.fn(),
  dispatchStaffJobCard: vi.fn(),
  assignStaffJobTask: vi.fn(),
  listStaffInspectionPackages: vi.fn().mockResolvedValue([]),
  listStaffInspectionGroups: vi.fn().mockResolvedValue([]),
  describeWorkshopError: vi.fn((error: unknown, fallback: string) => {
    if (error instanceof ApiError) {
      const details = error.details as { message?: unknown } | undefined;
      if (typeof details?.message === 'string' && details.message) return details.message;
      return error.message || fallback;
    }
    return error instanceof Error ? error.message : fallback;
  }),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'user-1',
    fullName: 'Quản đốc',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['QUOTE_CREATE', 'JOB_CARD_ASSIGN', 'JOB_CARD_UPDATE', 'HANDOVER_MANAGE'],
  } as Record<string, unknown>,
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user, logout: vi.fn(), login: vi.fn() }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function job(): StaffJobCard {
  return {
    id: 'job-1',
    jobCardNumber: 'JC-DP-01',
    vin: 'VIN12345678901234',
    customerId: 'cust-1',
    serviceType: 'PERIODIC_MAINTENANCE',
    status: 'CUSTOMER_APPROVED',
    createdAt: '2026-12-15T08:00:00+07:00',
    intakePhotos: ['data:image/png;base64,AA=='],
    initialSymptoms: 'Thay dầu định kỳ',
  };
}

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Thay dầu động cơ',
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'PENDING',
    taskType: 'MAINTENANCE',
    approvalStatus: 'NOT_REQUIRED',
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={['/staff/service/job-cards/job-1']}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/staff/service/job-cards/:id" element={<JobCardDetailPage />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function openDispatchPanel() {
  renderPage();
  const heading = await screen.findByText('Phân công xe · 1 khoang · 1–2 KTV');
  expect(heading).toBeTruthy();
  const bayTrigger = screen.getByLabelText(/Khoang chính/) as HTMLButtonElement;
  const leadTrigger = screen.getByLabelText(/KTV chính/) as HTMLButtonElement;
  const helperTrigger = screen.getByLabelText(/KTV phụ/) as HTMLButtonElement;
  fireEvent.click(leadTrigger);
  await screen.findByRole('option', { name: /KTV A/ });
  fireEvent.keyDown(document, { key: 'Escape' });
  return { bayTrigger, leadTrigger, helperTrigger };
}

function choosePickerOption(label: RegExp, optionName: RegExp | string) {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(screen.getByRole('option', { name: optionName }));
}

beforeEach(() => {
  api.getStaffJobCard.mockReset().mockResolvedValue(job());
  api.getStaffVehicle.mockReset().mockResolvedValue({
    vin: 'VIN12345678901234',
    model: 'CX-5',
    licensePlate: '30A-12345',
  });
  api.getStaffVehicleServiceHistory.mockReset().mockResolvedValue([]);
  api.listStaffJobTasks.mockReset().mockResolvedValue([task()]);
  api.listStaffQuotations.mockReset().mockResolvedValue([]);
  api.listStaffServiceOperations.mockReset().mockResolvedValue([]);
  api.listStaffTechnicians.mockReset().mockResolvedValue([
    { id: 'tech-1', fullName: 'KTV A', roleCode: 'TECHNICIAN', status: 'AVAILABLE' },
    { id: 'tech-2', fullName: 'KTV B', roleCode: 'TECHNICIAN', status: 'AVAILABLE' },
    { id: 'tech-busy', fullName: 'KTV Bận', roleCode: 'TECHNICIAN', status: 'BUSY' },
  ]);
  api.getStaffServiceBays.mockReset().mockResolvedValue([
    { id: 6, bayNumber: 'BAY-6', active: true, status: 'AVAILABLE' },
    { id: 7, bayNumber: 'BAY-7', active: true, status: 'BUSY' },
  ]);
  api.listStaffJobCardChangeLogs.mockReset().mockResolvedValue([]);
  api.listStaffJobCardBackorders.mockReset().mockResolvedValue([]);
  api.listStaffCsat.mockReset().mockResolvedValue([]);
  api.dispatchStaffJobCard.mockReset().mockResolvedValue({
    jobCardId: 'job-1',
    bayId: 6,
    bayNumber: 'BAY-6',
    leadTechnicianId: 'tech-1',
    leadTechnicianName: 'KTV A',
    helperTechnicianId: null,
    dispatchedTaskCount: 1,
    skippedTasks: [],
  });
  api.assignStaffJobTask.mockReset().mockResolvedValue(
    task({ status: 'DISPATCHED', technicianId: 'tech-1', technicianName: 'KTV A', bayId: 6, bayNumber: 'BAY-6' }),
  );
});

afterEach(cleanup);

describe('Chi tiết Job Card — phân công & availability (FE-WS-01/02)', () => {
  it('query availability theo jobCardId, disable KTV/khoang bận, chặn thiếu KTV chính', async () => {
    const { bayTrigger, leadTrigger, helperTrigger } = await openDispatchPanel();

    expect(api.listStaffTechnicians).toHaveBeenCalledWith('job-1');
    expect(api.getStaffServiceBays).toHaveBeenCalledWith('job-1');

    fireEvent.click(leadTrigger);
    expect(await screen.findByRole('option', { name: /KTV Bận/ })).toHaveProperty('disabled', true);
    fireEvent.keyDown(document, { key: 'Escape' });

    fireEvent.click(bayTrigger);
    expect(await screen.findByRole('option', { name: /BAY-7/ })).toHaveProperty('disabled', true);
    fireEvent.keyDown(document, { key: 'Escape' });

    fireEvent.click(helperTrigger);
    expect(await screen.findByRole('option', { name: /KTV A/ })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });

    const submit = screen.getByRole('button', { name: /Phân công cả xe/i });
    expect(submit).toHaveProperty('disabled', true);

    choosePickerOption(/Khoang chính/, /BAY-6/);
    expect(bayTrigger.textContent).toContain('Khoang BAY-6');
    expect(submit).toHaveProperty('disabled', true);
    fireEvent.click(submit);
    expect(api.dispatchStaffJobCard).not.toHaveBeenCalled();

    // Chọn KTV chính thì KTV phụ không còn được chọn trùng.
    choosePickerOption(/KTV chính/, /KTV A/);
    fireEvent.click(helperTrigger);
    expect(screen.queryByRole('option', { name: /KTV A/ })).toBeNull();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(submit).toHaveProperty('disabled', false);
  });

  it('tìm KTV không dấu và lọc nhanh theo trạng thái', async () => {
    const { leadTrigger } = await openDispatchPanel();
    fireEvent.click(leadTrigger);
    const search = screen.getByPlaceholderText('Tìm kỹ thuật viên…');
    fireEvent.change(search, { target: { value: 'ban' } });
    expect(screen.getByRole('option', { name: /KTV Bận/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /KTV A/ })).toBeNull();

    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Đang bận \(1\)/ }));
    expect(screen.getByRole('option', { name: /KTV Bận/ })).toBeTruthy();
    expect(screen.queryByRole('option', { name: /KTV A/ })).toBeNull();
  });

  it('happy path 1 KTV: gửi payload khoang + KTV chính và báo rõ task bị bỏ qua', async () => {
    api.dispatchStaffJobCard.mockResolvedValue({
      jobCardId: 'job-1',
      bayId: 6,
      bayNumber: 'BAY-6',
      leadTechnicianId: 'tech-1',
      leadTechnicianName: 'KTV A',
      helperTechnicianId: null,
      dispatchedTaskCount: 1,
      skippedTasks: [{ taskId: 'task-2', taskName: 'Thay má phanh', approvalStatus: 'PENDING_APPROVAL' }],
    });
    await openDispatchPanel();

    choosePickerOption(/Khoang chính/, /BAY-6/);
    choosePickerOption(/KTV chính/, /KTV A/);
    fireEvent.click(screen.getByRole('button', { name: /Phân công cả xe/i }));

    await waitFor(() => expect(api.dispatchStaffJobCard).toHaveBeenCalledTimes(1));
    expect(api.dispatchStaffJobCard).toHaveBeenCalledWith('job-1', {
      bayId: 6,
      leadTechnicianId: 'tech-1',
    });
    expect(await screen.findByText('1 hạng mục bị bỏ qua (chưa được phân công):')).toBeTruthy();
    expect(screen.getByText(/Thay má phanh/)).toBeTruthy();
    expect(screen.getAllByText(/chờ khách duyệt/).length).toBeGreaterThan(0);
    expect(screen.getByText(/còn 1 hạng mục bị bỏ qua/)).toBeTruthy();
  });

  it('happy path 2 KTV: gửi thêm helperTechnicianId khác KTV chính', async () => {
    await openDispatchPanel();

    choosePickerOption(/Khoang chính/, /BAY-6/);
    choosePickerOption(/KTV chính/, /KTV A/);
    choosePickerOption(/KTV phụ/, /KTV B(?!ận)/);
    fireEvent.click(screen.getByRole('button', { name: /Phân công cả xe/i }));

    await waitFor(() => expect(api.dispatchStaffJobCard).toHaveBeenCalledTimes(1));
    expect(api.dispatchStaffJobCard).toHaveBeenCalledWith('job-1', {
      bayId: 6,
      leadTechnicianId: 'tech-1',
      helperTechnicianId: 'tech-2',
    });
  });

  it('backend 409: giữ form đã chọn, hiển thị lỗi nghiệp vụ và refresh availability', async () => {
    api.dispatchStaffJobCard.mockRejectedValue(
      new ApiError(409, 'Conflict', { code: 'RESOURCE_CONFLICT', message: 'Khoang vừa có xe khác chiếm' }),
    );
    const { bayTrigger, leadTrigger } = await openDispatchPanel();

    choosePickerOption(/Khoang chính/, /BAY-6/);
    choosePickerOption(/KTV chính/, /KTV A/);
    fireEvent.click(screen.getByRole('button', { name: /Phân công cả xe/i }));

    expect(await screen.findByText('Khoang vừa có xe khác chiếm')).toBeTruthy();
    expect(bayTrigger.textContent).toContain('Khoang BAY-6');
    expect(leadTrigger.textContent).toContain('KTV A');
    await waitFor(() => expect(api.listStaffTechnicians.mock.calls.length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(api.getStaffServiceBays.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it('phân công từng hạng mục chỉ gửi khi đủ KTV + khoang; 409 giữ lựa chọn và refresh availability', async () => {
    api.assignStaffJobTask.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', { code: 'RESOURCE_CONFLICT', message: 'KTV vừa được giao việc khác' }),
    );
    await openDispatchPanel();
    fireEvent.click(screen.getByRole('button', { name: /Chia việc từng hạng mục/i }));

    const saveButton = await screen.findByRole('button', { name: 'Lưu phân công' });
    const techTrigger = screen.getByLabelText(/Kỹ thuật viên — Thay dầu động cơ/) as HTMLButtonElement;
    const bayTrigger = screen.getByLabelText(/Khoang — Thay dầu động cơ/) as HTMLButtonElement;
    expect(techTrigger).toBeTruthy();
    expect(bayTrigger).toBeTruthy();

    fireEvent.click(techTrigger);
    expect(await screen.findByRole('option', { name: /KTV Bận/ })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('option', { name: /KTV A/ }));
    // Chưa chọn khoang: nút khóa, không gọi API thiếu bayId.
    expect(saveButton).toHaveProperty('disabled', true);
    fireEvent.click(saveButton);
    expect(api.assignStaffJobTask).not.toHaveBeenCalled();

    fireEvent.click(bayTrigger);
    fireEvent.click(await screen.findByRole('option', { name: /BAY-6/ }));
    expect(saveButton).toHaveProperty('disabled', false);
    fireEvent.click(saveButton);

    await waitFor(() => expect(api.assignStaffJobTask).toHaveBeenCalledTimes(1));
    expect(api.assignStaffJobTask).toHaveBeenCalledWith('job-1', 'task-1', {
      technicianId: 'tech-1',
      bayId: 6,
    });

    expect(await screen.findByText('KTV vừa được giao việc khác')).toBeTruthy();
    expect(techTrigger.textContent).toContain('KTV A');
    expect(bayTrigger.textContent).toContain('Khoang BAY-6');
    await waitFor(() => expect(api.listStaffTechnicians.mock.calls.length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(api.getStaffServiceBays.mock.calls.length).toBeGreaterThanOrEqual(2));
  });
});
