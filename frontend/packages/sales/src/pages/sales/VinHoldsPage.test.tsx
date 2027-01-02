/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VinHoldsPage } from './VinHoldsPage';
import { SalesNavigationProvider } from './sales-navigation';
import { listVinReservations, type VinReservationResponse } from '../../features/sales/services/vin-reservations';
import { listAllSalesContracts, type CustomerSalesContract } from '../../features/sales/services/customer-sales';

const auth = vi.hoisted(() => ({ role: 'ROLE_CAR_SALES_STAFF' }));
vi.mock('@mekong/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/auth')>(),
  useAuth: () => ({ user: { id: 'staff-1', roles: [auth.role], displayName: 'Tư vấn 1' }, session: { accessToken: 'sales-token' } }),
}));

const meta = { page: 1, pageSize: 100, total: 1, totalPages: 1 };
const lead = { id: 'lead-1', leadCode: 'LEAD-01', contactFullName: 'Nguyễn Văn A', status: 'NEW' };
const quotation = {
  id: 'quote-1', quotationCode: 'BG-01', leadId: lead.id, salesStaffId: 'staff-1', variantId: 2,
  approvalStatus: 'APPROVED', totalAmount: 800000000, validUntil: '2099-12-31',
};
const vin = 'RLLAB12C3S0000001';
const blackVin = 'RLLAB12C3S0000002';
const silverVin = 'RKLBB0BE7P0046008';
const orangeVin = 'RLLAB12C3S0000004';
const inventory = {
  vin, modelId: 2, modelName: 'Toyota Corolla Altis', variantId: 2, variantName: 'HEV', color: 'Trắng ngọc trai (089)',
  status: 'IN_WAREHOUSE', pdiStatus: 'PASSED', location: 'Biên Hòa', hasActiveReservation: false, hasContract: false,
  canReserveStockHold: true, canReservePreOrder: false,
};

vi.mock('../../features/sales/services/leads', () => ({
  listAllLeads: async () => ({ items: [lead], meta }), listLeadAssignees: async () => [],
}));
vi.mock('../../features/sales/services/quotations', () => ({
  listQuotations: async () => ({
    items: [quotation, { ...quotation, id: 'quote-2', quotationCode: 'BG-02' }], meta,
  }),
}));
vi.mock('../../features/sales/services/customer-sales', () => ({ listAllSalesContracts: vi.fn() }));
vi.mock('../../features/sales/services/vin-reservations', () => ({
  listVinInventory: async () => [
    inventory,
    { ...inventory, vin: blackVin, variantId: 3, color: 'Đen ánh kim (218)' },
    { ...inventory, vin: silverVin, variantId: 8, color: 'Bạc Ánh Kim (1F7)', status: 'DELIVERED', canReserveStockHold: false },
    { ...inventory, vin: orangeVin, variantId: 9, color: 'Cam (ZZZ)', status: 'DELIVERED', canReserveStockHold: false },
  ],
  listVinReservations: vi.fn(), createVinReservation: vi.fn(), cancelVinReservation: vi.fn(), extendVinReservation: vi.fn(),
}));

function hold(id: string, status: VinReservationResponse['status']): VinReservationResponse {
  return {
    id, status, vin, leadId: lead.id, quotationId: quotation.id, salesStaffId: 'staff-1', approvedByManagerId: null,
    depositId: status === 'LOCKED' ? 'deposit-1' : null, holdType: 'STOCK_HOLD', expiresAt: '2099-12-31',
    releaseReason: null, createdAt: '2026-12-26', updatedAt: '2026-12-26',
  };
}

function renderHolds(path: string, holds: VinReservationResponse[] = [], contracts: CustomerSalesContract[] = []) {
  vi.mocked(listVinReservations).mockResolvedValue({ items: holds, meta });
  vi.mocked(listAllSalesContracts).mockResolvedValue({ items: contracts, meta });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <SalesNavigationProvider value="/admin/sales-manager"><VinHoldsPage /></SalesNavigationProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  auth.role = 'ROLE_CAR_SALES_STAFF';
});

describe('Chuyển bước trên màn giữ VIN', () => {
  it('tách tab chính và bộ lọc, mặc định chỉ hiện lượt đang giữ khi đổi tab', async () => {
    renderHolds('/admin/sales-manager/vin-holds', [
      hold('giu-moi', 'LOCKED'),
      hold('giu-cu', 'CONVERTED_CONTRACT'),
    ]);
    const inventoryTab = screen.getByRole('tab', { name: /Tìm xe/ });
    const holdsTab = screen.getByRole('tab', { name: /VIN đã giữ/ });
    expect(inventoryTab.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(inventoryTab, { key: 'ArrowRight' });
    expect(holdsTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(holdsTab);
    const panel = within(screen.getByRole('tabpanel', { name: /VIN đã giữ/ }));
    const filters = within(panel.getByRole('group', { name: 'Lọc trạng thái giữ VIN' }));
    expect(await panel.findByRole('row', { name: /giu-moi/ })).toBeDefined();
    expect(panel.queryByRole('row', { name: /giu-cu/ })).toBeNull();
    expect(holdsTab.textContent).toContain('2');
    expect(filters.getByRole('button', { name: /Đang giữ/, pressed: true })).toBeDefined();
    expect(filters.getByRole('button', { name: 'Sắp hết hạn' })).toBeDefined();

    fireEvent.click(filters.getByRole('button', { name: /Đã lập HĐ/ }));
    expect(panel.getByRole('row', { name: /giu-cu/ })).toBeDefined();
    expect(panel.queryByRole('row', { name: /giu-moi/ })).toBeNull();

    fireEvent.click(inventoryTab);
    fireEvent.click(holdsTab);
    expect(screen.getByRole('button', { name: /Đang giữ/, pressed: true })).toBeDefined();
  });

  it('mặc định Đang giữ cho quản lý, nhưng mở được lượt đã lập hợp đồng qua liên kết báo giá', async () => {
    auth.role = 'ROLE_SALES_MANAGER';
    const converted = hold('giu-cu', 'CONVERTED_CONTRACT');
    renderHolds('/admin/sales-manager/vin-holds', [converted]);
    const panel = within(screen.getByRole('tabpanel', { name: /Đội ngũ đang giữ/ }));
    expect(await panel.findByText('Không có lượt giữ VIN')).toBeDefined();
    expect(panel.getByRole('button', { name: 'Đang giữ', pressed: true })).toBeDefined();
    expect(panel.getByLabelText('Từ ngày')).toBeDefined();

    cleanup();
    renderHolds('/admin/sales-manager/vin-holds?quotationId=quote-1', [converted]);
    expect(await screen.findByRole('dialog', { name: 'Chi tiết giữ VIN' })).toBeDefined();
    expect(screen.getByRole('button', { name: /Tất cả/, pressed: true })).toBeDefined();
    expect(screen.getByRole('row', { name: /giu-cu/ })).toBeDefined();
  });

  it('mặc định chỉ hiện danh sách, mở đúng một chi tiết và đóng khi bấm lại cùng VIN', async () => {
    renderHolds('/admin/sales-manager/vin-holds');
    const first = await screen.findByRole('button', { name: `Chi tiết xe ${vin}` });
    const second = screen.getByRole('button', { name: `Chi tiết xe ${blackVin}` });
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('region', { name: `Chi tiết xe ${vin}` })).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();

    fireEvent.click(first);
    const preview = screen.getByRole('region', { name: `Chi tiết xe ${vin}` });
    const details = within(preview);
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(first.getAttribute('aria-controls')).toBe(preview.id);
    expect(preview.closest('table')).toBeNull();
    expect(details.getByRole('heading', { name: 'Chi tiết xe được chọn' })).toBeDefined();
    expect(details.getByRole('heading', { name: 'Toyota Corolla Altis' })).toBeDefined();
    expect(details.getByText(vin)).toBeDefined();
    expect(details.getByText('HEV')).toBeDefined();
    expect(details.getByText('Trong kho')).toBeDefined();
    expect(details.getByText('PASSED')).toBeDefined();
    expect(details.getByText('Biên Hòa')).toBeDefined();
    expect(details.getByText('Trắng ngọc trai (089)')).toBeDefined();
    expect(details.getByRole('img').getAttribute('src')).toMatch(/\/vin-color-photos\/corolla-altis\/089\.webp$/);
    expect(screen.queryByRole('dialog', { name: 'Tạo giữ VIN cho khách' })).toBeNull();

    fireEvent.click(second);
    expect(screen.queryByRole('region', { name: `Chi tiết xe ${vin}` })).toBeNull();
    const nextDetails = within(screen.getByRole('region', { name: `Chi tiết xe ${blackVin}` }));
    expect(nextDetails.getByText('Đen ánh kim (218)')).toBeDefined();
    expect(nextDetails.getByRole('img').getAttribute('src')).toMatch(/\/vin-color-photos\/corolla-altis\/218\.webp$/);
    fireEvent.click(second);
    expect(second.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('region', { name: `Chi tiết xe ${blackVin}` })).toBeNull();
  });

  it('dùng ảnh minh họa cùng dòng xe và nhóm màu khi thiếu ảnh đúng mã sơn', async () => {
    renderHolds('/admin/sales-manager/vin-holds');
    fireEvent.click(await screen.findByRole('button', { name: `Chi tiết xe ${silverVin}` }));
    const details = within(screen.getByRole('region', { name: `Chi tiết xe ${silverVin}` }));
    expect(details.getByText('Bạc Ánh Kim (1F7)')).toBeDefined();
    expect(details.getByText('Ảnh minh họa cùng nhóm màu')).toBeDefined();
    expect(details.getByRole('img').getAttribute('src')).toMatch(/\/vin-color-photos\/corolla-altis\/1d4\.webp$/);
  });

  it('giữ tên màu và báo thiếu ảnh khi chưa có ảnh đúng nhóm màu', async () => {
    renderHolds('/admin/sales-manager/vin-holds');
    fireEvent.click(await screen.findByRole('button', { name: `Chi tiết xe ${orangeVin}` }));
    const details = within(screen.getByRole('region', { name: `Chi tiết xe ${orangeVin}` }));
    expect(details.getByText('Cam (ZZZ)')).toBeDefined();
    expect(details.getByText('Chưa có ảnh danh mục cho màu xe này.')).toBeDefined();
    expect(details.queryByRole('img')).toBeNull();
  });

  it('điền báo giá và Lead từ URL, chỉ cho chọn VIN đúng phiên bản', async () => {
    renderHolds('/admin/sales-manager/vin-holds?quotationId=quote-1');
    const form = within(await screen.findByRole('dialog', { name: 'Tạo giữ VIN cho khách' }));
    const quoteSelect = form.getByRole<HTMLSelectElement>('combobox', { name: /Báo giá đã duyệt/ });
    const leadSelect = form.getByRole<HTMLSelectElement>('combobox', { name: /Khách hàng \/ Lead/ });
    const vinSelect = form.getByRole<HTMLSelectElement>('combobox', { name: /VIN \/ Xe/ });
    expect(quoteSelect.value).toBe('quote-1');
    expect(leadSelect.value).toBe('lead-1');
    expect(await form.findByRole('option', { name: new RegExp(vin) })).toBeDefined();
    expect(form.queryByRole('option', { name: /RLLAB12C3S0000002/ })).toBeNull();
    fireEvent.change(vinSelect, { target: { value: vin } });
    expect(quoteSelect.value).toBe('quote-1');
  });

  it('mở đúng lượt đang chờ cọc và cho lập nháp từ cả lượt chờ cọc và lượt đã khóa còn hạn', async () => {
    const pending = hold('pending-1', 'PENDING_DEPOSIT');
    const locked = { ...hold('locked-1', 'LOCKED'), quotationId: 'quote-2' };
    renderHolds('/admin/sales-manager/vin-holds?quotationId=quote-1', [pending, locked]);
    const details = within(await screen.findByRole('dialog', { name: 'Chi tiết giữ VIN' }));
    expect((await details.findByRole('img', { name: 'Toyota Corolla Altis · Trắng ngọc trai (089)' }))
      .getAttribute('src')).toMatch(/\/vin-color-photos\/corolla-altis\/089\.webp$/);
    expect(details.getByText(vin)).toBeDefined();
    expect(details.getByText(/Có thể lập hợp đồng nháp/)).toBeDefined();
    expect(details.getByText('/staff/finance/sales')).toBeDefined();
    expect((await details.findByRole('link', { name: 'Tạo hợp đồng' })).getAttribute('href'))
      .toBe('/admin/sales-manager/contracts/new?reservationId=pending-1&quotationId=quote-1');
    expect(screen.queryByRole('dialog', { name: 'Tạo giữ VIN cho khách' })).toBeNull();
    const lockedRow = within(await screen.findByRole('row', { name: /locked-1/ }));
    expect(lockedRow.getByRole('link', { name: 'Tạo hợp đồng' }).getAttribute('href'))
      .toBe('/admin/sales-manager/contracts/new?reservationId=locked-1&quotationId=quote-2');
  });

  it('giữ chế độ chỉ xem với giám đốc, kể cả khi có lượt giữ đã khóa', async () => {
    auth.role = 'ROLE_GENERAL_MANAGER';
    renderHolds('/admin/sales-manager/vin-holds?quotationId=quote-1', [hold('locked-1', 'LOCKED')]);
    fireEvent.click(screen.getByRole('tab', { name: /VIN đã giữ/ }));
    expect(await screen.findByRole('row', { name: /locked-1/ })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Chi tiết' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Tạo hợp đồng' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Tạo giữ VIN cho khách' })).toBeNull();
  });

  it('không lập lại hợp đồng từ lượt giữ còn khóa sau khi hợp đồng bị hủy', async () => {
    auth.role = 'ROLE_SALES_MANAGER';
    renderHolds('/admin/sales-manager/vin-holds?quotationId=quote-1', [hold('locked-1', 'LOCKED')], [
      { reservationId: 'locked-1', contractStatus: 'CANCELLED' } as CustomerSalesContract,
    ]);
    const dialog = within(await screen.findByRole('dialog', { name: 'Chi tiết giữ VIN' }));
    expect(dialog.queryByRole('link', { name: 'Tạo hợp đồng' })).toBeNull();
    expect(dialog.getByRole('button', { name: 'Giải phóng VIN' })).toBeDefined();
  });
});
