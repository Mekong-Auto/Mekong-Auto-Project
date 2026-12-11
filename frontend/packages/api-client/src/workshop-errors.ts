import { ApiError } from './http-client';

/** Mã lỗi ổn định của workshop-service (`ApiError.code`, xem GlobalExceptionHandler). */
export const WORKSHOP_ERROR_MESSAGES: Record<string, string> = {
  SLOT_FULL: 'Khung giờ này đã đủ chỗ. Chọn khung giờ khác hoặc liên hệ khách để dời lịch.',
  WORKSHOP_NOT_READY: 'Xưởng chưa có khoang hoạt động nên chưa nhận lịch. Kiểm tra lại cấu hình khoang.',
  QUOTATION_INVALID_STATE: 'Báo giá đã đổi trạng thái ở nơi khác. Tải lại trang rồi thực hiện lại.',
  QUOTATION_PARTS_REQUIRED: 'Báo giá cần ít nhất một phụ tùng hoặc một hạng mục công việc.',
  QUOTATION_PARTS_INVALID: 'Phụ tùng trong báo giá thiếu mã hoặc số lượng không hợp lệ.',
  QUOTATION_REJECT_REASON_REQUIRED: 'Vui lòng nhập lý do từ chối báo giá.',
  PART_NOT_ACTIVE: 'Phụ tùng đã ngừng kinh doanh, bỏ khỏi báo giá hoặc chọn mã khác.',
  PARTS_CATALOG_INVALID_RESPONSE: 'Không đọc được dữ liệu phụ tùng từ kho. Thử lại sau ít phút.',
  QUOTATION_REJECTED: 'Báo giá đã bị khách từ chối, cần tạo bản mới trước khi tiếp tục.',
  PARTS_UNAVAILABLE: 'Phụ tùng trong báo giá đang thiếu. Kiểm tra tồn kho trước khi duyệt.',
  PARTS_RESERVATION_CONFLICT: 'Phụ tùng vừa bị thay đổi bởi giao dịch khác. Tải lại trang rồi thử lại.',
  RESERVATION_VERSION_CONFLICT: 'Phiên bản giữ phụ tùng không còn khớp. Tải lại trang rồi thử lại.',
  APPROVAL_ROLLBACK: 'Không lưu được báo giá đã duyệt nên phần giữ phụ tùng đã được hoàn tác.',
  VEHICLE_NOT_FOUND: 'Không tìm thấy VIN này trong hồ sơ xe của xưởng.',
  REMINDER_RECENT:
    'Lịch này vừa được ghi nhận nhắc trong vòng 60 phút (hoặc vừa đổi giờ). Chờ hết khung 60 phút rồi nhắc lại.',
  APPOINTMENT_REMINDER_INVALID: 'Thông tin nhắc lịch không hợp lệ. Kiểm tra kênh, kết quả và ghi chú.',
  APPOINTMENT_INVALID_STATE:
    'Chỉ lịch đang chờ xác nhận hoặc đã xác nhận mới thực hiện được thao tác này. Tải lại danh sách rồi thử lại.',
  APPOINTMENT_NOT_FOUND: 'Không tìm thấy lịch hẹn (có thể đã bị huỷ hoặc đổi ở nơi khác). Tải lại danh sách.',
  JOB_CARD_CANCELLED: 'Lệnh sửa chữa đã hủy nên không thể thao tác tiếp.',
  CSAT_ALREADY_EXISTS: 'Lệnh sửa chữa này đã được khách đánh giá.',
  OPEN_RECEPTION_EXISTS:
    'Xe này đang có phiếu tiếp nhận mở (đang kiểm tra hoặc chờ khoang) nên không check-in thêm. Mỗi xe chỉ mở một phiếu tại một thời điểm — mở phiếu đang có để tiếp tục.',
  RECEPTION_NOT_FOUND: 'Không tìm thấy phiếu tiếp nhận (có thể đã bị xoá). Tải lại danh sách rồi thử lại.',
  RECEPTION_CLOSED: 'Phiếu tiếp nhận đã chốt hoặc đã huỷ nên không thao tác tiếp được.',
  RECEPTION_INVALID_STATE: 'Phiếu không ở trạng thái phù hợp cho thao tác này. Tải lại trang rồi thử lại.',
  RECEPTION_NOT_OPEN: 'Chỉ phiếu đang kiểm tra hoặc chờ khoang mới thao tác được.',
  RECEPTION_NOT_WAITING: 'Phiếu không còn ở trạng thái chờ khoang.',
  RECEPTION_ODOMETER: 'Số km tiếp nhận không hợp lệ.',
  RECEPTION_DIAGNOSIS_NOT_ALLOWED: 'Không sửa được chẩn đoán khi phiếu đã chốt tiếp nhận.',
  RECEPTION_HANDOVER_REQUIRED: 'Cần nhập người bàn giao xe cho phiếu tiếp nhận.',
  RECEPTION_FORBIDDEN: 'Bạn không có quyền thao tác phiếu tiếp nhận này.',
  DATA_CONFLICT:
    'Không lưu được báo giá do xung đột dữ liệu phía máy chủ (lỗi hệ thống, không phải thao tác của bạn). Báo bộ phận kỹ thuật.',
};

export function getWorkshopErrorCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const details = error.details as { code?: unknown } | undefined;
  return typeof details?.code === 'string' ? details.code : undefined;
}

/**
 * Chuyển lỗi workshop thành câu tiếng Việt hiển thị được.
 * `fallback` dùng cho 400/404/422 để câu phù hợp ngữ cảnh từng màn hình.
 */
export function describeWorkshopError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) {
    return error instanceof Error && error.message.trim() ? error.message : fallback;
  }

  const code = getWorkshopErrorCode(error);
  if (code && WORKSHOP_ERROR_MESSAGES[code]) return WORKSHOP_ERROR_MESSAGES[code];

  if (error.status === 0) {
    return 'Không kết nối được workshop-service. Kiểm tra kết nối rồi thử lại.';
  }
  if (error.status === 401 || error.status === 403) {
    return 'Bạn không có quyền thực hiện thao tác này với vai trò hiện tại.';
  }
  if (error.status === 409) {
    return 'Dữ liệu vừa thay đổi ở nơi khác. Tải lại trang rồi thử lại.';
  }
  if (error.status >= 500) {
    return 'Hệ thống xưởng đang gián đoạn. Thử lại sau ít phút.';
  }
  return fallback;
}
