/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuotesPage } from './QuotesPage';
import { SalesNavigationProvider } from './sales-navigation';
import type { QuotationResponse } from '../../features/sales/types';
import type { CustomerSalesContract } from '../../features/sales/services/customer-sales';
import { listVinReservations, type VinReservationResponse } from '../../features/sales/services/vin-reservations';

const auth = vi.hoisted(() => ({ role: 'ROLE_CAR_SALES_STAFF' }));
vi.mock('@mekong/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/auth')>(),
  useAuth: () => ({ user: { id: 'staff-1', roles: [auth.role] }, session: { accessToken: 'sales-token' } }),
}));

const meta = { page: 1, pageSize: 100, total: 1, totalPages: 1 };
const quotations = vi.hoisted(() => vi.fn());
const contracts = vi.hoisted(() => vi.fn());
const requestChanges = vi.hoisted(() => vi.fn());
vi.mock('../../features/sales/services/quotations', () => ({ listQuotations: quotations, approveQuotation: vi.fn(),
  rejectQuotation: vi.fn(), requestQuotationChanges: requestChanges, submitQuotation: vi.fn() }));
vi.mock('../../features/sales/services/customer-sales', () => ({ listAllSalesContracts: contracts }));
vi.mock('../../features/sales/services/vin-reservations', () => ({ listVinReservations: vi.fn() }));
vi.mock('../../features/sales/services/leads', () => ({ listAllLeads: async () => ({ items: [], meta }), listLeadAssignees: async () => [] }));
vi.mock('../../features/sales/services/vehicle-models', () => ({ getVehicleModels: async () => [], getVehicleVariants: vi.fn() }));

function quote(id: string, approvalStatus = 'APPROVED'): QuotationResponse {
  return {
    id, quotationCode: `BG-${id}`, approvalStatus, leadId: 'lead-1', salesStaffId: 'staff-1', variantId: 1,
    basePrice: 800000000, discountAmount: 0, registrationFeeEstimated: 0, insuranceEstimated: 0,
    totalAmount: 800000000, requiresManagerApproval: false, createdAt: '2026-12-26', updatedAt: '2026-12-26',
    versionNo: 1, accessoriesAmount: 0, validUntil: '2099-12-31', approvedByManagerId: null, approvedAt: null,
    rejectionReason: null,
  };
}

function hold(id: string, status: VinReservationResponse['status']): VinReservationResponse {
  return {
    id: `hold-${id}`, quotationId: id, status, vin: 'RLLAB12C3S0000001', leadId: 'lead-1', salesStaffId: 'staff-1',
    approvedByManagerId: null, depositId: null, holdType: 'STOCK_HOLD', expiresAt: '2099-12-31', releaseReason: null,
    createdAt: '2026-12-26', updatedAt: '2026-12-26',
  };
}

function renderQuotes(basePath: string, rows?: QuotationResponse[]) {
  quotations.mockResolvedValue({ items: rows ?? ['free', 'locked', 'pending', 'contracted', 'expired', 'expired-pending', 'cancelled'].map((id) => quote(id)).concat(
    quote('draft', 'DRAFT'), { ...quote('rejected', 'REJECTED'), rejectionReason: 'Chiết khấu vượt hạn mức' },
  ), meta });
  contracts.mockResolvedValue({ items: [
    { id: 'contract-1', quotationId: 'contracted', contractStatus: 'DRAFT' } satisfies Partial<CustomerSalesContract>,
    { id: 'old-contract', quotationId: 'cancelled', reservationId: 'old-hold', contractStatus: 'CANCELLED' } satisfies Partial<CustomerSalesContract>,
  ], meta });
  vi.mocked(listVinReservations).mockResolvedValue({ items: [
    hold('locked', 'LOCKED'), hold('pending', 'PENDING_DEPOSIT'), hold('contracted', 'LOCKED'),
    { ...hold('expired', 'LOCKED'), expiresAt: '2000-01-01' },
    { ...hold('expired-pending', 'PENDING_DEPOSIT'), expiresAt: '2000-01-01' },
  ], meta });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SalesNavigationProvider value={basePath}><QuotesPage /></SalesNavigationProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  auth.role = 'ROLE_CAR_SALES_STAFF';
});

describe('Bước tiếp theo của báo giá', () => {
  it('nối giữ VIN, lập nháp từ lượt chờ cọc hoặc đã khóa và ưu tiên hợp đồng đã có', async () => {
    renderQuotes('/staff/sales');
    const row = (id: string) => within(screen.getByRole('row', { name: new RegExp(`^BG-${id}(?:\\s|$)`) }));
    await screen.findByRole('row', { name: /BG-free/ });
    expect((await row('free').findByRole('link', { name: 'Giữ VIN' })).getAttribute('href')).toBe('/staff/sales/vin-holds?quotationId=free');
    const link = row('locked').getByRole('link', { name: 'Tạo hợp đồng' });
    const url = new URL(link.getAttribute('href')!, 'http://portal.test');
    expect(url.pathname).toBe('/staff/sales/contracts/new');
    expect(url.searchParams.get('quotationId')).toBe('locked');
    expect(url.searchParams.get('reservationId')).toBe('hold-locked');
    expect(row('pending').getByRole('link', { name: 'Tạo hợp đồng' }).getAttribute('href'))
      .toBe('/staff/sales/contracts/new?reservationId=hold-pending&quotationId=pending');
    expect(row('expired').queryByRole('link', { name: 'Tạo hợp đồng' })).toBeNull();
    expect(row('expired-pending').queryByRole('link', { name: 'Tạo hợp đồng' })).toBeNull();
    expect(row('contracted').getByRole('link', { name: 'Xem hợp đồng' }).getAttribute('href')).toBe('/staff/sales/contracts/contract-1');
    expect(row('contracted').queryByRole('link', { name: 'Tạo hợp đồng' })).toBeNull();
    expect(row('draft').queryByRole('link', { name: /Giữ VIN|Tạo hợp đồng|Xem hợp đồng/ })).toBeNull();
    expect(row('draft').getByRole('link', { name: 'Chỉnh sửa' }).getAttribute('href')).toBe('/staff/sales/quotes/new?quotationId=draft');
    expect(row('rejected').getByText('Lý do: Chiết khấu vượt hạn mức')).toBeTruthy();
    expect(row('rejected').getByRole('link', { name: 'Tạo lại từ báo giá này' }).getAttribute('href')).toBe('/staff/sales/quotes/new?copyFrom=rejected');
    expect(row('cancelled').queryByRole('link', { name: 'Xem hợp đồng' })).toBeNull();
    expect(row('cancelled').getByRole('link', { name: 'Giữ VIN' })).toBeTruthy();
  });

  it('chỉ hiện liên kết xem hợp đồng cho giám đốc', async () => {
    auth.role = 'ROLE_GENERAL_MANAGER';
    renderQuotes('/staff/sales');
    expect(await screen.findByRole('link', { name: 'Xem hợp đồng' })).toBeDefined();
    expect(screen.queryByRole('link', { name: /^(Giữ VIN|Xem giữ VIN|Tạo hợp đồng)$/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Chỉnh sửa|Tạo lại từ báo giá này/ })).toBeNull();
    expect(listVinReservations).not.toHaveBeenCalled();
  });

  it('Manager yêu cầu chỉnh sửa bằng ghi chú và cập nhật lại hàng chờ', async () => {
    auth.role = 'ROLE_SALES_MANAGER';
    const pending = { ...quote('review', 'PENDING'), salesStaffId: 'other-staff' };
    requestChanges.mockImplementation(async () => {
      const draft = { ...pending, approvalStatus: 'DRAFT', revisionNote: 'Cập nhật phí đăng ký' };
      quotations.mockResolvedValue({ items: [draft], meta });
      return draft;
    });
    renderQuotes('/admin/sales-manager', [pending]);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem báo giá BG-review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yêu cầu điều chỉnh' }));
    const form = within(screen.getByRole('dialog', { name: 'Yêu cầu điều chỉnh báo giá' }));
    const send = form.getByRole<HTMLButtonElement>('button', { name: 'Gửi yêu cầu điều chỉnh' });
    expect(send.disabled).toBe(true);
    fireEvent.change(form.getByRole('textbox', { name: /Ghi chú điều chỉnh/ }), { target: { value: '  Cập nhật phí đăng ký  ' } });
    fireEvent.click(send);
    expect(await screen.findByText('Cần điều chỉnh: Cập nhật phí đăng ký')).toBeTruthy();
    expect(requestChanges).toHaveBeenCalledWith('review', 'Cập nhật phí đăng ký', 'sales-token');
  });

  it('tự cập nhật ghi chú của Manager cho nhân viên và dừng kiểm tra khi hết báo giá chờ', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const pending = quote('review', 'PENDING');
    renderQuotes('/staff/sales', [pending]);
    await screen.findByRole('row', { name: /BG-review/ });

    quotations.mockResolvedValue({ items: [{ ...pending, approvalStatus: 'DRAFT', revisionNote: 'Bổ sung bảo hiểm' }], meta });
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(await screen.findByText('Cần điều chỉnh: Bổ sung bảo hiểm')).toBeTruthy();

    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(quotations).toHaveBeenCalledTimes(2);
  });
});
