import { getSalesApi, SalesApiError } from './sales-api';
import type { LeadListFilters, LeadResponse, PaginationMeta } from '../types';

export { SalesApiError } from './sales-api';

export interface LeadListResult {
  items: LeadResponse[];
  meta: PaginationMeta;
}

export async function listLeads(filters: LeadListFilters, accessToken: string): Promise<LeadListResult> {
  const params = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(filters.pageSize),
    sort: filters.sort,
  });
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.status) params.set('status', filters.status);
  if (filters.source) params.set('source', filters.source);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.overdue) params.set('overdue', 'true');

  const payload = await getSalesApi<LeadResponse[]>('leads', accessToken, params);
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError('Sales API trả về dữ liệu Leads không đúng cấu trúc mong đợi.');
  }

  return { items: payload.data, meta: payload.meta as PaginationMeta };
}
