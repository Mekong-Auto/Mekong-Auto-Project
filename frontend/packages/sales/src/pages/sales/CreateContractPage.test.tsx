/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreateContractPage } from './CreateContractPage';
import { contractPrintDraftKey, readContractPrintDraft } from '../../features/sales/lib/contract-print-draft';
import { createContract, getContractLead, listContractCandidates, type ContractCandidate } from '../../features/sales/services/contracts';
import { getCustomer } from '../../features/sales/services/customers';
import { listAllLeads } from '../../features/sales/services/leads';
import { getVehicleModels, getVehicleVariants } from '../../features/sales/services/vehicle-models';
import { listVinInventory } from '../../features/sales/services/vin-reservations';
import type { CustomerResponse, LeadResponse } from '../../features/sales/types';

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: { id: 'staff-1', roles: ['CAR_SALES_STAFF'] }, session: { accessToken: 'sales-token' } }),
}));
vi.mock('../../features/sales/services/contracts', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../features/sales/services/contracts')>(),
  listContractCandidates: vi.fn(),
  getContractLead: vi.fn(),
  createContract: vi.fn(),
}));
vi.mock('../../features/sales/services/customers', () => ({ getCustomer: vi.fn() }));
vi.mock('../../features/sales/services/leads', () => ({ listAllLeads: vi.fn() }));
vi.mock('../../features/sales/services/vehicle-models', () => ({ getVehicleModels: vi.fn(), getVehicleVariants: vi.fn() }));
vi.mock('../../features/sales/services/vin-reservations', () => ({ listVinInventory: vi.fn() }));

const vin = 'RLLAB12C3S0000001';
const lead = {
  id: 'lead-1', customerId: 'customer-1', assignedSalesStaffId: 'staff-1', status: 'NEW',
  customer: { id: 'customer-1', fullName: 'Khách trên CRM', phone: '0901234567', email: null },
  contactFullName: 'Khách nhập từ Lead', contactPhone: '0912345678', contactAddress: 'Địa chỉ của Lead',
} as LeadResponse;
const customer: CustomerResponse = {
  id: 'customer-1', userId: null, salesStaffId: 'staff-1', fullName: 'Khách trên CRM', phone: '0901234567',
  email: null, address: 'Địa chỉ CRM', identityNumber: '079012345678', preferredContactMethod: 'PHONE',
  consentMarketing: false, createdAt: null, updatedAt: null,
};
const candidate: ContractCandidate = {
  quotation: {
    id: 'quotation-1', quotationCode: 'BG-01', leadId: lead.id, variantId: 2, salesStaffId: 'staff-1',
    basePrice: 820000000, discountAmount: 0, registrationFeeEstimated: 0, insuranceEstimated: 0,
    totalAmount: 825000000, accessoriesAmount: 5000000, requiresManagerApproval: false, approvalStatus: 'APPROVED',
    createdAt: '2026-12-26', updatedAt: '2026-12-26', versionNo: 1, validUntil: '2099-12-31',
    approvedByManagerId: 'manager-1', approvedAt: '2026-12-26', rejectionReason: null,
  },
  reservation: {
    id: 'reservation-1', vin, leadId: lead.id, quotationId: 'quotation-1', salesStaffId: 'staff-1', depositId: null,
    status: 'LOCKED', expiresAt: '2099-12-31', createdAt: '2026-12-26', updatedAt: '2026-12-26',
  },
};

const alternateLead: LeadResponse = { ...lead, id: 'lead-2', customerId: 'customer-2', customer: { ...lead.customer!, id: 'customer-2', fullName: 'Khách thứ hai' } };
const alternateCandidate: ContractCandidate = {
  quotation: { ...candidate.quotation, id: 'quotation-2', leadId: alternateLead.id, quotationCode: 'BG-02' },
  reservation: { ...candidate.reservation, id: 'reservation-2', leadId: alternateLead.id, quotationId: 'quotation-2' },
};

function mockLinkedCandidates() {
  vi.mocked(listContractCandidates).mockResolvedValue([alternateCandidate, candidate]);
  vi.mocked(listAllLeads).mockResolvedValue({ items: [lead, alternateLead], meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 } });
  vi.mocked(getContractLead).mockImplementation(async (id) => id === lead.id ? lead : alternateLead);
  vi.mocked(getCustomer).mockResolvedValue(customer);
  vi.mocked(getVehicleModels).mockResolvedValue([]);
  vi.mocked(listVinInventory).mockResolvedValue([]);
}

function LinkedRouteButton() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate('/staff/sales/contracts/new?reservationId=reservation-1')}>Mở liên kết khác</button>;
}

function renderForm(path = '/staff/sales/contracts/new') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LinkedRouteButton />
        <Routes>
          <Route path="/staff/sales/contracts/new" element={<CreateContractPage />} />
          <Route path="/staff/sales/contracts/:contractId" element={<h1>Chi tiết hợp đồng đã tạo</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function change(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fieldValue(label: string): string {
  return (screen.getByLabelText(label) as HTMLInputElement).value;
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('Tạo hợp đồng và chuẩn bị bản in', () => {
  it('hiện rõ Lead chưa gắn hồ sơ khách hàng dù đang có lượt giữ VIN còn hạn', async () => {
    mockLinkedCandidates();
    vi.mocked(listAllLeads).mockResolvedValue({
      items: [{ ...lead, leadCode: 'LEAD-CHUA-GAN', customerId: null, customer: null }, alternateLead],
      meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
    });
    renderForm('/staff/sales/contracts/new?reservationId=reservation-1');

    const bannerText = await screen.findByText('Lead chưa được gắn Hồ sơ khách hàng nên chưa thể lập hợp đồng.');
    const banner = within(bannerText.closest('[role="status"]') as HTMLElement);
    expect(banner.getByText(`Khách nhập từ Lead · LEAD-CHUA-GAN · VIN ${vin}`)).toBeTruthy();
    expect(banner.getByRole('link', { name: /Mở danh sách Lead/ }).getAttribute('href')).toBe('/staff/sales/leads');
    expect(screen.queryByText(/Không tìm thấy lượt giữ VIN còn hiệu lực khớp với liên kết/)).toBeNull();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^1\. Chọn khách hàng/ }).value).toBe('');
    expect(screen.getByRole('option', { name: /Khách thứ hai/ })).toBeTruthy();
    expect(createContract).not.toHaveBeenCalled();
  });

  it.each([
    'quotationId=quotation-1',
    'reservationId=reservation-1',
    'quotationId=quotation-1&reservationId=reservation-1',
  ])('tự chọn đúng hồ sơ từ liên kết %s', async (params) => {
    mockLinkedCandidates();
    renderForm(`/staff/sales/contracts/new?${params}`);

    await waitFor(() => {
      expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^1\. Chọn khách hàng/ }).value).toBe('customer-1');
      expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^2\. Báo giá/ }).value).toBe('quotation-1');
      expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^3\. Chọn xe/ }).value).toBe('reservation-1');
    });
    expect(fieldValue('Phụ kiện ghi trên hợp đồng')).toBe('Tổng phụ kiện theo báo giá: 5.000.000 VNĐ');
    expect(createContract).not.toHaveBeenCalled();
  });

  it('bỏ qua liên kết không khớp và giữ lựa chọn đã nhập tay khi URL thay đổi', async () => {
    mockLinkedCandidates();
    renderForm('/staff/sales/contracts/new?quotationId=quotation-1&reservationId=reservation-2');
    expect(await screen.findByText(/Không tìm thấy lượt giữ VIN còn hiệu lực khớp với liên kết/)).toBeDefined();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^1\. Chọn khách hàng/ }).value).toBe('');

    change(/^1\. Chọn khách hàng/, 'customer-2');
    change(/^2\. Báo giá/, 'quotation-2');
    change(/^3\. Chọn xe/, 'reservation-2');
    change('Phụ kiện ghi trên hợp đồng', 'Thảm đã nhập tay');
    fireEvent.click(screen.getByRole('button', { name: 'Mở liên kết khác' }));
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^1\. Chọn khách hàng/ }).value).toBe('customer-2');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^2\. Báo giá/ }).value).toBe('quotation-2');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^3\. Chọn xe/ }).value).toBe('reservation-2');
    expect(fieldValue('Phụ kiện ghi trên hợp đồng')).toBe('Thảm đã nhập tay');
  });

  it('điền lượt giữ chờ cọc còn hạn, cảnh báo nhưng cho tạo hợp đồng nháp', async () => {
    mockLinkedCandidates();
    vi.mocked(listContractCandidates).mockResolvedValue([
      { ...candidate, reservation: { ...candidate.reservation, status: 'PENDING_DEPOSIT' } },
    ]);
    vi.mocked(createContract).mockResolvedValue({ id: 'new-contract' } as Awaited<ReturnType<typeof createContract>>);
    renderForm('/staff/sales/contracts/new?quotationId=quotation-1&reservationId=reservation-1');

    expect(await screen.findByText('Giữ VIN chưa khóa cọc.')).toBeDefined();
    expect(screen.queryByRole('link', { name: '/staff/finance/sales' })).toBeNull();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^3\. Chọn xe/ }).value).toBe('reservation-1');
    const create = screen.getByRole<HTMLButtonElement>('button', { name: 'Tạo hợp đồng' });
    await waitFor(() => expect(create.disabled).toBe(false));
    fireEvent.click(create);
    expect(await screen.findByRole('heading', { name: 'Chi tiết hợp đồng đã tạo' })).toBeDefined();
    expect(createContract).toHaveBeenCalledWith(expect.objectContaining({ reservationId: 'reservation-1' }), 'sales-token');
  });

  it('bỏ qua liên kết lượt giữ chờ cọc đã hết hạn', async () => {
    mockLinkedCandidates();
    vi.mocked(listContractCandidates).mockResolvedValue([
      { ...candidate, reservation: { ...candidate.reservation, status: 'PENDING_DEPOSIT', expiresAt: '2000-01-01' } },
    ]);
    renderForm('/staff/sales/contracts/new?quotationId=quotation-1&reservationId=reservation-1');

    expect(await screen.findByText(/Không tìm thấy lượt giữ VIN còn hiệu lực khớp với liên kết/)).toBeDefined();
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /^1\. Chọn khách hàng/ }).value).toBe('');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Tạo hợp đồng' }).disabled).toBe(true);
    expect(createContract).not.toHaveBeenCalled();
  });

  it('thu gọn thông tin bản in, chỉ hiện trường doanh nghiệp khi chọn và không mở luồng in khi tạo', async () => {
    vi.mocked(listContractCandidates).mockResolvedValue([]);
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderForm();
    await screen.findByText('Chưa có VIN đủ điều kiện tạo hợp đồng');
    expect(screen.getByRole('heading', { name: '04 · Xe và phụ kiện' })).toBeDefined();
    expect(screen.getByRole('heading', { name: '05 · Giá bán & tổng giá trị hợp đồng' })).toBeDefined();

    change('Nguồn thông tin bên mua', 'MANUAL');
    change('Họ tên bên mua', 'Nguyễn Bình');
    const summary = screen.getByText('Thông tin bổ sung cho bản in (tùy chọn)');
    const details = summary.closest('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    expect(within(details).getByLabelText('Địa điểm ký kết')).toBeDefined();
    expect(within(details).getByLabelText('Tên pháp nhân bên bán')).toBeDefined();
    expect(within(details).getByText('Điều khoản theo mẫu')).toBeDefined();
    expect(screen.queryByLabelText('Tên doanh nghiệp')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Doanh nghiệp' }));
    expect(screen.getByLabelText('Tên doanh nghiệp')).toBeDefined();
    fireEvent.click(screen.getByRole('radio', { name: 'Cá nhân' }));
    expect(screen.queryByLabelText('Tên doanh nghiệp')).toBeNull();
    expect(screen.queryByRole('button', { name: /^In / })).toBeNull();
    expect((screen.getByRole('button', { name: 'Tạo hợp đồng' }) as HTMLButtonElement).disabled).toBe(true);
    expect(print).not.toHaveBeenCalled();
    expect(createContract).not.toHaveBeenCalled();
  });

  it('nạp khách, Lead, xe và báo giá, rồi lưu phần đã chỉnh theo mã hợp đồng mới', async () => {
    vi.mocked(listContractCandidates).mockResolvedValue([candidate]);
    vi.mocked(listAllLeads).mockResolvedValue({ items: [lead], meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 } });
    vi.mocked(getContractLead).mockResolvedValue(lead);
    vi.mocked(getCustomer).mockResolvedValue(customer);
    vi.mocked(getVehicleModels).mockResolvedValue([{ id: 1, modelCode: 'YC', modelName: 'Yaris Cross', segment: 'SUV', manufacturer: 'Toyota' }]);
    vi.mocked(getVehicleVariants).mockResolvedValue([{ id: 2, modelId: 1, name: 'HEV', price: 820000000 }]);
    vi.mocked(listVinInventory).mockResolvedValue([{
      vin, modelId: 1, modelName: 'Yaris Cross', variantId: 2, variantName: 'HEV', color: 'Trắng',
      status: 'AVAILABLE', pdiStatus: 'PASSED', location: 'Biên Hòa', hasActiveReservation: true,
      hasContract: false, canReserveStockHold: false, canReservePreOrder: false,
    }]);
    vi.mocked(createContract).mockResolvedValue({ id: 'new-contract' } as Awaited<ReturnType<typeof createContract>>);
    renderForm();
    await screen.findByRole('option', { name: /Khách trên CRM/ });
    change(/^1\. Chọn khách hàng/, customer.id);
    change(/^2\. Báo giá/, candidate.quotation.id);
    change(/^3\. Chọn xe/, candidate.reservation.id);

    await waitFor(() => expect(fieldValue('Số CMND/CCCD')).toBe(customer.identityNumber));
    await waitFor(() => expect(fieldValue('Màu sơn')).toBe('Trắng'));
    expect(fieldValue('Nhãn hiệu')).toBe('Toyota');
    expect(fieldValue('Phụ kiện ghi trên hợp đồng')).toBe('Tổng phụ kiện theo báo giá: 5.000.000 VNĐ');

    change('Nguồn thông tin bên mua', 'LEAD');
    expect(fieldValue('Họ tên bên mua')).toBe(lead.contactFullName);
    expect(fieldValue('Hộ khẩu thường trú')).toBe(lead.contactAddress);
    change('Họ tên bên mua', 'Tên ghi trên hợp đồng');
    change('Phụ kiện ghi trên hợp đồng', '01 camera hành trình');
    change('Biển số', '60A-123.45');
    fireEvent.click(screen.getByText('Thông tin bổ sung cho bản in (tùy chọn)'));
    change('Địa điểm ký kết', 'Chi nhánh Biên Hòa');
    change('Tên pháp nhân bên bán', 'Mekong Auto');
    change('Số bản hợp đồng', '3');
    change('Điều kiện bàn giao', 'Bàn giao kèm biên bản');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm đợt' }));
    change('Đợt 1 · Nội dung', 'Đặt cọc');
    change('Số tiền (đ)', '15000000');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm đợt' }));
    change('Đợt 2 · Nội dung', 'Thanh toán khi nhận xe');
    fireEvent.change(screen.getAllByLabelText('Số tiền (đ)')[1], { target: { value: '810000000' } });

    fireEvent.click(screen.getByRole('button', { name: 'Xem trước' }));
    const preview = within(screen.getByRole('dialog'));
    expect(preview.getByText('Tên ghi trên hợp đồng')).toBeDefined();
    expect(preview.getByText('01 camera hành trình')).toBeDefined();
    expect(createContract).not.toHaveBeenCalled();
    fireEvent.click(preview.getByRole('button', { name: 'Đóng xem trước' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo hợp đồng' }));

    expect(await screen.findByRole('heading', { name: 'Chi tiết hợp đồng đã tạo' })).toBeDefined();
    expect(createContract).toHaveBeenCalledWith({ reservationId: 'reservation-1', paymentMethodExpected: 'BANK_TRANSFER',
      printSupplement: expect.objectContaining({ signingLocation: 'Chi nhánh Biên Hòa', sellerName: 'Mekong Auto', numberOfCopies: '3',
        deliveryConditions: 'Bàn giao kèm biên bản', paymentSchedule: 'Đặt cọc · 15.000.000 VNĐ\nThanh toán khi nhận xe · 810.000.000 VNĐ' }),
    }, 'sales-token');
    const key = contractPrintDraftKey('staff-1', 'new-contract');
    expect(readContractPrintDraft(key)).toMatchObject({
      buyerName: 'Tên ghi trên hợp đồng', buyerPhone: '0912345678', make: 'Toyota', color: 'Trắng',
      plateNumber: '60A-123.45', accessoryDetails: '01 camera hành trình',
    });
    expect(localStorage.getItem(key)).toBeNull();
    expect(readContractPrintDraft(key)).not.toHaveProperty('sellerName');
  });
});
