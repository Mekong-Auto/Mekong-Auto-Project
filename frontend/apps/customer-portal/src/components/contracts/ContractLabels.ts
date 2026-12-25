import { formatVND } from '../../lib/format';
import type {
  CustomerContractPaymentMethod,
  CustomerContractStatus,
} from '../../services/customer-contracts';

const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const UNKNOWN_STATUS_LABEL = 'Trạng thái khác (chưa xác định)';

const vnDateFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VIETNAM_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const vnTimeFormatter = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VIETNAM_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export const CONTRACT_STATUS_META: Record<
  CustomerContractStatus,
  { label: string; tone: 'neutral' | 'brand' | 'warning' | 'success' | 'danger' }
> = {
  DRAFT: { label: 'Bản nháp', tone: 'neutral' },
  DEPOSITED: { label: 'Đã đặt cọc', tone: 'brand' },
  DISBURSED: { label: 'Đã giải ngân', tone: 'warning' },
  FULLY_PAID: { label: 'Đã thanh toán đủ', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
};

export const PAYMENT_METHOD_LABELS: Record<CustomerContractPaymentMethod, string> = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  FINANCING: 'Vay ngân hàng',
  OTHER: 'Khác',
};

const ITEM_TYPE_LABELS: Record<string, string> = {
  VEHICLE: 'Xe ô tô',
  ACCESSORY: 'Phụ kiện',
  INSURANCE: 'Bảo hiểm',
  PROMOTION: 'Khuyến mãi',
  OTHER: 'Khác',
};

const HOLD_TYPE_LABELS: Record<string, string> = {
  STOCK_HOLD: 'Giữ xe có sẵn trong kho',
  PRE_ORDER_INCOMING: 'Đặt trước xe đang về',
};

const RESERVATION_STATUS_LABELS: Record<string, string> = {
  PENDING_DEPOSIT: 'Chờ xác nhận cọc',
  LOCKED: 'Đang giữ xe',
  EXPIRED: 'Hết hạn giữ xe',
  CANCELLED: 'Đã hủy giữ xe',
  CONVERTED_CONTRACT: 'Đã chuyển sang hợp đồng',
};

const REGISTRATION_STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Chưa bắt đầu',
  PREPARING: 'Đang chuẩn bị hồ sơ',
  SUBMITTED: 'Đã nộp hồ sơ',
  PROCESSING: 'Đang xử lý',
  COMPLETED: 'Hoàn tất thủ tục',
  SETTLED: 'Đã quyết toán',
  CANCELLED: 'Đã hủy',
};

const LOAN_STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Chưa bắt đầu',
  PREPARING: 'Đang chuẩn bị hồ sơ',
  SUBMITTED: 'Đã nộp ngân hàng',
  UNDER_REVIEW: 'Đang thẩm định',
  APPROVED: 'Đã phê duyệt',
  REJECTED: 'Từ chối',
  DISBURSED: 'Đã giải ngân',
  CANCELLED: 'Đã hủy',
};

const HANDOVER_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Chưa hoàn tất bàn giao',
  COMPLETED: 'Đã bàn giao',
};

export function contractItemTypeLabel(type: string): string {
  return ITEM_TYPE_LABELS[type] ?? UNKNOWN_STATUS_LABEL;
}

export function holdTypeLabel(type: string): string {
  return HOLD_TYPE_LABELS[type] ?? UNKNOWN_STATUS_LABEL;
}

export function reservationStatusLabel(status: string): string {
  return RESERVATION_STATUS_LABELS[status] ?? UNKNOWN_STATUS_LABEL;
}

export function registrationStatusLabel(status: string): string {
  return REGISTRATION_STATUS_LABELS[status] ?? UNKNOWN_STATUS_LABEL;
}

export function loanStatusLabel(status: string): string {
  return LOAN_STATUS_LABELS[status] ?? UNKNOWN_STATUS_LABEL;
}

export function handoverStatusLabel(status: string): string {
  return HANDOVER_STATUS_LABELS[status] ?? UNKNOWN_STATUS_LABEL;
}

export function contractStatusMeta(status: string): {
  label: string;
  tone: 'neutral' | 'brand' | 'warning' | 'success' | 'danger';
} {
  if (status in CONTRACT_STATUS_META) {
    return CONTRACT_STATUS_META[status as CustomerContractStatus];
  }
  return { label: UNKNOWN_STATUS_LABEL, tone: 'neutral' };
}

export function paymentMethodLabel(method: string): string {
  if (method in PAYMENT_METHOD_LABELS) {
    return PAYMENT_METHOD_LABELS[method as CustomerContractPaymentMethod];
  }
  return UNKNOWN_STATUS_LABEL;
}

export function toNumericMoney(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatOptionalVND(
  value: number | string | null | undefined,
  emptyText = 'Chưa ghi nhận',
): string {
  const numeric = toNumericMoney(value);
  return numeric === null ? emptyText : formatVND(numeric);
}

/**
 * Định dạng ngày theo múi giờ Việt Nam (Asia/Ho_Chi_Minh).
 * Nếu giá trị chỉ có YYYY-MM-DD, giữ nguyên ngày lịch mà không dịch múi giờ.
 */
export function formatVietnamDate(value: string): string {
  const trimmed = value.trim();
  const dateOnlyMatch = DATE_ONLY_PATTERN.exec(trimmed);
  if (dateOnlyMatch) {
    return `${dateOnlyMatch[3]}/${dateOnlyMatch[2]}/${dateOnlyMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return value;
  return vnDateFormatter.format(parsed);
}

/**
 * Định dạng ngày giờ theo múi giờ Việt Nam (Asia/Ho_Chi_Minh).
 * Nếu giá trị chỉ có YYYY-MM-DD, trả về DD/MM/YYYY để không bị lệch ngày.
 */
export function formatVietnamDateTime(value: string): string {
  const trimmed = value.trim();
  const dateOnlyMatch = DATE_ONLY_PATTERN.exec(trimmed);
  if (dateOnlyMatch) {
    return `${dateOnlyMatch[3]}/${dateOnlyMatch[2]}/${dateOnlyMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return value;
  return `${vnTimeFormatter.format(parsed)} · ${vnDateFormatter.format(parsed)}`;
}

export function formatOptionalDate(
  value: string | null | undefined,
  emptyText = 'Chưa ghi nhận',
): string {
  return value ? formatVietnamDate(value) : emptyText;
}

export function formatOptionalDateTime(
  value: string | null | undefined,
  emptyText = 'Chưa ghi nhận',
): string {
  return value ? formatVietnamDateTime(value) : emptyText;
}
