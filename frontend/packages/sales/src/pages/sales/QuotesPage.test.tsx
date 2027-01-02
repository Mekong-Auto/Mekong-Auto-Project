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
  useAuth: () => ({
    user: { id: 'staff-1', displayName: 'Nguyễn Minh Tư Vấn', roles: [auth.role] },
    session: { accessToken: 'sales-token' },
  }),
}));

const meta = { page: 1, pageSize: 100, total: 1, totalPages: 1 };
const quotations = vi.hoisted(() => vi.fn());
const contracts = vi.hoisted(() => vi.fn());
const requestChanges = vi.hoisted(() => vi.fn());
const leads = vi.hoisted(() => vi.fn());
const vehicleModels = vi.hoisted(() => vi.fn());
const vehicleVariants = vi.hoisted(() => vi.fn());
vi.mock('../../features/sales/services/quotations', () => ({ listQuotations: quotations, approveQuotation: vi.fn(),
  rejectQuotation: vi.fn(), requestQuotationChanges: requestChanges, submitQuotation: vi.fn() }));
vi.mock('../../features/sales/services/customer-sales', () => ({ listAllSalesContracts: contracts }));
vi.mock('../../features/sales/services/vin-reservations', () => ({ listVinReservations: vi.fn() }));
vi.mock('../../features/sales/services/leads', () => ({ listAllLeads: leads, listLeadAssignees: async () => [] }));
vi.mock('../../features/sales/services/vehicle-models', () => ({ getVehicleModels: vehicleModels, getVehicleVariants: vehicleVariants }));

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
  leads.mockResolvedValue({ items: [], meta });
  vehicleModels.mockResolvedValue([]);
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
  vi.restoreAllMocks();
  vi.resetAllMocks();
  auth.role = 'ROLE_CAR_SALES_STAFF';
});

it('tách tìm kiếm và lọc nhân viên khỏi nhóm trạng thái, giữ lọc báo giá theo pill', async () => {
  auth.role = 'ROLE_SALES_MANAGER';
  renderQuotes('/admin/sales-manager', [quote('draft', 'DRAFT'), quote('approved')]);
  const search = within(screen.getByRole('group', { name: 'Tìm báo giá' }));
  expect(search.getByPlaceholderText('Tìm khách hoặc mã báo giá…')).toBeTruthy();
  expect(search.getByRole('combobox', { name: 'Lọc báo giá theo nhân viên' })).toBeTruthy();
  const statuses = within(screen.getByRole('group', { name: 'Lọc trạng thái báo giá' }));
  expect(statuses.getAllByRole('button')).toHaveLength(5);
  await screen.findByRole('row', { name: /BG-draft/ });
  fireEvent.click(statuses.getByRole('button', { name: /Đã duyệt/ }));
  expect(screen.getByRole('row', { name: /BG-approved/ })).toBeTruthy();
  expect(screen.queryByRole('row', { name: /BG-draft/ })).toBeNull();
});

describe('In báo giá', () => {
  it('dựng riêng phiếu A4 từ báo giá đã duyệt trước khi mở hộp thoại in', async () => {
    leads.mockResolvedValueOnce({ items: [{
      id: 'lead-1', leadCode: 'LEAD-001', contactFullName: 'Nguyễn Minh Khoa', contactPhone: '0901234567',
    }], meta });
    vehicleModels.mockResolvedValueOnce([{ id: 1, modelName: 'Toyota Camry' }]);
    vehicleVariants.mockResolvedValueOnce([{ id: 1, name: '2.5 HEV' }]);
    renderQuotes('/staff/sales', [{
      ...quote('print'),
      createdAt: '2026-12-26T18:00:00Z',
      validUntil: '2099-12-31T16:59:00Z',
      discountAmount: '30000000.00',
      promotionCodeSnapshot: 'TET-2027',
      promotionDiscountAmount: '10000000.00',
      accessoriesAmount: '8000000.00',
      insuranceEstimated: '7000000.00',
      registrationFeeEstimated: '35000000.00',
      totalAmount: '820000000.00',
    }]);
    await screen.findByText('Toyota Camry · 2.5 HEV');
    fireEvent.click(await screen.findByRole('button', { name: 'Xem báo giá BG-print' }));

    const dialog = within(screen.getByRole('dialog', { name: 'Chi tiết báo giá' }));
    const button = dialog.getByRole('button', { name: 'In báo giá / Tải PDF' });
    expect(document.getElementById('quotation-print-sheet')).toBeNull();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.body.querySelector(':scope > #quotation-print-sheet')).toBeTruthy();
    });
    fireEvent.click(button);
    expect(print).toHaveBeenCalledOnce();

    const sheet = document.getElementById('quotation-print-sheet')!;
    const printed = within(sheet);
    for (const value of [
      'MEKONG AUTO 3S', 'PHIẾU BÁO GIÁ XE Ô TÔ', 'BG-print', '27/12/2026', '31/12/2099',
      'Nguyễn Minh Khoa', '0901234567', 'LEAD-001', 'Nguyễn Minh Tư Vấn', 'Toyota Camry', '2.5 HEV · Mã 1',
    ]) expect(printed.getByText(value)).toBeTruthy();
    for (const [label, price] of [
      ['Giá niêm yết', '800.000.000 VNĐ'],
      ['Chiết khấu', '−20.000.000 VNĐ'],
      ['Khuyến mãi · TET-2027', '−10.000.000 VNĐ'],
      ['Phụ kiện kèm theo', '8.000.000 VNĐ'],
      ['Bảo hiểm dự kiến', '7.000.000 VNĐ'],
      ['Lệ phí đăng ký dự kiến', '35.000.000 VNĐ'],
      ['Tổng dự toán lăn bánh', '820.000.000 VNĐ'],
    ]) expect(printed.getByText(label).closest('tr')?.textContent).toContain(price);
    expect(printed.getByText(/Tám trăm hai mươi triệu đồng/)).toBeTruthy();
    expect(printed.getByText(/có hiệu lực đến hết ngày 31\/12\/2099/)).toBeTruthy();
    expect(printed.queryByText(/BẢN NHÁP|BẢN THAM KHẢO/)).toBeNull();
    expect(sheet.querySelector('style')?.textContent).toContain('size: A4 portrait');
    expect(screen.getByRole('dialog').parentElement?.classList.contains('print:hidden')).toBe(true);

    fireEvent(window, new Event('afterprint'));
    expect(document.getElementById('quotation-print-sheet')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Chi tiết báo giá' })).toBeTruthy();
  });

  it.each([
    ['DRAFT', 'BẢN NHÁP'],
    ['PENDING', 'BẢN THAM KHẢO · CHỜ DUYỆT'],
    ['REJECTED', 'BẢN THAM KHẢO · TỪ CHỐI'],
  ])('ghi rõ bản tham khảo khi in báo giá %s', async (status, label) => {
    renderQuotes('/staff/sales', [{ ...quote('reference', status), validUntil: null }]);
    vi.spyOn(window, 'print').mockImplementation(() => undefined);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem báo giá BG-reference' }));
    fireEvent.click(screen.getByRole('button', { name: 'In báo giá / Tải PDF' }));
    const printed = within(document.getElementById('quotation-print-sheet')!);
    expect(printed.getByText(label)).toBeTruthy();
    expect(printed.queryByText('Khuyến mãi')).toBeNull();
    expect(printed.queryByText(/hiệu lực đến hết ngày/)).toBeNull();
  });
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
