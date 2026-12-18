import { ROLE_LABELS, normalizeRole } from '@mekong/auth';

const RECEPTION_STATUS_LABEL: Record<string, string> = {
  CHECKING: 'Đang kiểm tra',
  WAITING: 'Chờ khoang',
  RECEIVED: 'Đã tiếp nhận',
  CANCELLED: 'Đã huỷ',
};

const RECEPTION_EVENT_LABEL: Record<string, string> = {
  CREATED: 'Tạo phiếu tiếp nhận',
  REOPENED: 'Tạo lại phiếu tiếp nhận',
  CHECKING_STARTED: 'Bắt đầu kiểm tra',
  RETURNED_TO_WAITING: 'Trả về chờ khoang',
  RECEIVED: 'Chốt tiếp nhận',
  CANCELLED: 'Huỷ tiếp nhận',
};

const SYSTEM_REASON_LABEL: Record<string, string> = {
  'customer handover acknowledged': 'Khách đã ký xác nhận bàn giao',
};

export function receptionEventLabel(eventType?: string | null): string {
  if (!eventType) return '';
  return RECEPTION_EVENT_LABEL[eventType] ?? eventType;
}

export function receptionStatusLabel(status?: string | null): string {
  if (!status) return '';
  return RECEPTION_STATUS_LABEL[status] ?? status;
}

export function receptionRoleLabel(role?: string | null): string {
  if (!role) return '';
  const normalized = normalizeRole(role);
  return normalized ? ROLE_LABELS[normalized] : role;
}

export function receptionHistoryTransition(entry: {
  previousStatus?: string | null;
  newStatus?: string | null;
}): string {
  const previous = receptionStatusLabel(entry.previousStatus);
  const next = receptionStatusLabel(entry.newStatus);
  if (previous && next && entry.previousStatus !== entry.newStatus) {
    return `${previous} → ${next}`;
  }
  return next || previous;
}

export function receptionHistoryReason(entry: {
  eventType?: string | null;
  reason?: string | null;
}): { label: string; text: string } | null {
  const text = entry.reason?.trim();
  if (!text) return null;
  if (entry.eventType === 'RECEIVED') {
    return {
      label: 'Xác nhận',
      text: SYSTEM_REASON_LABEL[text.toLowerCase()] ?? text,
    };
  }
  if (entry.eventType === 'CANCELLED') {
    return { label: 'Lý do huỷ', text };
  }
  if (entry.eventType === 'CREATED' || entry.eventType === 'REOPENED') {
    return { label: 'Ghi chú check-in', text };
  }
  return { label: 'Ghi chú', text };
}
