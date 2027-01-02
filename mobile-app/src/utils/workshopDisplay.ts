import type { WorkshopJobTask, WorkshopVehicleLifecycleEvent } from '../services/workshopIntakeService';
import type { JobCardStatus, JobTaskApprovalStatus, JobTaskStatus, RecallRemedyType } from '../types/database';

const cardStatusLabels: Record<JobCardStatus, string> = {
  DRAFT: 'Bản nháp',
  INTAKE: 'Đã tiếp nhận',
  INSPECTING: 'Đang kiểm tra',
  QUOTED: 'Đã báo giá',
  CUSTOMER_APPROVED: 'Khách đã duyệt',
  IN_PROGRESS: 'Đang thực hiện',
  WAITING_PARTS: 'Chờ phụ tùng',
  QC_PENDING: 'Chờ kiểm tra chất lượng',
  QC_PASSED: 'Đã đạt kiểm tra chất lượng',
  INSPECTION_COMPLETED: 'Hoàn tất kiểm tra',
  PAYMENT_PENDING: 'Chờ thanh toán',
  COMPLETED: 'Đã hoàn thành',
  CLOSED: 'Đã đóng phiếu',
  CANCELLED: 'Đã hủy phiếu',
};

const taskStatusLabels: Record<JobTaskStatus, string> = {
  PENDING: 'Chờ xử lý',
  DISPATCHED: 'Đã điều phối',
  IN_PROGRESS: 'Đang thực hiện',
  PAUSED: 'Tạm dừng',
  FINISHED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
};

const appointmentStatusLabels: Record<string, string> = {
  PENDING_CONFIRMATION: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  ARRIVED: 'Đã đến xưởng',
  CANCELLED: 'Đã hủy',
  NO_SHOW: 'Không đến',
  BOOKED: 'Đã đặt lịch',
  RESCHEDULED: 'Đã đổi lịch',
};

const receptionStatusLabels: Record<string, string> = {
  WAITING: 'Đang chờ khoang',
  CHECKING: 'Đang kiểm tra',
  RECEIVED: 'Đã nhận bàn giao',
  CANCELLED: 'Đã hủy tiếp nhận',
};

const receptionItemTypeLabels: Record<string, string> = {
  DIAGNOSTIC: 'Kiểm tra / Chẩn đoán',
  MAINTENANCE: 'Bảo dưỡng định kỳ',
  MAINTENANCE_PACKAGE: 'Gói bảo dưỡng định kỳ',
  OPERATION: 'Hạng mục tiêu chuẩn',
  REPAIR: 'Sửa chữa chung',
  PARTS: 'Phụ tùng thay thế',
  OUT_OF_SCOPE: 'Ngoài phạm vi tiêu chuẩn',
  RECALL: 'Triệu hồi hãng',
  ACCESSORY: 'Lắp đặt phụ kiện',
  INSPECTION: 'Gói kiểm tra kỹ thuật',
  BODY_PAINT: 'Đồng sơn',
};

const warrantyReasonLabels: Record<string, string> = {
  ELIGIBLE: 'Đủ điều kiện áp dụng bảo hành chính hãng.',
  WARRANTY_NOT_CONFIGURED: 'Xe chưa được thiết lập mốc bảo hành chính hãng.',
  WARRANTY_EXPIRED: 'Đã quá thời hạn bảo hành chính hãng.',
  WARRANTY_KM_EXCEEDED: 'Số km hiện tại đã vượt giới hạn bảo hành hãng.',
  CURRENT_MILEAGE_UNAVAILABLE: 'Chưa có số km hiện tại để đối chiếu điều kiện bảo hành.',
};

const serviceTypeLabels: Record<string, string> = {
  PERIODIC_MAINTENANCE: 'Bảo dưỡng định kỳ',
  MAINTENANCE: 'Bảo dưỡng định kỳ',
  GENERAL_REPAIR: 'Sửa chữa chung',
  REPAIR: 'Sửa chữa chung',
  BODY_PAINT: 'Đồng sơn',
  RECALL_SERVICE: 'Triệu hồi hãng',
  RECALL: 'Triệu hồi hãng',
  WARRANTY_CLAIM: 'Bảo hành chính hãng',
  WARRANTY: 'Bảo hành chính hãng',
  INSPECTION_PACKAGE: 'Gói kiểm tra kỹ thuật',
  INSPECTION: 'Gói kiểm tra kỹ thuật',
};

const taskApprovalLabels: Record<JobTaskApprovalStatus, string> = {
  NOT_REQUIRED: 'Không cần duyệt riêng',
  PENDING_APPROVAL: 'Chờ khách duyệt',
  APPROVED: 'Khách đã duyệt',
  REJECTED: 'Khách từ chối',
};

const recallRemedyLabels: Record<RecallRemedyType, string> = {
  REPLACE_ALL: 'Thay thế miễn phí — không cần kiểm tra trước',
  INSPECT_AND_REPLACE: 'Kiểm tra theo checklist hãng, thay nếu đạt tiêu chí',
  SOFTWARE_UPDATE: 'Cập nhật phần mềm điều khiển miễn phí',
  INSPECT_ONLY: 'Kiểm tra theo checklist hãng và ghi nhận kết quả',
};

const LOCKED_JOB_CARD_STATUSES = new Set([
  'QUOTED',
  'PAYMENT_PENDING',
  'INSPECTION_COMPLETED',
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
]);

export const TERMINAL_JOB_CARD_STATUSES = new Set([
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
  'INSPECTION_COMPLETED',
]);

export const TECHNICIAN_EDITABLE_NOTE_CARD_STATUSES = new Set([
  'INTAKE',
  'INSPECTING',
  'IN_PROGRESS',
  'WAITING_PARTS',
]);

export function isOpenJobCardStatus(status?: string | null): boolean {
  if (!status) return false;
  return !TERMINAL_JOB_CARD_STATUSES.has(status.trim().toUpperCase());
}

export function canTechnicianEditTaskNotes(task: {
  status: JobTaskStatus;
  job_card_status?: string;
}): boolean {
  if (task.status === 'CANCELLED' || task.status === 'FINISHED') return false;
  return !task.job_card_status || TECHNICIAN_EDITABLE_NOTE_CARD_STATUSES.has(task.job_card_status);
}

export function cardStatusLabel(status: string) {
  return Object.hasOwn(cardStatusLabels, status) ? cardStatusLabels[status as JobCardStatus] : status;
}

export function taskStatusLabel(status: string) {
  return Object.hasOwn(taskStatusLabels, status) ? taskStatusLabels[status as JobTaskStatus] : status;
}

export function appointmentStatusLabel(status: string) {
  return Object.hasOwn(appointmentStatusLabels, status) ? appointmentStatusLabels[status] : status;
}

export function receptionStatusLabel(status: string) {
  return Object.hasOwn(receptionStatusLabels, status) ? receptionStatusLabels[status] : status;
}

export function receptionItemTypeLabel(itemType?: string | null) {
  if (!itemType) return '';
  const key = itemType.trim().toUpperCase();
  return Object.hasOwn(receptionItemTypeLabels, key) ? receptionItemTypeLabels[key] : itemType;
}

export function serviceTypeLabel(serviceType?: string | null) {
  if (!serviceType) return '';
  const key = serviceType.trim().toUpperCase();
  return Object.hasOwn(serviceTypeLabels, key) ? serviceTypeLabels[key] : serviceType;
}

export function taskApprovalLabel(status?: string | null) {
  if (!status) return '';
  return Object.hasOwn(taskApprovalLabels, status) ? taskApprovalLabels[status as JobTaskApprovalStatus] : status;
}

export function recallRemedyLabel(remedyType?: string | null) {
  if (!remedyType) return 'Liên hệ cố vấn để biết xe thuộc diện thay thế hay kiểm tra trước.';
  return Object.hasOwn(recallRemedyLabels, remedyType)
    ? recallRemedyLabels[remedyType as RecallRemedyType]
    : remedyType;
}

export function warrantyReasonLabel(reason?: string | null, omitWhenEligible = false): string | null {
  if (!reason) return null;
  const trimmed = reason.trim();
  if (!trimmed) return null;
  const key = trimmed.toUpperCase();
  if (omitWhenEligible && key === 'ELIGIBLE') return null;
  return Object.hasOwn(warrantyReasonLabels, key) ? warrantyReasonLabels[key] : trimmed;
}

function formatDurationMinutes(totalMinutes: number): string {
  const mins = Math.max(1, Math.round(totalMinutes));
  if (mins < 60) return `${mins} phút`;
  if (mins < 1440) {
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hours} giờ ${remMins} phút` : `${hours} giờ`;
  }
  const days = Math.floor(mins / 1440);
  const remHours = Math.floor((mins % 1440) / 60);
  return remHours > 0 ? `${days} ngày ${remHours} giờ` : `${days} ngày`;
}

export function punctualityLabel(
  punctualityStatus?: string | null,
  earlyMinutes?: number | null,
  lateMinutes?: number | null,
): string | null {
  if (!punctualityStatus) return null;
  if (punctualityStatus === 'ON_TIME') return 'Đúng giờ';
  if (punctualityStatus === 'EARLY') {
    return typeof earlyMinutes === 'number' && earlyMinutes > 0
      ? `Đến sớm ${formatDurationMinutes(earlyMinutes)}`
      : 'Đến sớm';
  }
  if (punctualityStatus === 'LATE') {
    return typeof lateMinutes === 'number' && lateMinutes > 0
      ? `Đến trễ ${formatDurationMinutes(lateMinutes)}`
      : 'Đến trễ';
  }
  return punctualityStatus;
}

export function getTechnicianTaskBlockReason(task: {
  status: JobTaskStatus;
  approval_status?: JobTaskApprovalStatus;
  job_card_status?: string;
  bay_id?: number | null;
}): string | null {
  if (task.status === 'CANCELLED') {
    return 'Hạng mục đã bị hủy, không thể thao tác.';
  }
  if (task.job_card_status && LOCKED_JOB_CARD_STATUSES.has(task.job_card_status)) {
    if (task.job_card_status === 'QUOTED') {
      return 'Phiếu đang chờ khách duyệt báo giá, tạm khóa cập nhật hạng mục.';
    }
    return `Phiếu đang ở trạng thái "${cardStatusLabel(task.job_card_status)}", không thể cập nhật hạng mục.`;
  }
  if (task.approval_status === 'PENDING_APPROVAL') {
    return 'Hạng mục phát sinh đang chờ khách hàng phê duyệt trước khi thực hiện.';
  }
  if (task.approval_status === 'REJECTED') {
    return 'Khách hàng đã từ chối hạng mục này, không thể thực hiện.';
  }
  if (task.status !== 'FINISHED' && task.bay_id === null) {
    return 'Hạng mục chưa được Quản đốc gán khoang xưởng, chưa thể bắt đầu hoặc hoàn thành.';
  }
  return null;
}

export const FUEL_LEVELS = [
  { label: '1/4', percent: 25, value: 'QUARTER' },
  { label: '1/2', percent: 50, value: 'HALF' },
  { label: '3/4', percent: 75, value: 'THREE_QUARTER' },
  { label: 'Đầy bình', percent: 100, value: 'FULL' },
];

export function fuelLabel(value?: string) {
  if (value === 'EMPTY') return 'Hết xăng';
  return FUEL_LEVELS.find((level) => level.value === value)?.label ?? value ?? '—';
}

export function describeAssignment(tasks: Pick<WorkshopJobTask, 'technicianId'>[] | null) {
  if (!tasks) return 'Chưa tải được thông tin phân công. Mở lại phiếu để kiểm tra.';
  if (!tasks.length) return 'Chưa có hạng mục. Quản đốc cần thêm hạng mục và giao cho kỹ thuật viên.';
  const assigned = tasks.filter((task) => task.technicianId).length;
  if (!assigned) return 'Chờ Quản đốc phân công. Hạng mục sẽ hiện trong danh sách của kỹ thuật viên được giao.';
  return `Đã giao ${assigned}/${tasks.length} hạng mục cho kỹ thuật viên.`;
}

export function parseWorkshopTaskPage(input: string, pageCount: number) {
  if (!/^\d+$/.test(input.trim())) return undefined;
  const page = Number(input);
  return page >= 1 && page <= pageCount ? page - 1 : undefined;
}

const lifecycleEventTypeLabels: Record<string, string> = {
  SALES_DELIVERY_SYNC: 'Bàn giao xe mới',
  PRE_DELIVERY_ACCESSORY: 'Phụ kiện trước giao',
  OWNERSHIP_TRANSFER: 'Chuyển chủ sở hữu',
  APPOINTMENT: 'Lịch hẹn dịch vụ',
  JOB_CARD: 'Lệnh sửa chữa',
  RECALL_CAMPAIGN: 'Triệu hồi hãng',
  WARRANTY_CLAIM: 'Hồ sơ bảo hành',
  WARRANTY_RETURNED_PART: 'Phụ tùng thu hồi',
};

const lifecycleEventShortLabels: Record<string, string> = {
  SALES_DELIVERY_SYNC: 'Bàn giao',
  PRE_DELIVERY_ACCESSORY: 'Phụ kiện',
  OWNERSHIP_TRANSFER: 'Chuyển chủ',
  APPOINTMENT: 'Lịch hẹn',
  JOB_CARD: 'Sửa chữa',
  RECALL_CAMPAIGN: 'Triệu hồi',
  WARRANTY_CLAIM: 'Bảo hành',
  WARRANTY_RETURNED_PART: 'Phụ tùng',
};

const lifecycleStatusLabels: Record<string, string> = {
  DELIVERED: 'Đã bàn giao',
  SYNCED: 'Đã đồng bộ',
  APPLIED: 'Đã đồng bộ',
  TRANSFERRED: 'Đã chuyển chủ',
  COMPLETED: 'Đã hoàn tất',
  RESOLVED: 'Đã xử lý',
  OPEN: 'Đang mở',
  PENDING: 'Đang chờ',
  NOT_STARTED: 'Chưa xử lý',
  IN_PROGRESS: 'Đang thực hiện',
  WAITING_PARTS: 'Chờ phụ tùng',
  SCHEDULED: 'Đã lên lịch',
  SHORTAGE_DELAYED: 'Thiếu hàng · dời lịch',
  REVISION_REQUESTED: 'Yêu cầu chỉnh sửa',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
  CUSTOMER_DECLINED: 'Khách từ chối',
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Đã gửi hãng',
  APPROVED: 'Đã duyệt',
  PENDING_APPROVAL: 'Chờ phê duyệt',
  PAID: 'Đã chi trả',
  CLOSED: 'Đã đóng hồ sơ',
  INVITED: 'Đã mời triệu hồi',
  RETURNED: 'Đã thu hồi',
  PENDING_RETURN: 'Chờ thu hồi',
  RECEIVED_AT_WAREHOUSE: 'Kho đã nhận phụ tùng',
  SHIPPED: 'Đã gửi hãng',
  SHIPPED_TO_OEM: 'Đã gửi về hãng',
  SCRAPPED: 'Đã thanh lý / hủy bỏ',
};

const billingModeLabels: Record<string, string> = {
  CUSTOMER_PAY: 'Khách thanh toán',
  WARRANTY_ONLY: 'Bảo hành hãng',
  RECALL_ONLY: 'Triệu hồi miễn phí',
  MIXED: 'Kết hợp (Khách & Chính sách)',
  CUSTOMER: 'Khách thanh toán',
  WARRANTY: 'Bảo hành hãng',
  RECALL: 'Triệu hồi miễn phí',
  INSURANCE: 'Bảo hiểm',
  INTERNAL: 'Nội bộ đại lý',
};

export function lifecycleEventTypeLabel(eventType?: string | null) {
  if (!eventType) return 'Sự kiện xe';
  const key = eventType.trim().toUpperCase();
  return Object.hasOwn(lifecycleEventTypeLabels, key) ? lifecycleEventTypeLabels[key] : eventType;
}

export function lifecycleEventShortLabel(eventType?: string | null) {
  if (!eventType) return 'Khác';
  const key = eventType.trim().toUpperCase();
  return Object.hasOwn(lifecycleEventShortLabels, key) ? lifecycleEventShortLabels[key] : lifecycleEventTypeLabel(eventType);
}

export function lifecycleEventStatusLabel(eventType?: string | null, status?: string | null) {
  if (!status) return '';
  const typeKey = (eventType ?? '').trim().toUpperCase();
  const statusKey = status.trim().toUpperCase();
  if (typeKey === 'JOB_CARD' && Object.hasOwn(cardStatusLabels, statusKey)) {
    return cardStatusLabels[statusKey as JobCardStatus];
  }
  if (typeKey === 'APPOINTMENT' && Object.hasOwn(appointmentStatusLabels, statusKey)) {
    return appointmentStatusLabels[statusKey];
  }
  return Object.hasOwn(lifecycleStatusLabels, statusKey) ? lifecycleStatusLabels[statusKey] : status;
}

export function lifecycleEventDisplayTitle(
  event: Pick<WorkshopVehicleLifecycleEvent, 'eventType' | 'title' | 'referenceCode'>,
) {
  const title = event.title?.trim() ?? '';
  if ((event.eventType ?? '').trim().toUpperCase() === 'APPOINTMENT') {
    const match = /^Lịch hẹn dịch vụ \(([^)]+)\)$/.exec(title);
    if (match?.[1]) {
      return `Lịch hẹn · ${serviceTypeLabel(match[1])}`;
    }
  }
  return title || event.referenceCode || lifecycleEventTypeLabel(event.eventType);
}

function readPositiveNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    const parsed = Number(value);
    return parsed > 0 ? parsed : null;
  }
  return null;
}

function readTrimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function lifecycleEventHighlights(
  event: Pick<WorkshopVehicleLifecycleEvent, 'eventType' | 'summary' | 'metadata' | 'details'>,
): { summary: string | null; chips: string[] } {
  const typeKey = (event.eventType ?? '').trim().toUpperCase();
  const meta = event.metadata ?? {};
  const details = event.details ?? {};
  const chips: string[] = [];

  if (typeKey === 'JOB_CARD') {
    const serviceType = readTrimmedString(meta.serviceType);
    const billingMode = readTrimmedString(meta.billingMode);
    const odometer = readPositiveNumber(meta.intakeOdometer);
    const total = readPositiveNumber(meta.approvedQuotationTotal);
    const bayName = readTrimmedString(details.bayName) ?? (readTrimmedString(details.bay) ? `Khoang ${readTrimmedString(details.bay)}` : null);
    const qcResult = readTrimmedString(details.qcResult)?.toUpperCase();
    const techNames = Array.isArray(details.technicianNames)
      ? details.technicianNames.filter((name): name is string => typeof name === 'string' && Boolean(name.trim()))
      : [];

    if (odometer !== null) chips.push(`${Math.round(odometer).toLocaleString('vi-VN')} km`);
    if (bayName) chips.push(bayName);
    if (qcResult === 'PASSED') chips.push('QC đạt');
    else if (qcResult === 'FAILED') chips.push('QC chưa đạt');
    if (total !== null) chips.push(`${Math.round(total).toLocaleString('vi-VN')} đ`);
    if (techNames.length > 0) chips.push(`KTV: ${techNames.slice(0, 2).join(', ')}`);

    const summaryParts = [
      serviceType ? serviceTypeLabel(serviceType) : null,
      billingMode && Object.hasOwn(billingModeLabels, billingMode.toUpperCase())
        ? billingModeLabels[billingMode.toUpperCase()]
        : null,
    ].filter(Boolean);

    return {
      summary: summaryParts.length > 0 ? summaryParts.join(' · ') : event.summary?.trim() || null,
      chips,
    };
  }

  if (typeKey === 'WARRANTY_CLAIM') {
    const approved = readPositiveNumber(meta.approvedAmount ?? details.approvedAmount);
    const claimed = readPositiveNumber(meta.claimedAmount ?? details.claimedAmount);
    if (approved !== null) chips.push(`Duyệt: ${Math.round(approved).toLocaleString('vi-VN')} đ`);
    else if (claimed !== null) chips.push(`Đề nghị: ${Math.round(claimed).toLocaleString('vi-VN')} đ`);
  }

  if (typeKey === 'APPOINTMENT') {
    const rawSummary = event.summary?.trim() ?? '';
    const statusPrefix = /^Trạng thái lịch hẹn:\s*([A-Z_]+)$/.exec(rawSummary);
    if (statusPrefix?.[1]) {
      return {
        summary: `Trạng thái lịch hẹn: ${appointmentStatusLabel(statusPrefix[1])}`,
        chips,
      };
    }
  }

  if (typeKey === 'WARRANTY_RETURNED_PART') {
    const rawSummary = event.summary?.trim() ?? '';
    const parts = rawSummary.split(' · ');
    if (parts.length === 2 && Object.hasOwn(lifecycleStatusLabels, parts[1].trim().toUpperCase())) {
      return {
        summary: `${parts[0]} · ${lifecycleStatusLabels[parts[1].trim().toUpperCase()]}`,
        chips,
      };
    }
  }

  return {
    summary: event.summary?.trim() || null,
    chips,
  };
}
