import type { Tone } from '@mekong/ui';

/** Nhãn + tông màu cho toàn bộ trạng thái nghiệp vụ dùng trong Staff Portal. */
export const STATUS: Record<string, { label: string; tone: Tone }> = {
  // Lead
  NEW: { label: 'Mới', tone: 'neutral' },
  CONTACTED: { label: 'Đang chăm sóc', tone: 'brand' },
  TEST_DRIVE: { label: 'Đã lái thử', tone: 'warn' },
  NEGOTIATING: { label: 'Thương lượng', tone: 'warn' },
  WON: { label: 'Đã chốt', tone: 'success' },
  LOST: { label: 'Mất khách', tone: 'danger' },

  // Nhiệt độ lead
  HOT: { label: 'Hot', tone: 'danger' },
  WARM: { label: 'Warm', tone: 'warn' },
  COLD: { label: 'Cold', tone: 'neutral' },

  // Job card
  INTAKE: { label: 'Tiếp nhận', tone: 'neutral' },
  /** Bước kiểm tra trước báo giá — FE suy ra từ hạng mục DIAGNOSIS; BE sẽ thêm trạng thái thật. */
  INSPECTING: { label: 'Đang kiểm tra', tone: 'brand' },
  QUOTED: { label: 'Đã báo giá', tone: 'brand' },
  CUSTOMER_APPROVED: { label: 'Khách đã duyệt', tone: 'brand' },
  IN_PROGRESS: { label: 'Đang thi công', tone: 'warn' },
  WAITING_PARTS: { label: 'Chờ phụ tùng', tone: 'danger' },
  QC_PENDING: { label: 'Chờ QC', tone: 'warn' },
  QC_PASSED: { label: 'QC đạt', tone: 'success' },
  PAYMENT_PENDING: { label: 'Chờ thanh toán', tone: 'danger' },
  COMPLETED: { label: 'Hoàn tất', tone: 'success' },
  CLOSED: { label: 'Đã đóng', tone: 'neutral' },
  /** Nhánh "chỉ kiểm tra": đóng phiếu bằng kết quả + phí kiểm tra, không qua báo giá/QC. */
  INSPECTION_COMPLETED: { label: 'Hoàn tất kiểm tra', tone: 'success' },

  // Task
  PENDING: { label: 'Chờ điều phối', tone: 'neutral' },
  DISPATCHED: { label: 'Đã phân công', tone: 'brand' },
  PAUSED: { label: 'Tạm dừng', tone: 'warn' },
  FINISHED: { label: 'Hoàn thành', tone: 'success' },

  // Task approval (job_tasks.approval_status)
  NOT_REQUIRED: { label: 'Không cần duyệt', tone: 'neutral' },
  PENDING_APPROVAL: { label: 'Chờ khách duyệt', tone: 'warn' },

  // VIN hold
  HOLD_PENDING_DEPOSIT: { label: 'Chờ cọc', tone: 'warn' },
  DEPOSIT_CONFIRMED: { label: 'Đã cọc', tone: 'brand' },
  CONTRACT_SIGNED: { label: 'Đã ký HĐ', tone: 'brand' },
  FULL_PAYMENT: { label: 'Đủ 100%', tone: 'success' },
  DELIVERED: { label: 'Đã giao', tone: 'success' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },

  // Quote
  DRAFT: { label: 'Nháp', tone: 'neutral' },
  SENT: { label: 'Đã gửi', tone: 'brand' },
  APPROVED: { label: 'Đã duyệt', tone: 'success' },
  EXPIRED: { label: 'Hết hạn', tone: 'danger' },

  // Requisition
  ALLOCATED: { label: 'Đã giữ hàng', tone: 'brand' },
  ISSUED: { label: 'Đã xuất kho', tone: 'success' },
  BACKORDERED: { label: 'Chờ hàng', tone: 'warn' },

  // Backorder
  ORDERED: { label: 'Đã đặt hãng', tone: 'brand' },
  IN_TRANSIT: { label: 'Đang về', tone: 'warn' },
  RECEIVED: { label: 'Đã nhập kho', tone: 'success' },

  // Vehicle
  IN_STOCK: { label: 'Trong kho', tone: 'success' },
  HOLD: { label: 'Đang giữ', tone: 'warn' },
  SOLD: { label: 'Đã bán', tone: 'neutral' },
  PDI: { label: 'Chờ PDI', tone: 'brand' },
  INCOMING: { label: 'Xe đang về', tone: 'neutral' },

  // Payment
  CONFIRMED: { label: 'Đã xác nhận', tone: 'success' },

  // Appointment (migration 021; CONFIRMED dùng chung nhãn với Payment)
  PENDING_CONFIRMATION: { label: 'Chờ xác nhận', tone: 'warn' },
  NO_SHOW: { label: 'Không đến', tone: 'danger' },
  BOOKED: { label: 'Đã đặt', tone: 'brand' },
  ARRIVED: { label: 'Đã đến', tone: 'success' },
  RESCHEDULED: { label: 'Đã đổi lịch', tone: 'warn' },

  // Service quotation
  SENT_TO_CUSTOMER: { label: 'Chờ khách duyệt', tone: 'brand' },
  PARTIALLY_APPROVED: { label: 'Khách duyệt một phần', tone: 'warn' },
  REJECTED: { label: 'Bị từ chối', tone: 'danger' },

  // Maintenance reminder
  DUE_SOON: { label: 'Sắp đến hạn', tone: 'warn' },
  OVERDUE: { label: 'Quá hạn', tone: 'danger' },
  UPCOMING: { label: 'Sắp tới', tone: 'neutral' },

  // Warranty claim
  SUBMITTED: { label: 'Đã gửi hãng', tone: 'brand' },
  UNDER_REVIEW: { label: 'Hãng đang duyệt', tone: 'warn' },
  PAID: { label: 'Hãng đã chi trả', tone: 'success' },

  // Recall
  ACTIVE: { label: 'Đang hiệu lực', tone: 'success' },
  NOT_STARTED: { label: 'Chưa xử lý', tone: 'neutral' },
  CUSTOMER_DECLINED: { label: 'Khách từ chối', tone: 'danger' },
  READY: { label: 'Đủ phụ tùng', tone: 'success' },
  SHORT: { label: 'Thiếu phụ tùng', tone: 'danger' },
};

export function statusOf(value: string): { label: string; tone: Tone } {
  return STATUS[value] ?? { label: value, tone: 'neutral' };
}
