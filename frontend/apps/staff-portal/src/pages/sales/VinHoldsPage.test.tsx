/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { VinHoldsPage } from '@mekong/sales/pages/VinHoldsPage';
import {
  createVinReservation,
  extendVinReservation,
} from '@mekong/sales/features/services/vin-reservations';
import { SalesApiError } from '@mekong/sales/features/services/sales-api';

const pageMocks = vi.hoisted(() => ({
  auth: {
    session: { accessToken: 'test-token' },
    user: {
      id: 'staff-1',
      displayName: 'Nhân viên bán hàng',
      roles: ['CAR_SALES_STAFF'] as string[],
    },
  },
  holds: [] as Array<{
    id: string;
    vin: string;
    leadId: string;
    quotationId: string;
    salesStaffId: string;
    approvedByManagerId: null;
    depositId: null;
    holdType: 'STOCK_HOLD';
    status: 'LOCKED' | 'PENDING_DEPOSIT';
    expiresAt: string;
    releaseReason: null;
    createdAt: string;
    updatedAt: string;
  }>,
  inventory: [] as Array<Record<string, unknown>>,
  leads: [] as Array<Record<string, unknown>>,
  quotations: [] as Array<Record<string, unknown>>,
  staff: [] as Array<Record<string, unknown>>,
  reservationCalls: 0,
}));

vi.mock('@mekong/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/auth')>(),
  useAuth: () => pageMocks.auth,
}));
vi.mock('@mekong/sales/features/services/leads', () => ({
  listAllLeads: vi.fn().mockImplementation(async () => ({ items: pageMocks.leads })),
  listLeadAssignees: vi.fn().mockImplementation(async () => pageMocks.staff),
}));
vi.mock('@mekong/sales/features/services/quotations', () => ({
  listQuotations: vi.fn().mockImplementation(async () => ({ items: pageMocks.quotations })),
}));
vi.mock('@mekong/sales/features/services/customer-sales', () => ({
  listAllSalesContracts: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } }),
}));
vi.mock('@mekong/sales/features/services/vin-reservations', () => ({
  cancelVinReservation: vi.fn(),
  createVinReservation: vi.fn(),
  extendVinReservation: vi.fn(),
  listVinInventory: vi.fn().mockImplementation(async () => pageMocks.inventory),
  listVinReservations: vi.fn().mockImplementation(async () => {
    pageMocks.reservationCalls += 1;
    return {
      items: pageMocks.holds,
      meta: { page: 1, pageSize: 100, total: pageMocks.holds.length, totalPages: 1 },
    };
  }),
}));

function reservation(status: 'LOCKED' | 'PENDING_DEPOSIT', expiresAt: string) {
  const timestamp = new Date().toISOString();
  return {
    id: 'reservation-1',
    vin: 'VIN-0001',
    leadId: 'lead-1',
    quotationId: 'quote-1',
    salesStaffId: 'staff-1',
    approvedByManagerId: null,
    depositId: null,
    holdType: 'STOCK_HOLD' as const,
    status,
    expiresAt,
    releaseReason: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function mountPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/staff/sales/vin-holds']}>
        <VinHoldsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  pageMocks.auth.user.roles = ['CAR_SALES_STAFF'];
  pageMocks.holds = [];
  pageMocks.inventory = [];
  pageMocks.leads = [];
  pageMocks.quotations = [];
  pageMocks.staff = [];
  pageMocks.reservationCalls = 0;
  vi.mocked(createVinReservation).mockReset();
  vi.mocked(extendVinReservation).mockReset();
});

describe('VinHoldsPage', () => {
  it('does not show an expired countdown for a locked reservation', async () => {
    pageMocks.holds = [
      reservation('LOCKED', new Date(Date.now() - 60_000).toISOString()),
    ];
    mountPage();
    fireEvent.click(await screen.findByRole('tab', { name: /VIN đã giữ/ }));

    expect(await screen.findByText('VIN-0001')).toBeTruthy();
    expect(screen.getByText('Đã khóa cọc')).toBeTruthy();
    expect(screen.queryByText('Quá hạn')).toBeNull();
  });

  it('updates expiration status and polls reservations for a non-manager role', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
    pageMocks.auth.user.roles = ['FINANCE_CASHIER'];
    pageMocks.holds = [
      reservation('PENDING_DEPOSIT', '2026-12-15T12:00:45Z'),
    ];
    mountPage();
    fireEvent.click(await screen.findByRole('tab', { name: /VIN đã giữ/ }));

    expect(await screen.findByText('Còn 1 phút')).toBeTruthy();
    const callsBeforeTick = pageMocks.reservationCalls;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(screen.queryByText('VIN-0001')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Hết hạn\b/ }));
    expect(screen.getByText('Quá hạn')).toBeTruthy();
    expect(pageMocks.reservationCalls).toBeGreaterThan(callsBeforeTick);
  });

  it('clears the stale creation banner after extending a reservation', async () => {
    pageMocks.auth.user.roles = ['SALES_MANAGER'];
    pageMocks.inventory = [{
      vin: 'VIN-0001',
      modelId: 2,
      modelName: 'Toyota Corolla',
      variantId: 7,
      variantName: 'Corolla 1.8G',
      color: 'Trắng',
      status: 'IN_WAREHOUSE',
      pdiStatus: 'PASSED',
      location: 'Kho A',
      hasActiveReservation: false,
      hasContract: false,
      canReserveStockHold: true,
      canReservePreOrder: false,
    }];
    pageMocks.leads = [{
      id: 'lead-1',
      leadCode: 'LEAD-001',
      status: 'CONTACTED',
      contactFullName: 'Khách hàng thử',
    }];
    pageMocks.quotations = [{
      id: 'quote-1',
      quotationCode: 'BG-001',
      salesStaffId: 'staff-1',
      leadId: 'lead-1',
      variantId: 7,
      approvalStatus: 'APPROVED',
      validUntil: '2099-12-31T23:59:59Z',
      totalAmount: 725_000_000,
    }];
    pageMocks.staff = [{ id: 'staff-1', name: 'Nhân viên phụ trách báo giá' }];
    const createdHold = reservation('PENDING_DEPOSIT', '2099-12-15T13:00:00Z');
    const extendedHold = { ...createdHold, expiresAt: '2099-12-15T14:00:00Z' };
    vi.mocked(createVinReservation).mockImplementation(async () => {
      pageMocks.holds = [createdHold];
      return createdHold;
    });
    vi.mocked(extendVinReservation).mockImplementation(async () => {
      pageMocks.holds = [extendedHold];
      return extendedHold;
    });

    mountPage();
    fireEvent.change(
      await screen.findByLabelText('Lọc lượt giữ VIN theo nhân viên'),
      { target: { value: 'staff-1' } },
    );
    fireEvent.click(await screen.findByRole('button', { name: /Tồn kho khả dụng/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Giữ VIN' }));
    fireEvent.change(screen.getByLabelText(/VIN \/ Xe/), { target: { value: 'VIN-0001' } });
    fireEvent.change(screen.getByLabelText(/Khách hàng \/ Lead/), { target: { value: 'lead-1' } });
    fireEvent.change(screen.getByLabelText(/Báo giá đã duyệt/), { target: { value: 'quote-1' } });
    expect(screen.getByText('Nhân viên phụ trách báo giá')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận giữ VIN cho khách' }));

    expect(await screen.findByText(/Mã giữ reservat/)).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Chi tiết' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Gia hạn VIN' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận gia hạn' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Đã gia hạn giữ VIN VIN-0001.');
    expect(status.textContent).not.toContain('Mã giữ');
  });

  it('translates known backend reservation errors', async () => {
    pageMocks.auth.user.roles = ['SALES_MANAGER'];
    pageMocks.holds = [
      reservation('PENDING_DEPOSIT', '2099-12-15T13:00:00Z'),
    ];
    vi.mocked(extendVinReservation).mockRejectedValueOnce(
      new SalesApiError('English backend message', 422, 'RESERVATION_EXTENSION_LIMIT_EXCEEDED'),
    );
    mountPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Chi tiết' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Gia hạn VIN' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận gia hạn' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Thời gian gia hạn vượt quá giới hạn cho phép.',
    );
  });
});
