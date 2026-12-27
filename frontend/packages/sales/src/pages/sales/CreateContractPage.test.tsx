/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/sales/contracts/new']}>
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
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe('Tạo hợp đồng và chuẩn bị bản in', () => {
  it('cho nhập tay và in bản nháp trực tiếp khi chưa chọn hồ sơ giao dịch', async () => {
    vi.mocked(listContractCandidates).mockResolvedValue([]);
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderForm();
    await screen.findByText('Chưa có VIN đủ điều kiện tạo hợp đồng');

    change('Nguồn thông tin bên mua', 'MANUAL');
    change('Họ tên bên mua', 'Nguyễn Bình');
    change('Nguồn thông tin xe', 'MANUAL');
    change('VIN để in bản nháp', vin);
    change('Nhãn hiệu', 'Toyota');
    change('Số máy', '2NR123456');
    change('Phụ kiện ghi trên hợp đồng', '02 thảm sàn');
    fireEvent.click(screen.getByRole('button', { name: 'In bản nháp (3 trang)' }));

    expect(print).toHaveBeenCalledOnce();
    const sheet = within(document.getElementById('contract-legal-print-sheet')!);
    expect(sheet.getByText(/BẢN NHÁP/)).toBeDefined();
    expect(sheet.getByText('Ông/bà: Nguyễn Bình')).toBeDefined();
    expect(sheet.getByText(`Số khung (VIN): ${vin}`)).toBeDefined();
    expect(sheet.getByText('Nhãn hiệu: Toyota')).toBeDefined();
    expect(sheet.getByText('Số máy: 2NR123456')).toBeDefined();
    expect(sheet.getByText('Phụ kiện: 02 thảm sàn')).toBeDefined();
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
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hợp đồng nháp' }));

    expect(await screen.findByRole('heading', { name: 'Chi tiết hợp đồng đã tạo' })).toBeDefined();
    expect(createContract).toHaveBeenCalledWith({ reservationId: 'reservation-1', paymentMethodExpected: 'BANK_TRANSFER' }, 'sales-token');
    expect(readContractPrintDraft(contractPrintDraftKey('staff-1', 'new-contract'))).toMatchObject({
      buyerName: 'Tên ghi trên hợp đồng', buyerPhone: '0912345678', make: 'Toyota', color: 'Trắng',
      plateNumber: '60A-123.45', accessoryDetails: '01 camera hành trình',
    });
  });
});
