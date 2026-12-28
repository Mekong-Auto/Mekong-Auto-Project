import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FinanceRegistrationExpenseError,
  formatRegistrationMoney,
  getRegistrationExpenseFinanceSummary,
  recordRegistrationExpenseEntry,
  syncRegistrationExpenseFinance,
} from './registration-expenses';

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: {
    auth: 'http://gateway.test/api/v1/auth',
    finance: 'http://gateway.test/api/v1/finance',
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('registration-expenses Finance client', () => {
  it('formats null or missing actual spent as Chưa ghi nhận', () => {
    expect(formatRegistrationMoney(null)).toBe('Chưa ghi nhận');
    expect(formatRegistrationMoney(undefined)).toBe('Chưa ghi nhận');
    expect(formatRegistrationMoney(12_000_000)).toContain('12.000.000');
  });

  it('fetches registration expense summary from Finance API', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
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
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const summary = await getRegistrationExpenseFinanceSummary('reg-1', 'cashier-token');

    expect(summary.totalCollected).toBe(55_000_000);
    expect(summary.totalActualSpent).toBeNull();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://gateway.test/api/v1/finance/registration-expenses/reg-1',
    );
  });

  it('posts COLLECTION and ACTUAL_SPENT with Idempotency-Key and maps 403/408 errors', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json(
          {
            transactionId: 'tx-col-1',
            registrationExpenseId: 'reg-1',
            contractId: 'contract-1',
            entryType: 'COLLECTION',
            amount: 55_000_000,
            currency: 'VND',
            paymentMethod: 'BANK_TRANSFER',
            referenceDocNo: 'PT-01',
            note: null,
            syncStatus: 'APPLIED',
            lastErrorCode: null,
            syncedTotalCollected: 55_000_000,
            syncedTotalActualSpent: null,
          },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json(
          {
            transactionId: 'tx-spent-1',
            registrationExpenseId: 'reg-1',
            contractId: 'contract-1',
            entryType: 'ACTUAL_SPENT',
            amount: 52_000_000,
            currency: 'VND',
            paymentMethod: 'CASH',
            referenceDocNo: 'PC-01',
            note: 'Nộp lệ phí',
            syncStatus: 'APPLIED',
            lastErrorCode: null,
            syncedTotalCollected: 55_000_000,
            syncedTotalActualSpent: 52_000_000,
          },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(Response.json({ code: 'FORBIDDEN', message: 'Access denied' }, { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);

    const col = await recordRegistrationExpenseEntry(
      {
        registrationExpenseId: 'reg-1',
        contractId: 'contract-1',
        entryType: 'COLLECTION',
        key: 'idem-col-1',
        amount: '55000000',
        paymentMethod: 'BANK_TRANSFER',
        referenceDocNo: 'PT-01',
      },
      'cashier-token',
    );
    expect(col.syncStatus).toBe('APPLIED');
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://gateway.test/api/v1/finance/registration-expenses/reg-1/collections',
    );
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Idempotency-Key')).toBe('idem-col-1');

    const spent = await recordRegistrationExpenseEntry(
      {
        registrationExpenseId: 'reg-1',
        contractId: 'contract-1',
        entryType: 'ACTUAL_SPENT',
        key: 'idem-spent-1',
        amount: '52000000',
        paymentMethod: 'CASH',
        referenceDocNo: 'PC-01',
        note: 'Nộp lệ phí',
      },
      'cashier-token',
    );
    expect(spent.syncedTotalActualSpent).toBe(52_000_000);
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'http://gateway.test/api/v1/finance/registration-expenses/reg-1/actual-spent',
    );
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('Idempotency-Key')).toBe('idem-spent-1');

    await expect(
      recordRegistrationExpenseEntry(
        {
          registrationExpenseId: 'reg-1',
          contractId: 'contract-1',
          entryType: 'COLLECTION',
          key: 'idem-403',
          amount: '1000',
          paymentMethod: 'CASH',
        },
        'staff-token',
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('syncs pending registration expense totals via POST /sync', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        registrationExpenseId: 'reg-1',
        contractId: 'contract-1',
        caseCode: 'REG-2026-0001',
        status: 'PROCESSING',
        estimatedTotal: 55_000_000,
        totalCollected: 55_000_000,
        totalActualSpent: 52_000_000,
        differenceAmount: 3_000_000,
        salesTotalCollected: 55_000_000,
        salesTotalActualSpent: 52_000_000,
        transactions: [],
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const synced = await syncRegistrationExpenseFinance('reg-1', 'cashier-token');
    expect(synced.differenceAmount).toBe(3_000_000);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      'http://gateway.test/api/v1/finance/registration-expenses/reg-1/sync',
    );
  });

  it('throws 408 FinanceRegistrationExpenseError when request aborts/times out', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      recordRegistrationExpenseEntry(
        {
          registrationExpenseId: 'reg-1',
          contractId: 'contract-1',
          entryType: 'ACTUAL_SPENT',
          key: 'idem-timeout',
          amount: '52000000',
          paymentMethod: 'CASH',
        },
        'cashier-token',
        { timeoutMs: 20 },
      ),
    ).rejects.toBeInstanceOf(FinanceRegistrationExpenseError);
  });
});
