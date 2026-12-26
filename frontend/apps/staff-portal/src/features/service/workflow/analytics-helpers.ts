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

export interface ViewerAccess {
  roles?: string[] | null;
  permissions?: string[] | null;
}

const PRE_DELIVERY_ROUTE_ROLES = [
  'CAR_SALES_STAFF',
  'SALES_MANAGER',
  'SERVICE_ADVISOR',
  'FOREMAN_QC',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
  'SERVICE_MANAGER',
];

function viewerHasPermission(viewer: ViewerAccess | undefined, permission: string): boolean {
  if (!viewer) return true;
  return (viewer.permissions ?? []).includes(permission);
}

function viewerHasAnyRole(viewer: ViewerAccess | undefined, allowedRoles: readonly string[]): boolean {
  if (!viewer) return true;
  const normalized = new Set((viewer.roles ?? []).map((role) => role.replace(/^ROLE_/i, '').toUpperCase()));
  return allowedRoles.some((role) => normalized.has(role));
}

/** Tạo route điều hướng trực tiếp từ từng loại cảnh báo SLA sang màn hình xử lý tương ứng (lọc theo quyền nếu có viewer). */
export function slaAlertTargetPath(alert: StaffWorkshopSlaAlertItem): string;
export function slaAlertTargetPath(
  alert: StaffWorkshopSlaAlertItem,
  viewer: ViewerAccess | null | undefined,
): string | null;
export function slaAlertTargetPath(
  alert: StaffWorkshopSlaAlertItem,
  viewer?: ViewerAccess | null,
): string | null {
  const ref = alert.referenceId?.trim();
  const resolvedViewer = viewer ?? undefined;
  switch (alert.alertType) {
    case 'JOB_CARD_OVERDUE':
    case 'JOB_CARD_WAITING_PARTS':
      if (!viewerHasPermission(resolvedViewer, 'JOB_CARD_VIEW')) return null;
      return ref ? `/staff/service/job-cards/${encodeURIComponent(ref)}` : '/staff/service/job-cards';
    case 'PRE_DELIVERY_WAITING_PARTS':
    case 'PRE_DELIVERY_OVERDUE':
      if (!viewerHasAnyRole(resolvedViewer, PRE_DELIVERY_ROUTE_ROLES)) return null;
      return ref
        ? `/staff/service/pre-delivery-accessories?salesRequestId=${encodeURIComponent(ref)}`
        : '/staff/service/pre-delivery-accessories';
    case 'QUOTATION_PENDING_RESPONSE':
      if (!viewerHasPermission(resolvedViewer, 'QUOTE_CREATE')) return null;
      return '/staff/service/quotations';
    case 'RETURNED_PART_PENDING_OVERDUE':
      if (!viewerHasPermission(resolvedViewer, 'WARRANTY_VIEW')) return null;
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

export function lifecycleEventLink(
  event: StaffVehicleLifecycleEvent,
  viewer?: ViewerAccess | null,
): string | null {
  const ref = event.referenceId?.trim();
  if (!ref) return null;
  const resolvedViewer = viewer ?? undefined;
  switch (event.eventType) {
    case 'JOB_CARD':
      if (!viewerHasPermission(resolvedViewer, 'JOB_CARD_VIEW')) return null;
      return `/staff/service/job-cards/${encodeURIComponent(ref)}`;
    case 'PRE_DELIVERY_ACCESSORY':
      if (!viewerHasAnyRole(resolvedViewer, PRE_DELIVERY_ROUTE_ROLES)) return null;
      return `/staff/service/pre-delivery-accessories?salesRequestId=${encodeURIComponent(ref)}`;
    case 'WARRANTY_CLAIM':
    case 'WARRANTY_RETURNED_PART':
      if (!viewerHasPermission(resolvedViewer, 'WARRANTY_VIEW')) return null;
      return '/staff/service/warranty-claims';
    case 'RECALL_CAMPAIGN':
      if (!viewerHasPermission(resolvedViewer, 'RECALL_VIEW')) return null;
      return '/staff/service/recalls';
    case 'APPOINTMENT':
      if (!viewerHasPermission(resolvedViewer, 'APPOINTMENT_VIEW')) return null;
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
