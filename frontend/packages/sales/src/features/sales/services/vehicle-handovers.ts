import { getSalesApi, getSalesApiFile, patchSalesApi, postMultipartSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type { CustomerHandoverResponse, PaginationMeta } from '../types';

export type HandoverStatus = 'DRAFT' | 'COMPLETED';

export type HandoverChecklistResult = Record<string, unknown> | unknown[];
const SIGNED_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_SIGNED_DOCUMENT_BYTES = 10 * 1024 * 1024;

export interface HandoverSignedDocument {
  id: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface HandoverResponse extends CustomerHandoverResponse {
  status: HandoverStatus;
  checklistResult?: HandoverChecklistResult | null;
  latestSignedDocument?: HandoverSignedDocument | null;
  updatedAt?: string | null;
}

export interface CreateHandoverRequest {
  handoverDate: string;
  odometerReading: number;
  checklistResult: HandoverChecklistResult;
}

export type UpdateHandoverRequest = Partial<CreateHandoverRequest>;

export interface HandoverListParams {
  page?: number;
  pageSize?: number;
  contractId?: string;
  vin?: string;
  status?: HandoverStatus;
}

export interface HandoverListResult {
  items: HandoverResponse[];
  meta: PaginationMeta | null;
}

export const HANDOVER_REQUEST_TIMEOUT_MS = 15_000;

export const HANDOVER_CONTRACT_NOT_SIGNED_MESSAGE = 'Hợp đồng chưa được ký và xác minh bản scan (VERIFIED).';

const HANDOVER_ERROR_MESSAGES: Record<string, string> = {
  INVALID_REQUEST:
    'Dữ liệu biên bản bàn giao không hợp lệ. Vui lòng kiểm tra lại ngày, ODO và checklist.',
  UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác trên hợp đồng hoặc biên bản bàn giao này.',
  CONTRACT_NOT_FOUND: 'Không tìm thấy hợp đồng liên quan.',
  HANDOVER_NOT_FOUND: 'Không tìm thấy biên bản bàn giao.',
  HANDOVER_ALREADY_EXISTS:
    'Hợp đồng đã có biên bản bàn giao với nội dung khác. Vui lòng tải lại biên bản hiện có.',
  HANDOVER_NOT_EDITABLE: 'Biên bản bàn giao đã hoàn tất và không thể chỉnh sửa.',
  HANDOVER_CONTRACT_NOT_SIGNED: HANDOVER_CONTRACT_NOT_SIGNED_MESSAGE,
  HANDOVER_SIGNED_DOCUMENT_REQUIRED: 'Cần tải lên bản scan biên bản đã ký trước khi hoàn tất bàn giao.',
  HANDOVER_SIGNED_DOCUMENT_NOT_FOUND: 'Không tìm thấy bản scan đã ký. Vui lòng tải lại biên bản.',
  CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE: 'Kho lưu bản scan đang tạm thời không khả dụng. Vui lòng thử lại sau.',
  CONTRACT_DOCUMENT_EMPTY: 'File bản scan đang trống.',
  CONTRACT_DOCUMENT_UNSUPPORTED_TYPE: 'Chỉ nhận file PDF, JPG hoặc PNG.',
  CONTRACT_DOCUMENT_INVALID: 'Nội dung file bản scan không hợp lệ hoặc sai định dạng.',
  CONTRACT_DOCUMENT_TOO_LARGE: 'Dung lượng file vượt quá 10 MB.',
  PAYLOAD_TOO_LARGE: 'Dung lượng file vượt quá 10 MB.',
  HANDOVER_CONTRACT_NOT_FULLY_PAID:
    'Hợp đồng chưa thanh toán đủ 100% giá trị nên chưa thể lập hoặc hoàn tất bàn giao xe.',
  HANDOVER_VIN_MISMATCH: 'VIN trên biên bản hoặc lượt giữ xe không khớp với hợp đồng.',
  HANDOVER_RESERVATION_MISSING: 'Hợp đồng chưa có lượt giữ VIN hợp lệ.',
  HANDOVER_RESERVATION_EXPIRED: 'Lượt giữ VIN của hợp đồng đã hết hạn.',
  HANDOVER_RESERVATION_CANCELLED: 'Lượt giữ VIN của hợp đồng đã bị hủy.',
  HANDOVER_ACCESSORIES_NOT_READY:
    'Phụ kiện trước bàn giao chưa hoàn tất xác nhận, thi công hoặc chưa đạt QC từ Workshop.',
  HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED:
    'Hợp đồng còn nghĩa vụ phụ kiện bắt buộc chưa được đáp ứng đầy đủ.',
  HANDOVER_PDI_DATA_MISSING: 'Xe chưa có kết quả kiểm tra PDI.',
  HANDOVER_PDI_NOT_PASSED: 'Xe chưa đạt kết quả kiểm tra PDI (PASSED).',
  VEHICLE_SERVICE_UNAVAILABLE:
    'Hệ thống tra cứu trạng thái PDI xe đang tạm gián đoạn. Vui lòng thử lại sau.',
  REQUEST_TIMEOUT:
    'Yêu cầu quá thời gian chờ phản hồi và chưa xác định kết quả ghi nhận. Vui lòng tải lại biên bản để kiểm tra trạng thái thực tế trước khi gửi lại.',
  NETWORK_ERROR:
    'Không thể kết nối tới Sales API. Vui lòng kiểm tra mạng và tải lại biên bản để đối chiếu kết quả.',
};

export function describeHandoverError(
  error: unknown,
  fallback = 'Không thể xử lý biên bản bàn giao xe.',
): string {
  if (error instanceof SalesApiError) {
    if (error.code && HANDOVER_ERROR_MESSAGES[error.code]) {
      return HANDOVER_ERROR_MESSAGES[error.code];
    }
    if (error.status === 401) return HANDOVER_ERROR_MESSAGES.UNAUTHORIZED;
    if (error.status === 403) return HANDOVER_ERROR_MESSAGES.FORBIDDEN;
    if (error.status === 408) return HANDOVER_ERROR_MESSAGES.REQUEST_TIMEOUT;
    if (error.status === 503) {
      return 'Dịch vụ tạm thời chưa khả dụng. Vui lòng thử lại sau.';
    }
    if (error.message.trim()) return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

function buildCreatePayload(input: CreateHandoverRequest): CreateHandoverRequest {
  return {
    handoverDate: input.handoverDate,
    odometerReading: input.odometerReading,
    checklistResult: input.checklistResult,
  };
}

function buildUpdatePayload(input: UpdateHandoverRequest): UpdateHandoverRequest {
  const payload: UpdateHandoverRequest = {};
  if (input.handoverDate !== undefined) payload.handoverDate = input.handoverDate;
  if (input.odometerReading !== undefined) payload.odometerReading = input.odometerReading;
  if (input.checklistResult !== undefined) payload.checklistResult = input.checklistResult;
  return payload;
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

export function isUnknownHandoverOutcome(error: unknown): boolean {
  if (error instanceof SalesApiError) {
    return (
      error.code === 'REQUEST_TIMEOUT' ||
      error.code === 'NETWORK_ERROR' ||
      error.status === 408 ||
      error.status === 0 ||
      error.status === 502 ||
      error.status === 504
    );
  }
  return error instanceof TypeError || (error instanceof Error && isAbortError(error));
}

function normalizeError(error: unknown, timedOut = false): SalesApiError {
  if (error instanceof SalesApiError) {
    return error;
  }
  if (timedOut || isAbortError(error)) {
    return new SalesApiError(HANDOVER_ERROR_MESSAGES.REQUEST_TIMEOUT, 408, 'REQUEST_TIMEOUT');
  }
  if (error instanceof TypeError) {
    return new SalesApiError(HANDOVER_ERROR_MESSAGES.NETWORK_ERROR, 0, 'NETWORK_ERROR');
  }
  return new SalesApiError(
    error instanceof Error && error.message ? error.message : 'Không thể xử lý biên bản bàn giao xe.',
  );
}

async function withTimeoutSignal<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs = HANDOVER_REQUEST_TIMEOUT_MS,
  externalSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await operation(controller.signal);
  } catch (error) {
    throw normalizeError(error, timedOut);
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function listVehicleHandovers(
  accessToken: string,
  params: HandoverListParams = {},
  signal?: AbortSignal,
  timeoutMs = HANDOVER_REQUEST_TIMEOUT_MS,
): Promise<HandoverListResult> {
  const query = new URLSearchParams();
  query.set('page', String(params.page ?? 1));
  query.set('pageSize', String(params.pageSize ?? 20));
  if (params.contractId) query.set('contractId', params.contractId);
  if (params.vin) query.set('vin', params.vin);
  if (params.status) query.set('status', params.status);

  const envelope = await withTimeoutSignal(
    (timeoutSignal) =>
      getSalesApi<HandoverResponse[]>('vehicle-handovers', accessToken, query, timeoutSignal),
    timeoutMs,
    signal,
  );
  if (!Array.isArray(envelope.data)) {
    throw new SalesApiError('Sales API trả về danh sách bàn giao không đúng cấu trúc mong đợi.');
  }
  return { items: envelope.data, meta: envelope.meta };
}

export async function getVehicleHandover(
  handoverId: string,
  accessToken: string,
  signal?: AbortSignal,
  timeoutMs = HANDOVER_REQUEST_TIMEOUT_MS,
): Promise<HandoverResponse> {
  const envelope = await withTimeoutSignal(
    (timeoutSignal) =>
      getSalesApi<HandoverResponse>(
        `vehicle-handovers/${encodeURIComponent(handoverId)}`,
        accessToken,
        undefined,
        timeoutSignal,
      ),
    timeoutMs,
    signal,
  );
  if (!envelope.data || typeof envelope.data !== 'object') {
    throw new SalesApiError('Sales API trả về chi tiết bàn giao không đúng cấu trúc mong đợi.');
  }
  return envelope.data;
}

export async function getVehicleHandoverByContract(
  contractId: string,
  accessToken: string,
  signal?: AbortSignal,
  timeoutMs = HANDOVER_REQUEST_TIMEOUT_MS,
): Promise<HandoverResponse | null> {
  const result = await listVehicleHandovers(
    accessToken,
    { contractId, page: 1, pageSize: 1 },
    signal,
    timeoutMs,
  );
  return result.items[0] ?? null;
}

export async function createVehicleHandover(
  contractId: string,
  input: CreateHandoverRequest,
  accessToken: string,
  timeoutMs = HANDOVER_REQUEST_TIMEOUT_MS,
): Promise<HandoverResponse> {
  const payload = buildCreatePayload(input);
  const envelope = await withTimeoutSignal(
    (timeoutSignal) =>
      postSalesApi<HandoverResponse>(
        `contracts/${encodeURIComponent(contractId)}/vehicle-handover`,
        accessToken,
        payload,
        { signal: timeoutSignal },
      ),
    timeoutMs,
  );
  if (!envelope.data || typeof envelope.data !== 'object') {
    throw new SalesApiError('Sales API trả về biên bản bàn giao không đúng cấu trúc mong đợi.');
  }
  return envelope.data;
}

export async function updateVehicleHandover(
  handoverId: string,
  input: UpdateHandoverRequest,
  accessToken: string,
  timeoutMs = HANDOVER_REQUEST_TIMEOUT_MS,
): Promise<HandoverResponse> {
  const payload = buildUpdatePayload(input);
  const envelope = await withTimeoutSignal(
    (timeoutSignal) =>
      patchSalesApi<HandoverResponse>(
        `vehicle-handovers/${encodeURIComponent(handoverId)}`,
        accessToken,
        payload,
        { signal: timeoutSignal },
      ),
    timeoutMs,
  );
  if (!envelope.data || typeof envelope.data !== 'object') {
    throw new SalesApiError('Sales API trả về biên bản bàn giao không đúng cấu trúc mong đợi.');
  }
  return envelope.data;
}

export async function completeVehicleHandover(
  handoverId: string,
  accessToken: string,
  timeoutMs = HANDOVER_REQUEST_TIMEOUT_MS,
): Promise<HandoverResponse> {
  const envelope = await withTimeoutSignal(
    (timeoutSignal) =>
      postSalesApi<HandoverResponse>(
        `vehicle-handovers/${encodeURIComponent(handoverId)}/complete`,
        accessToken,
        undefined,
        { signal: timeoutSignal },
      ),
    timeoutMs,
  );
  if (!envelope.data || typeof envelope.data !== 'object') {
    throw new SalesApiError('Sales API trả về biên bản bàn giao không đúng cấu trúc mong đợi.');
  }
  return envelope.data;
}

export function handoverSignedDocumentFileError(file: File): string | undefined {
  if (file.size === 0) return HANDOVER_ERROR_MESSAGES.CONTRACT_DOCUMENT_EMPTY;
  if (file.size > MAX_SIGNED_DOCUMENT_BYTES) return HANDOVER_ERROR_MESSAGES.CONTRACT_DOCUMENT_TOO_LARGE;
  if (!SIGNED_DOCUMENT_TYPES.includes(file.type)) return HANDOVER_ERROR_MESSAGES.CONTRACT_DOCUMENT_UNSUPPORTED_TYPE;
}

function signedDocumentPath(handoverId: string) {
  return `vehicle-handovers/${encodeURIComponent(handoverId)}/signed-document`;
}

export async function uploadHandoverSignedDocument(
  handoverId: string, file: File, accessToken: string,
): Promise<HandoverSignedDocument> {
  const error = handoverSignedDocumentFileError(file);
  if (error) throw new SalesApiError(error);
  const form = new FormData();
  form.append('file', file);
  const { data } = await withTimeoutSignal((signal) => postMultipartSalesApi<HandoverSignedDocument>(
    signedDocumentPath(handoverId), accessToken, new URLSearchParams(), form, signal,
  ), 60_000);
  if (!data || typeof data.id !== 'string' || !SIGNED_DOCUMENT_TYPES.includes(data.contentType)
    || !Number.isSafeInteger(data.sizeBytes) || data.sizeBytes <= 0 || data.sizeBytes > MAX_SIGNED_DOCUMENT_BYTES
    || !Number.isFinite(Date.parse(data.uploadedAt))) {
    throw new SalesApiError('Sales API trả về thông tin bản scan không hợp lệ.');
  }
  return data;
}

export function downloadHandoverSignedDocument(handoverId: string, accessToken: string): Promise<Blob> {
  return withTimeoutSignal((signal) => getSalesApiFile(
    signedDocumentPath(handoverId), accessToken, SIGNED_DOCUMENT_TYPES.join(','), SIGNED_DOCUMENT_TYPES, signal,
  ), 60_000);
}
