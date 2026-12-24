import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildSalesReportPeriod,
  getContractRevenueReport,
  getRevenueSummary,
  listStaffConversions,
} from './sales-analytics';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('window', { location: { origin: 'http://localhost:5174' } });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sales-analytics service', () => {
  it('fetches revenue-summary with exact totalContractValue and totalPaidAmount fields', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          from: '2026-12-01T00:00:00Z',
          to: '2026-12-25T00:00:00Z',
          totalContracts: 3,
          completedContracts: 1,
          totalContractValue: 2827818182,
          totalPaidAmount: 1450000000,
          contractsByStatus: { DEPOSITED: 2, FULLY_PAID: 1 },
          revenueByStatus: { DEPOSITED: 1426000000, FULLY_PAID: 1401818182 },
        },
      }),
    );

    const summary = await getRevenueSummary(
      '2026-12-01T00:00:00.000Z',
      '2026-12-25T00:00:00.000Z',
      'manager-token',
    );

    expect(summary.totalContracts).toBe(3);
    expect(summary.completedContracts).toBe(1);
    expect(summary.totalContractValue).toBe(2827818182);
    expect(summary.totalPaidAmount).toBe(1450000000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/v1/sales/analytics/revenue-summary?');
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe('Bearer manager-token');
  });

  it('fetches contract-revenue with signedContractCount and signedContractValue', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: {
          from: '2026-12-01T00:00:00Z',
          to: '2026-12-25T00:00:00Z',
          currency: 'VND',
          signedContractCount: 2,
          signedContractValue: 1954818182,
        },
      }),
    );

    const report = await getContractRevenueReport(
      '2026-12-01T00:00:00.000Z',
      '2026-12-25T00:00:00.000Z',
      'manager-token',
    );

    expect(report.signedContractCount).toBe(2);
    expect(report.signedContractValue).toBe(1954818182);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/v1/sales/reports/contract-revenue?');
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe('Bearer manager-token');
  });

  it('fetches staff-conversion with page and conversion metrics', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        data: [
          {
            salesStaffId: 'staff-1',
            totalLeads: 12,
            closedLeads: 4,
            handedOverLeads: 3,
            conversionRate: 33.33,
          },
        ],
        meta: { page: 2, pageSize: 100, totalItems: 101, totalPages: 2 },
      }),
    );

    const res = await listStaffConversions(
      '2026-12-01T00:00:00.000Z',
      '2026-12-25T00:00:00.000Z',
      'manager-token',
      2,
    );

    expect(res.items).toHaveLength(1);
    expect(res.items[0]?.salesStaffId).toBe('staff-1');
    expect(res.meta.totalPages).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('page=2');
  });

  it('builds inclusive microsecond end boundary for created_at and exclusive end boundary for signedAt', () => {
    const period = buildSalesReportPeriod('2026-12-01', '2026-12-24');
    expect(period.startIso).toBe('2026-11-30T17:00:00.000Z');
    expect(period.endInclusiveIso).toBe('2026-12-24T16:59:59.999999Z');
    expect(period.endExclusiveIso).toBe('2026-12-24T17:00:00.000Z');
  });
});
