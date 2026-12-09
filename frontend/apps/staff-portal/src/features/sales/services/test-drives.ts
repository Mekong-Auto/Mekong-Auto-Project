import { getSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type { CreateTestDriveRequest, PaginationMeta, TestDriveResponse } from '../types';

export interface TestDriveListResult {
  items: TestDriveResponse[];
  meta: PaginationMeta;
}

async function listTestDrivePage(
  leadId: string,
  page: number,
  accessToken: string,
): Promise<TestDriveListResult> {
  const payload = await getSalesApi<TestDriveResponse[]>(
    'test-drives',
    accessToken,
    new URLSearchParams({ leadId, page: String(page), pageSize: '100', sort: 'appointmentDate,desc' }),
  );
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError('Sales API trả về danh sách lịch lái thử không đúng cấu trúc mong đợi.');
  }
  return { items: payload.data, meta: payload.meta };
}

export async function listLeadTestDrives(leadId: string, accessToken: string): Promise<TestDriveListResult> {
  const firstPage = await listTestDrivePage(leadId, 1, accessToken);
  if (firstPage.meta.totalPages <= 1) return firstPage;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listTestDrivePage(leadId, index + 2, accessToken),
    ),
  );
  return {
    items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)],
    meta: firstPage.meta,
  };
}

export async function createTestDrive(
  request: CreateTestDriveRequest,
  accessToken: string,
): Promise<TestDriveResponse> {
  const payload = await postSalesApi<TestDriveResponse>('test-drives', accessToken, request);
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về lịch lái thử vừa tạo không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
