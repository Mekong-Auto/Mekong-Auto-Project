/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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
  updateStaffJobCardTask: vi.fn(),
  listStaffInspectionPackages: vi.fn().mockResolvedValue([]),
  listStaffInspectionGroups: vi.fn().mockResolvedValue([]),
  checkStaffRecallByVin: vi.fn().mockResolvedValue([]),
  listStaffWarrantyClaims: vi.fn().mockResolvedValue([]),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'tech-user',
    fullName: 'KTV A',
    roles: ['TECHNICIAN'],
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

function job(): StaffJobCard {
  return {
    id: 'job-1',
    jobCardNumber: 'JC-TECH-01',
    vin: 'VIN12345678901234',
    customerId: 'cust-1',
    serviceType: 'GENERAL_REPAIR',
    status: 'INTAKE',
    createdAt: '2026-12-18T08:00:00+07:00',
    initialSymptoms: '[WORKSHOP-FLOW]\nrequestMode=INSPECT_THEN_REPAIR\nlane=INSPECT_FIRST\n[/WORKSHOP-FLOW]',
  };
}

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Kiểm tra · BRAKE',
    standardLaborHours: 0,
    hourlyRate: 0,
    status: 'DISPATCHED',
    taskType: 'DIAGNOSIS',
    approvalStatus: 'NOT_REQUIRED',
    technicianId: 'tech-user',
    technicianName: 'KTV A',
    bayNumber: 'BAY-9',
    notes: '[NHÓM:BRAKE]\nGói: Chuyên đề · Nhóm: Phanh',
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
  api.updateStaffJobCardTask.mockReset().mockResolvedValue(task({ notes: 'Đã kiểm tra phanh trước' }));
});

afterEach(cleanup);

describe('Chi tiết Job Card — chế độ kỹ thuật viên', () => {
  it('ẩn thao tác cố vấn/quản đốc, hiện hạng mục được giao, ô ghi chú và checklist kiểm tra', async () => {
    renderPage();

    expect(await screen.findByText('Hạng mục công việc')).toBeTruthy();
    expect(await screen.findByText('Kiểm tra · BRAKE')).toBeTruthy();

    // Banner nhắc vai trò KTV.
    expect(screen.getByText(/Bạn đang xem với vai trò kỹ thuật viên/)).toBeTruthy();

    // Ô ghi chú kết quả (TechnicianTaskNotes) ẩn sẵn, bấm nút mới mở; liên kết neo checklist kiểm tra.
    expect(screen.queryByLabelText('Ghi chú kết quả')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Ghi chú kết quả/i }));
    expect(screen.getByLabelText('Ghi chú kết quả')).toBeTruthy();
    expect(document.getElementById('inspection-flow')).toBeTruthy();

    // Không còn nút tạo task / tạo hạng mục từ kết quả / thao tác cố vấn.
    expect(screen.queryByRole('button', { name: /Tạo hạng mục từ kết quả/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Sửa tiếp nhận/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Sửa bàn giao/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Đổi gói kiểm tra/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Tạo việc kiểm tra cho KTV/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Huỷ lệnh/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Tạo báo giá/i })).toBeNull();

    // KTV vẫn có nút lưu kết quả kiểm tra ở trạng thái chờ nhập.
    expect(screen.getByRole('button', { name: /Lưu kết quả/i })).toBeTruthy();
  });
});
