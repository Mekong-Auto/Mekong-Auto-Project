import { getSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type { CreateQuotationRequest, PaginationMeta, QuotationResponse } from '../types';

export interface QuotationListResult {
  items: QuotationResponse[];
  meta: PaginationMeta;
}

async function listQuotationPage(
  leadId: string,
  page: number,
  accessToken: string,
): Promise<QuotationListResult> {
  const payload = await getSalesApi<QuotationResponse[]>(
    'quotations',
    accessToken,
    new URLSearchParams({ leadId, page: String(page), pageSize: '100', sort: 'createdAt,desc' }),
  );
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError('Sales API trả về danh sách báo giá không đúng cấu trúc mong đợi.');
  }
  return { items: payload.data, meta: payload.meta };
}

export async function listLeadQuotations(leadId: string, accessToken: string): Promise<QuotationListResult> {
  const firstPage = await listQuotationPage(leadId, 1, accessToken);
  if (firstPage.meta.totalPages <= 1) return firstPage;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listQuotationPage(leadId, index + 2, accessToken),
    ),
  );
  return {
    items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)],
    meta: firstPage.meta,
  };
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
