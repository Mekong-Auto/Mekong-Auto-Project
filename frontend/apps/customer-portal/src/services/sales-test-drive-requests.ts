import { ApiError, apiEndpoints } from '@mekong/api-client';

export type CustomerTestDriveRequestStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';

export type OfficialTestDriveStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface ConfirmedAppointmentSummary {
  status: OfficialTestDriveStatus | string;
  appointmentDate: string | null;
  vin: string | null;
}

export interface CustomerTestDriveRequest {
  id: string;
  requestCode: string;
  contactFullName: string;
  contactPhone: string;
  contactEmail: string | null;
  modelCode: string;
  trimId: string | null;
  trimName: string | null;
  preferredStartAt: string;
  preferredEndAt: string;
  location: string;
  note: string | null;
  status: CustomerTestDriveRequestStatus;
  rejectionReason: string | null;
  cancellationReason: string | null;
  confirmedAppointment: ConfirmedAppointmentSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCustomerTestDriveRequestPayload {
  fullName: string;
  phone: string;
  email?: string;
  modelCode: string;
  trimId?: string;
  trimName?: string;
  date: string;
  timeSlot: string;
  location: string;
  note?: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CustomerTestDriveRequestPage {
  items: CustomerTestDriveRequest[];
  meta: PaginationMeta;
}

export interface ListCustomerTestDriveRequestsParams {
  page?: number;
  pageSize?: number;
  status?: CustomerTestDriveRequestStatus;
}

export class SalesCustomerRequestError extends ApiError {
  constructor(
    status: number,
    public readonly code: string | undefined,
    message: string,
    details?: unknown,
  ) {
    super(status, message, details);
    this.name = 'SalesCustomerRequestError';
  }
}

const REQUEST_TIMEOUT_MS = 15_000;

const SALES_ERROR_MESSAGES: Record<string, string> = {
  IDEMPOTENCY_KEY_REQUIRED: 'Thiếu mã chống gửi trùng (Idempotency-Key). Vui lòng thử lại.',
  VALIDATION_ERROR: 'Thông tin yêu cầu chưa hợp lệ. Vui lòng kiểm tra lại các trường đã nhập.',
  INVALID_REQUEST: 'Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin.',
  UNAUTHORIZED: 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Chỉ tài khoản khách hàng (CUSTOMER) mới được thực hiện thao tác này.',
  IDEMPOTENCY_KEY_CONFLICT:
    'Mã giao dịch vừa được dùng cho nội dung khác. Vui lòng kiểm tra lại danh sách lịch lái thử hoặc tạo yêu cầu mới.',
  PREFERRED_TIME_IN_PAST: 'Ngày hoặc khung giờ lái thử phải nằm trong tương lai.',
  INVALID_PREFERRED_TIME_RANGE: 'Khung giờ lái thử mong muốn không hợp lệ.',
  FEATURE_REALIGNING_IN_PROGRESS:
    'Tính năng đăng ký lái thử đang được bảo trì/cập nhật. Vui lòng thử lại sau ít phút.',
  CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND: 'Không tìm thấy yêu cầu lái thử.',
  REQUEST_NOT_FOUND: 'Không tìm thấy yêu cầu lái thử.',
  REQUEST_NOT_CANCELLABLE: 'Yêu cầu này không còn ở trạng thái chờ xác nhận nên không thể hủy.',
  REQUEST_STATUS_CONFLICT:
    'Trạng thái yêu cầu vừa được đại lý cập nhật. Vui lòng tải lại để xem trạng thái mới nhất.',
  REQUEST_ALREADY_CONFIRMED: 'Yêu cầu đã được đại lý xác nhận lịch chính thức nên không thể hủy tại đây.',
  REQUEST_ALREADY_CANCELLED: 'Yêu cầu lái thử đã được hủy trước đó.',
  REQUEST_ALREADY_REJECTED: 'Yêu cầu lái thử đã bị từ chối trước đó.',
};

export function describeSalesTestDriveError(error: unknown, fallback: string): string {
  if (error instanceof SalesCustomerRequestError) {
    if (error.code && SALES_ERROR_MESSAGES[error.code]) {
      return SALES_ERROR_MESSAGES[error.code];
    }
    if (error.status === 408) {
      return 'Kết nối quá thời gian chờ. Bạn có thể bấm "Kiểm tra lại yêu cầu" để đối soát bằng mã giao dịch cũ.';
    }
    if (error.status === 0) {
      return 'Mất kết nối tới máy chủ Sales. Bạn có thể bấm "Kiểm tra lại yêu cầu" để thử lại an toàn.';
    }
    if (error.status === 401) return SALES_ERROR_MESSAGES.UNAUTHORIZED;
    if (error.status === 403) return SALES_ERROR_MESSAGES.FORBIDDEN;
    if (error.status === 409) {
      return error.message.trim() || SALES_ERROR_MESSAGES.REQUEST_STATUS_CONFLICT;
    }
    if (error.status === 503) return SALES_ERROR_MESSAGES.FEATURE_REALIGNING_IN_PROGRESS;
    if (error.message.trim()) return error.message;
  }
  if (error instanceof ApiError) {
    if (error.status === 401) return SALES_ERROR_MESSAGES.UNAUTHORIZED;
    if (error.status === 403) return SALES_ERROR_MESSAGES.FORBIDDEN;
    if (error.status === 503) return SALES_ERROR_MESSAGES.FEATURE_REALIGNING_IN_PROGRESS;
    if (error.status === 0) return 'Không kết nối được tới máy chủ Sales.';
  }
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

function salesBaseUrl(): string {
  return (apiEndpoints.sales || '').replace(/\/+$/, '');
}

async function requestSalesJson<T>(
  path: string,
  accessToken: string,
  init: {
    method: 'GET' | 'POST';
    body?: unknown;
    idempotencyKey?: string;
  },
): Promise<{ data: T; meta?: PaginationMeta }> {
  if (!accessToken || accessToken.startsWith('demo.')) {
    throw new SalesCustomerRequestError(401, 'UNAUTHORIZED', SALES_ERROR_MESSAGES.UNAUTHORIZED);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${accessToken}`,
  };
  if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (init.idempotencyKey) {
    headers['Idempotency-Key'] = init.idempotencyKey;
  }

  try {
    const response = await fetch(`${salesBaseUrl()}${path}`, {
      method: init.method,
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    const rawText = await response.text();
    let parsed: { data?: T; meta?: PaginationMeta; code?: string; message?: string } | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as { data?: T; meta?: PaginationMeta; code?: string; message?: string }) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const code = typeof parsed?.code === 'string' ? parsed.code : undefined;
      const msg =
        (code && SALES_ERROR_MESSAGES[code]) ||
        (typeof parsed?.message === 'string' && parsed.message.trim() ? parsed.message : undefined) ||
        `Lỗi HTTP ${response.status}`;
      throw new SalesCustomerRequestError(response.status, code, msg, parsed ?? rawText);
    }

    if (!parsed || parsed.data === undefined) {
      throw new SalesCustomerRequestError(502, 'INVALID_RESPONSE', 'Phản hồi từ Sales API không đúng định dạng.');
    }
    return { data: parsed.data, meta: parsed.meta };
  } catch (err) {
    if (err instanceof SalesCustomerRequestError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new SalesCustomerRequestError(
        408,
        'REQUEST_TIMEOUT',
        'Yêu cầu quá thời gian chờ phản hồi từ máy chủ Sales.',
      );
    }
    throw new SalesCustomerRequestError(0, 'NETWORK_ERROR', 'Không kết nối được tới máy chủ Sales.');
  } finally {
    clearTimeout(timer);
  }
}

export async function createCustomerTestDriveRequest(
  payload: CreateCustomerTestDriveRequestPayload,
  idempotencyKey: string,
  accessToken: string,
): Promise<CustomerTestDriveRequest> {
  if (!idempotencyKey.trim()) {
    throw new SalesCustomerRequestError(400, 'IDEMPOTENCY_KEY_REQUIRED', SALES_ERROR_MESSAGES.IDEMPOTENCY_KEY_REQUIRED);
  }
  const body: Record<string, string> = {
    fullName: payload.fullName.trim(),
    phone: payload.phone.trim(),
    modelCode: payload.modelCode.trim(),
    date: payload.date.trim(),
    timeSlot: payload.timeSlot.trim(),
    location: payload.location.trim(),
  };
  if (payload.email?.trim()) body.email = payload.email.trim();
  if (payload.trimId?.trim()) body.trimId = String(payload.trimId).trim();
  if (payload.trimName?.trim()) body.trimName = payload.trimName.trim();
  if (payload.note?.trim()) body.note = payload.note.trim();

  const { data } = await requestSalesJson<CustomerTestDriveRequest>(
    '/api/v1/sales/me/test-drive-requests',
    accessToken,
    { method: 'POST', body, idempotencyKey: idempotencyKey.trim() },
  );
  return data;
}

export async function listCustomerTestDriveRequests(
  accessToken: string,
  params: ListCustomerTestDriveRequestsParams = {},
): Promise<CustomerTestDriveRequestPage> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (params.status) {
    query.set('status', params.status);
  }
  const { data, meta } = await requestSalesJson<CustomerTestDriveRequest[]>(
    `/api/v1/sales/me/test-drive-requests?${query.toString()}`,
    accessToken,
    { method: 'GET' },
  );
  const items = Array.isArray(data) ? data : [];
  return {
    items,
    meta: meta ?? { page, pageSize, total: items.length, totalPages: Math.max(1, Math.ceil(items.length / pageSize)) },
  };
}

export async function getCustomerTestDriveRequest(
  id: string,
  accessToken: string,
): Promise<CustomerTestDriveRequest> {
  const { data } = await requestSalesJson<CustomerTestDriveRequest>(
    `/api/v1/sales/me/test-drive-requests/${encodeURIComponent(id)}`,
    accessToken,
    { method: 'GET' },
  );
  return data;
}

export async function cancelCustomerTestDriveRequest(
  id: string,
  reason: string | undefined,
  accessToken: string,
): Promise<CustomerTestDriveRequest> {
  const body = reason?.trim() ? { reason: reason.trim() } : {};
  const { data } = await requestSalesJson<CustomerTestDriveRequest>(
    `/api/v1/sales/me/test-drive-requests/${encodeURIComponent(id)}/cancel`,
    accessToken,
    { method: 'POST', body },
  );
  return data;
}

const hcmDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const hcmDateViFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const hcmTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function hcmDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return hcmDateFormatter.format(d);
}

export function formatHcmDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return hcmDateViFormatter.format(d);
}

export function formatHcmTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return hcmTimeFormatter.format(d);
}

export function formatHcmDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${formatHcmTime(iso)} · ${formatHcmDate(iso)}`;
}
