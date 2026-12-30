import { getSalesApi, patchSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type { CreateQuotationRequest, PaginationMeta, QuotationResponse } from '../types';

export interface QuotationListResult {
  items: QuotationResponse[];
  meta: PaginationMeta;
}

function isAmount(value: unknown): value is number | string {
  if (typeof value !== 'number' && typeof value !== 'string') return false;
  return String(value).trim().length > 0 && Number.isFinite(Number(value));
}

function isQuotationResponse(value: unknown): value is QuotationResponse {
  if (!value || typeof value !== 'object') return false;
  const quotation = value as Record<string, unknown>;
  return (
    typeof quotation.id === 'string' &&
    typeof quotation.leadId === 'string' &&
    typeof quotation.salesStaffId === 'string' &&
    typeof quotation.quotationCode === 'string' &&
    typeof quotation.variantId === 'number' &&
    Number.isInteger(quotation.variantId) &&
    isAmount(quotation.basePrice) &&
    isAmount(quotation.discountAmount) &&
    isAmount(quotation.accessoriesAmount) &&
    isAmount(quotation.registrationFeeEstimated) &&
    isAmount(quotation.insuranceEstimated) &&
    isAmount(quotation.totalAmount) &&
    typeof quotation.requiresManagerApproval === 'boolean' &&
    ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED'].includes(String(quotation.approvalStatus)) &&
    typeof quotation.createdAt === 'string' &&
    typeof quotation.versionNo === 'number' &&
    Number.isInteger(quotation.versionNo) &&
    (quotation.validUntil === null || typeof quotation.validUntil === 'string')
  );
}

async function listQuotationPage(
  accessToken: string,
  page: number,
  leadId?: string,
  signal?: AbortSignal,
): Promise<QuotationListResult> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: '100',
    sort: 'createdAt,desc',
  });
  if (leadId) params.set('leadId', leadId);
  const payload = await getSalesApi<QuotationResponse[]>(
    'quotations',
    accessToken,
    params,
    signal,
  );
  if (
    !Array.isArray(payload.data) ||
    payload.data.some((quotation) => !isQuotationResponse(quotation)) ||
    !payload.meta ||
    typeof payload.meta !== 'object'
  ) {
    throw new SalesApiError('Sales API trả về danh sách báo giá không đúng cấu trúc mong đợi.');
  }
  return { items: payload.data, meta: payload.meta };
}

async function listAllQuotationPages(
  accessToken: string,
  leadId?: string,
  signal?: AbortSignal,
): Promise<QuotationListResult> {
  const firstPage = await listQuotationPage(accessToken, 1, leadId, signal);
  if (firstPage.meta.totalPages <= 1) return firstPage;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listQuotationPage(accessToken, index + 2, leadId, signal),
    ),
  );
  return {
    items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)],
    meta: firstPage.meta,
  };
}

export async function listQuotations(
  accessToken: string,
  signal?: AbortSignal,
): Promise<QuotationListResult> {
  return listAllQuotationPages(accessToken, undefined, signal);
}

export async function listLeadQuotations(leadId: string, accessToken: string): Promise<QuotationListResult> {
  return listAllQuotationPages(accessToken, leadId);
}

export async function getQuotation(id: string, accessToken: string): Promise<QuotationResponse> {
  const payload = await getSalesApi<QuotationResponse>(
    `quotations/${encodeURIComponent(id)}`,
    accessToken,
  );
  if (!isQuotationResponse(payload.data)) {
    throw new SalesApiError('Sales API trả về chi tiết báo giá không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export type PatchQuotationRequest = Partial<Omit<CreateQuotationRequest, 'leadId' | 'validUntil'> & { validUntil: string | null }>;

export async function updateDraftQuotation(id: string, request: PatchQuotationRequest, accessToken: string): Promise<QuotationResponse> {
  const { data } = await patchSalesApi<QuotationResponse>(`quotations/${encodeURIComponent(id)}`, accessToken, request);
  if (!isQuotationResponse(data) || data.id !== id || data.approvalStatus !== 'DRAFT') {
    throw new SalesApiError('Sales API trả về báo giá nháp không đúng cấu trúc mong đợi.');
  }
  return data;
}

export async function requestQuotationChanges(id: string, reason: string, accessToken: string): Promise<QuotationResponse> {
  const note = reason.trim();
  if (!note || note.length > 500) throw new SalesApiError('Nhập ghi chú điều chỉnh, tối đa 500 ký tự.');
  const { data } = await postSalesApi<QuotationResponse>(`quotations/${encodeURIComponent(id)}/request-changes`, accessToken, { reason: note });
  if (!isQuotationResponse(data) || data.id !== id || data.approvalStatus !== 'DRAFT' || !data.revisionNote) {
    throw new SalesApiError('Sales API trả về kết quả yêu cầu điều chỉnh không hợp lệ.');
  }
  return data;
}

export async function pendingQuotationCount(accessToken: string, signal?: AbortSignal): Promise<number> {
  const params = new URLSearchParams({ approvalStatus: 'PENDING', page: '1', pageSize: '1' });
  const { meta } = await getSalesApi<QuotationResponse[]>('quotations', accessToken, params, signal);
  if (typeof meta?.total !== 'number' || !Number.isSafeInteger(meta.total) || meta.total < 0) {
    throw new SalesApiError('Không đọc được số báo giá chờ duyệt.');
  }
  return meta.total;
}

export async function setQuotationPromotion(id: string, promotionId: string | null, accessToken: string): Promise<QuotationResponse> {
  const endpoint = promotionId ? 'apply-promotion' : 'remove-promotion';
  const { data } = await postSalesApi<QuotationResponse>(`quotations/${encodeURIComponent(id)}/${endpoint}`, accessToken,
    promotionId ? { promotionId } : undefined);
  if (!isQuotationResponse(data) || data.id !== id || data.approvalStatus !== 'DRAFT') {
    throw new SalesApiError('Sales API trả về dữ liệu khuyến mãi của báo giá không hợp lệ.');
  }
  return data;
}

export async function createQuotation(
  request: CreateQuotationRequest,
  accessToken: string,
): Promise<QuotationResponse> {
  const payload = await postSalesApi<QuotationResponse>('quotations', accessToken, request);
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về báo giá vừa tạo không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function submitQuotation(
  id: string,
  accessToken: string,
): Promise<QuotationResponse> {
  const payload = await postSalesApi<QuotationResponse>(
    `quotations/${encodeURIComponent(id)}/submit`,
    accessToken,
    {},
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về báo giá đã trình duyệt không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function approveQuotation(
  id: string,
  accessToken: string,
): Promise<QuotationResponse> {
  const payload = await postSalesApi<QuotationResponse>(
    `quotations/${encodeURIComponent(id)}/approve`,
    accessToken,
    {},
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về báo giá đã duyệt không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function rejectQuotation(
  id: string,
  reason: string,
  accessToken: string,
): Promise<QuotationResponse> {
  const payload = await postSalesApi<QuotationResponse>(
    `quotations/${encodeURIComponent(id)}/reject`,
    accessToken,
    { reason },
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về báo giá đã từ chối không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
