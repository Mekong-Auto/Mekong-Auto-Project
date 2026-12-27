/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, type StaffSalesDeliverySyncStatus } from '@mekong/api-client';
import { SalesDeliverySyncPage } from '../SalesDeliverySyncPage';

const api = vi.hoisted(() => ({
  getStaffSalesDeliverySyncStatus: vi.fn(),
  syncStaffSalesDeliveries: vi.fn(),
  reconcileStaffSalesDeliveries: vi.fn(),
  syncStaffSalesDeliveryOne: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: { id: 'u-1', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] } as Record<string, unknown>,
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function status(overrides: Partial<StaffSalesDeliverySyncStatus> = {}): StaffSalesDeliverySyncStatus {
  return {
    syncKey: 'SALES_HANDOVER',
    lastCheckpointUpdatedAt: '2026-12-16T09:00:00+07:00',
    lastCheckpointHandoverId: 'handover-1',
    lastFullReconcileAt: '2026-12-16T08:00:00+07:00',
    lastRunMode: 'INCREMENTAL',
    lastRunFetched: 2,
    lastRunSynced: 1,
    lastRunUpdated: 1,
    lastRunSkipped: 0,
    lastRunConflicts: 0,
    countsByStatus: { PENDING: 2, SYNCED: 3 },
    updatedAt: '2026-12-16T09:05:00+07:00',
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SalesDeliverySyncPage />
    </QueryClientProvider>,
  );
}

const HANDOVER_ID = '33333333-3333-4333-8333-333333333333';

beforeEach(() => {
  authState.user = { id: 'u-1', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] };
  api.getStaffSalesDeliverySyncStatus.mockReset().mockResolvedValue(status());
  api.syncStaffSalesDeliveries.mockReset().mockResolvedValue({
    runMode: 'INCREMENTAL',
    fetched: 4,
    synced: 3,
    updated: 1,
    skipped: 0,
    conflicts: 1,
  });
  api.reconcileStaffSalesDeliveries.mockReset().mockResolvedValue({
    runMode: 'RECONCILE',
    fetched: 10,
    synced: 8,
    updated: 2,
  });
  api.syncStaffSalesDeliveryOne.mockReset().mockResolvedValue({
    runMode: 'SINGLE',
    fetched: 1,
    synced: 1,
  });
});

afterEach(cleanup);

describe('Đồng bộ bàn giao từ Sales — BE sales-deliveries', () => {
  it('hiển thị trạng thái, checkpoint và countsByStatus; đồng bộ tăng dần rồi tải lại trạng thái', async () => {
    renderPage();

    expect(await screen.findByText('PENDING: 2')).toBeTruthy();
    expect(screen.getByText('SYNCED: 3')).toBeTruthy();
    expect(screen.getByText('handover-1')).toBeTruthy();
    expect(
      screen.getByText(
        'INCREMENTAL · nhận 2 · đồng bộ 1 · cập nhật 1 · bỏ qua 0 · xung đột 0',
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Đồng bộ tăng dần/i }));
    await waitFor(() => expect(api.syncStaffSalesDeliveries).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(
        'Lượt INCREMENTAL: nhận 4 · đồng bộ 3 · cập nhật 1 · bỏ qua 0 · xung đột 1.',
      ),
    ).toBeTruthy();
    await waitFor(() => expect(api.getStaffSalesDeliverySyncStatus.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it('đối soát toàn bộ và đồng bộ một bàn giao; chặn Handover ID không phải UUID', async () => {
    renderPage();
    await screen.findByText('PENDING: 2');

    fireEvent.click(screen.getByRole('button', { name: /Đối soát toàn bộ/i }));
    await waitFor(() => expect(api.reconcileStaffSalesDeliveries).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Lượt RECONCILE: nhận 10 · đồng bộ 8 · cập nhật 2.')).toBeTruthy();

    const input = screen.getByLabelText(/Handover ID \(UUID\)/) as HTMLInputElement;
    const oneButton = screen.getByRole('button', { name: /Đồng bộ 1 bàn giao/i });
    fireEvent.change(input, { target: { value: 'khong-phai-uuid' } });
    fireEvent.click(oneButton);
    expect(await screen.findByText('Handover ID phải là UUID hợp lệ.')).toBeTruthy();
    expect(api.syncStaffSalesDeliveryOne).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: HANDOVER_ID } });
    fireEvent.click(oneButton);
    await waitFor(() => expect(api.syncStaffSalesDeliveryOne).toHaveBeenCalledWith(HANDOVER_ID));
  });

  it('hiển thị lỗi 503 SALES_SYNC_DISABLED và ẩn nút chạy với vai trò chỉ xem', async () => {
    api.syncStaffSalesDeliveries.mockRejectedValue(
      new ApiError(503, 'Service Unavailable', { code: 'SALES_SYNC_DISABLED' }),
    );
    renderPage();
    await screen.findByText('PENDING: 2');

    fireEvent.click(screen.getByRole('button', { name: /Đồng bộ tăng dần/i }));
    expect(
      await screen.findByText(
        'Đồng bộ bàn giao từ Sales đang tắt trên máy chủ xưởng (WORKSHOP_SALES_SYNC_ENABLED=false).',
      ),
    ).toBeTruthy();
  });

  it('vai trò SERVICE_MANAGER chỉ xem trạng thái, không có nút đồng bộ', async () => {
    authState.user = { id: 'u-2', fullName: 'Quản lý', roles: ['SERVICE_MANAGER'] };
    renderPage();
    expect(await screen.findByText('PENDING: 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Đồng bộ tăng dần/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Đối soát toàn bộ/i })).toBeNull();
    expect(screen.getByText(/Vai trò hiện tại chỉ được xem trạng thái/)).toBeTruthy();
  });
});
