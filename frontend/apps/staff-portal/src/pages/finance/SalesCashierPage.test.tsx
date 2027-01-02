/**
 * @vitest-environment jsdom
 */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { SalesCashierPage } from './SalesCashierPage';

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    user: { id: 'cashier-1', roles: ['FINANCE_CASHIER'] },
    session: { accessToken: 'cashier-token' },
  }),
}));
vi.mock('@mekong/api-client', () => ({ apiEndpoints: {
  auth: 'http://gateway.test', finance: 'http://gateway.test', sales: 'http://gateway.test',
} }));
vi.mock('@mekong/sales/features/services/contracts', () => ({
  contractBalance: (row: { totalPrice: string | number; paidAmount: string | number }) =>
    Math.max(0, Number(row.totalPrice) - Number(row.paidAmount)),
  listAllContracts: async () => [
    {
      id: 'contract-1',
      contractNumber: 'HD-01',
      vin: 'MHFAABAA6R0606252',
      reservationId: 'reservation-1',
      customer: { fullName: 'Nguyễn Văn An', phone: '0901 234 567' },
      contractStatus: 'DEPOSITED',
      totalPrice: '600000',
      paidAmount: '100000',
    },
    {
      id: 'contract-820',
      contractNumber: 'HD-820',
      vin: 'RL4BY9F38T0001001',
      reservationId: 'reservation-820',
      customer: { fullName: 'Trần Bảo Châu', phone: '0912 345 678' },
      contractStatus: 'DEPOSITED',
      totalPrice: '820000000',
      paidAmount: '50000000',
    },
  ],
  listAllVinReservations: async () => [
    {
      id: 'reservation-1',
      vin: 'MHFAABAA6R0606252',
      depositId: null,
      cashierContext: { customerName: 'Nguyễn Văn An', customerPhone: '0901 234 567', quotationCode: 'BG-01', leadCode: 'LEAD-01' },
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    },
  ],
  getContract: async (id: string) => id === 'contract-820' ? {
    contractNumber: 'HD-820',
    printSupplement: { paymentSchedule: [
      'Đợt 1 · 14/1/2027 · 100.000.000 VNĐ',
      'Đợt 2 · 200.000.000 VNĐ',
      'Lịch đợt cuối sẽ thống nhất sau',
    ].join('\n') },
  } : { contractNumber: 'HD-01', customer: { fullName: 'Nguyễn Văn An' } },
  getVinReservation: async () => ({ cashierContext: { customerName: 'Nguyễn Văn An' } }),
}));

function stubFetchWithHistory(fetchMock: typeof fetch, history: (params: URLSearchParams) => Response = () => (
  Response.json({ items: [], page: 1, pageSize: 20, hasNext: false })
)) {
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/v1/finance/sales/receipts') return Promise.resolve(history(url.searchParams));
    return fetchMock(input, init);
  });
}

function openCashier(query = '', overview = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{ pathname: '/staff/finance/sales', search: query, state: overview ? { cashierOverview: true } : undefined }]}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([
  ['deposit', 'Thu cọc giữ VIN'],
  ['payment', 'Thu tiền hợp đồng'],
  ['registration-collect', 'Thu hộ đăng ký'],
  ['registration-spent', 'Chi thực tế đăng ký'],
])('opens the %s sidebar section with its own heading and no duplicate navigation', (kind, heading) => {
  stubFetchWithHistory(vi.fn(async () => Response.json({ data: [] })));
  openCashier(`?kind=${kind}`);
  expect(screen.getByRole('heading', { name: heading })).toBeTruthy();
  expect(screen.queryByRole('group', { name: 'Chuyển mục thu ngân' })).toBeNull();
});

it('tìm hồ sơ theo tên không dấu hoặc số điện thoại và hiển thị hạn giữ, Lead, báo giá', async () => {
  stubFetchWithHistory(vi.fn());
  openCashier();
  expect(screen.getByRole('heading', { name: 'Thu tiền bán xe' })).toBeTruthy();
  fireEvent.click(within(screen.getByRole('group', { name: 'Chuyển mục thu ngân' }))
    .getByRole('button', { name: 'Thu tiền hợp đồng' }));
  const contractOption = /HD-01 · Nguyễn Văn An · 0901 234 567 · MHFAABAA6R0606252/;
  expect(await screen.findByRole('option', { name: contractOption })).toBeTruthy();
  const contractSearch = screen.getByLabelText(/Tìm theo mã hợp đồng/);
  fireEvent.change(contractSearch, { target: { value: 'Nguyen Van An' } });
  expect(screen.queryByRole('option', { name: /HD-820/ })).toBeNull();
  fireEvent.change(contractSearch, { target: { value: '0912345678' } });
  expect(screen.getByRole('option', { name: /HD-820/ })).toBeTruthy();
  expect(screen.queryByRole('option', { name: contractOption })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Thu cọc giữ VIN' }));
  await screen.findByRole('option', { name: /MHFAABAA6R0606252 · Nguyễn Văn An · 0901 234 567/ });
  const holdSearch = screen.getByLabelText('Tìm theo VIN, tên khách hoặc SĐT');
  fireEvent.change(holdSearch, { target: { value: '0912345678' } });
  expect(screen.getByText('Không tìm thấy hồ sơ phù hợp.')).toBeTruthy();
  fireEvent.change(holdSearch, { target: { value: '0901234567' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thu cọc' }));
  expect(screen.getByText('Lượt giữ VIN đang chọn')).toBeTruthy();
  expect(screen.getByText(/Hạn giữ .*giờ Việt Nam/)).toBeTruthy();
  expect(screen.getByText('Lead LEAD-01 · Báo giá BG-01')).toBeTruthy();
});

it('lọc lịch sử theo hồ sơ đang chọn kết hợp trạng thái và trở về trang đầu khi đổi hồ sơ', async () => {
  const history = vi.fn((params: URLSearchParams) => {
    const id = params.get('sourceId') ?? 'all';
    const page = Number(params.get('page'));
    return Response.json({ items: [{ transactionId: `${id}-page-${page}`, amount: 250_000, syncStatus: 'PENDING' }], page, pageSize: 20, hasNext: page === 1 });
  });
  stubFetchWithHistory(vi.fn(), history);
  openCashier('?kind=payment&source=contract-1', true);

  expect(await screen.findByText('all-page-1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  expect(await screen.findByText('all-page-2')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Chỉ xem phiếu của hồ sơ đang chọn' }));
  expect(await screen.findByText('contract-1-page-1')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Trạng thái đồng bộ'), { target: { value: 'PENDING' } });
  await vi.waitFor(() => expect(history.mock.lastCall?.[0].get('syncStatus')).toBe('PENDING'));
  expect(history.mock.lastCall?.[0].get('sourceId')).toBe('contract-1');
  await screen.findByText('contract-1-page-1');
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  expect(await screen.findByText('contract-1-page-2')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Hợp đồng còn phải thu'), { target: { value: 'contract-820' } });
  expect(await screen.findByText('contract-820-page-1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Thu cọc giữ VIN' }));
  const scoped = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Chỉ xem phiếu của hồ sơ đang chọn' });
  expect(scoped.disabled).toBe(true);
  fireEvent.click(await screen.findByRole('button', { name: 'Thu cọc' }));
  expect(await screen.findByText('reservation-1-page-1')).toBeTruthy();
  fireEvent.click(scoped);
  expect(await screen.findByText('all-page-1')).toBeTruthy();
});

it('hiển thị lịch thanh toán từ chi tiết hợp đồng và giữ nguyên dòng ghi chú nhập tay', async () => {
  const writes = vi.fn<typeof fetch>();
  stubFetchWithHistory(writes);
  openCashier('?kind=payment&source=contract-820');
  const schedule = within(await screen.findByRole('region', { name: 'Lịch thanh toán dự kiến' }));
  expect(schedule.getByRole('columnheader', { name: 'Ngày hẹn' })).toBeTruthy();
  const first = within(schedule.getByRole('row', { name: /Đợt 1/ }));
  expect(first.getByRole('cell', { name: '14/1/2027' })).toBeTruthy();
  expect(first.getByRole('cell', { name: '100.000.000 VNĐ' })).toBeTruthy();
  const second = within(schedule.getByRole('row', { name: /Đợt 2/ }));
  expect(second.getByRole('cell', { name: '—' })).toBeTruthy();
  expect(second.getByRole('cell', { name: '200.000.000 VNĐ' })).toBeTruthy();
  expect(schedule.getByRole('cell', { name: 'Lịch đợt cuối sẽ thống nhất sau' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Hợp đồng còn phải thu'), { target: { value: 'contract-1' } });
  expect(screen.queryByRole('region', { name: 'Lịch thanh toán dự kiến' })).toBeNull();
  expect(writes).not.toHaveBeenCalled();
});

it('hiển thị khách hàng, SĐT, VIN và tìm theo tên, SĐT hoặc VIN trên cả hai bảng đăng ký', async () => {
  stubFetchWithHistory(vi.fn(async () => Response.json({ data: [
    { id: 'reg-1', contractId: 'contract-1', caseCode: 'REG-01', status: 'PREPARING' },
    { id: 'reg-2', contractId: 'contract-820', caseCode: 'REG-02', status: 'PREPARING' },
  ] })));
  openCashier('?kind=registration-collect', true);

  const row = within(await screen.findByRole('row', { name: /REG-01/ }));
  expect(await row.findByText('Nguyễn Văn An')).toBeTruthy();
  expect(row.getByText('0901 234 567')).toBeTruthy();
  expect(row.getByText('MHFAABAA6R0606252')).toBeTruthy();
  const search = screen.getByLabelText('Tìm theo mã hồ sơ, hợp đồng, tên khách, SĐT hoặc VIN');
  fireEvent.change(search, { target: { value: 'nguyen van an' } });
  expect(screen.queryByRole('row', { name: /REG-02/ })).toBeNull();
  fireEvent.change(search, { target: { value: '0901234567' } });
  expect(screen.getByRole('row', { name: /REG-01/ })).toBeTruthy();
  expect(screen.queryByRole('row', { name: /REG-02/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Chi thực tế đăng ký' }));
  fireEvent.change(search, { target: { value: 'rl4by9f38t0001001' } });
  expect(screen.getByRole('row', { name: /REG-02/ })).toBeTruthy();
  expect(screen.queryByRole('row', { name: /REG-01/ })).toBeNull();
});

it('lọc, in và đồng bộ từ lịch sử mà không ghi đè giao dịch đang chờ kết quả', async () => {
  const existingAttempt = { attempt: { kind: 'deposit', sourceId: 'reservation-1', key: 'keep-me', amount: '100000', paymentMethod: 'CASH' } };
  sessionStorage.setItem('sales-cashier:pending:cashier-1', JSON.stringify(existingAttempt));
  const receipt = {
    transactionId: 'history-1', kind: 'CONTRACT_PAYMENT', contractId: 'contract-1', reservationId: 'reservation-1',
    vin: 'MHFAABAA6R0606252', createdAt: '2026-12-28T09:00:00Z', paymentMethod: 'BANK_TRANSFER',
    amount: 820_000_000, syncStatus: 'PENDING', lastErrorCode: 'SALES_UNAVAILABLE',
  };
  let current = receipt;
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => {
    current = { ...receipt, syncStatus: 'APPLIED' };
    return Response.json(current);
  });
  const history = vi.fn((params: URLSearchParams) => Response.json({
    items: !params.get('syncStatus') || params.get('syncStatus') === current.syncStatus ? [current] : [],
    page: Number(params.get('page')), pageSize: 20, hasNext: false,
  }));
  stubFetchWithHistory(fetchMock, history);
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  openCashier();

  await screen.findByRole('button', { name: 'In lại phiếu thu' });
  fireEvent.change(screen.getByLabelText('Trạng thái đồng bộ'), { target: { value: 'PENDING' } });
  fireEvent.click(await screen.findByRole('button', { name: 'In lại phiếu thu' }));
  const preview = within(screen.getByRole('dialog'));
  expect(await preview.findByText('Nguyễn Văn An')).toBeTruthy();
  expect(preview.getByText('HD-01')).toBeTruthy();
  expect(preview.getByText('Tám trăm hai mươi triệu đồng')).toBeTruthy();
  expect(preview.getByText(/Sales đang chờ đồng bộ \(PENDING\)/)).toBeTruthy();
  fireEvent.click(preview.getByRole('button', { name: 'In biên lai' }));
  expect(print).toHaveBeenCalledOnce();
  fireEvent.click(preview.getAllByRole('button', { name: 'Đóng' })[0]);

  fireEvent.click(screen.getByRole('button', { name: 'Đồng bộ lại' }));
  expect(await screen.findByText('Không có phiếu thu phù hợp.')).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe('http://gateway.test/api/v1/finance/sales/receipts/history-1/sync');
  expect(JSON.parse(sessionStorage.getItem('sales-cashier:pending:cashier-1')!)).toEqual(existingAttempt);
  fireEvent.change(screen.getByLabelText('Trạng thái đồng bộ'), { target: { value: 'APPLIED' } });
  expect(await screen.findByText('Sales đã cập nhật (APPLIED)')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Đồng bộ lại' })).toBeNull();
});

it('in cọc giữ VIN từ trang sau của lịch sử với thông tin khách và số tiền lẻ', async () => {
  const receipt = {
    transactionId: 'deposit-2', kind: 'DEPOSIT', reservationId: 'reservation-1', vin: 'MHFAABAA6R0606252',
    createdAt: '2026-12-28T09:00:00Z', paymentMethod: 'CASH', amount: '1200000.25', syncStatus: 'APPLIED',
  };
  stubFetchWithHistory(vi.fn(), (params) => {
    const page = Number(params.get('page'));
    return Response.json({ items: page === 2 ? [receipt] : [], page, pageSize: 20, hasNext: page === 1 });
  });
  openCashier();

  fireEvent.click(await screen.findByRole('button', { name: 'Trang sau' }));
  fireEvent.click(await screen.findByRole('button', { name: 'In lại phiếu thu' }));
  const preview = within(screen.getByRole('dialog'));
  expect(await preview.findByText('Nguyễn Văn An')).toBeTruthy();
  expect(preview.getByText('Cọc giữ VIN')).toBeTruthy();
  expect(preview.getByText('1.200.000,25 VNĐ')).toBeTruthy();
  expect(preview.getByText('Một triệu hai trăm nghìn phẩy hai năm đồng')).toBeTruthy();
  expect(preview.getByText('Tiền mặt')).toBeTruthy();
});

it('reuses the receipt key after a lost response and syncs the saved receipt without collecting again', async () => {
  const fetchMock = vi.fn<typeof fetch>();
  const receipt = {
    transactionId: 'receipt-1',
    amount: 500_000,
    syncStatus: 'PENDING',
    lastErrorCode: 'SALES_UNAVAILABLE',
  };
  fetchMock
    .mockRejectedValueOnce(new TypeError('Mất kết nối'))
    .mockResolvedValueOnce(Response.json(receipt, { status: 202 }))
    .mockResolvedValueOnce(
      Response.json({ ...receipt, syncStatus: 'APPLIED', lastErrorCode: null }),
    );
  stubFetchWithHistory(fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const renderPage = () =>
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/staff/finance/sales?kind=deposit&source=reservation-1']}>
          <SalesCashierPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  const firstPage = renderPage();
  await screen.findByRole('option', { name: /MHFAABAA6R0606252/ });
  fireEvent.change(screen.getByLabelText('Số tiền thực nhận (VND)'), {
    target: { value: '500000' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận khoản thu' }));
  await screen.findByRole('alert');

  firstPage.unmount();
  renderPage();
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại giao dịch' }));
  const sync = await screen.findByRole('button', { name: 'Đồng bộ lại phiếu thu' });
  expect(screen.getByText('Finance đã ghi nhận. Sales đang chờ đồng bộ.')).toBeDefined();
  expect(screen.getByRole('button', { name: 'In phiếu thu' })).toBeTruthy();
  fireEvent.click(sync);
  expect(await screen.findByText('Finance đã ghi nhận và Sales đã cập nhật.')).toBeDefined();

  const [[firstUrl, first], [retryUrl, retry], [syncUrl, syncRequest]] = fetchMock.mock.calls;
  expect(firstUrl).toBe(
    'http://gateway.test/api/v1/finance/sales/vin-reservations/reservation-1/deposits',
  );
  expect(retryUrl).toBe(firstUrl);
  expect(new Headers(first?.headers).get('Idempotency-Key')).toBeTruthy();
  expect(new Headers(retry?.headers).get('Idempotency-Key')).toBe(
    new Headers(first?.headers).get('Idempotency-Key'),
  );
  expect(JSON.parse(String(retry?.body))).toEqual({
    amount: '500000',
    currency: 'VND',
    paymentMethod: 'BANK_TRANSFER',
  });
  expect(syncUrl).toBe('http://gateway.test/api/v1/finance/sales/receipts/receipt-1/sync');
  expect(syncRequest?.body).toBeUndefined();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

it('validates the outstanding balance and posts only the incremental contract payment', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 100_000,
        salesConfirmedPaidAmount: 100_000,
        syncStatus: 'APPLIED',
      }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { transactionId: 'payment-1', amount: 300_000, syncStatus: 'APPLIED', lastErrorCode: null },
        { status: 201 },
      ),
    );
  stubFetchWithHistory(fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-1']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('option', { name: /HD-01/ });
  expect(screen.getByText(/Chưa có số dư Finance đã đối soát/)).toBeDefined();
  const submit = screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);

  const contractRow = screen.getByRole('row', { name: /HD-01/ });
  fireEvent.click(within(contractRow).getByRole('button', { name: 'Đối soát & Thu tiền' }));
  expect(await screen.findByText(/Số dư đã đối soát/)).toBeDefined();
  expect(submit.disabled).toBe(false);

  const amount = screen.getByLabelText('Số tiền thực nhận (VND)');
  fireEvent.change(amount, { target: { value: '500001' } });
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toBeDefined();
  expect(fetchMock).toHaveBeenCalledTimes(1);

  fireEvent.change(amount, { target: { value: '300000' } });
  fireEvent.click(submit);
  expect(await screen.findByText('Finance đã ghi nhận và Sales đã cập nhật.')).toBeDefined();
  const [, [url, request]] = fetchMock.mock.calls;
  expect(url).toBe('http://gateway.test/api/v1/finance/sales/contracts/contract-1/payments');
  expect(JSON.parse(String(request?.body))).toEqual({
    amount: '300000', currency: 'VND', paymentMethod: 'BANK_TRANSFER',
  });
});

it('clears the saved attempt and stale balance on 409 OVERPAYMENT_NOT_ALLOWED', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 100_000,
        salesConfirmedPaidAmount: 100_000,
        syncStatus: 'APPLIED',
      }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { code: 'OVERPAYMENT_NOT_ALLOWED', message: 'Số tiền vượt số dư còn lại.' },
        { status: 409 },
      ),
    );
  stubFetchWithHistory(fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-1']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('option', { name: /HD-01/ });
  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  await screen.findByText(/Số dư đã đối soát/);

  fireEvent.change(screen.getByLabelText('Số tiền thực nhận (VND)'), {
    target: { value: '400000' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận khoản thu' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Số tiền vượt số dư còn lại.');
  expect(sessionStorage.getItem('sales-cashier:pending:cashier-1')).toBe('{}');
  expect(screen.getByText(/Chưa có số dư Finance đã đối soát/)).toBeDefined();
});

it('shows 770M remaining after 50M deposit on 820M contract and 670M after 100M partial payment', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        syncStatus: 'APPLIED',
      }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { transactionId: 'pay-100m', amount: 100_000_000, syncStatus: 'APPLIED', lastErrorCode: null },
        { status: 201 },
      ),
    )
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 150_000_000,
        salesConfirmedPaidAmount: 150_000_000,
        syncStatus: 'APPLIED',
      }),
    );
  stubFetchWithHistory(fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-820']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('option', { name: /HD-820/ });
  expect(screen.getByText(/Chưa có số dư Finance đã đối soát/)).toBeDefined();

  // Before first payment: 820M - 50M deposit = 770M
  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/Số dư đã đối soát/)).toBeDefined();
  expect(screen.getByText(/770\.000\.000/, { selector: 'strong' })).toBeDefined();

  // Collect 100M partial payment -> clears old balance and requires fresh sync
  fireEvent.change(screen.getByLabelText('Số tiền thực nhận (VND)'), {
    target: { value: '100000000' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận khoản thu' }));
  expect(await screen.findByText('Finance đã ghi nhận và Sales đã cập nhật.')).toBeDefined();
  expect(screen.getByText(/Chưa có số dư Finance đã đối soát/)).toBeDefined();

  // Re-sync after partial payment: 820M - 150M = 670M
  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/Số dư đã đối soát/)).toBeDefined();
  expect(screen.getByText(/670\.000\.000/)).toBeDefined();
});

it('syncs contract balance, computes remaining without double-subtracting deposit, and blocks on PENDING or error', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 50_000,
        salesConfirmedPaidAmount: 50_000,
        syncStatus: 'APPLIED',
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 150_000,
        salesConfirmedPaidAmount: 50_000,
        syncStatus: 'PENDING',
      }),
    );
  stubFetchWithHistory(fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-1']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole('option', { name: /HD-01/ });
  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/Số dư đã đối soát/)).toBeDefined();
  expect(screen.getByText(/550\.000/)).toBeDefined();

  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  const pendingBanner = await screen.findByText(/Đang chờ đồng bộ \(PENDING\)/);
  expect(pendingBanner.textContent).toContain('Theo ghi nhận của Finance:');
  expect(pendingBanner.textContent).toContain('150.000');
  expect(pendingBanner.textContent).toContain('Theo ghi nhận của Sales:');
  expect(pendingBanner.textContent).toContain('50.000');
  const pendingSalesSummary = screen.getByText(/Đang chờ đồng bộ · Theo ghi nhận của Sales:/);
  expect(pendingSalesSummary.textContent).toContain('50.000');
  expect(pendingSalesSummary.textContent).toContain('550.000');
  const submit = screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
});

it('switches across Thu cọc -> Thu hộ đăng ký (PENDING -> sync -> APPLIED) -> Chi thực tế đăng ký -> Thu tiền hợp đồng and reuses Idempotency-Key', async () => {
  let synced = false;
  const collected = {
    transactionId: 'reg-tx-1', registrationExpenseId: 'reg-1', contractId: 'contract-1', entryType: 'COLLECTION',
    amount: 55_000_000, currency: 'VND', paymentMethod: 'BANK_TRANSFER', referenceDocNo: 'PT-01',
    note: 'Thu hộ lệ phí đăng ký', syncedTotalCollected: null, syncedTotalActualSpent: null,
  };
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/api/v1/sales/registration-expenses')) {
      return Response.json({
        data: [
          {
            id: 'reg-1',
            contractId: 'contract-1',
            caseCode: 'REG-2026-0001',
            status: 'PREPARING',
            taxFeeEstimated: 50_000_000,
            plateFeeEstimated: 2_000_000,
            inspectionFeeEstimated: 1_000_000,
            serviceFee: 2_000_000,
            estimatedTotal: 55_000_000,
            totalCollected: synced ? 55_000_000 : 0,
            totalActualSpent: null,
            refundOrSupplementAmount: null,
          },
        ],
      });
    }
    if (url.endsWith('/api/v1/finance/registration-expenses/reg-1/collections')) {
      return Response.json(
        { ...collected, syncStatus: 'PENDING', lastErrorCode: 'SALES_UNAVAILABLE' },
        { status: 202 },
      );
    }
    if (url.endsWith('/api/v1/finance/registration-expenses/reg-1/sync')) {
      synced = true;
      return Response.json({
        registrationExpenseId: 'reg-1',
        contractId: 'contract-1',
        caseCode: 'REG-2026-0001',
        status: 'PREPARING',
        estimatedTotal: 55_000_000,
        totalCollected: 55_000_000,
        totalActualSpent: null,
        differenceAmount: 55_000_000,
        salesTotalCollected: 55_000_000,
        salesTotalActualSpent: null,
        transactions: [{ ...collected, syncStatus: 'APPLIED', lastErrorCode: null, syncedTotalCollected: 55_000_000 }],
      });
    }
    if (url.endsWith('/api/v1/finance/registration-expenses/reg-1/actual-spent')) {
      return Response.json({
        transactionId: 'reg-tx-2', registrationExpenseId: 'reg-1', contractId: 'contract-1',
        entryType: 'ACTUAL_SPENT', amount: 50_000_000, currency: 'VND', paymentMethod: 'BANK_TRANSFER',
        referenceDocNo: 'CT-1', note: 'Chi lệ phí biển số', syncStatus: 'APPLIED', lastErrorCode: null,
        syncedTotalCollected: 55_000_000, syncedTotalActualSpent: 50_000_000,
      }, { status: 201 });
    }
    return Response.json({
      registrationExpenseId: 'reg-1',
      contractId: 'contract-1',
      caseCode: 'REG-2026-0001',
      status: 'PREPARING',
      estimatedTotal: 55_000_000,
      totalCollected: synced ? 55_000_000 : 0,
      totalActualSpent: null,
      differenceAmount: synced ? 55_000_000 : 0,
      salesTotalCollected: synced ? 55_000_000 : 0,
      salesTotalActualSpent: null,
      transactions: [],
    });
  });
  stubFetchWithHistory(fetchMock);
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  sessionStorage.setItem(
    'sales-cashier:reg-pending:cashier-1',
    JSON.stringify({
      attempt: {
        registrationExpenseId: 'reg-1',
        contractId: 'contract-1',
        entryType: 'COLLECTION',
        key: 'kept-reg-key-1',
        amount: '55000000',
        paymentMethod: 'BANK_TRANSFER',
      },
    }),
  );

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByRole('option', { name: /MHFAABAA6R0606252/ });

  fireEvent.click(screen.getByRole('button', { name: 'Thu hộ đăng ký' }));
  const retryButton = await screen.findByRole('button', { name: 'Kiểm tra lại giao dịch' });
  expect((screen.getByRole('button', { name: 'Chi thực tế đăng ký' }) as HTMLButtonElement).disabled).toBe(true);

  fireEvent.click(retryButton);
  const syncButton = await screen.findByRole('button', { name: 'Đồng bộ lại chi phí đăng ký' });
  expect((screen.getByRole('button', { name: 'Chi thực tế đăng ký' }) as HTMLButtonElement).disabled).toBe(true);

  const collectionCall = fetchMock.mock.calls.find(([url]) =>
    String(url).endsWith('/api/v1/finance/registration-expenses/reg-1/collections'),
  );
  expect(collectionCall).toBeDefined();
  expect(new Headers(collectionCall?.[1]?.headers).get('Idempotency-Key')).toBe('kept-reg-key-1');

  fireEvent.click(syncButton);
  await vi.waitFor(() => {
    expect((screen.getByRole('button', { name: 'Chi thực tế đăng ký' }) as HTMLButtonElement).disabled).toBe(false);
  });

  fireEvent.click(screen.getByRole('button', { name: 'In phiếu thu hộ' }));
  const collectionPreview = within(screen.getByRole('dialog'));
  expect(collectionPreview.getByRole('heading', { name: 'PHIẾU THU HỘ ĐĂNG KÝ XE' })).toBeTruthy();
  for (const value of ['reg-tx-1', 'REG-2026-0001', 'HD-01', 'Nguyễn Văn An', 'MHFAABAA6R0606252',
    '55.000.000 VNĐ', 'Năm mươi lăm triệu đồng', 'Chuyển khoản', 'PT-01', 'Thu hộ lệ phí đăng ký',
    'Sales đã cập nhật (APPLIED)', 'THU NGÂN', 'KHÁCH HÀNG']) {
    expect(collectionPreview.getByText(value)).toBeTruthy();
  }
  fireEvent.click(collectionPreview.getByRole('button', { name: 'In biên lai' }));
  fireEvent.click(collectionPreview.getAllByRole('button', { name: 'Đóng' })[0]);

  fireEvent.click(screen.getByRole('button', { name: 'Chi thực tế đăng ký' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ghi chi' }));
  fireEvent.change(screen.getByLabelText('Số tiền chi thực tế (VND)'), { target: { value: '50000000' } });
  fireEvent.change(screen.getByLabelText('Số chứng từ tham chiếu'), { target: { value: 'CT-1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận chi thực tế' }));
  expect(await screen.findByText('Finance đã ghi nhận và Sales đã cập nhật hồ sơ chi phí đăng ký.')).toBeTruthy();
  const spent = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/actual-spent'));
  expect(spent?.[1]?.method).toBe('POST');
  expect(JSON.parse(String(spent?.[1]?.body))).toMatchObject({ amount: '50000000', referenceDocNo: 'CT-1' });

  fireEvent.click(screen.getByRole('button', { name: 'In phiếu chi' }));
  const expensePreview = within(screen.getByRole('dialog'));
  expect(expensePreview.getByRole('heading', { name: 'PHIẾU CHI ĐĂNG KÝ XE' })).toBeTruthy();
  for (const value of ['reg-tx-2', 'REG-2026-0001', 'HD-01', 'Nguyễn Văn An', 'MHFAABAA6R0606252',
    '50.000.000 VNĐ', 'Năm mươi triệu đồng', 'Chuyển khoản', 'CT-1', 'Chi lệ phí biển số', 'NGƯỜI NHẬN TIỀN']) {
    expect(expensePreview.getByText(value)).toBeTruthy();
  }
  expect(document.querySelector('#sales-receipt-print-sheet style')?.textContent).toContain('@media print');
  fireEvent.click(expensePreview.getByRole('button', { name: 'In biên lai' }));
  fireEvent.click(expensePreview.getAllByRole('button', { name: 'Đóng' })[0]);
  expect(print).toHaveBeenCalledTimes(2);

  await vi.waitFor(() => expect((screen.getByRole('button', { name: 'Thu tiền hợp đồng' }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Thu tiền hợp đồng' }));
  expect(await screen.findByRole('option', { name: /HD-01/ })).toBeDefined();
});
