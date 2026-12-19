/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { StaffJobTask } from '@mekong/api-client';
import { DashboardPage } from '../DashboardPage';

const api = vi.hoisted(() => ({
  listStaffJobCards: vi.fn(),
  getStaffServiceBays: vi.fn(),
  listStaffMaintenanceReminders: vi.fn(),
  getStaffDashboardSummary: vi.fn(),
  listStaffTechnicianTasks: vi.fn(),
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    user: {
      id: 'tech-user',
      displayName: 'KTV A',
      roles: ['TECHNICIAN'],
      permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE'],
    },
  }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function task(id: string, overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id,
    jobCardId: `job-${id}`,
    taskName: `Hạng mục ${id}`,
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'DISPATCHED',
    taskType: 'MAINTENANCE',
    approvalStatus: 'NOT_REQUIRED',
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <DashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function statValue(label: string) {
  const card = screen.getByText(label).closest('div.rounded-2xl');
  return card?.querySelectorAll('p')[1]?.textContent;
}

beforeEach(() => {
  api.listStaffJobCards.mockReset();
  api.getStaffServiceBays.mockReset();
  api.listStaffMaintenanceReminders.mockReset();
  api.getStaffDashboardSummary.mockReset();
  api.listStaffTechnicianTasks.mockReset().mockResolvedValue([
    task('t-working', {
      status: 'IN_PROGRESS',
      standardLaborHours: 1.5,
      bayNumber: 'BAY-9',
      startedAt: '2026-12-18T08:30:00+07:00',
    }),
    task('t-waiting', { status: 'DISPATCHED', standardLaborHours: 2 }),
    task('t-paused', { status: 'PAUSED', standardLaborHours: 0.5 }),
    task('t-done-today', {
      status: 'FINISHED',
      standardLaborHours: 1,
      finishedAt: new Date().toISOString(),
    }),
    task('t-done-old', {
      status: 'FINISHED',
      standardLaborHours: 1,
      finishedAt: '2026-12-01T10:00:00+07:00',
    }),
  ]);
});

afterEach(cleanup);

describe('DashboardPage — bảng điều khiển riêng kỹ thuật viên', () => {
  it('chỉ tải việc được giao, hiển thị 4 thẻ cá nhân và danh sách hạng mục đang mở', async () => {
    renderPage();

    expect(await screen.findByText('Hạng mục được giao')).toBeTruthy();
    await waitFor(() =>
      expect(api.listStaffTechnicianTasks).toHaveBeenCalledWith({ includeFinished: true, size: 200 }),
    );

    expect(await screen.findByText('Đang làm')).toBeTruthy();
    expect(screen.getByText('Chờ bắt đầu')).toBeTruthy();
    expect(screen.getByText('Ước tính giờ')).toBeTruthy();
    expect(screen.getByText('Hoàn thành hôm nay')).toBeTruthy();

    await waitFor(() => expect(statValue('Đang làm')).toBe('1'));
    expect(statValue('Chờ bắt đầu')).toBe('1');
    expect(statValue('Ước tính giờ')).toBe('4 h');
    expect(statValue('Hoàn thành hôm nay')).toBe('1');

    // Danh sách chỉ gồm việc đang mở; task đã hoàn thành không còn trong danh sách.
    expect(screen.getByText('Hạng mục t-working')).toBeTruthy();
    expect(screen.getByText('Hạng mục t-waiting')).toBeTruthy();
    expect(screen.getByText('Hạng mục t-paused')).toBeTruthy();
    expect(screen.queryByText('Hạng mục t-done-today')).toBeNull();
    expect(screen.queryByText('Hạng mục t-done-old')).toBeNull();

    const workingLink = screen.getByText('Hạng mục t-working').closest('a');
    expect(workingLink?.getAttribute('href')).toBe('/staff/service/job-cards/job-t-working#inspection-flow');

    // Không gọi widget toàn xưởng của cố vấn/quản đốc.
    expect(api.listStaffJobCards).not.toHaveBeenCalled();
    expect(api.getStaffServiceBays).not.toHaveBeenCalled();
    expect(api.listStaffMaintenanceReminders).not.toHaveBeenCalled();
    expect(api.getStaffDashboardSummary).not.toHaveBeenCalled();
  });

  it('hiển thị lỗi tải việc được giao nhưng vẫn giữ dashboard kỹ thuật viên', async () => {
    api.listStaffTechnicianTasks.mockRejectedValue(new Error('Workshop-service không phản hồi'));
    renderPage();

    expect(await screen.findByText('Workshop-service không phản hồi')).toBeTruthy();
    expect(screen.getByText('Hạng mục được giao')).toBeTruthy();
    expect(screen.getByText('Không còn việc nào đang chờ.')).toBeTruthy();
  });
});
