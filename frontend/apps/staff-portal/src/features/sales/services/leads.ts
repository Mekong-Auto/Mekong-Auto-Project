import { getSalesApi, patchSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type {
  CreateLeadRequest,
  LeadAssignmentRequest,
  LeadListFilters,
  LeadResponse,
  PatchLeadRequest,
  LeadStatusUpdateRequest,
  PaginationMeta,
  LeadCustomerConversionRequest,
  LeadCustomerConversionPreview,
  LeadAssignmentResponse,
} from '../types';

export { SalesApiError } from './sales-api';

export interface LeadListResult {
  items: LeadResponse[];
  meta: PaginationMeta;
}

export async function listLeads(
  filters: LeadListFilters,
  accessToken: string,
): Promise<LeadListResult> {
  const params = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(filters.pageSize),
    sort: filters.sort,
  });
  if (filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.customerId) params.set('customerId', filters.customerId);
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

export async function listAllLeads(
  filters: LeadListFilters,
  accessToken: string,
): Promise<LeadListResult> {
  const firstPage = await listLeads({ ...filters, page: 1, pageSize: 100 }, accessToken);
  if (firstPage.meta.totalPages <= 1) return firstPage;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listLeads({ ...filters, page: index + 2, pageSize: 100 }, accessToken),
    ),
  );
  return {
    items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)],
    meta: firstPage.meta,
  };
}

export async function getLead(leadId: string, accessToken: string): Promise<LeadResponse> {
  const payload = await getSalesApi<LeadResponse>(
    `leads/${encodeURIComponent(leadId)}`,
    accessToken,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về Lead không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
export async function createLead(
  request: CreateLeadRequest,
  accessToken: string,
): Promise<LeadResponse> {
  const payload = await postSalesApi<LeadResponse>('leads', accessToken, request);
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về Lead vừa tạo không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function patchLead(
  leadId: string,
  request: PatchLeadRequest,
  accessToken: string,
): Promise<LeadResponse> {
  const payload = await patchSalesApi<LeadResponse>(
    `leads/${encodeURIComponent(leadId)}`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về Lead đã cập nhật không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function updateLeadStatus(
  leadId: string,
  request: LeadStatusUpdateRequest,
  accessToken: string,
): Promise<LeadResponse> {
  const payload = await patchSalesApi<LeadResponse>(
    `leads/${encodeURIComponent(leadId)}/status`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về trạng thái Lead không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function convertLeadToCustomer(
  leadId: string,
  accessToken: string,
  request: LeadCustomerConversionRequest,
): Promise<LeadResponse> {
  const payload = await postSalesApi<LeadResponse>(
    `leads/${encodeURIComponent(leadId)}/convert-to-customer`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError(
      'Sales API trả về kết quả chuyển đổi Lead không đúng cấu trúc mong đợi.',
    );
  }
  return payload.data;
}

export async function listLeadAssignees(
  accessToken: string,
): Promise<{ id: string; name: string }[]> {
  const payload = await getSalesApi<{ id: string; name: string }[]>('leads/assignees', accessToken);
  if (!Array.isArray(payload.data))
    throw new SalesApiError('Không tải được danh bạ nhân viên Sales.');
  return payload.data;
}

export async function getLeadCustomerMatches(leadId: string, accessToken: string) {
  const payload = await getSalesApi<LeadCustomerConversionPreview>(
    `leads/${encodeURIComponent(leadId)}/customer-matches`,
    accessToken,
  );
  if (
    !payload.data ||
    !Array.isArray(payload.data.matches) ||
    typeof payload.data.matchesRequireManager !== 'boolean'
  ) {
    throw new SalesApiError('Không tải được danh sách Customer phù hợp.');
  }
  return payload.data;
}

export async function listLeadAssignments(leadId: string, accessToken: string, page = 1) {
  const payload = await getSalesApi<LeadAssignmentResponse[]>(
    `leads/${encodeURIComponent(leadId)}/assignments`,
    accessToken,
    new URLSearchParams({ page: String(page), pageSize: '20' }),
  );
  if (!Array.isArray(payload.data) || !payload.meta)
    throw new SalesApiError('Không tải được lịch sử phân công.');
  return { items: payload.data, meta: payload.meta as PaginationMeta };
}

export async function assignLead(
  leadId: string,
  request: LeadAssignmentRequest,
  accessToken: string,
): Promise<LeadResponse> {
  const payload = await patchSalesApi<LeadResponse>(
    `leads/${encodeURIComponent(leadId)}/assignment`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về Lead đã phân công không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
