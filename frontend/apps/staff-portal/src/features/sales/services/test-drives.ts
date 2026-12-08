import {
  getSalesApiBlob,
  getSalesApi,
  patchSalesApi,
  postMultipartSalesApi,
  postSalesApi,
  SalesApiError,
} from './sales-api';
import type {
  CreateTestDriveRequest,
  LicenseImageUploadResponse,
  PatchTestDriveRequest,
  PaginationMeta,
  TestDriveResponse,
  TestDriveStatus,
} from '../types';

export interface TestDriveListResult {
  items: TestDriveResponse[];
  meta: PaginationMeta;
}

export interface TestDriveListFilters {
  leadId?: string;
  status?: TestDriveStatus;
  from?: string;
  to?: string;
}

async function listTestDrivePage(
  filters: TestDriveListFilters,
  page: number,
  accessToken: string,
): Promise<TestDriveListResult> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: '100',
    sort: 'appointmentDate,desc',
  });
  if (filters.leadId) params.set('leadId', filters.leadId);
  if (filters.status) params.set('status', filters.status);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);

  const payload = await getSalesApi<TestDriveResponse[]>(
    'test-drives',
    accessToken,
    params,
  );
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError('Sales API trả về danh sách lịch lái thử không đúng cấu trúc mong đợi.');
  }
  return { items: payload.data, meta: payload.meta };
}

export async function listTestDrives(
  accessToken: string,
  filters: TestDriveListFilters = {},
): Promise<TestDriveListResult> {
  const firstPage = await listTestDrivePage(filters, 1, accessToken);
  if (firstPage.meta.totalPages <= 1) return firstPage;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listTestDrivePage(filters, index + 2, accessToken),
    ),
  );
  return {
    items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)],
    meta: firstPage.meta,
  };
}

export async function listLeadTestDrives(
  leadId: string,
  accessToken: string,
): Promise<TestDriveListResult> {
  return listTestDrives(accessToken, { leadId });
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

export async function patchTestDrive(
  id: string,
  request: PatchTestDriveRequest,
  accessToken: string,
): Promise<TestDriveResponse> {
  const payload = await patchSalesApi<TestDriveResponse>(
    `test-drives/${encodeURIComponent(id)}`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về lịch lái thử vừa cập nhật không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function uploadTestDriveLicenseImage(
  leadId: string,
  file: File,
  accessToken: string,
): Promise<LicenseImageUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  const payload = await postMultipartSalesApi<LicenseImageUploadResponse>(
    'test-drives/license-images',
    accessToken,
    new URLSearchParams({ leadId }),
    formData,
  );
  if (
    !payload.data ||
    typeof payload.data !== 'object' ||
    typeof payload.data.imageId !== 'string' ||
    typeof payload.data.licenseImageUrl !== 'string' ||
    (payload.data.contentType !== 'image/jpeg' && payload.data.contentType !== 'image/png') ||
    typeof payload.data.sizeBytes !== 'number'
  ) {
    throw new SalesApiError('Sales API trả về ảnh giấy phép lái xe không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function getTestDriveLicenseImage(
  leadId: string,
  licenseImageUrl: string,
  accessToken: string,
): Promise<Blob> {
  let url: URL;
  try {
    url = new URL(licenseImageUrl);
  } catch {
    throw new SalesApiError('Đường dẫn ảnh giấy phép lái xe không hợp lệ.');
  }
  const segments = url.pathname.split('/').filter(Boolean);
  const imageId = segments.pop();
  const imageLeadId = segments.pop();
  const namespace = segments.slice(-2);
  if (
    !imageId ||
    imageLeadId !== leadId ||
    namespace[0] !== 'test-drives' ||
    namespace[1] !== 'license-images'
  ) {
    throw new SalesApiError('Đường dẫn ảnh giấy phép lái xe không hợp lệ.');
  }

  return getSalesApiBlob(
    `test-drives/license-images/${encodeURIComponent(leadId)}/${encodeURIComponent(imageId)}`,
    accessToken,
  );
}

export async function updateTestDriveStatus(
  id: string,
  status: TestDriveStatus,
  accessToken: string,
): Promise<TestDriveResponse> {
  const payload = await patchSalesApi<TestDriveResponse>(
    `test-drives/${encodeURIComponent(id)}/status`,
    accessToken,
    { status },
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về trạng thái lịch lái thử không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function updateTestDriveFeedback(
  id: string,
  feedbackNotes: string,
  accessToken: string,
): Promise<TestDriveResponse> {
  const payload = await patchSalesApi<TestDriveResponse>(
    `test-drives/${encodeURIComponent(id)}/feedback`,
    accessToken,
    { feedbackNotes },
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về phản hồi lịch lái thử không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
