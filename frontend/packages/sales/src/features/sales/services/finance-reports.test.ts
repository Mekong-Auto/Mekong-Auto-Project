import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FinanceReportApiError,
  findPersonalFinanceRow,
  formatDebtAsOfLabel,
  formatServerVnd,
  formatVietnamDateTime,
  getSalesStaffRevenueReport,
} from './finance-reports';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('window', { location: { origin: 'http://localhost:5174' } });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('finance-reports service', () => {
  it('fetches sales-staff-revenue with Vietnam period bounds and exact server amounts', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        from: '2026-11-30T17:00:00Z',
        to: '2026-12-24T17:00:00Z',
        debtAsOf: '2026-12-24T12:00:00Z',
        currency: 'VND',
        dataStatus: 'PARTIAL_MISSING_SOURCE',
        totalSignedContractCount: 2,
        totalSignedSalesAmount: 1954818182,
        totalCollectedTransactionCount: 3,
        totalCollectedAmount: 1450000000,
        totalPendingSyncTransactionCount: 0,
        totalPendingSyncAmount: 0,
        totalOutstandingDebtAmount: 504818182,
        unattributedTransactionCount: 0,
        unattributedCollectedAmount: 0,
        staff: [
          {
            salesStaffId: 'staff-1',
            signedContractCount: 2,
            signedSalesAmount: 1954818182,
            collectedTransactionCount: 3,
            collectedAmount: 1450000000,
            pendingSyncTransactionCount: 0,
            pendingSyncAmount: 0,
            contractTotalForDebt: 1954818182,
            paidForDebt: 1450000000,
            outstandingDebtAmount: 504818182,
          },
        ],
      }),
    );

    const report = await getSalesStaffRevenueReport(
      '2026-11-30T17:00:00.000Z',
      '2026-12-24T17:00:00.000Z',
      'manager-token',
    );

    expect(report.staff).toHaveLength(1);
    expect(report.staff[0]?.signedSalesAmount).toBe(1954818182);
    expect(report.staff[0]?.collectedAmount).toBe(1450000000);
    expect(report.staff[0]?.outstandingDebtAmount).toBe(504818182);
    expect(report.dataStatus).toBe('PARTIAL_MISSING_SOURCE');
    expect(report.debtAsOf).toBe('2026-12-24T12:00:00Z');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/api/v1/finance/reports/sales-staff-revenue?');
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe('Bearer manager-token');
    expect(formatVietnamDateTime(report.debtAsOf!)).toContain('24/12/2026');
  });

  it('throws 403 FinanceReportApiError when caller lacks Finance report role', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ code: 'FORBIDDEN', message: 'Access denied' }, { status: 403 }),
    );

    await expect(
      getSalesStaffRevenueReport('2026-11-30T17:00:00.000Z', '2026-12-24T17:00:00.000Z', 'staff-token'),
    ).rejects.toMatchObject({
      name: 'Error',
      status: 403,
    });
  });

  it('throws 503 FinanceReportApiError when Finance source is unavailable', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ code: 'SALES_INTEGRATION_DISABLED', message: 'Tích hợp Sales đang tắt' }, { status: 503 }),
    );

    await expect(
      getSalesStaffRevenueReport('2026-11-30T17:00:00.000Z', '2026-12-24T17:00:00.000Z', 'manager-token'),
    ).rejects.toBeInstanceOf(FinanceReportApiError);
  });

  it('does not format null or undefined amounts as zero', () => {
    expect(formatServerVnd(null)).toBe('—');
    expect(formatServerVnd(undefined)).toBe('—');
    expect(formatServerVnd(0)).toContain('0');
  });

  it('matches personal finance row strictly by userId without falling back to staff[0]', () => {
    const report = {
      from: '2026-11-30T17:00:00Z',
      to: '2026-12-24T17:00:00Z',
      debtAsOf: null,
      currency: 'VND',
      dataStatus: 'OK',
      totalSignedContractCount: 1,
      totalSignedSalesAmount: 1000000,
      totalCollectedTransactionCount: 1,
      totalCollectedAmount: 500000,
      totalPendingSyncTransactionCount: 0,
      totalPendingSyncAmount: 0,
      totalOutstandingDebtAmount: 500000,
      unattributedTransactionCount: 0,
      unattributedCollectedAmount: 0,
      staff: [
        {
          salesStaffId: 'other-staff',
          signedContractCount: 1,
          signedSalesAmount: 1000000,
          collectedTransactionCount: 1,
          collectedAmount: 500000,
          pendingSyncTransactionCount: 0,
          pendingSyncAmount: 0,
          contractTotalForDebt: 1000000,
          paidForDebt: 500000,
          outstandingDebtAmount: 500000,
        },
      ],
    };

    expect(findPersonalFinanceRow(report, 'current-staff')).toBeNull();
    expect(findPersonalFinanceRow(report, 'other-staff')?.salesStaffId).toBe('other-staff');
  });

  it('omits debtAsOf label when debtAsOf is missing instead of falling back to to', () => {
    expect(formatDebtAsOfLabel(null)).toBeNull();
    expect(formatDebtAsOfLabel(undefined)).toBeNull();
    expect(formatDebtAsOfLabel('')).toBeNull();
    expect(formatDebtAsOfLabel('2026-12-24T12:00:00Z')).toContain('24/12/2026');
  });
});
