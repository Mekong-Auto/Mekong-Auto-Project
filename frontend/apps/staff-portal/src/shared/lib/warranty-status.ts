import type { Tone } from '@mekong/ui';
import { statusOf } from './status';

const WARRANTY_STATUS: Record<string, { label: string; tone: Tone }> = {
  SUBMITTED: { label: 'Chờ xử lý', tone: 'brand' },
  OPEN: { label: 'Đang xử lý', tone: 'warn' },
  PENDING_APPROVAL: { label: 'Chờ duyệt', tone: 'warn' },
  APPROVED: { label: 'Được duyệt', tone: 'success' },
  PAID: { label: 'Hãng đã chi trả', tone: 'success' },
  REJECTED: { label: 'Từ chối', tone: 'danger' },
  COMPLETED: { label: 'Hoàn tất', tone: 'success' },
  CLOSED: { label: 'Đã đóng', tone: 'neutral' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
};

/** Nhãn trạng thái hồ sơ bảo hành theo đúng tập trạng thái backend workshop chấp nhận. */
export function warrantyStatusOf(value: string): { label: string; tone: Tone } {
  return WARRANTY_STATUS[value] ?? statusOf(value);
}
