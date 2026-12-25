import type {
  StaffCsvExportResult,
  StaffVehicleLifecycleEvent,
  StaffWorkshopSlaAlertItem,
} from '@mekong/api-client';
import type { Tone } from '@mekong/ui';

/** Tập vai trò được BE mở cho cụm `/api/v1/services/reports/**`. */
export const WORKSHOP_REPORT_ROLES = [
  'SERVICE_ADVISOR',
  'FOREMAN_QC',
  'WARRANTY_SPECIALIST',
  'SERVICE_MANAGER',
  'GENERAL_MANAGER',
  'ADMIN',
  'SYSTEM_ADMIN',
  'MANAGER',
  'GM',
] as const;

export function hasWorkshopReportAccess(roles?: string[] | null): boolean {
  if (!roles || roles.length === 0) return false;
  const normalized = new Set(roles.map((role) => role.replace(/^ROLE_/i, '').toUpperCase()));
  return WORKSHOP_REPORT_ROLES.some((role) => normalized.has(role));
}

export const SLA_ALERT_TYPE_LABEL: Record<string, string> = {
  JOB_CARD_OVERDUE: 'Lệnh sửa chữa quá hạn hẹn trả',
  JOB_CARD_WAITING_PARTS: 'Lệnh sửa chữa chờ phụ tùng',
  PRE_DELIVERY_WAITING_PARTS: 'Phụ kiện trước giao thiếu hàng',
  PRE_DELIVERY_OVERDUE: 'Phụ kiện trước giao quá hạn',
  QUOTATION_PENDING_RESPONSE: 'Báo giá chờ khách phản hồi',
  RETURNED_PART_PENDING_OVERDUE: 'Phụ tùng thu hồi quá hạn trả',
};

export function slaAlertTypeLabel(alertType: string): string {
  return SLA_ALERT_TYPE_LABEL[alertType] ?? alertType;
}

export function slaSeverityBadge(severity: string): { label: string; tone: Tone } {
  if (severity.toUpperCase() === 'HIGH') return { label: 'Cao (HIGH)', tone: 'danger' };
  if (severity.toUpperCase() === 'MEDIUM') return { label: 'Trung bình', tone: 'warn' };
  return { label: severity, tone: 'neutral' };
}

/** Tạo route điều hướng trực tiếp từ từng loại cảnh báo SLA sang màn hình xử lý tương ứng. */
export function slaAlertTargetPath(alert: StaffWorkshopSlaAlertItem): string {
  const ref = alert.referenceId?.trim();
  switch (alert.alertType) {
    case 'JOB_CARD_OVERDUE':
    case 'JOB_CARD_WAITING_PARTS':
      return ref ? `/staff/service/job-cards/${encodeURIComponent(ref)}` : '/staff/service/job-cards';
    case 'PRE_DELIVERY_WAITING_PARTS':
    case 'PRE_DELIVERY_OVERDUE':
      return ref
        ? `/staff/service/pre-delivery-accessories?salesRequestId=${encodeURIComponent(ref)}`
        : '/staff/service/pre-delivery-accessories';
    case 'QUOTATION_PENDING_RESPONSE':
      return '/staff/service/quotations';
    case 'RETURNED_PART_PENDING_OVERDUE':
      return '/staff/service/warranty-claims';
    default:
      return '/staff/service/analytics';
  }
}

export const LIFECYCLE_EVENT_META: Record<string, { label: string; tone: Tone }> = {
  SALES_DELIVERY_SYNC: { label: 'Bàn giao xe Sales', tone: 'success' },
  PRE_DELIVERY_ACCESSORY: { label: 'Phụ kiện trước bàn giao', tone: 'brand' },
  OWNERSHIP_TRANSFER: { label: 'Chuyển chủ sở hữu', tone: 'warn' },
  APPOINTMENT: { label: 'Lịch hẹn dịch vụ', tone: 'neutral' },
  JOB_CARD: { label: 'Lệnh sửa chữa', tone: 'brand' },
  RECALL_CAMPAIGN: { label: 'Chiến dịch triệu hồi', tone: 'danger' },
  WARRANTY_CLAIM: { label: 'Hồ sơ bảo hành / triệu hồi', tone: 'warn' },
  WARRANTY_RETURNED_PART: { label: 'Phụ tùng thu hồi', tone: 'neutral' },
};

export function lifecycleEventMeta(eventType: string): { label: string; tone: Tone } {
  return LIFECYCLE_EVENT_META[eventType] ?? { label: eventType, tone: 'neutral' };
}

export function lifecycleEventLink(event: StaffVehicleLifecycleEvent): string | null {
  const ref = event.referenceId?.trim();
  if (!ref) return null;
  switch (event.eventType) {
    case 'JOB_CARD':
      return `/staff/service/job-cards/${encodeURIComponent(ref)}`;
    case 'PRE_DELIVERY_ACCESSORY':
      return `/staff/service/pre-delivery-accessories?salesRequestId=${encodeURIComponent(ref)}`;
    case 'WARRANTY_CLAIM':
    case 'WARRANTY_RETURNED_PART':
      return '/staff/service/warranty-claims';
    case 'RECALL_CAMPAIGN':
      return '/staff/service/recalls';
    case 'APPOINTMENT':
      return '/staff/service/appointments';
    default:
      return null;
  }
}

export function triggerCsvDownload(result: StaffCsvExportResult): void {
  const url = URL.createObjectURL(result.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = result.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
