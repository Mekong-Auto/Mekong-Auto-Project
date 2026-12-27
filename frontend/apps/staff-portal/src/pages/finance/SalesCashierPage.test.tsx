/**
 * @vitest-environment jsdom
 */
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { SalesCashierPage } from './SalesCashierPage';

const authState = vi.hoisted(() => ({ userId: 'cashier-1' }));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    user: { id: authState.userId, roles: ['FINANCE_CASHIER'] },
    session: { accessToken: 'cashier-token' },
  }),
}));
vi.mock('@mekong/api-client', () => ({ apiEndpoints: { auth: 'http://gateway.test' } }));
vi.mock('@mekong/sales/features/services/contracts', () => ({
  contractBalance: (row: { totalPrice: string | number; paidAmount: string | number }) =>
    Math.max(0, Number(row.totalPrice) - Number(row.paidAmount)),
  listAllContracts: async () => [
    {
      id: 'contract-1',
      contractNumber: 'HD-01',
      vin: 'MHFAABAA6R0606252',
      reservationId: 'reservation-1',
      contractStatus: 'DEPOSITED',
      totalPrice: '600000',
      paidAmount: '100000',
    },
    {
      id: 'contract-820',
      contractNumber: 'HD-820',
      vin: 'RL4BY9F38T0001001',
      reservationId: 'reservation-820',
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
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    },
  ],
}));

afterEach(() => {
  authState.userId = 'cashier-1';
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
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
  vi.stubGlobal('fetch', fetchMock);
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
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 100_000,
        salesConfirmedPaidAmount: 100_000,
        receiptCount: 1,
        pendingCount: 0,
        syncStatus: 'APPLIED',
      }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { transactionId: 'payment-1', amount: 300_000, syncStatus: 'APPLIED', lastErrorCode: null },
        { status: 201 },
      ),
    );
  vi.stubGlobal('fetch', fetchMock);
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

  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/Số dư đã đối soát/)).toBeDefined();
  expect(await screen.findByText(/Tổng hợp phiếu thu \(APPLIED\)/)).toBeDefined();
  expect(submit.disabled).toBe(false);

  const amount = screen.getByLabelText('Số tiền thực nhận (VND)');
  fireEvent.change(amount, { target: { value: '500001' } });
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toBeDefined();
  expect(fetchMock).toHaveBeenCalledTimes(2);

  fireEvent.change(amount, { target: { value: '300000' } });
  fireEvent.click(submit);
  expect(await screen.findByText('Finance đã ghi nhận và Sales đã cập nhật.')).toBeDefined();
  const [, , [url, request]] = fetchMock.mock.calls;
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
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 100_000,
        salesConfirmedPaidAmount: 100_000,
        receiptCount: 1,
        pendingCount: 0,
        syncStatus: 'APPLIED',
      }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { code: 'OVERPAYMENT_NOT_ALLOWED', message: 'Số tiền vượt số dư còn lại.' },
        { status: 409 },
      ),
    );
  vi.stubGlobal('fetch', fetchMock);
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
  await screen.findByText(/Tổng hợp phiếu thu \(APPLIED\)/);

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
      Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        receiptCount: 1,
        pendingCount: 0,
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
    )
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 150_000_000,
        salesConfirmedPaidAmount: 150_000_000,
        receiptCount: 2,
        pendingCount: 0,
        syncStatus: 'APPLIED',
      }),
    );
  vi.stubGlobal('fetch', fetchMock);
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
  expect(screen.getByText(/770\.000\.000/)).toBeDefined();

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
        financeConfirmedPaidAmount: 50_000,
        salesConfirmedPaidAmount: 50_000,
        receiptCount: 1,
        pendingCount: 0,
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
  vi.stubGlobal('fetch', fetchMock);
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
        {
          transactionId: 'reg-tx-1',
          registrationExpenseId: 'reg-1',
          contractId: 'contract-1',
          entryType: 'COLLECTION',
          amount: 55_000_000,
          currency: 'VND',
          paymentMethod: 'BANK_TRANSFER',
          referenceDocNo: null,
          note: null,
          syncStatus: 'PENDING',
          lastErrorCode: 'SALES_UNAVAILABLE',
          syncedTotalCollected: null,
          syncedTotalActualSpent: null,
        },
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
        transactions: [],
      });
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
  vi.stubGlobal('fetch', fetchMock);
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
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=deposit']}>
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

  fireEvent.click(screen.getByRole('button', { name: 'Chi thực tế đăng ký' }));
  expect(await screen.findByRole('button', { name: 'Ghi nhận chi thực tế' })).toBeDefined();

  fireEvent.click(screen.getByRole('button', { name: 'Thu tiền hợp đồng' }));
  expect(await screen.findByRole('option', { name: /HD-01/ })).toBeDefined();
});

it('checks GET receipt-summary statuses (PENDING, MISMATCH, NO_RECEIPT, APPLIED) and blocks payment while pending', async () => {
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 300_000,
        salesConfirmedPaidAmount: 100_000,
        receiptCount: 2,
        pendingCount: 1,
        syncStatus: 'PENDING',
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 100_000,
        salesConfirmedPaidAmount: 200_000,
        receiptCount: 1,
        pendingCount: 0,
        syncStatus: 'MISMATCH',
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 0,
        salesConfirmedPaidAmount: 0,
        receiptCount: 0,
        pendingCount: 0,
        syncStatus: 'NO_RECEIPT',
      }),
    );
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-1']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByRole('option', { name: /HD-01/ });
  const checkBtn = screen.getByRole('button', { name: 'Kiểm tra phiếu thu' });
  const submit = screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement;

  fireEvent.click(checkBtn);
  expect(await screen.findByText(/Tổng hợp phiếu thu \(PENDING\): 2 phiếu · 1 chờ đồng bộ/)).toBeDefined();
  expect(submit.disabled).toBe(true);

  fireEvent.click(checkBtn);
  expect(await screen.findByText(/Tổng hợp phiếu thu \(MISMATCH\): 1 phiếu · 0 chờ đồng bộ/)).toBeDefined();
  expect(submit.disabled).toBe(true);

  fireEvent.click(checkBtn);
  expect(await screen.findByText(/Tổng hợp phiếu thu \(NO_RECEIPT\): 0 phiếu · 0 chờ đồng bộ/)).toBeDefined();
});

it('refreshes receipt-summary automatically after sync-balance APPLIED so MISMATCH clears and payment unlocks', async () => {
  let reconciled = false;
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/api/v1/finance/sales/contracts/contract-820/receipt-summary')) {
      return Response.json(
        reconciled
          ? {
              contractId: 'contract-820',
              financeConfirmedPaidAmount: 50_000_000,
              salesConfirmedPaidAmount: 50_000_000,
              receiptCount: 1,
              pendingCount: 0,
              syncStatus: 'APPLIED',
            }
          : {
              contractId: 'contract-820',
              financeConfirmedPaidAmount: 50_000_000,
              salesConfirmedPaidAmount: 0,
              receiptCount: 1,
              pendingCount: 0,
              syncStatus: 'MISMATCH',
            },
      );
    }
    if (url.endsWith('/api/v1/finance/sales/contracts/contract-820/sync-balance')) {
      reconciled = true;
      return Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        syncStatus: 'APPLIED',
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-820']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByRole('option', { name: /HD-820/ });
  const checkBtn = screen.getByRole('button', { name: 'Kiểm tra phiếu thu' });
  const syncBtn = screen.getByRole('button', { name: 'Đối soát số dư' });
  const submit = screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement;

  fireEvent.click(checkBtn);
  expect(await screen.findByText(/Tổng hợp phiếu thu \(MISMATCH\): 1 phiếu · 0 chờ đồng bộ/)).toBeDefined();
  expect(submit.disabled).toBe(true);

  fireEvent.click(syncBtn);
  expect(await screen.findByText(/Số dư đã đối soát/)).toBeDefined();
  expect(await screen.findByText(/Tổng hợp phiếu thu \(APPLIED\): 1 phiếu · 0 chờ đồng bộ/)).toBeDefined();
  expect(submit.disabled).toBe(false);
  expect(
    fetchMock.mock.calls.some(([url]) => String(url).endsWith('/payments')),
  ).toBe(false);
});

it('keeps payment blocked when sync-balance is APPLIED but refreshed receipt-summary is PENDING', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/sync-balance')) {
      return Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        syncStatus: 'APPLIED',
      });
    }
    if (url.endsWith('/receipt-summary')) {
      return Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 150_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        receiptCount: 2,
        pendingCount: 1,
        syncStatus: 'PENDING',
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-820']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByRole('option', { name: /HD-820/ });
  const submit = screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement;
  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/Tổng hợp phiếu thu \(PENDING\): 2 phiếu · 1 chờ đồng bộ/)).toBeDefined();
  expect(await screen.findByText(/Khóa ghi khoản thu mới vì tổng hợp phiếu thu đang ở trạng thái PENDING/)).toBeDefined();
  expect(submit.disabled).toBe(true);
});

it('keeps payment blocked on receipt-summary error and ignores late summary response after switching contracts or cashier account', async () => {
  let resolveLateSummary!: (value: Response) => void;
  let startedLateSummary = false;
  let lateSummaryCallCount = 0;
  let firstCall = true;
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/contracts/contract-820/sync-balance')) {
      return Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        syncStatus: 'APPLIED',
      });
    }
    if (url.endsWith('/contracts/contract-820/receipt-summary')) {
      if (firstCall) {
        firstCall = false;
        return Response.json({ code: 'SALES_UNAVAILABLE', message: 'Sales unavailable' }, { status: 503 });
      }
      lateSummaryCallCount += 1;
      startedLateSummary = true;
      return new Promise<Response>((resolve) => {
        resolveLateSummary = resolve;
      });
    }
    if (url.endsWith('/contracts/contract-1/sync-balance')) {
      return Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 100_000,
        salesConfirmedPaidAmount: 100_000,
        syncStatus: 'APPLIED',
      });
    }
    if (url.endsWith('/contracts/contract-1/receipt-summary')) {
      return Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 100_000,
        salesConfirmedPaidAmount: 100_000,
        receiptCount: 1,
        pendingCount: 0,
        syncStatus: 'APPLIED',
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { rerender } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-820']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByRole('option', { name: /HD-820/ });
  const submit = screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement;

  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/Không kiểm tra được tổng hợp phiếu thu/)).toBeDefined();
  expect(submit.disabled).toBe(true);

  // Trigger another summary check on contract-820, confirm request A started, then switch to contract-1
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra phiếu thu' }));
  await vi.waitFor(() => expect(startedLateSummary).toBe(true));

  const select = screen.getByLabelText('Hợp đồng còn phải thu') as HTMLSelectElement;
  fireEvent.change(select, { target: { value: 'contract-1' } });
  expect(select.value).toBe('contract-1');

  await act(async () => {
    resolveLateSummary(
      Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        receiptCount: 1,
        pendingCount: 0,
        syncStatus: 'MISMATCH',
      }),
    );
    await Promise.resolve();
  });

  expect(screen.queryByText(/Tổng hợp phiếu thu \(MISMATCH\)/)).toBeNull();
  expect(screen.getByText(/Chưa có số dư Finance đã đối soát/)).toBeDefined();
  expect((screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement).disabled).toBe(true);

  // Verify B works cleanly
  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/Tổng hợp phiếu thu \(APPLIED\)/)).toBeDefined();
  expect((screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement).disabled).toBe(false);

  // Switch back to contract-820, start request, then switch cashier account before response arrives
  startedLateSummary = false;
  fireEvent.change(select, { target: { value: 'contract-820' } });
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra phiếu thu' }));
  await vi.waitFor(() => expect(startedLateSummary).toBe(true));
  expect(lateSummaryCallCount).toBe(2);

  authState.userId = 'cashier-2';
  rerender(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-820']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await act(async () => {
    resolveLateSummary(
      Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        receiptCount: 1,
        pendingCount: 0,
        syncStatus: 'MISMATCH',
      }),
    );
    await Promise.resolve();
  });
  expect(screen.queryByText(/Tổng hợp phiếu thu \(MISMATCH\)/)).toBeNull();
});

it('blocks payment and reports wrong contract when sync-balance is APPLIED for A but receipt-summary returns contractId B', async () => {
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/contracts/contract-820/sync-balance')) {
      return Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        syncStatus: 'APPLIED',
      });
    }
    if (url.endsWith('/contracts/contract-820/receipt-summary')) {
      return Response.json({
        contractId: 'contract-1',
        financeConfirmedPaidAmount: 50_000_000,
        salesConfirmedPaidAmount: 50_000_000,
        receiptCount: 1,
        pendingCount: 0,
        syncStatus: 'APPLIED',
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-820']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByRole('option', { name: /HD-820/ });
  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/Số dư đã đối soát/)).toBeDefined();
  expect(await screen.findByText(/sai hợp đồng/i)).toBeDefined();

  const submit = screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);

  fireEvent.change(screen.getByLabelText('Số tiền thực nhận (VND)'), {
    target: { value: '10000000' },
  });
  fireEvent.submit(submit.closest('form')!);
  expect(
    fetchMock.mock.calls.some(([url]) => String(url).endsWith('/payments')),
  ).toBe(false);
  expect((screen.getByRole('button', { name: 'Kiểm tra phiếu thu' }) as HTMLButtonElement).disabled).toBe(false);
});

it('blocks payment when balance and summary are both APPLIED with different totals, and allows equivalent decimal formats', async () => {
  let aligned = false;
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/contracts/contract-820/sync-balance')) {
      return Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: aligned ? 150_000_000 : 50_000_000,
        salesConfirmedPaidAmount: aligned ? 150_000_000 : 50_000_000,
        syncStatus: 'APPLIED',
      });
    }
    if (url.endsWith('/contracts/contract-820/receipt-summary')) {
      return Response.json({
        contractId: 'contract-820',
        financeConfirmedPaidAmount: aligned ? '150000000.00' : 150_000_000,
        salesConfirmedPaidAmount: aligned ? '150000000.00' : 150_000_000,
        receiptCount: 2,
        pendingCount: 0,
        syncStatus: 'APPLIED',
      });
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/staff/finance/sales?kind=payment&source=contract-820']}>
        <SalesCashierPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await screen.findByRole('option', { name: /HD-820/ });
  const submit = screen.getByRole('button', { name: 'Ghi nhận khoản thu' }) as HTMLButtonElement;

  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  expect(await screen.findByText(/không khớp số tiền/i)).toBeDefined();
  expect(submit.disabled).toBe(true);

  aligned = true;
  fireEvent.click(screen.getByRole('button', { name: 'Đối soát số dư' }));
  await vi.waitFor(() => expect(submit.disabled).toBe(false));
});
