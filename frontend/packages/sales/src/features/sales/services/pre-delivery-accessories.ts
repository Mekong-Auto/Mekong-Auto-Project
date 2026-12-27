import { getSalesApi, patchSalesApi, postSalesApi, SalesApiError } from './sales-api';

export type PreDeliveryControlState =
  | 'DRAFT'
  | 'SUBMIT_PENDING'
  | 'SUBMITTED'
  | 'CANCEL_PENDING'
  | 'CANCELLED';

export interface WorkshopShortageItem {
  partNumber: string;
  partName?: string | null;
  missingQuantity: number;
  eta?: string | null;
}

export interface WorkshopConfirmationSummary {
  status: string;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
  estimatedStartAt?: string | null;
  estimatedCompletionAt?: string | null;
  reason?: string | null;
  advisorNotes?: string | null;
  scheduleChangeReason?: string | null;
  partsEta?: string | null;
  shortageItems?: WorkshopShortageItem[] | null;
}

export interface WorkshopSourcedPricingSummary {
  source?: string | null;
  pricingReference?: string | null;
  currency?: string | null;
  partsTotalAmount?: number | string | null;
  laborTotalAmount?: number | string | null;
  estimatedTotalAmount?: number | string | null;
  validUntil?: string | null;
  note?: string | null;
}

export interface WorkshopCancellationSummary {
  cancelOperationId?: string | null;
  outcome?: string | null;
  reason?: string | null;
}

export interface PreDeliveryAccessoryItem {
  salesItemId: string;
  executionStatus?: string | null;
  partNumber: string;
  itemName: string | null;
  quantityRequested: number;
  mandatoryBeforeHandover: boolean;
}

export interface PreDeliveryAccessoryResponse {
  id: string;
  contractId: string;
  salesCustomerId: string;
  ownerSalesStaffId: string;
  vin: string;
  vehicleModelId: number | null;
  vehicleVariantId: number | null;
  requestVersion: number;
  revision: number;
  workItemsHash: string;
  controlState: PreDeliveryControlState;
  submitOperationId: string | null;
  cancelOperationId: string | null;
  desiredCompletionAt: string | null;
  agreementReference: string;
  agreementMetadata: Record<string, unknown> | null;
  notes: string | null;
  lastEventSequence: number;
  workshopConfirmation: WorkshopConfirmationSummary | null;
  sourcedPricing: WorkshopSourcedPricingSummary | null;
  workshopExecutionStatus: string | null;
  mandatoryItemsCompleted: boolean | null;
  qcStatus: string | null;
  jobCardId: string | null;
  qcInspectionId: string | null;
  verifiedVersion: number | null;
  verifiedWorkItemsHash: string | null;
  workshopCompletedAt: string | null;
  qcInspectedAt: string | null;
  workshopCancellation: WorkshopCancellationSummary | null;
  handoverGateSatisfied: boolean;
  createdAt: string;
  updatedAt: string;
  items: PreDeliveryAccessoryItem[];
}

export interface PreDeliveryAccessoryItemPayload {
  partNumber: string;
  itemName?: string | null;
  quantityRequested: number;
  mandatoryBeforeHandover: boolean;
}

export interface CreatePreDeliveryAccessoryPayload {
  desiredCompletionAt?: string | null;
  agreementReference: string;
  notes?: string | null;
  items: PreDeliveryAccessoryItemPayload[];
}

export interface PatchPreDeliveryAccessoryPayload {
  desiredCompletionAt?: string | null;
  agreementReference?: string;
  notes?: string | null;
  items?: PreDeliveryAccessoryItemPayload[];
}

export async function listContractAccessoryInstallations(
  contractId: string,
  accessToken: string,
): Promise<PreDeliveryAccessoryResponse[]> {
  const response = await getSalesApi<PreDeliveryAccessoryResponse[]>(
    `contracts/${encodeURIComponent(contractId)}/accessory-installations`,
    accessToken,
  );
  return response.data;
}

export async function createAccessoryInstallation(
  contractId: string,
  accessToken: string,
  payload: CreatePreDeliveryAccessoryPayload,
): Promise<PreDeliveryAccessoryResponse> {
  const response = await postSalesApi<PreDeliveryAccessoryResponse>(
    `contracts/${encodeURIComponent(contractId)}/accessory-installations`,
    accessToken,
    payload,
  );
  return response.data;
}

export async function patchAccessoryInstallation(
  salesRequestId: string,
  accessToken: string,
  expectedRevision: number,
  payload: PatchPreDeliveryAccessoryPayload,
): Promise<PreDeliveryAccessoryResponse> {
  const params = new URLSearchParams({ expectedRevision: String(expectedRevision) });
  const response = await patchSalesApi<PreDeliveryAccessoryResponse>(
    `accessory-installations/${encodeURIComponent(salesRequestId)}`,
    accessToken,
    payload,
    { params },
  );
  return response.data;
}

export async function submitAccessoryInstallation(
  salesRequestId: string,
  accessToken: string,
  idempotencyKey: string,
): Promise<PreDeliveryAccessoryResponse> {
  const response = await postSalesApi<PreDeliveryAccessoryResponse>(
    `accessory-installations/${encodeURIComponent(salesRequestId)}/submit`,
    accessToken,
    undefined,
    { headers: { 'Idempotency-Key': idempotencyKey } },
  );
  return response.data;
}

export async function syncAccessoryInstallation(
  salesRequestId: string,
  accessToken: string,
): Promise<PreDeliveryAccessoryResponse> {
  const response = await postSalesApi<PreDeliveryAccessoryResponse>(
    `accessory-installations/${encodeURIComponent(salesRequestId)}/sync`,
    accessToken,
  );
  return response.data;
}

export function isAccessorySyncUnavailableError(error: unknown): boolean {
  if (error instanceof SalesApiError) {
    return (
      error.code === 'WORKSHOP_SERVICE_UNAVAILABLE' ||
      error.status === 502 ||
      error.status === 503 ||
      error.status === 504
    );
  }
  return error instanceof TypeError;
}

const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
const UNKNOWN_STATUS_LABEL = 'Trạng thái khác (chưa xác định)';

const vnDateTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VIETNAM_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour12: false,
});

export function formatAccessoryDateTime(
  value: string | null | undefined,
  emptyText = 'Chưa ghi nhận',
): string {
  if (!value) return emptyText;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return vnDateTimeFormatter.format(parsed);
}

const CONFIRMATION_STATUS_LABELS: Record<string, string> = {
  PENDING_REVIEW: 'Chờ Workshop xác nhận',
  PENDING: 'Chờ Workshop xác nhận',
  CONFIRMED: 'Workshop đã xác nhận',
  WAITING_PARTS: 'Đang chờ phụ tùng (WAITING_PARTS)',
  REVISION_REQUIRED: 'Yêu cầu điều chỉnh',
  REJECTED: 'Workshop từ chối',
  CANCELLED: 'Đã hủy',
};

const EXECUTION_STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Chưa bắt đầu',
  PENDING: 'Chờ thực hiện',
  SCHEDULED: 'Đã lên lịch',
  WAITING_PARTS: 'Đang chờ phụ tùng',
  IN_PROGRESS: 'Đang lắp đặt',
  COMPLETED: 'Đã hoàn tất lắp đặt',
  CANCELLED: 'Đã hủy',
};

const QC_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ kiểm tra QC',
  NOT_REQUIRED: 'Không yêu cầu QC',
  PASSED: 'Đạt QC',
  FAILED: 'Không đạt QC',
};

export function workshopConfirmationStatusLabel(status: string | null | undefined): string {
  if (!status) return 'Chưa có phản hồi';
  return CONFIRMATION_STATUS_LABELS[status] ?? UNKNOWN_STATUS_LABEL;
}

export function workshopExecutionStatusLabel(status: string | null | undefined): string {
  if (!status) return 'Chưa ghi nhận';
  return EXECUTION_STATUS_LABELS[status] ?? UNKNOWN_STATUS_LABEL;
}

export function workshopQcStatusLabel(status: string | null | undefined): string {
  if (!status) return 'Chưa kiểm tra';
  return QC_STATUS_LABELS[status] ?? UNKNOWN_STATUS_LABEL;
}

export function selectEffectiveAccessory(list: PreDeliveryAccessoryResponse[]): {
  active: PreDeliveryAccessoryResponse | null;
  hasCancelledOnly: boolean;
  effective: PreDeliveryAccessoryResponse | null;
} {
  const byLatest = (a: PreDeliveryAccessoryResponse, b: PreDeliveryAccessoryResponse) => {
    if (b.requestVersion !== a.requestVersion) return b.requestVersion - a.requestVersion;
    const updatedDiff = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    if (!Number.isNaN(updatedDiff) && updatedDiff !== 0) return updatedDiff;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  };

  const activeList = list.filter((item) => item.controlState !== 'CANCELLED');
  if (activeList.length > 0) {
    const active = [...activeList].sort(byLatest)[0] ?? null;
    return { active, hasCancelledOnly: false, effective: active };
  }

  const cancelledList = list.filter((item) => item.controlState === 'CANCELLED');
  const latestCancelled = cancelledList.length > 0 ? [...cancelledList].sort(byLatest)[0] ?? null : null;
  return {
    active: null,
    hasCancelledOnly: cancelledList.length > 0,
    effective: latestCancelled,
  };
}

export function accessoryErrorMessage(error: unknown): string {
  if (error instanceof SalesApiError) {
    switch (error.code) {
      case 'WORKSHOP_SERVICE_UNAVAILABLE':
        return 'Chưa đồng bộ được với Workshop (dịch vụ Workshop tạm thời không khả dụng).';
      case 'PRE_DELIVERY_ACCESSORY_REVISION_CONFLICT':
        return 'Yêu cầu phụ kiện đã được cập nhật ở nơi khác. Hãy tải lại trạng thái mới nhất rồi thử lại.';
      case 'PRE_DELIVERY_ACCESSORY_NOT_EDITABLE':
        return 'Chỉ có thể chỉnh sửa yêu cầu phụ kiện khi đang ở trạng thái Nháp.';
      case 'PRE_DELIVERY_ACCESSORY_NOT_SUBMITTABLE':
        return 'Yêu cầu phụ kiện hiện không ở trạng thái cho phép gửi Workshop.';
      case 'PRE_DELIVERY_ACCESSORY_NOT_SUBMITTED':
        return 'Yêu cầu phụ kiện chưa được gửi sang Workshop nên chưa thể đồng bộ.';
      case 'PRE_DELIVERY_ACCESSORY_ALREADY_EXISTS':
        return 'Hợp đồng này đã có yêu cầu lắp phụ kiện.';
      case 'WORKSHOP_ACK_MISMATCH':
      case 'WORKSHOP_INVALID_ACK':
        return 'Phản hồi tiếp nhận từ Workshop chưa khớp phiên bản hoặc phạm vi phụ kiện. Hãy bấm làm mới trạng thái để đối soát.';
      case 'WORKSHOP_SNAPSHOT_IDENTITY_MISMATCH':
      case 'WORKSHOP_SNAPSHOT_VERSION_MISMATCH':
      case 'WORKSHOP_WORK_ITEMS_HASH_MISMATCH':
      case 'WORKSHOP_SNAPSHOT_CONFLICT':
        return 'Dữ liệu đồng bộ từ Workshop chưa khớp phiên bản hoặc danh sách phụ kiện hiện tại.';
      case 'CONTRACT_CANCELLED':
        return 'Hợp đồng đã hủy nên không thể thao tác yêu cầu phụ kiện.';
      case 'HANDOVER_ALREADY_COMPLETED':
        return 'Xe đã hoàn tất bàn giao nên không thể thay đổi yêu cầu phụ kiện.';
      case 'IDEMPOTENCY_CONFLICT':
      case 'OPERATION_NOT_RETRYABLE':
        return 'Thao tác gửi trước đó đã có kết quả khác. Hãy làm mới trạng thái để kiểm tra.';
      default:
        return error.message;
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Không thể xử lý yêu cầu phụ kiện.';
}

export function handoverGateReasons(record: PreDeliveryAccessoryResponse): string[] {
  if (record.handoverGateSatisfied) return [];

  const reasons: string[] = [];
  if (record.controlState === 'DRAFT') {
    reasons.push('Yêu cầu phụ kiện đang ở trạng thái Nháp, chưa gửi sang Workshop.');
  } else if (record.controlState === 'SUBMIT_PENDING') {
    reasons.push('Yêu cầu đang chờ xác nhận gửi/đồng bộ với Workshop.');
  } else if (record.controlState === 'CANCEL_PENDING') {
    reasons.push('Yêu cầu đang chờ Workshop xử lý hủy.');
  } else if (record.controlState === 'CANCELLED') {
    reasons.push('Yêu cầu phụ kiện đã hủy (không tự miễn nghĩa vụ phụ kiện bắt buộc của hợp đồng).');
  } else {
    const confirmation = record.workshopConfirmation;
    if (!confirmation || confirmation.status !== 'CONFIRMED') {
      const statusText = confirmation?.status ? ` (${confirmation.status})` : '';
      reasons.push(`Workshop chưa xác nhận tiếp nhận/lịch lắp đặt${statusText}.`);
    }
    if (confirmation?.scheduleChangeReason) {
      reasons.push(`Lý do dời lịch: ${confirmation.scheduleChangeReason}.`);
    } else if (confirmation?.reason) {
      reasons.push(`Ghi chú trạng thái Workshop: ${confirmation.reason}.`);
    }
    if (confirmation?.shortageItems && confirmation.shortageItems.length > 0) {
      const skus = confirmation.shortageItems
        .map((s) => `${s.partNumber} (thiếu ${s.missingQuantity})`)
        .join(', ');
      reasons.push(`Thiếu phụ tùng: ${skus}.`);
    }
    if (record.workshopExecutionStatus !== 'COMPLETED') {
      const execText = record.workshopExecutionStatus ? ` (${record.workshopExecutionStatus})` : '';
      reasons.push(`Chưa hoàn tất lắp đặt tại Workshop${execText}.`);
    }
    if (record.mandatoryItemsCompleted === false) {
      reasons.push('Chưa hoàn tất đầy đủ các phụ kiện bắt buộc trước bàn giao.');
    }
    if (record.qcStatus !== 'PASSED') {
      const qcText = record.qcStatus ? ` (${record.qcStatus})` : '';
      reasons.push(`Chưa có kết quả QC đạt${qcText}.`);
    }
    if (!record.jobCardId || !record.qcInspectionId || !record.qcInspectedAt) {
      reasons.push('Thiếu tham chiếu Job Card hoặc phiếu kiểm tra QC từ Workshop.');
    }
    if (
      record.verifiedVersion !== record.requestVersion ||
      !record.verifiedWorkItemsHash || record.verifiedWorkItemsHash !== record.workItemsHash
    ) {
      reasons.push('Kết quả Workshop xác nhận chưa khớp phiên bản/phạm vi phụ kiện hiện tại.');
    }
  }

  if (reasons.length === 0) {
    reasons.push('BE chưa xác nhận đủ điều kiện bàn giao cho yêu cầu phụ kiện này.');
  }
  return reasons;
}
