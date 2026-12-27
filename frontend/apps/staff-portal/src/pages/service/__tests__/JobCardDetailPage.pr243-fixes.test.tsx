/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { StaffJobCard, StaffJobTask, StaffQuotation } from '@mekong/api-client';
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
  listStaffInspectionPackages: vi.fn(),
  listStaffInspectionGroups: vi.fn(),
  getStaffInspectionReport: vi.fn(),
  updateStaffJobCard: vi.fn(),
  dispatchStaffJobCard: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'user-sa',
    fullName: 'Cố vấn dịch vụ',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE', 'QUOTE_CREATE', 'JOB_CARD_ASSIGN'],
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
    jobCardNumber: 'JC-PR243-01',
    vin: 'RL4BZ3CDX00000001',
    customerId: 'cust-1',
    serviceType: 'GENERAL_REPAIR',
    status: 'INSPECTING',
    createdAt: '2026-12-20T08:00:00+07:00',
    promisedAt: '2026-12-26T16:30:00+07:00',
    intakePhotos: [],
    initialSymptoms: '[WORKSHOP-FLOW]\nrequestMode=INSPECT_FIRST\nlane=INSPECT_FIRST\n[/WORKSHOP-FLOW]\nTiếng kêu gầm',
    ...overrides,
  };
}

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Kiểm tra gầm xe',
    standardLaborHours: 0,
    hourlyRate: 0,
    status: 'PENDING',
    taskType: 'DIAGNOSIS',
    billingParty: 'CUSTOMER',
    approvalStatus: 'NOT_REQUIRED',
    ...overrides,
  };
}

function renderPage(entry = '/staff/service/job-cards/job-1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[entry]}>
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
    permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE', 'QUOTE_CREATE', 'JOB_CARD_ASSIGN'],
  };
  api.getStaffJobCard.mockReset().mockResolvedValue(job());
  api.getStaffVehicle.mockReset().mockResolvedValue({
    vin: 'RL4BZ3CDX00000001',
    model: 'Camry',
    licensePlate: '51A-12345',
  });
  api.getStaffVehicleServiceHistory.mockReset().mockResolvedValue([]);
  api.listStaffJobTasks.mockReset().mockResolvedValue([task()]);
  api.listStaffQuotations.mockReset().mockResolvedValue([] as StaffQuotation[]);
  api.listStaffServiceOperations.mockReset().mockResolvedValue([]);
  api.listStaffTechnicians.mockReset().mockResolvedValue([
    { id: 'tech-1', fullName: 'KTV Nguyễn Văn A', available: true },
  ]);
  api.getStaffServiceBays.mockReset().mockResolvedValue([
    { id: 1, bayNumber: 'BAY-01', bayType: 'GENERAL', active: true, available: true },
  ]);
  api.listStaffJobCardChangeLogs.mockReset().mockResolvedValue([]);
  api.listStaffJobCardBackorders.mockReset().mockResolvedValue([]);
  api.listStaffCsat.mockReset().mockResolvedValue([]);
  api.listStaffInspectionPackages.mockReset().mockResolvedValue([]);
  api.listStaffInspectionGroups.mockReset().mockResolvedValue([]);
  api.getStaffInspectionReport.mockReset().mockRejectedValue(new Error('not found'));
  api.updateStaffJobCard.mockReset().mockImplementation(async (_id: string, body: Record<string, unknown>) => ({
    ...job(),
    ...body,
  }));
  api.dispatchStaffJobCard.mockReset();
});

afterEach(cleanup);

describe('JobCardDetailPage — PR #243 regression fixes', () => {
  it('BLOCKER-1 & BLOCKER-3: trạng thái INSPECTING mở bước Kiểm tra, tạo báo giá, thêm hạng mục và phân công cả xe', async () => {
    authState.user = {
      id: 'user-foreman',
      fullName: 'Quản đốc',
      roles: ['FOREMAN_QC'],
      permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE', 'JOB_CARD_ASSIGN', 'QUOTE_CREATE'],
    };
    renderPage();

    expect(await screen.findByText(/JC-PR243-01/)).toBeTruthy();
    expect(screen.getByText('Kết quả kiểm tra của xưởng')).toBeTruthy();
    expect(screen.getByText('Ghi nhận hạng mục')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tạo báo giá/i })).toBeTruthy();
    expect(screen.getByText('Phân công xe · 1 khoang · 1–2 KTV')).toBeTruthy();
  });

  it('BLOCKER-1: trạng thái WAITING_PARTS chưa điều phối hiện nhắc điều phối và mở khối phân công cả xe', async () => {
    authState.user = {
      id: 'user-foreman',
      fullName: 'Quản đốc',
      roles: ['FOREMAN_QC'],
      permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE', 'JOB_CARD_ASSIGN'],
    };
    api.getStaffJobCard.mockResolvedValue(
      job({
        status: 'WAITING_PARTS',
        bayNumber: null,
        technicianNames: [],
        startTime: null,
        initialSymptoms: 'Chờ lọc dầu về kho',
      }),
    );
    api.listStaffJobTasks.mockResolvedValue([
      task({ id: 't-repair', taskName: 'Thay lọc dầu', taskType: 'REPAIR', status: 'PENDING' }),
    ]);

    renderPage();
    expect(await screen.findByText(/cần phân công khoang\/KTV ở khối Điều phối bên dưới/i)).toBeTruthy();
    expect(screen.getByText('Phân công xe · 1 khoang · 1–2 KTV')).toBeTruthy();
  });

  it('HIGH-8: lưu bàn giao / hẹn trả gửi promisedAt dạng LocalDateTime không kèm +07:00', async () => {
    renderPage();
    expect(await screen.findByText(/JC-PR243-01/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Sửa bàn giao \/ hẹn trả/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Lưu bàn giao' }));

    await waitFor(() => expect(api.updateStaffJobCard).toHaveBeenCalledTimes(1));
    const [, payload] = api.updateStaffJobCard.mock.calls[0];
    expect(payload.promisedAt).toBe('2026-12-26T16:30:00');
  });

  it('HIGH-10: GENERAL_MANAGER chỉ xem Job Card, ẩn thao tác sửa tiếp nhận/bàn giao/thêm hạng mục', async () => {
    authState.user = {
      id: 'user-gm',
      fullName: 'Giám đốc',
      roles: ['GENERAL_MANAGER'],
      permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE', 'QUOTE_CREATE'],
    };
    renderPage();
    expect(await screen.findByText(/JC-PR243-01/)).toBeTruthy();

    expect(screen.queryByRole('button', { name: /Sửa tiếp nhận/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Sửa bàn giao \/ hẹn trả/i })).toBeNull();
    expect(screen.queryByText('Ghi nhận hạng mục')).toBeNull();
  });

  it('HIGH-11: trạng thái QUOTED khoá form Ghi nhận hạng mục của cố vấn', async () => {
    api.getStaffJobCard.mockResolvedValue(job({ status: 'QUOTED' }));
    renderPage();
    expect(await screen.findByText(/JC-PR243-01/)).toBeTruthy();

    expect(screen.queryByText('Ghi nhận hạng mục')).toBeNull();
  });

  it('EXTRA-2: TECHNICIAN không gọi các API bị BE cấm 403 (backorders, service-operations, quotations)', async () => {
    authState.user = {
      id: 'user-tech',
      fullName: 'Kỹ thuật viên',
      roles: ['TECHNICIAN'],
      permissions: ['JOB_CARD_VIEW'],
    };
    renderPage();
    expect(await screen.findByText(/JC-PR243-01/)).toBeTruthy();

    expect(api.listStaffJobCardBackorders).not.toHaveBeenCalled();
    expect(api.listStaffServiceOperations).not.toHaveBeenCalled();
    expect(api.listStaffQuotations).not.toHaveBeenCalled();
  });

  it('PR243-V2 MEDIUM-1: deep-link #inspection-flow chỉ nhảy tab Kiểm tra 1 lần, không kéo ngược khi jobQuery refetch', async () => {
    api.getStaffJobCard.mockResolvedValue(job({ status: 'QUOTED' }));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter initialEntries={['/staff/service/job-cards/job-1#inspection-flow']}>
        <QueryClientProvider client={client}>
          <Routes>
            <Route path="/staff/service/job-cards/:id" element={<JobCardDetailPage />} />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    // Job ở QUOTED nhưng deep-link #inspection-flow mở đúng bước Kiểm tra ở lần đầu
    expect(await screen.findByText('Kết quả kiểm tra của xưởng')).toBeTruthy();

    // Người dùng chủ động bấm chuyển sang bước Báo giá trên thanh tiến trình
    const quoteStepBtn = screen.getByRole('button', { name: /Báo giá.*Đang ở bước này/i });
    fireEvent.click(quoteStepBtn);
    await waitFor(() => expect(screen.queryByText('Kết quả kiểm tra của xưởng')).toBeNull());

    // Giả lập jobQuery refetch trả object mới (cùng status QUOTED) trong khi location.hash vẫn là #inspection-flow
    api.getStaffJobCard.mockResolvedValueOnce(job({ status: 'QUOTED', advisorName: 'Cố vấn cập nhật' }));
    await client.invalidateQueries({ queryKey: ['staff-job-card', 'job-1'] });
    await waitFor(() => expect(api.getStaffJobCard).toHaveBeenCalledTimes(2));

    // Không bị ép quay ngược lại tab Kiểm tra
    expect(screen.queryByText('Kết quả kiểm tra của xưởng')).toBeNull();
  });
});
