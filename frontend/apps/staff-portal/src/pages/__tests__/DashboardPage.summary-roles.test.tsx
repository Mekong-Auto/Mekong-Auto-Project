/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '../DashboardPage';

const api = vi.hoisted(() => ({
  listStaffJobCards: vi.fn(),
  getStaffServiceBays: vi.fn(),
  listStaffMaintenanceReminders: vi.fn(),
  listStaffTechnicianTasks: vi.fn(),
  getStaffDashboardSummary: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'u-gm',
    displayName: 'Giám đốc',
    roles: ['GENERAL_MANAGER'],
    permissions: ['JOB_CARD_VIEW'],
  } as { id: string; displayName: string; roles: string[]; permissions: string[] },
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <DashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.listStaffJobCards.mockResolvedValue([
    {
      id: 'jc-1',
      jobCardNumber: 'JC-01',
      vin: 'RL4BZ3CDX00000001',
      customerId: 'c-1',
      serviceType: 'GENERAL_REPAIR',
      status: 'WAITING_PARTS',
      createdAt: '2026-12-25T08:00:00+07:00',
    },
  ]);
  api.getStaffServiceBays.mockResolvedValue([]);
  api.listStaffMaintenanceReminders.mockResolvedValue([]);
  api.listStaffTechnicianTasks.mockResolvedValue([]);
  api.getStaffDashboardSummary.mockResolvedValue({
    totalJobCards: 42,
    totalRevenue: 120_000_000,
    averageCsat: 4.8,
    csatCount: 15,
  });
});

afterEach(cleanup);

describe('DashboardPage — RBAC GET /dashboard/summary', () => {
  it.each(['GENERAL_MANAGER', 'SYSTEM_ADMIN', 'ADMIN'])(
    'gọi /dashboard/summary và hiển thị thẻ Hiệu quả dịch vụ cho role %s',
    async (role) => {
      authState.user = {
        id: `u-${role}`,
        displayName: role,
        roles: [role],
        permissions: ['JOB_CARD_VIEW'],
      };
      renderPage();

      await waitFor(() => expect(api.getStaffDashboardSummary).toHaveBeenCalledTimes(1));
      expect(await screen.findByText('Hiệu quả dịch vụ')).toBeTruthy();
      expect(screen.getByText('42')).toBeTruthy();
      expect(screen.getByText(/1 chờ phụ tùng/)).toBeTruthy();
      expect(screen.getByRole('link', { name: /Báo cáo KPI/i }).getAttribute('href')).toBe(
        '/staff/service/analytics',
      );
      // HIGH-1: BE chỉ mở /maintenance-reminders cho SERVICE_ADVISOR và FOREMAN_QC.
      expect(api.listStaffMaintenanceReminders).not.toHaveBeenCalled();
    },
  );

  it('không gọi /dashboard/summary, /job-cards, /service-bays hay /maintenance-reminders cho CAR_SALES_STAFF (HIGH-1)', async () => {
    authState.user = {
      id: 'u-sales',
      displayName: 'Nhân viên kinh doanh',
      roles: ['CAR_SALES_STAFF'],
      permissions: [],
    };
    renderPage();

    expect(await screen.findByText(/Chào Nhân viên kinh doanh/i)).toBeTruthy();
    expect(api.getStaffDashboardSummary).not.toHaveBeenCalled();
    expect(api.listStaffJobCards).not.toHaveBeenCalled();
    expect(api.getStaffServiceBays).not.toHaveBeenCalled();
    expect(api.listStaffMaintenanceReminders).not.toHaveBeenCalled();
    expect(screen.queryByText('Hiệu quả dịch vụ')).toBeNull();
  });
});
