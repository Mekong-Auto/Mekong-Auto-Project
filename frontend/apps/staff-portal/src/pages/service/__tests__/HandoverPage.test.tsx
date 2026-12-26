/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { StaffInvoice, StaffJobCard, StaffJobTask, StaffQuotation } from '@mekong/api-client';
import { HandoverPage, isPolicyOnlyJob } from '../HandoverPage';

const api = vi.hoisted(() => ({
  checkoutStaffJobCard: vi.fn(),
  getStaffJobCard: vi.fn(),
  getStaffJobCardInvoice: vi.fn(),
  getStaffVehicle: vi.fn(),
  handoverStaffJobCard: vi.fn(),
  listStaffJobCards: vi.fn(),
  listStaffJobCardsPage: vi.fn(),
  listStaffJobTasks: vi.fn(),
  listStaffQuotations: vi.fn(),
  updateStaffJobCardStatus: vi.fn(),
  describeWorkshopError: vi.fn((error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
  ),
}));

vi.mock('@mekong/api-client', () => api);

const CHECKLIST = [
  'Đã thu đủ tiền theo hóa đơn quyết toán',
  'Bàn giao chìa khóa, giấy tờ và phụ tùng cũ (nếu có)',
  'Hướng dẫn mốc bảo dưỡng kế tiếp',
  'Xác nhận tình trạng xe và ảnh bàn giao',
  'Khách ký biên bản giao xe',
];

function checklistMatcher(text: string) {
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
}

function job(overrides: Partial<StaffJobCard> = {}): StaffJobCard {
  return {
    id: 'job-1',
    jobCardNumber: 'JC-HO-01',
    vin: 'VIN12345678901234',
    customerId: 'cust-1',
    serviceType: 'PERIODIC_MAINTENANCE',
    status: 'QC_PASSED',
    createdAt: '2026-12-15T08:00:00+07:00',
    billingMode: 'CUSTOMER_PAY',
    initialSymptoms: 'Thay dầu định kỳ',
    ...overrides,
  };
}

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Thay dầu',
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'FINISHED',
    taskType: 'MAINTENANCE',
    approvalStatus: 'APPROVED',
    billingParty: 'CUSTOMER',
    ...overrides,
  };
}

function quotation(): StaffQuotation {
  return {
    id: 'q-1',
    jobCardId: 'job-1',
    totalLaborCost: 1_000_000,
    totalPartsCost: 0,
    taxAmount: 80_000,
    grandTotal: 1_080_000,
    current: true,
    partsItems: '[]',
    quotationVersion: 1,
    status: 'APPROVED',
  };
}

function invoice(overrides: Partial<StaffInvoice> = {}): StaffInvoice {
  return {
    invoiceNumber: 'INV-001',
    jobCardId: 'job-1',
    quotationId: 'q-1',
    customerId: 'cust-1',
    subtotal: 1_000_000,
    taxAmount: 80_000,
    totalAmount: 1_080_000,
    ...overrides,
  };
}

let jobs: StaffJobCard[];

function renderPage(entry = '/staff/service/handover') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={client}>
        <HandoverPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  jobs = [job()];
  api.checkoutStaffJobCard.mockReset().mockImplementation(async (id: string) => {
    jobs = jobs.map((item) => (item.id === id ? { ...item, status: 'PAYMENT_PENDING' } : item));
    return invoice();
  });
  api.getStaffJobCard.mockReset().mockImplementation(async (id: string) => jobs.find((item) => item.id === id));
  api.getStaffJobCardInvoice.mockReset().mockImplementation(async (id: string) => invoice({ jobCardId: id }));
  api.getStaffVehicle.mockReset().mockResolvedValue({ model: 'CX-5' });
  api.handoverStaffJobCard.mockReset().mockImplementation(async (id: string) => {
    jobs = jobs.map((item) => (item.id === id ? { ...item, status: 'COMPLETED' } : item));
    return jobs.find((item) => item.id === id);
  });
  api.listStaffJobCards.mockReset().mockImplementation(async () => jobs);
  api.listStaffJobCardsPage.mockReset().mockImplementation(async (params: { page?: number; size?: number }) => ({
    data: jobs,
    meta: { total: jobs.length, page: params.page ?? 0, pageSize: params.size ?? 20, totalPages: 1 },
  }));
  api.listStaffJobTasks.mockReset().mockResolvedValue([task()]);
  api.listStaffQuotations.mockReset().mockResolvedValue([quotation()]);
  api.updateStaffJobCardStatus.mockReset().mockResolvedValue({ ...job(), status: 'CLOSED' });
});

afterEach(cleanup);

describe('Quyết toán & giao xe — FE-WS-06', () => {
  it('mở bằng deep-link ?jobCardId, checkout hiển thị hóa đơn thật từ response và cập nhật PAYMENT_PENDING', async () => {
    renderPage('/staff/service/handover?jobCardId=job-1');

    expect(await screen.findByText(/JC-HO-01 · VIN12345678901234/)).toBeTruthy();
    await waitFor(() => expect(api.getStaffJobCard).toHaveBeenCalledWith('job-1'));

    fireEvent.click(screen.getByRole('button', { name: /Lập hóa đơn quyết toán/i }));
    await waitFor(() => expect(api.checkoutStaffJobCard).toHaveBeenCalledWith('job-1'));

    expect(await screen.findByText('Hóa đơn INV-001 (BE trả về)')).toBeTruthy();
    expect(screen.getAllByText(/1\.080\.000/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Finance xác minh khi bàn giao/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Ghi nhận đã thu tiền/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Lập hóa đơn quyết toán/i })).toBeNull();
    expect(screen.getByText(/Đã lập hóa đơn INV-001/)).toBeTruthy();
  });

  it('checkout lỗi 409/4xx báo lỗi nghiệp vụ, không hiện hóa đơn hay thành công', async () => {
    api.checkoutStaffJobCard.mockRejectedValue(new Error('Báo giá chưa được khách duyệt'));
    renderPage('/staff/service/handover?jobCardId=job-1');

    await screen.findByText(/JC-HO-01 · VIN12345678901234/);
    fireEvent.click(screen.getByRole('button', { name: /Lập hóa đơn quyết toán/i }));

    expect(await screen.findByText('Báo giá chưa được khách duyệt')).toBeTruthy();
    expect(screen.queryByText(/Hóa đơn INV/)).toBeNull();
    expect(screen.getByRole('button', { name: /Lập hóa đơn quyết toán/i })).toBeTruthy();
  });

  it('chỉ cho bàn giao khi PAYMENT_PENDING và đủ checklist; thành công cập nhật COMPLETED và khóa thao tác', async () => {
    jobs = [job({ status: 'PAYMENT_PENDING' })];
    renderPage('/staff/service/handover?jobCardId=job-1');

    await screen.findByText(/JC-HO-01 · VIN12345678901234/);
    const handoverButton = screen.getByRole('button', { name: /Xác nhận bàn giao/i });
    expect(handoverButton).toHaveProperty('disabled', true);
    expect(screen.getByText(/FE không tự ghi nhận thanh toán/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ghi nhận đã thu tiền/i })).toBeNull();

    for (const item of CHECKLIST) fireEvent.click(screen.getByRole('button', { name: checklistMatcher(item) }));
    // Đủ checklist → gọi BE bàn giao; hóa đơn > 0đ do workshop-service xác minh với Finance.
    expect(handoverButton).toHaveProperty('disabled', false);

    fireEvent.click(handoverButton);
    await waitFor(() => expect(api.handoverStaffJobCard).toHaveBeenCalledWith('job-1'));
    expect(await screen.findByRole('button', { name: /Đóng Job Card/i })).toBeTruthy();
    expect(screen.getByText(/đã bàn giao — trạng thái COMPLETED/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Xác nhận bàn giao/i })).toHaveProperty('disabled', true);
    for (const item of CHECKLIST) {
      expect(screen.getByRole('button', { name: checklistMatcher(item) })).toHaveProperty('disabled', true);
    }
  });

  it('bàn giao thất bại khi Finance chưa xác nhận hoặc không kết nối được thì giữ PAYMENT_PENDING và hiện lỗi', async () => {
    jobs = [job({ status: 'PAYMENT_PENDING' })];
    api.handoverStaffJobCard.mockRejectedValue(new Error('Hóa đơn dịch vụ chưa được xác nhận thanh toán đủ bên Finance.'));
    renderPage('/staff/service/handover?jobCardId=job-1');

    await screen.findByText(/JC-HO-01 · VIN12345678901234/);
    for (const item of CHECKLIST) fireEvent.click(screen.getByRole('button', { name: checklistMatcher(item) }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận bàn giao/i }));

    expect(await screen.findByText('Hóa đơn dịch vụ chưa được xác nhận thanh toán đủ bên Finance.')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Xác nhận bàn giao/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Đóng Job Card/i })).toBeNull();
    expect(screen.getAllByText(/Finance xác minh khi bàn giao/).length).toBeGreaterThan(0);
  });

  it('Job Card chính sách bảo hành: checkout 0đ, không thu khách, không cần xác nhận thanh toán', async () => {
    jobs = [job({ status: 'QC_PASSED', billingMode: 'WARRANTY_ONLY' })];
    api.listStaffJobTasks.mockResolvedValue([
      task({ taskType: 'REPAIR', billingParty: 'WARRANTY', approvalStatus: 'NOT_REQUIRED', taskName: 'Bảo hành: Kêu gầm' }),
    ]);
    api.checkoutStaffJobCard.mockImplementation(async (id: string) => {
      jobs = jobs.map((item) => (item.id === id ? { ...item, status: 'PAYMENT_PENDING' } : item));
      return invoice({ invoiceNumber: 'INV-000', subtotal: 0, taxAmount: 0, totalAmount: 0 });
    });
    api.getStaffJobCardInvoice.mockResolvedValue(
      invoice({ invoiceNumber: 'INV-000', subtotal: 0, taxAmount: 0, totalAmount: 0 }),
    );
    renderPage('/staff/service/handover?jobCardId=job-1');

    await screen.findByText(/JC-HO-01 · VIN12345678901234/);
    fireEvent.click(
      await screen.findByRole('button', { name: /Lập hóa đơn 0đ & chuyển PAYMENT_PENDING/i }),
    );
    await waitFor(() => expect(api.checkoutStaffJobCard).toHaveBeenCalledWith('job-1'));

    expect(await screen.findByText('Hóa đơn INV-000 (BE trả về)')).toBeTruthy();
    expect(screen.getAllByText('Không thu khách').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Ghi nhận đã thu tiền/i })).toBeNull();

    const handoverButton = screen.getByRole('button', { name: /Xác nhận bàn giao/i });
    expect(handoverButton).toHaveProperty('disabled', true);
    for (const item of CHECKLIST) fireEvent.click(screen.getByRole('button', { name: checklistMatcher(item) }));
    expect(handoverButton).toHaveProperty('disabled', false);
  });

  it('sau reload/deep-link ở PAYMENT_PENDING đọc lại hóa đơn từ BE và không tự ghi nhận thanh toán trên FE', async () => {
    jobs = [job({ status: 'PAYMENT_PENDING' })];
    renderPage('/staff/service/handover?jobCardId=job-1');

    await screen.findByText(/JC-HO-01 · VIN12345678901234/);
    expect(await screen.findByText('Hóa đơn INV-001 (BE trả về)')).toBeTruthy();
    expect(api.getStaffJobCardInvoice).toHaveBeenCalledWith('job-1');
    expect(screen.getByText(/FE không tự ghi nhận thanh toán/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ghi nhận đã thu tiền/i })).toBeNull();
  });

  it('isPolicyOnlyJob chỉ coi là chính sách chi trả khi có hạng mục policy và không còn hạng mục khách trả hợp lệ', () => {
    expect(isPolicyOnlyJob(job({ billingMode: 'WARRANTY_ONLY' }), [])).toBe(true);
    expect(
      isPolicyOnlyJob(job({ billingMode: 'MIXED' }), [
        task({ billingParty: 'WARRANTY', approvalStatus: 'NOT_REQUIRED' }),
        task({ id: 't2', billingParty: 'CUSTOMER', approvalStatus: 'APPROVED' }),
      ]),
    ).toBe(false);
    expect(
      isPolicyOnlyJob(job({ billingMode: 'MIXED' }), [
        task({ billingParty: 'RECALL', approvalStatus: 'NOT_REQUIRED' }),
        task({ id: 't2', billingParty: 'CUSTOMER', approvalStatus: 'REJECTED' }),
      ]),
    ).toBe(true);
    expect(
      isPolicyOnlyJob(job({ billingMode: 'MIXED' }), [
        task({ billingParty: 'RECALL', approvalStatus: 'NOT_REQUIRED' }),
        task({ id: 't2', billingParty: 'CUSTOMER', approvalStatus: 'APPROVED', status: 'CANCELLED' }),
      ]),
    ).toBe(true);
    expect(
      isPolicyOnlyJob(
        job({
          billingMode: null,
          initialSymptoms: '[WORKSHOP-FLOW]\nverifyBranch=WARRANTY\ncustomerPayExtras=false\n[/WORKSHOP-FLOW]\nKêu gầm',
        }),
        [],
      ),
    ).toBe(true);
  });

  it('HIGH-3: Job Card CLOSED không gọi GET /invoice và hiển thị trạng thái đã đóng rõ ràng', async () => {
    jobs = [job({ status: 'CLOSED' })];
    api.listStaffQuotations.mockResolvedValue([]);
    renderPage('/staff/service/handover?jobCardId=job-1');

    await screen.findByText(/JC-HO-01 · VIN12345678901234/);
    expect(await screen.findByText(/Hồ sơ đã quyết toán và đóng \(CLOSED\)/i)).toBeTruthy();
    expect(api.getStaffJobCardInvoice).not.toHaveBeenCalled();
  });
});
