/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StaffJobCard, StaffJobTask } from '@mekong/api-client';
import { QcPage, activeQcTasks, qcAllFinished } from '../QcPage';

const api = vi.hoisted(() => ({
  createStaffQcInspection: vi.fn(),
  getStaffVehicle: vi.fn(),
  listStaffJobCards: vi.fn(),
  listStaffJobTasks: vi.fn(),
  listStaffQcInspections: vi.fn(),
  updateStaffJobCardStatus: vi.fn(),
  describeWorkshopError: vi.fn((error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
  ),
}));

vi.mock('@mekong/api-client', () => api);

const CHECKLIST = [
  'Chạy thử 5 km, kiểm tra phanh và vô lăng',
  'Không rò rỉ dầu, nước làm mát',
  'Siết bu lông bánh đúng lực',
  'Vệ sinh khoang máy và nội thất',
  'Đèn, còi, camera hoạt động',
  'Chụp ảnh bàn giao 4 góc xe',
];

function job(): StaffJobCard {
  return {
    id: 'job-1',
    jobCardNumber: 'JC-QC-01',
    vin: 'VIN12345678901234',
    customerId: 'cust-1',
    serviceType: 'PERIODIC_MAINTENANCE',
    status: 'QC_PENDING',
    createdAt: '2026-12-15T08:00:00+07:00',
    bayNumber: 'BAY-6',
    technicianNames: ['KTV A'],
  };
}

function task(id: string, status: string, taskName = `Hạng mục ${id}`): StaffJobTask {
  return {
    id,
    jobCardId: 'job-1',
    taskName,
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status,
    taskType: 'REPAIR',
    approvalStatus: 'NOT_REQUIRED',
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <QcPage />
    </QueryClientProvider>,
  );
}

function checkAllChecklist() {
  for (const item of CHECKLIST) {
    fireEvent.click(screen.getByText(item));
  }
}

beforeEach(() => {
  api.createStaffQcInspection.mockReset().mockResolvedValue({
    id: 'qc-12345678',
    jobCardId: 'job-1',
    result: 'PASSED',
  });
  api.updateStaffJobCardStatus.mockReset().mockResolvedValue({ ...job(), status: 'QC_PASSED' });
  api.getStaffVehicle.mockReset().mockResolvedValue({ model: 'CX-5' });
  api.listStaffJobCards.mockReset().mockResolvedValue([job()]);
  api.listStaffQcInspections.mockReset().mockResolvedValue([]);
  api.listStaffJobTasks.mockReset();
});

afterEach(cleanup);

describe('QC không tính hạng mục đã hủy — FE-WS-04', () => {
  it('helper thuần: bỏ CANCELLED khỏi tử số/mẫu số', () => {
    const tasks = [
      task('1', 'FINISHED'),
      task('2', 'FINISHED'),
      task('3', 'FINISHED'),
      task('4', 'FINISHED'),
      task('5', 'CANCELLED'),
    ];
    expect(activeQcTasks(tasks)).toHaveLength(4);
    expect(qcAllFinished(tasks)).toBe(true);
    expect(qcAllFinished([task('1', 'FINISHED'), task('2', 'DISPATCHED'), task('3', 'CANCELLED')])).toBe(false);
    expect(qcAllFinished([task('1', 'CANCELLED')])).toBe(false);
    expect(qcAllFinished([])).toBe(false);
  });

  it('4 FINISHED + 1 CANCELLED hiển thị 4/4 và đủ điều kiện QC khi checklist đủ 6/6', async () => {
    api.listStaffJobTasks.mockResolvedValue([
      task('1', 'FINISHED'),
      task('2', 'FINISHED'),
      task('3', 'FINISHED'),
      task('4', 'FINISHED'),
      task('5', 'CANCELLED', 'Hạng mục đã hủy'),
    ]);
    renderPage();

    expect(await screen.findByText('4/4 hoàn thành')).toBeTruthy();
    const passButton = screen.getByRole('button', { name: /Xác nhận QC đạt/i });
    expect(passButton).toHaveProperty('disabled', true);

    checkAllChecklist();
    expect(screen.getByText('6/6')).toBeTruthy();
    expect(passButton).toHaveProperty('disabled', false);

    fireEvent.click(passButton);
    await waitFor(() => expect(api.createStaffQcInspection).toHaveBeenCalledTimes(1));
    expect(api.createStaffQcInspection).toHaveBeenCalledWith('job-1', {
      result: 'PASSED',
      checklistItems: JSON.stringify(CHECKLIST.map((item) => ({ item, passed: true }))),
    });
    await waitFor(() => expect(api.createStaffQcInspection).toHaveBeenCalledTimes(1));
    expect(api.updateStaffJobCardStatus).not.toHaveBeenCalled();
  });

  it('1 FINISHED + 1 chưa xong + 1 CANCELLED hiển thị 1/2 và vẫn khóa QC dù checklist đủ', async () => {
    api.listStaffJobTasks.mockResolvedValue([
      task('1', 'FINISHED'),
      task('2', 'DISPATCHED'),
      task('3', 'CANCELLED'),
    ]);
    renderPage();

    expect(await screen.findByText('1/2 hoàn thành')).toBeTruthy();
    checkAllChecklist();
    expect(screen.getByRole('button', { name: /Xác nhận QC đạt/i })).toHaveProperty('disabled', true);
  });

  it('toàn bộ hạng mục đã hủy không tự cho QC đạt', async () => {
    api.listStaffJobTasks.mockResolvedValue([task('1', 'CANCELLED'), task('2', 'CANCELLED')]);
    renderPage();

    expect(
      await screen.findByText('Toàn bộ hạng mục đã hủy — không có hạng mục hợp lệ để nghiệm thu QC.'),
    ).toBeTruthy();
    checkAllChecklist();
    expect(screen.getByRole('button', { name: /Xác nhận QC đạt/i })).toHaveProperty('disabled', true);
  });

  it('checklist chưa đủ 6/6 vẫn khóa nút QC dù mọi hạng mục đã FINISHED', async () => {
    api.listStaffJobTasks.mockResolvedValue([task('1', 'FINISHED'), task('2', 'FINISHED')]);
    renderPage();

    expect(await screen.findByText('2/2 hoàn thành')).toBeTruthy();
    const passButton = screen.getByRole('button', { name: /Xác nhận QC đạt/i });
    for (const item of CHECKLIST.slice(0, 5)) fireEvent.click(screen.getByText(item));
    expect(screen.getByText('5/6')).toBeTruthy();
    expect(passButton).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByText(CHECKLIST[5]));
    expect(passButton).toHaveProperty('disabled', false);
  });
});
