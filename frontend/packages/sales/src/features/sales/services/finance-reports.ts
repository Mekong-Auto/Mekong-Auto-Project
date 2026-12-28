import { apiEndpoints } from '@mekong/api-client';

export interface StaffRevenueRow {
  salesStaffId: string;
  signedContractCount: number;
  signedSalesAmount: number | string;
  collectedTransactionCount: number;
  collectedAmount: number | string;
  pendingSyncTransactionCount: number;
  pendingSyncAmount: number | string;
  contractTotalForDebt: number | string;
  paidForDebt: number | string;
  outstandingDebtAmount: number | string;
}

export interface SalesStaffRevenueReport {
  from: string;
  to: string;
  debtAsOf?: string | null;
  currency: string;
  dataStatus: string;
  totalSignedContractCount: number;
  totalSignedSalesAmount: number | string;
  totalCollectedTransactionCount: number;
  totalCollectedAmount: number | string;
  totalPendingSyncTransactionCount: number;
  totalPendingSyncAmount: number | string;
  totalOutstandingDebtAmount: number | string;
  unattributedTransactionCount: number;
  unattributedCollectedAmount: number | string;
  staff: StaffRevenueRow[];
}

export class FinanceReportApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export function formatVietnamDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(parsed);
}

export function formatDebtAsOfLabel(debtAsOf: string | null | undefined): string | null {
  if (!debtAsOf) return null;
  const formatted = formatVietnamDateTime(debtAsOf);
  return formatted === '—' ? null : formatted;
}

export function findPersonalFinanceRow(
  report: SalesStaffRevenueReport | null | undefined,
  userId: string | null | undefined,
): StaffRevenueRow | null {
  if (!report || !userId) return null;
  return report.staff.find((row) => row.salesStaffId === userId) ?? null;
}

export function formatServerVnd(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(numeric);
}

export async function getSalesStaffRevenueReport(
  from: string,
  to: string,
  accessToken: string,
): Promise<SalesStaffRevenueReport> {
  const base = apiEndpoints.finance.replace(/\/+$/, '').replace(/\/api\/v1\/finance$/, '');
  const url = new URL(`${base}/api/v1/finance/reports/sales-staff-revenue`, window.location.origin);
  url.searchParams.set('from', from);
  url.searchParams.set('to', to);

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    throw new FinanceReportApiError('Nguồn Finance hiện chưa khả dụng.', 503, 'FINANCE_UNAVAILABLE');
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const err = body as { message?: string; code?: string } | null;
    if (response.status === 403) {
      throw new FinanceReportApiError(
        err?.message ?? 'Tài khoản không có quyền xem báo cáo doanh thu Finance (403).',
        403,
        err?.code ?? 'FORBIDDEN',
      );
    }
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      throw new FinanceReportApiError(
        err?.message ?? 'Nguồn Finance hiện chưa khả dụng.',
        response.status,
        err?.code ?? 'FINANCE_UNAVAILABLE',
      );
    }
    throw new FinanceReportApiError(
      err?.message ?? `Finance trả về lỗi HTTP ${response.status}.`,
      response.status,
      err?.code,
    );
  }

  const report = body as SalesStaffRevenueReport | null;
  if (!report || typeof report !== 'object' || !Array.isArray(report.staff)) {
    throw new FinanceReportApiError('Finance trả về dữ liệu báo cáo không đúng cấu trúc.', 502, 'INVALID_FINANCE_RESPONSE');
  }
  return report;
}
