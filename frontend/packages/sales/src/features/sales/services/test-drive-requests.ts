import { getSalesApi, patchSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type {
  AssignCustomerTestDriveRequest,
  ConfirmCustomerTestDriveRequest,
  CustomerTestDriveRequestSalesResponse,
  PaginationMeta,
  RejectCustomerTestDriveRequest,
  SalesTestDriveRequestListFilters,
} from '../types';

export interface TestDriveRequestListResult {
  items: CustomerTestDriveRequestSalesResponse[];
  meta: PaginationMeta;
}

const KNOWN_ERROR_MESSAGES: Record<string, string> = {
  REQUEST_ALREADY_CONFIRMED:
    'Yêu cầu lái thử này đã được xác nhận trước đó (409). Vui lòng tải lại danh sách.',
  APPOINTMENT_ALREADY_LINKED:
    'Lịch lái thử này đã được liên kết với một yêu cầu khác (409). Vui lòng chọn lịch khác.',
  IDEMPOTENCY_KEY_CONFLICT:
    'Yêu cầu xác nhận bị trùng khóa thao tác hoặc khác dữ liệu (409). Vui lòng tải lại trang.',
  TEST_DRIVE_SLOT_CONFLICT:
    'Khung giờ hoặc xe lái thử đã có lịch trùng (409). Vui lòng chọn khung giờ hoặc VIN khác.',
  VIN_UNAVAILABLE:
    'Xe lái thử không sẵn sàng trong khung giờ đã chọn (409).',
  REQUEST_NOT_ASSIGNABLE:
    'Chỉ có thể phân công yêu cầu đang ở trạng thái Chờ xử lý.',
  REQUEST_NOT_CONFIRMABLE:
    'Chỉ có thể xác nhận yêu cầu đang ở trạng thái Chờ xử lý.',
  REQUEST_NOT_REJECTABLE:
    'Chỉ có thể từ chối yêu cầu đang ở trạng thái Chờ xử lý.',
  REJECTION_REASON_REQUIRED: 'Vui lòng nhập lý do từ chối.',
  CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND: 'Không tìm thấy yêu cầu lái thử hoặc bạn không có quyền truy cập.',
  LEAD_NOT_FOUND: 'Không tìm thấy Lead phù hợp để tạo lịch lái thử.',
  TEST_DRIVE_NOT_FOUND: 'Không tìm thấy lịch lái thử để liên kết.',
  APPOINTMENT_NOT_LINKABLE: 'Lịch lái thử được chọn không còn ở trạng thái Đã lên lịch.',
};

export function testDriveRequestErrorMessage(
  error: unknown,
  fallback = 'Không thể xử lý yêu cầu lái thử.',
): string {
  if (!(error instanceof SalesApiError)) {
    return error instanceof Error ? error.message : fallback;
  }
  if (error.code && KNOWN_ERROR_MESSAGES[error.code]) {
    return `${KNOWN_ERROR_MESSAGES[error.code]} (Mã lỗi: ${error.code})`;
  }
  if (error.status === 409) {
    return `Xung đột dữ liệu (HTTP 409): Yêu cầu đã được xử lý hoặc khung giờ/xe bị trùng. ${
      error.code ? `(Mã lỗi: ${error.code})` : ''
    }`.trim();
  }
  if (error.status === 403) {
    return 'Bạn không có quyền thực hiện thao tác này trên yêu cầu lái thử.';
  }
  return error.code ? `${error.message || fallback} (Mã lỗi: ${error.code})` : error.message || fallback;
}

export async function listTestDriveRequests(
  accessToken: string,
  filters: SalesTestDriveRequestListFilters = {},
): Promise<TestDriveRequestListResult> {
  const params = new URLSearchParams({
    page: String(filters.page ?? 1),
    pageSize: String(filters.pageSize ?? 50),
  });
  if (filters.status) params.set('status', filters.status);
  if (filters.assignedSalesStaffId) params.set('assignedSalesStaffId', filters.assignedSalesStaffId);
  if (filters.unassignedOnly) params.set('unassignedOnly', 'true');

  const payload = await getSalesApi<CustomerTestDriveRequestSalesResponse[]>(
    'test-drive-requests',
    accessToken,
    params,
  );
  if (!Array.isArray(payload.data) || !payload.meta || typeof payload.meta !== 'object') {
    throw new SalesApiError(
      'Sales API trả về danh sách yêu cầu lái thử không đúng cấu trúc mong đợi.',
    );
  }
  return { items: payload.data, meta: payload.meta };
}

export async function getTestDriveRequest(
  id: string,
  accessToken: string,
): Promise<CustomerTestDriveRequestSalesResponse> {
  const payload = await getSalesApi<CustomerTestDriveRequestSalesResponse>(
    `test-drive-requests/${encodeURIComponent(id)}`,
    accessToken,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về chi tiết yêu cầu lái thử không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function assignTestDriveRequest(
  id: string,
  request: AssignCustomerTestDriveRequest,
  accessToken: string,
): Promise<CustomerTestDriveRequestSalesResponse> {
  const payload = await patchSalesApi<CustomerTestDriveRequestSalesResponse>(
    `test-drive-requests/${encodeURIComponent(id)}/assignment`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về yêu cầu sau phân công không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function confirmTestDriveRequest(
  id: string,
  request: ConfirmCustomerTestDriveRequest,
  accessToken: string,
): Promise<CustomerTestDriveRequestSalesResponse> {
  const payload = await postSalesApi<CustomerTestDriveRequestSalesResponse>(
    `test-drive-requests/${encodeURIComponent(id)}/confirm`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về yêu cầu sau xác nhận không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function rejectTestDriveRequest(
  id: string,
  request: RejectCustomerTestDriveRequest,
  accessToken: string,
): Promise<CustomerTestDriveRequestSalesResponse> {
  const payload = await postSalesApi<CustomerTestDriveRequestSalesResponse>(
    `test-drive-requests/${encodeURIComponent(id)}/reject`,
    accessToken,
    request,
  );
  if (!payload.data || typeof payload.data !== 'object' || !('id' in payload.data)) {
    throw new SalesApiError('Sales API trả về yêu cầu sau từ chối không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
