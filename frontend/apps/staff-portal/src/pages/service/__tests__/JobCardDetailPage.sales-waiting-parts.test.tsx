/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { StaffJobCard, StaffJobTask } from '@mekong/api-client';
import { JobCardDetailPage } from '../JobCardDetailPage';

const SALES_ITEM_ID = '55555555-6666-4777-8888-999999999999';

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
  listStaffInspectionPackages: vi.fn(),
  listStaffInspectionGroups: vi.fn(),
  createStaffJobTask: vi.fn(),
  updateStaffJobCardTask: vi.fn(),
  updateStaffJobCardStatus: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'user-sa',
    fullName: 'Cố vấn dịch vụ',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE'],
  } as Record<string, unknown>,
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function job(overrides: Partial<StaffJobCard> = {}): StaffJobCard {
  return {
    id: 'job-1',
    jobCardNumber: 'JC-ACC-01',
    vin: 'RL4BZ3CDX00000001',
    customerId: 'cust-1',
    serviceType: 'GENERAL_REPAIR',
    status: 'IN_PROGRESS',
    createdAt: '2026-12-20T08:00:00+07:00',
    intakePhotos: [],
    initialSymptoms: 'Lắp phụ kiện trước bàn giao',
    ...overrides,
  };
}

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Dán phim cách nhiệt 3M',
    standardLaborHours: 2,
    hourlyRate: 250_000,
    status: 'IN_PROGRESS',
    taskType: 'REPAIR',
    billingParty: 'CUSTOMER',
    approvalStatus: 'APPROVED',
    sourceSalesItemId: SALES_ITEM_ID,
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
    id: 'user-sa',
    fullName: 'Cố vấn dịch vụ',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE'],
  };
  api.getStaffJobCard.mockReset().mockResolvedValue(job());
  api.getStaffVehicle.mockReset().mockResolvedValue({
    vin: 'RL4BZ3CDX00000001',
    model: 'CX-5',
    licensePlate: '51A-12345',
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
  api.listStaffInspectionPackages.mockReset().mockResolvedValue([]);
  api.listStaffInspectionGroups.mockReset().mockResolvedValue([]);
  api.createStaffJobTask.mockReset().mockResolvedValue(
    task({ id: 'task-2', taskName: 'Lắp camera hành trình' }),
  );
  api.updateStaffJobCardTask.mockReset().mockResolvedValue(task());
  api.updateStaffJobCardStatus.mockReset();
});

afterEach(cleanup);

describe('JobCardDetailPage — sourceSalesItemId & chuyển trạng thái WAITING_PARTS', () => {
  it('SERVICE_ADVISOR thấy form Ghi nhận hạng mục, validate sourceSalesItemId UUID và gửi đúng payload', async () => {
    renderPage();

    expect(await screen.findByText('Dán phim cách nhiệt 3M')).toBeTruthy();
    expect(screen.getByText(`Phụ kiện Sales · ${SALES_ITEM_ID.slice(0, 8)}`)).toBeTruthy();
    expect(screen.getByText('Ghi nhận hạng mục')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('VD: Thay dầu động cơ'), {
      target: { value: 'Lắp camera hành trình' },
    });
    fireEvent.change(screen.getByPlaceholderText('1.5'), {
      target: { value: '1.5' },
    });
    fireEvent.change(screen.getByLabelText('Đơn giá/giờ'), {
      target: { value: '300000' },
    });
    fireEvent.change(
      screen.getByPlaceholderText(
        'UUID salesItemId từ yêu cầu phụ kiện Sales (để trống nếu là hạng mục thường)',
      ),
      { target: { value: 'khong-phai-uuid' } },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Thêm' }));
    expect(await screen.findByText(/sourceSalesItemId phải là UUID hợp lệ/i)).toBeTruthy();
    expect(api.createStaffJobTask).not.toHaveBeenCalled();

    fireEvent.change(
      screen.getByPlaceholderText(
        'UUID salesItemId từ yêu cầu phụ kiện Sales (để trống nếu là hạng mục thường)',
      ),
      { target: { value: SALES_ITEM_ID } },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Thêm' }));

    await waitFor(() =>
      expect(api.createStaffJobTask).toHaveBeenCalledWith(
        'job-1',
        expect.objectContaining({
          taskName: 'Lắp camera hành trình',
          standardLaborHours: 1.5,
          hourlyRate: 300000,
          sourceSalesItemId: SALES_ITEM_ID,
        }),
      ),
    );
  });

  it('cho phép chuyển IN_PROGRESS -> WAITING_PARTS và WAITING_PARTS -> IN_PROGRESS', async () => {
    let currentJob = job({ status: 'IN_PROGRESS' });
    api.getStaffJobCard.mockImplementation(async () => currentJob);
    api.updateStaffJobCardStatus.mockImplementation(async (_id: string, nextStatus: string) => {
      currentJob = { ...currentJob, status: nextStatus };
      return currentJob;
    });

    renderPage();
    expect(await screen.findByText('Dán phim cách nhiệt 3M')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Chuyển chờ phụ tùng/i }));
    await waitFor(() =>
      expect(api.updateStaffJobCardStatus).toHaveBeenCalledWith('job-1', 'WAITING_PARTS'),
    );

    expect(
      await screen.findByText(/Phiếu đang ở trạng thái Chờ phụ tùng \(WAITING_PARTS\)/i),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Mở lại thi công/i }));
    await waitFor(() =>
      expect(api.updateStaffJobCardStatus).toHaveBeenCalledWith('job-1', 'IN_PROGRESS'),
    );
  });

  it('ẩn thao tác Ghi nhận hạng mục và chuyển WAITING_PARTS với kỹ thuật viên', async () => {
    authState.user = {
      id: 'user-tech',
      fullName: 'Kỹ thuật viên',
      roles: ['TECHNICIAN'],
      permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE'],
    };

    renderPage();
    expect(await screen.findByText('Dán phim cách nhiệt 3M')).toBeTruthy();

    expect(screen.queryByText('Ghi nhận hạng mục')).toBeNull();
    expect(screen.queryByRole('button', { name: /Chuyển chờ phụ tùng/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mở lại thi công/i })).toBeNull();
  });
});
