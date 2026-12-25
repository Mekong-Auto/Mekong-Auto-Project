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

export async function listStaffConversions(
  from: string,
  to: string,
  accessToken: string,
): Promise<StaffConversionResult> {
  const params = new URLSearchParams({
    from,
    to,
    page: '1',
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
