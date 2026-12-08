import type { WorkshopJobTask } from '../services/workshopIntakeService';
import type { JobCardStatus } from '../types/database';

const cardStatusLabels: Record<JobCardStatus, string> = {
  INTAKE: 'Đã tiếp nhận',
  QUOTED: 'Đã báo giá',
  CUSTOMER_APPROVED: 'Khách đã duyệt',
  IN_PROGRESS: 'Đang thực hiện',
  QC_PENDING: 'Chờ kiểm tra chất lượng',
  QC_PASSED: 'Đã đạt kiểm tra chất lượng',
  PAYMENT_PENDING: 'Chờ thanh toán',
  COMPLETED: 'Đã hoàn thành',
  CLOSED: 'Đã đóng phiếu',
};

export function cardStatusLabel(status: string) {
  return Object.hasOwn(cardStatusLabels, status) ? cardStatusLabels[status as JobCardStatus] : status;
}

export const FUEL_LEVELS = [
  { label: '1/4', percent: 25, value: 'QUARTER' },
  { label: '1/2', percent: 50, value: 'HALF' },
  { label: '3/4', percent: 75, value: 'THREE_QUARTER' },
  { label: 'Đầy bình', percent: 100, value: 'FULL' },
];

export function fuelLabel(value?: string) {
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
