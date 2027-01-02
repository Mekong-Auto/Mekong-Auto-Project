/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { demoLeads } from '@mekong/sales/features/data/demo-leads';
import type { SalesContract } from '@mekong/sales/features/services/contracts';
import {
  FinanceReportApiError,
  type SalesStaffRevenueReport,
} from '@mekong/sales/features/services/finance-reports';
import type { LeadListFilters } from '@mekong/sales/features/types';
import { SalesReportPage } from './SalesReportPage';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  listLeads: vi.fn(),
  listAllContracts: vi.fn(),
  getFinance: vi.fn(),
}));

vi.mock('@mekong/auth', () => ({ useAuth: mocks.useAuth }));
vi.mock('@mekong/sales/features/services/leads', () => ({ listLeads: mocks.listLeads }));
vi.mock('@mekong/sales/features/services/contracts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/sales/features/services/contracts')>()),
  listAllContracts: mocks.listAllContracts,
}));
vi.mock('@mekong/sales/features/services/finance-reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/sales/features/services/finance-reports')>()),
  getSalesStaffRevenueReport: mocks.getFinance,
}));

const finance: SalesStaffRevenueReport = {
  from: '2026-12-01',
  to: '2026-12-30',
  debtAsOf: '2026-12-29T18:00:00Z',
  currency: 'VND',
  dataStatus: 'COMPLETE',
  totalSignedContractCount: 2,
  totalSignedSalesAmount: 900_000,
  totalCollectedTransactionCount: 1,
  totalCollectedAmount: 700_000,
  totalPendingSyncTransactionCount: 0,
  totalPendingSyncAmount: 0,
  totalOutstandingDebtAmount: 200_000,
  unattributedTransactionCount: 0,
  unattributedCollectedAmount: 0,
  staff: [
    {
      salesStaffId: 'staff-1',
      signedContractCount: 2,
      signedSalesAmount: '900000',
      collectedTransactionCount: 1,
      collectedAmount: '700000',
      pendingSyncTransactionCount: 0,
      pendingSyncAmount: 0,
      contractTotalForDebt: '900000',
      paidForDebt: '700000',
      outstandingDebtAmount: '200000',
    },
  ],
};

const baseContract: SalesContract = {
  id: 'signed',
  contractNumber: 'HD-001',
  quotationId: null,
  reservationId: null,
  leadId: 'oldest',
  customerId: 'customer-1',
  customer: { id: 'customer-1', fullName: 'Khách đã ký', phone: '0901000001' },
  salesStaffId: 'staff-1',
  vin: 'VIN-1',
  totalPrice: '1000000',
  paidAmount: '250000',
  contractStatus: 'DEPOSITED',
  paymentMethodExpected: 'BANK_TRANSFER',
  signedAt: '2026-12-10T08:00:00Z',
  pdiPassedSnapshot: false,
  createdAt: '2026-12-10T08:00:00Z',
  updatedAt: '2026-12-10T08:00:00Z',
};

function renderReport(demoOnly = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SalesReportPage demoOnly={demoOnly} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.setSystemTime(new Date('2026-12-29T18:00:00Z'));
  mocks.useAuth.mockReturnValue({ session: { accessToken: 'token' }, user: { id: 'staff-1' } });
  mocks.listLeads.mockResolvedValue({
    items: [],
    meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 },
  });
  mocks.listAllContracts.mockResolvedValue([]);
  mocks.getFinance.mockResolvedValue(finance);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('SalesReportPage', () => {
  it('displays period KPIs, live totals and linked work lists', async () => {
    const baseLead = { ...demoLeads[0], customer: null, contactPhone: '0902111333' };
    const leads = [
      {
        ...baseLead,
        id: 'new',
        contactFullName: 'Khách mới',
        status: 'NEW',
        nextFollowUpDate: null,
      },
      {
        ...baseLead,
        id: 'newer',
        contactFullName: 'Khách mới khác',
        status: 'NEW',
        nextFollowUpDate: null,
      },
      {
        ...baseLead,
        id: 'oldest',
        contactFullName: 'Khách quá hạn lâu nhất',
        status: 'CONTACTED',
        aiScoringStatus: 'SCORED',
        nextFollowUpDate: '2026-12-19T18:00:00Z',
      },
      ...[20, 21, 22, 23].map((day) => ({
        ...baseLead,
        id: 'overdue-' + day,
        contactFullName: 'Khách quá hạn ngày ' + day,
        status: 'NEGOTIATING',
        nextFollowUpDate: '2026-12-' + day + 'T18:00:00Z',
      })),
      { ...baseLead, id: 'won', status: 'WON', nextFollowUpDate: null },
    ];
    mocks.listLeads.mockImplementation(async ({ overdue }: LeadListFilters) => ({
      items: overdue ? [] : leads,
      meta: { page: 1, pageSize: 100, total: overdue ? 5 : leads.length, totalPages: 1 },
    }));
    mocks.listAllContracts.mockResolvedValue([
      baseContract,
      {
        ...baseContract,
        id: 'unsigned',
        contractNumber: 'HD-002',
        totalPrice: '400000',
        paidAmount: '50000',
        signedAt: null,
      },
      {
        ...baseContract,
        id: 'paid',
        contractNumber: 'HD-003',
        totalPrice: '500000',
        paidAmount: '500000',
      },
      { ...baseContract, id: 'cancelled', contractNumber: 'HD-004', contractStatus: 'CANCELLED' },
      { ...baseContract, id: 'other-staff', contractNumber: 'HD-005', salesStaffId: 'other' },
    ]);

    renderReport();

    expect(await screen.findByText(/900\.000 ₫/)).toBeDefined();
    expect(screen.getByText('2 hợp đồng đã ký')).toBeDefined();
    expect(screen.getByText(/Còn nợ: 200\.000 ₫/)).toBeDefined();
    expect(screen.getByText(/Chốt lúc .*GMT\+7/)).toBeDefined();
    expect(await screen.findByText('1 / 8 Lead')).toBeDefined();
    expect(screen.getByText('2 Lead mới chưa xử lý')).toBeDefined();
    expect(screen.getByText('Tiềm năng cao · 1')).toBeDefined();
    expect(await screen.findByText('53%')).toBeDefined();
    expect(screen.getByText(/1\.100\.000 ₫/)).toBeDefined();

    const tasks = within(screen.getByRole('region', { name: 'Việc cần làm ngay' }));
    const [leadsList, contractsList] = tasks.getAllByRole('list');
    const urgentRows = within(leadsList).getAllByRole('listitem');
    expect(urgentRows).toHaveLength(6);
    expect(within(urgentRows[0]).getByText('Quá hạn 10 ngày')).toBeDefined();
    expect(within(urgentRows[0]).getByText(/0902111333 · Dòng xe #12/)).toBeDefined();
    expect(within(urgentRows[5]).getByText('Mới')).toBeDefined();
    expect(
      tasks.getByRole('link', { name: 'Mở Lead của Khách quá hạn lâu nhất' }).getAttribute('href'),
    ).toBe('/staff/sales/leads?leadId=oldest');
    expect(within(contractsList).getAllByRole('listitem')).toHaveLength(2);
    expect(within(contractsList).getByText('Chờ ký')).toBeDefined();
    expect(within(contractsList).getByText(/Còn nợ 750\.000 ₫/)).toBeDefined();
    expect(tasks.getByRole('link', { name: 'Mở hợp đồng HD-001' }).getAttribute('href')).toBe(
      '/staff/sales/contracts/signed',
    );
    expect(tasks.getByRole('link', { name: 'Xem tất cả Lead' }).getAttribute('href')).toBe(
      '/staff/sales/leads',
    );
    expect(tasks.getByRole('link', { name: 'Xem tất cả hợp đồng' }).getAttribute('href')).toBe(
      '/staff/sales/contracts',
    );
  });

  it('uses Vietnam dates for the presets and refreshes all three reports with one action', async () => {
    renderReport();

    await waitFor(() =>
      expect(mocks.getFinance).toHaveBeenLastCalledWith(
        '2026-11-30T17:00:00.000Z',
        '2026-12-30T17:00:00.000Z',
        'token',
      ),
    );
    expect(screen.queryByLabelText('Từ ngày')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Làm mới' })).toHaveLength(1);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Làm mới' }).hasAttribute('disabled')).toBe(false),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));
    await waitFor(() => {
      expect(mocks.getFinance).toHaveBeenCalledTimes(2);
      expect(mocks.listAllContracts).toHaveBeenCalledTimes(2);
      expect(mocks.listLeads).toHaveBeenCalledTimes(4);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Tuần này' }));
    await waitFor(() =>
      expect(mocks.getFinance).toHaveBeenLastCalledWith(
        '2026-12-27T17:00:00.000Z',
        '2026-12-30T17:00:00.000Z',
        'token',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Hôm nay' }));
    await waitFor(() =>
      expect(mocks.getFinance).toHaveBeenLastCalledWith(
        '2026-12-29T17:00:00.000Z',
        '2026-12-30T17:00:00.000Z',
        'token',
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn' }));
    fireEvent.change(screen.getByLabelText('Đến hết ngày'), { target: { value: '2026-12-06' } });
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-04' } });
    await waitFor(() =>
      expect(mocks.getFinance).toHaveBeenLastCalledWith(
        '2026-12-03T17:00:00.000Z',
        '2026-12-06T17:00:00.000Z',
        'token',
      ),
    );
    const financeCalls = mocks.getFinance.mock.calls.length;
    fireEvent.change(screen.getByLabelText('Từ ngày'), { target: { value: '2026-12-07' } });
    expect(screen.getByRole('alert').textContent).toMatch(/khoảng ngày báo cáo hợp lệ/);
    expect(mocks.getFinance).toHaveBeenCalledTimes(financeCalls);
    fireEvent.click(screen.getByRole('button', { name: 'Tháng này' }));
    expect(screen.queryByLabelText('Đến hết ngày')).toBeNull();
  });

  it('shows zero signed sales when the report has no staff row for the period', async () => {
    mocks.getFinance.mockResolvedValue({ ...finance, staff: [] });
    renderReport();

    expect(await screen.findByText('0 hợp đồng đã ký')).toBeDefined();
    expect(screen.getByText(/Còn nợ: 0 ₫/)).toBeDefined();
  });

  it.each([403, 503])('shows an explicit error for Finance status %s', async (status) => {
    mocks.getFinance.mockRejectedValue(new FinanceReportApiError('API error', status));
    renderReport();

    expect((await screen.findByRole('alert')).textContent).toContain('(' + status + ')');
    expect(screen.getByText('Còn nợ: —')).toBeDefined();
  });

  it('flags incomplete Finance data and keeps available amounts visible', async () => {
    mocks.getFinance.mockResolvedValue({ ...finance, dataStatus: 'PARTIAL_MISSING_SOURCE' });
    renderReport();

    expect((await screen.findByRole('alert')).textContent).toContain('PARTIAL_MISSING_SOURCE');
    expect(screen.getByText(/Còn nợ: 200\.000 ₫/)).toBeDefined();
  });

  it('renders the demo without a session or remote calls', () => {
    mocks.useAuth.mockReturnValue({ session: null, user: null });
    renderReport(true);

    expect(screen.getByRole('heading', { name: 'Báo cáo của tôi' })).toBeDefined();
    expect(screen.getByText('Đang xem dữ liệu minh họa.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Làm mới' }).hasAttribute('disabled')).toBe(true);
    expect(mocks.listLeads).not.toHaveBeenCalled();
    expect(mocks.listAllContracts).not.toHaveBeenCalled();
    expect(mocks.getFinance).not.toHaveBeenCalled();
  });
});
