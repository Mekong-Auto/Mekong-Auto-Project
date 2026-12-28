import { getSalesApi, SalesApiError } from './sales-api';
import type { PaginationMeta } from '../types';

export interface StaffConversionItem {
  salesStaffId: string;
  totalLeads: number;
  closedLeads: number;
  handedOverLeads: number;
  conversionRate: number | string | null;
}

export interface StaffConversionResult {
  items: StaffConversionItem[];
  meta: PaginationMeta;
}

export interface LeadClassificationBucket {
  classification: 'HOT' | 'WARM' | 'COLD';
  totalLeads: number;
  closedLeads: number;
  handedOverLeads: number;
  conversionRate: number | string | null;
}

export interface LeadClassificationAnalytics {
  from: string;
  to: string;
  totalLeads: number;
  totalClosedLeads: number;
  totalHandedOverLeads: number;
  overallConversionRate: number | string | null;
  classifications: LeadClassificationBucket[];
}

export interface RevenueSummary {
  from: string;
  to: string;
  totalContracts: number;
  completedContracts: number;
  totalContractValue: number | string;
  totalPaidAmount: number | string;
  contractsByStatus: Record<string, number>;
  revenueByStatus: Record<string, number | string>;
}

export interface ContractRevenueReport {
  from: string;
  to: string;
  currency: string;
  signedContractCount: number;
  signedContractValue: number | string;
}

export interface SalesReportPeriod {
  startIso: string;
  endExclusiveIso: string;
  endInclusiveIso: string;
}

export function buildSalesReportPeriod(from: string, through: string): SalesReportPeriod {
  const startMs = new Date(`${from}T00:00:00+07:00`).getTime();
  const nextDayMs = new Date(`${through}T00:00:00+07:00`).getTime() + 86_400_000;
  const endSecondUtc = new Date(`${through}T23:59:59+07:00`).toISOString();
  return {
    startIso: new Date(startMs).toISOString(),
    endExclusiveIso: new Date(nextDayMs).toISOString(),
    endInclusiveIso: endSecondUtc.replace('.000Z', '.999999Z'),
  };
}

export async function listStaffConversions(
  from: string,
  to: string,
  accessToken: string,
  page = 1,
): Promise<StaffConversionResult> {
  const params = new URLSearchParams({
    from,
    to,
    page: String(page),
    pageSize: '100',
    sort: 'totalLeads,desc',
  });
  const payload = await getSalesApi<StaffConversionItem[]>(
    'analytics/staff-conversion',
    accessToken,
    params,
  );
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError('Sales API trả về thống kê nhân viên không đúng cấu trúc mong đợi.');
  }
  return { items: payload.data, meta: payload.meta };
}

export async function getLeadClassification(
  from: string,
  to: string,
  accessToken: string,
): Promise<LeadClassificationAnalytics> {
  const params = new URLSearchParams({ from, to });
  const payload = await getSalesApi<LeadClassificationAnalytics>(
    'analytics/lead-classification',
    accessToken,
    params,
  );
  if (
    !payload.data ||
    typeof payload.data !== 'object' ||
    !Array.isArray(payload.data.classifications)
  ) {
    throw new SalesApiError('Sales API trả về phân loại Lead không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function getRevenueSummary(
  from: string,
  to: string,
  accessToken: string,
): Promise<RevenueSummary> {
  const params = new URLSearchParams({ from, to });
  const payload = await getSalesApi<RevenueSummary>(
    'analytics/revenue-summary',
    accessToken,
    params,
  );
  if (
    !payload.data ||
    typeof payload.data !== 'object' ||
    typeof payload.data.totalContracts !== 'number'
  ) {
    throw new SalesApiError('Sales API trả về tổng hợp doanh thu hợp đồng không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function getContractRevenueReport(
  from: string,
  to: string,
  accessToken: string,
): Promise<ContractRevenueReport> {
  const params = new URLSearchParams({ from, to });
  const payload = await getSalesApi<ContractRevenueReport>(
    'reports/contract-revenue',
    accessToken,
    params,
  );
  if (
    !payload.data ||
    typeof payload.data !== 'object' ||
    typeof payload.data.signedContractCount !== 'number'
  ) {
    throw new SalesApiError('Sales API trả về báo cáo giá trị hợp đồng đã ký không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
