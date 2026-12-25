import { getSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type {
  CreateLeadActivityRequest,
  LeadActivityResponse,
  PaginationMeta,
} from '../types';

export interface LeadActivityListResult {
  items: LeadActivityResponse[];
  meta: PaginationMeta;
}

async function listLeadActivityPage(
  leadId: string,
  page: number,
  accessToken: string,
): Promise<LeadActivityListResult> {
  const payload = await getSalesApi<LeadActivityResponse[]>(
    `leads/${encodeURIComponent(leadId)}/activities`,
    accessToken,
    new URLSearchParams({ page: String(page), pageSize: '100' }),
  );
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError('Sales API trả về dữ liệu hoạt động Lead không đúng cấu trúc mong đợi.');
  }
  return { items: payload.data, meta: payload.meta as PaginationMeta };
}

export async function listLeadActivities(
  leadId: string,
  accessToken: string,
): Promise<LeadActivityListResult> {
  const firstPage = await listLeadActivityPage(leadId, 1, accessToken);
  if (firstPage.meta.totalPages <= 1) return firstPage;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listLeadActivityPage(leadId, index + 2, accessToken),
    ),
  );
  return {
    items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)],
    meta: firstPage.meta,
  };
}

export async function createLeadActivity(
  leadId: string,
  activity: CreateLeadActivityRequest,
  accessToken: string,
): Promise<LeadActivityResponse> {
  const payload = await postSalesApi<LeadActivityResponse>(
    `leads/${encodeURIComponent(leadId)}/activities`,
    accessToken,
    activity,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về dữ liệu hoạt động vừa tạo không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
