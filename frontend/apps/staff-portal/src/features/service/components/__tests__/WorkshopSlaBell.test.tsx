/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { WorkshopSlaBell } from '../WorkshopSlaBell';

const api = vi.hoisted(() => ({
  getStaffWorkshopSlaAlerts: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'u-sa',
    roles: ['SERVICE_ADVISOR'],
    permissions: [],
  } as { id: string; roles: string[]; permissions: string[] },
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function renderBell() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <WorkshopSlaBell />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getStaffWorkshopSlaAlerts.mockResolvedValue({
    generatedAt: '2026-12-25T10:00:00+07:00',
    summary: {
      totalAlerts: 3,
      highSeverityCount: 1,
      mediumSeverityCount: 2,
      byType: { JOB_CARD_OVERDUE: 1 },
    },
    alerts: [
      {
        alertType: 'JOB_CARD_OVERDUE',
        severity: 'HIGH',
        referenceId: 'jc-1',
        referenceCode: 'JC-001',
        vin: 'RL4BZ3CDX00000001',
        status: 'IN_PROGRESS',
        detectedSince: '2026-12-24T10:00:00+07:00',
        overdueHours: 24,
        reason: 'Quá hẹn giao xe',
      },
    ],
  });
});

afterEach(cleanup);

describe('WorkshopSlaBell', () => {
  it('gọi API SLA alerts cho SERVICE_ADVISOR, hiển thị badge đếm và mở popover chi tiết', async () => {
    authState.user = { id: 'u-sa', roles: ['SERVICE_ADVISOR'], permissions: [] };
    renderBell();

    await waitFor(() => expect(api.getStaffWorkshopSlaAlerts).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Cảnh báo SLA xưởng \(3\)/i }));
    expect(await screen.findByRole('dialog', { name: /Cảnh báo điểm nghẽn và SLA xưởng/i })).toBeTruthy();
    expect(screen.getByText('Lệnh sửa chữa quá hạn hẹn trả')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Xem toàn bộ/i }).getAttribute('href')).toBe(
      '/staff/service/analytics?tab=sla',
    );
  });

  it('không gọi API SLA alerts với role không có quyền như TECHNICIAN hoặc CAR_SALES_STAFF', async () => {
    authState.user = { id: 'u-sales', roles: ['CAR_SALES_STAFF'], permissions: [] };
    renderBell();

    expect(screen.getByRole('button', { name: 'Thông báo' })).toBeTruthy();
    expect(api.getStaffWorkshopSlaAlerts).not.toHaveBeenCalled();
  });
});
