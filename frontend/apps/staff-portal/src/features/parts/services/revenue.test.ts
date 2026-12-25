import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPartsRevenue, summarizeSales } from './revenue';

const counter = { counterSaleCount: 2, counterSaleRevenue: 300000 };
const pickup = {
  orderType: 'PICKUP', status: 'COMPLETED', updatedAt: '2026-12-23T17:00:00', totalAmount: 80000,
} as const;

describe('Staff Parts revenue', () => {
  it('counts completed orders and counter receipts without using the mixed analytics total', () => {
    const summary = { ...counter, totalRevenue: 999999, outboundRevenue: 30000 };
    const report = summarizeSales(summary, [
      pickup, { ...pickup, orderType: 'SERVICE', totalAmount: 20000 },
      { ...pickup, status: 'PENDING' }, { ...pickup, status: 'CONFIRMED' }, { ...pickup, status: 'CANCELLED' },
    ], '', '');
    expect(report.total).toBe(400000);
    expect(report.count).toBe(4);
    expect(report.rows.map(row => row.amount)).toEqual([300000, 80000, 20000]);
  });

  it('includes both ends of the Vietnamese calendar day', () => {
    const report = summarizeSales(counter, [
      { ...pickup, updatedAt: '2026-12-23T16:59:59.999' }, pickup,
      { ...pickup, updatedAt: '2026-12-24T23:59:59+07:00', totalAmount: 5000 },
      { ...pickup, updatedAt: '2026-12-24T17:00:00Z' },
    ], '2026-12-24', '2026-12-24');
    expect(report.total).toBe(385000);
  });

  it('distinguishes empty results from invalid amounts', () => {
    expect(summarizeSales({ counterSaleCount: 0, counterSaleRevenue: 0 }, [], '', '').total).toBe(0);
    expect(() => summarizeSales(counter, [{ ...pickup, totalAmount: NaN }], '', '')).toThrow();
  });
});

describe('Parts revenue API', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('requests the complete date range and only completed orders with the staff session', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: counter }))
      .mockResolvedValueOnce(Response.json({ data: [pickup] }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await fetchPartsRevenue('2026-12-24', '2026-12-24', 'test-session');
    expect(result.total).toBe(380000);
    const [summary, orders] = fetchMock.mock.calls;
    const params = new URL(summary[0], 'http://localhost').searchParams;
    expect(params.get('from')).toBe('2026-12-24T00:00:00');
    expect(params.get('to')).toBe('2026-12-24T23:59:59.999999');
    expect(orders[0]).toContain('/customer-orders?status=COMPLETED');
    for (const [, options] of fetchMock.mock.calls) {
      expect(options.headers.Authorization).toBe('Bearer test-session');
    }
  });

  it('never displays partial totals if a source fails', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ data: counter }))
      .mockResolvedValueOnce(Response.json({}, { status: 403 })));
    await expect(fetchPartsRevenue('', '')).rejects.toMatchObject({ status: 403 });
  });
});
