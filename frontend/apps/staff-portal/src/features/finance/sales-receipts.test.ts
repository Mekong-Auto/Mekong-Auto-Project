import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FinanceReceiptError,
  getSalesReceipt,
  listSalesReceipts,
  recordSalesReceipt,
  syncContractBalance,
  syncSalesReceipt,
} from './sales-receipts';

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: { auth: 'http://auth.test/api/v1/auth', finance: 'http://finance.test/api/v1/finance/' },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sales-receipts Finance HTTP client', () => {
  it('requests the selected history page and filters on the Finance endpoint', async () => {
    const pending = { transactionId: 'receipt-1', amount: '1000.50', syncStatus: 'PENDING', lastErrorCode: null };
    const body = { items: [pending], page: 2, pageSize: 20, hasNext: false };
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json(body));
    vi.stubGlobal('fetch', fetchMock);

    await expect(listSalesReceipts({
      kind: 'DEPOSIT', sourceId: 'hold-1', syncStatus: 'PENDING', page: 2,
    }, 'cashier-token')).resolves.toEqual(body);
    const [[url, init]] = fetchMock.mock.calls;
    expect(url).toBe('http://finance.test/api/v1/finance/sales/receipts?kind=DEPOSIT&sourceId=hold-1&syncStatus=PENDING&page=2');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer cashier-token');
  });

  it('posts a VIN reservation deposit with Idempotency-Key', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        { transactionId: 'dep-1', amount: 500_000, syncStatus: 'APPLIED', lastErrorCode: null },
        { status: 201 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const receipt = await recordSalesReceipt(
      {
        kind: 'deposit',
        sourceId: 'res-1',
        key: 'idem-dep-1',
        amount: '500000',
        paymentMethod: 'BANK_TRANSFER',
      },
      'cashier-token',
    );

    expect(receipt.syncStatus).toBe('APPLIED');
    const [[url, init]] = fetchMock.mock.calls;
    expect(url).toBe('http://finance.test/api/v1/finance/sales/vin-reservations/res-1/deposits');
    expect(new Headers(init?.headers).get('Idempotency-Key')).toBe('idem-dep-1');
    expect(JSON.parse(String(init?.body))).toEqual({
      amount: '500000',
      currency: 'VND',
      paymentMethod: 'BANK_TRANSFER',
    });
  });

  it('posts an incremental contract payment and surfaces overpayment 409 errors', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json(
          { code: 'OVERPAYMENT_NOT_ALLOWED', message: 'Số tiền vượt số dư còn lại.' },
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json(
          { transactionId: 'pay-1', amount: 300_000, syncStatus: 'APPLIED', lastErrorCode: null },
          { status: 201 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      recordSalesReceipt(
        {
          kind: 'payment',
          sourceId: 'contract-1',
          key: 'idem-over-1',
          amount: '999999999',
          paymentMethod: 'CASH',
        },
        'cashier-token',
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: 'OVERPAYMENT_NOT_ALLOWED',
    });

    const ok = await recordSalesReceipt(
      {
        kind: 'payment',
        sourceId: 'contract-1',
        key: 'idem-pay-1',
        amount: '300000',
        paymentMethod: 'CASH',
      },
      'cashier-token',
    );
    expect(ok.transactionId).toBe('pay-1');
    expect(fetchMock.mock.calls[1][0]).toBe(
      'http://finance.test/api/v1/finance/sales/contracts/contract-1/payments',
    );
  });

  it('supports retrying with the same Idempotency-Key after disconnect and syncing PENDING receipts', async () => {
    const pending = {
      transactionId: 'rec-9',
      amount: 500_000,
      syncStatus: 'PENDING',
      lastErrorCode: 'SALES_UNAVAILABLE',
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Mất kết nối'))
      .mockResolvedValueOnce(Response.json(pending, { status: 202 }))
      .mockResolvedValueOnce(Response.json(pending, { status: 200 }))
      .mockResolvedValueOnce(
        Response.json({ ...pending, syncStatus: 'APPLIED', lastErrorCode: null }, { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const attempt = {
      kind: 'deposit' as const,
      sourceId: 'res-9',
      key: 'idem-retry-9',
      amount: '500000',
      paymentMethod: 'BANK_TRANSFER' as const,
    };

    await expect(recordSalesReceipt(attempt, 'cashier-token')).rejects.toThrow('Mất kết nối');

    const retried = await recordSalesReceipt(attempt, 'cashier-token');
    expect(retried.syncStatus).toBe('PENDING');
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Idempotency-Key')).toBe(
      'idem-retry-9',
    );
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('Idempotency-Key')).toBe(
      'idem-retry-9',
    );

    const fetched = await getSalesReceipt('rec-9', 'cashier-token');
    expect(fetched.syncStatus).toBe('PENDING');

    const synced = await syncSalesReceipt('rec-9', 'cashier-token');
    expect(synced.syncStatus).toBe('APPLIED');
    expect(fetchMock.mock.calls[3][0]).toBe(
      'http://finance.test/api/v1/finance/sales/receipts/rec-9/sync',
    );
  });

  it('aborts after finite timeout when Finance does not respond and allows retry with same Idempotency-Key', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce((_input, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('The operation was aborted.');
            err.name = 'AbortError';
            reject(err);
          });
        });
      })
      .mockResolvedValueOnce(
        Response.json(
          { transactionId: 'rec-timeout-1', amount: 500_000, syncStatus: 'APPLIED', lastErrorCode: null },
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const attempt = {
      kind: 'deposit' as const,
      sourceId: 'res-timeout-1',
      key: 'idem-timeout-1',
      amount: '500000',
      paymentMethod: 'BANK_TRANSFER' as const,
    };

    await expect(recordSalesReceipt(attempt, 'cashier-token', { timeoutMs: 25 })).rejects.toMatchObject({
      status: 408,
      code: 'REQUEST_TIMEOUT',
    });

    const retried = await recordSalesReceipt(attempt, 'cashier-token', { timeoutMs: 25 });
    expect(retried.transactionId).toBe('rec-timeout-1');
    expect(retried.syncStatus).toBe('APPLIED');
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Idempotency-Key')).toBe(
      'idem-timeout-1',
    );
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('Idempotency-Key')).toBe(
      'idem-timeout-1',
    );
  });

  it('aborts with 408 REQUEST_TIMEOUT when headers arrive but body stalls and preserves Idempotency-Key on retry', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(async (_input, init) => {
        return {
          ok: true,
          status: 200,
          json: () =>
            new Promise((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                const err = new Error('The operation was aborted.');
                err.name = 'AbortError';
                reject(err);
              });
            }),
        } as unknown as Response;
      })
      .mockResolvedValueOnce(
        Response.json(
          { transactionId: 'rec-body-timeout-1', amount: 500_000, syncStatus: 'APPLIED', lastErrorCode: null },
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const attempt = {
      kind: 'payment' as const,
      sourceId: 'contract-body-1',
      key: 'idem-body-timeout-1',
      amount: '500000',
      paymentMethod: 'BANK_TRANSFER' as const,
    };

    await expect(recordSalesReceipt(attempt, 'cashier-token', { timeoutMs: 25 })).rejects.toMatchObject({
      status: 408,
      code: 'REQUEST_TIMEOUT',
    });

    const retried = await recordSalesReceipt(attempt, 'cashier-token', { timeoutMs: 25 });
    expect(retried.transactionId).toBe('rec-body-timeout-1');
    expect(retried.syncStatus).toBe('APPLIED');
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Idempotency-Key')).toBe(
      'idem-body-timeout-1',
    );
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('Idempotency-Key')).toBe(
      'idem-body-timeout-1',
    );
  });

  it('syncs contract balance for 50M deposit on 820M contract and after partial payment without double-counting deposit', async () => {
    const contractTotal = 820_000_000;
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
          financeConfirmedPaidAmount: 150_000_000,
          salesConfirmedPaidAmount: 150_000_000,
          syncStatus: 'APPLIED',
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          contractId: 'contract-820',
          financeConfirmedPaidAmount: 150_000_000,
          salesConfirmedPaidAmount: 50_000_000,
          syncStatus: 'PENDING',
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    // Before first contract payment: 820M - 50M deposit = 770M
    const first = await syncContractBalance('contract-820', 'cashier-token');
    expect(first.syncStatus).toBe('APPLIED');
    expect(contractTotal - Number(first.financeConfirmedPaidAmount)).toBe(770_000_000);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://finance.test/api/v1/finance/sales/contracts/contract-820/sync-balance',
    );
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');

    // After 100M partial payment: 820M - (50M + 100M) = 670M (deposit NOT subtracted twice)
    const afterPartial = await syncContractBalance('contract-820', 'cashier-token');
    expect(afterPartial.syncStatus).toBe('APPLIED');
    expect(contractTotal - Number(afterPartial.financeConfirmedPaidAmount)).toBe(670_000_000);

    // PENDING status is surfaced distinctly
    const pending = await syncContractBalance('contract-820', 'cashier-token');
    expect(pending.syncStatus).toBe('PENDING');
  });
});
