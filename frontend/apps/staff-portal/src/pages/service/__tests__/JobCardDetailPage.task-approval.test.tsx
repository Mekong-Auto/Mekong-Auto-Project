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
  decideStaffJobTaskApproval: vi.fn(),
  listStaffInspectionPackages: vi.fn(),
  listStaffInspectionGroups: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'user-1',
    fullName: 'Cố vấn dịch vụ',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_UPDATE'],
  } as Record<string, unknown>,
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function job(): StaffJobCard {
  return {
    id: 'job-1',
    jobCardNumber: 'JC-TA-01',
    vin: 'VIN12345678901234',
    customerId: 'cust-1',
    serviceType: 'PERIODIC_MAINTENANCE',
    status: 'CUSTOMER_APPROVED',
    createdAt: '2026-12-15T08:00:00+07:00',
    intakePhotos: [],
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
    billingParty: 'CUSTOMER',
    approvalStatus: 'PENDING_APPROVAL',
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

beforeEach(() => {
  authState.user = {
    id: 'user-1',
    fullName: 'Cố vấn dịch vụ',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_UPDATE'],
  };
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
  api.listStaffTechnicians.mockReset().mockResolvedValue([]);
  api.getStaffServiceBays.mockReset().mockResolvedValue([]);
  api.listStaffJobCardChangeLogs.mockReset().mockResolvedValue([]);
  api.listStaffJobCardBackorders.mockReset().mockResolvedValue([]);
  api.listStaffCsat.mockReset().mockResolvedValue([]);
  api.dispatchStaffJobCard.mockReset();
  api.assignStaffJobTask.mockReset();
  api.listStaffInspectionPackages.mockReset().mockResolvedValue([]);
  api.listStaffInspectionGroups.mockReset().mockResolvedValue([]);
  api.decideStaffJobTaskApproval
    .mockReset()
    .mockResolvedValue(
      task({
        approvalStatus: 'APPROVED',
        decisionSource: 'STAFF_ON_BEHALF',
        decidedBy: 'user-1',
        decidedAt: '2026-12-19T10:00:00',
      }),
    );
});

afterEach(cleanup);

describe('JobCardDetailPage — cố vấn quyết định hạng mục thay khách', () => {
  it('hiển thị nút theo vai trò, modal từ chối bắt buộc lý do và gửi đúng payload', async () => {
    renderPage();
    expect(await screen.findByText('Thay dầu động cơ')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Từ chối/i }));
    expect(await screen.findByText('Từ chối · Thay dầu động cơ')).toBeTruthy();
    const confirm = screen.getByRole('button', { name: 'Xác nhận từ chối' });
    expect(confirm).toHaveProperty('disabled', true);

    fireEvent.change(screen.getByPlaceholderText(/Khách đồng ý bỏ hạng mục/), {
      target: { value: '  Khách đồng ý bỏ hạng mục thay lọc gió  ' },
    });
    expect(confirm).toHaveProperty('disabled', false);
    fireEvent.click(confirm);

    await waitFor(() =>
      expect(api.decideStaffJobTaskApproval).toHaveBeenCalledWith('job-1', 'task-1', {
        status: 'REJECTED',
        reason: 'Khách đồng ý bỏ hạng mục thay lọc gió',
      }),
    );
    expect(
      await screen.findByText('Đã từ chối hạng mục "Thay dầu động cơ" thay khách.'),
    ).toBeTruthy();
  });

  it('duyệt thay khách gửi APPROVED không kèm reason', async () => {
    renderPage();
    await screen.findByText('Thay dầu động cơ');

    fireEvent.click(screen.getByRole('button', { name: /Duyệt thay khách/i }));
    expect(await screen.findByText('Duyệt thay khách · Thay dầu động cơ')).toBeTruthy();
    expect(screen.queryByLabelText(/Lý do từ chối/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận duyệt thay khách' }));

    await waitFor(() =>
      expect(api.decideStaffJobTaskApproval).toHaveBeenCalledWith('job-1', 'task-1', {
        status: 'APPROVED',
      }),
    );
  });

  it('CUSTOMER_ACTION_REQUIRED bị BE chặn sẽ hiện lỗi trong modal và giữ modal mở', async () => {
    api.decideStaffJobTaskApproval.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', {
        code: 'CUSTOMER_ACTION_REQUIRED',
        message: 'Báo giá đã gửi khách có tài khoản cổng; khách cần tự quyết định.',
      }),
    );
    renderPage();
    await screen.findByText('Thay dầu động cơ');

    fireEvent.click(screen.getByRole('button', { name: /Duyệt thay khách/i }));
    await screen.findByText('Duyệt thay khách · Thay dầu động cơ');
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận duyệt thay khách' }));

    expect(
      await screen.findByText('Báo giá đã gửi khách có tài khoản cổng; khách cần tự quyết định.'),
    ).toBeTruthy();
    expect(screen.getByText('Duyệt thay khách · Thay dầu động cơ')).toBeTruthy();
  });

  it('hiển thị nguồn quyết định STAFF_ON_BEHALF, thời điểm và lý do; vai trò khác không có nút thay khách', async () => {
    api.listStaffJobTasks.mockResolvedValue([
      task({
        approvalStatus: 'REJECTED',
        decisionSource: 'STAFF_ON_BEHALF',
        decidedAt: '2026-12-19T10:00:00',
        approvalReason: 'Khách đồng ý bỏ hạng mục',
      }),
    ]);
    authState.user = {
      id: 'user-2',
      fullName: 'Quản đốc',
      roles: ['SERVICE_MANAGER'],
      permissions: ['JOB_CARD_UPDATE'],
    };
    renderPage();
    await screen.findByText('Thay dầu động cơ');

    expect(screen.queryByRole('button', { name: /Duyệt thay khách/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Từ chối$/i })).toBeNull();
    expect(screen.getByText(/Cố vấn quyết định thay khách/)).toBeTruthy();
    expect(screen.getByText(/Lý do: Khách đồng ý bỏ hạng mục/)).toBeTruthy();
    expect(screen.getByText('Từ chối hạng mục')).toBeTruthy();
  });
});
