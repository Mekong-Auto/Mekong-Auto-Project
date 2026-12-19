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
  PRELIMINARY_CHECKS_INVALID: 'Danh sách kiểm tra sơ bộ không hợp lệ (tối đa 20 mục, mỗi mục tối đa 500 ký tự).',
  INSPECTION_SELECTION_REQUIRED: 'Cần chọn cả gói kiểm tra và nhóm hệ thống, hoặc xoá cả hai.',
  INSPECTION_SYSTEM_INVALID: 'Nhóm hệ thống không hợp lệ hoặc không thuộc gói kiểm tra đã chọn.',
  INSPECTION_PACKAGE_LOCKED:
    'Không đổi được gói kiểm tra: báo cáo đã được quản đốc nghiệm thu hoặc đã có hạng mục sửa chữa bắt đầu/chờ thực hiện.',
  INSPECTION_REPORT_EMPTY: 'Báo cáo kiểm tra chưa có hạng mục nào để nghiệm thu.',
  INSPECTION_REPORT_INCOMPLETE: 'Còn hạng mục kiểm tra chưa có kết quả; cập nhật đủ tất cả hạng mục trước khi tiếp tục.',
  INSPECTION_REPORT_NOT_ACCEPTED: 'Báo cáo kiểm tra chưa được quản đốc nghiệm thu.',
  INSPECTION_REPORT_FORBIDDEN: 'Bạn không có quyền thao tác báo cáo kiểm tra này.',
  INSPECTION_FEE_REQUIRED: 'Chưa có phí kiểm tra phải thu cho phiếu này.',
  INSPECTION_REPAIR_TASKS_EXIST: 'Còn hạng mục sửa chữa từ kết quả kiểm tra chưa chốt; xử lý xong trước khi hoàn tất kiểm tra.',
  INSPECTION_DIAGNOSIS_TASKS_EMPTY: 'Chưa có hạng mục kiểm tra để ghi nhận kết quả.',
  INSPECTION_RESULT_REQUIRED: 'Cần lưu kết quả kiểm tra cho tất cả hạng mục chẩn đoán trước khi hoàn tất.',
  JOB_CARD_INVALID_STATE: 'Lệnh sửa chữa không ở trạng thái phù hợp cho thao tác này. Tải lại trang rồi thử lại.',
  JOB_CARD_MISMATCH: 'Lệnh sửa chữa không khớp với hồ sơ phụ kiện trước giao xe.',
  JOB_CARD_VIN_MISMATCH: 'VIN trên lệnh sửa chữa không khớp với đơn phụ kiện trước giao xe.',
  JOB_CARD_NOT_FOUND: 'Không tìm thấy lệnh sửa chữa.',
  WARRANTY_CLAIM_STATUS_FORBIDDEN: 'Bạn không có quyền cập nhật trạng thái hồ sơ bảo hành này.',
  WARRANTY_CLAIM_DECISION_FORBIDDEN: 'Chỉ chuyên viên bảo hành/quản lý mới được duyệt, từ chối hoặc xác nhận chi trả hồ sơ bảo hành.',
  WARRANTY_CLAIM_INVALID_TRANSITION: 'Không chuyển được hồ sơ bảo hành sang trạng thái này từ trạng thái hiện tại.',
  WARRANTY_CLAIM_REJECTION_REASON_REQUIRED: 'Vui lòng nhập lý do từ chối hồ sơ bảo hành.',
  WARRANTY_CLAIM_ALREADY_SUBMITTED_TO_OEM: 'Hồ sơ bảo hành này đã được gửi sang hãng (đã có mã OEM).',
  WARRANTY_CLAIM_NOT_SUBMITTED_TO_OEM: 'Hồ sơ bảo hành chưa được gửi sang hãng nên chưa xác nhận chi trả được.',
  WARRANTY_CLAIM_NOT_FOUND: 'Không tìm thấy hồ sơ bảo hành này. Tải lại danh sách.',
  WARRANTY_CLAIM_STATUS_INVALID: 'Trạng thái hồ sơ bảo hành không hợp lệ.',
  OEM_WARRANTY_UNAVAILABLE:
    'Không kết nối được hệ thống bảo hành của hãng (OEM) hoặc dữ liệu trả về không hợp lệ. Thử lại sau ít phút.',
  QUOTATION_TAX_RATE_INVALID: 'Thuế suất phải nằm trong khoảng 0 đến 1 (ví dụ 0.1 = 10%).',
  CUSTOMER_ACTION_REQUIRED:
    'Báo giá đã gửi khách có tài khoản cổng khách hàng; khách cần tự duyệt/từ chối hoặc xử lý trên cổng khách.',
  CUSTOMER_PORTAL_LOOKUP_UNAVAILABLE:
    'Không tra được tài khoản cổng khách hàng để kiểm tra quyền duyệt. Thử lại sau ít phút.',
  TASK_APPROVAL_PENDING:
    'Còn hạng mục chờ khách duyệt. Duyệt hoặc từ chối hết hạng mục trước khi tiếp tục.',
  JOB_CARD_QUOTATION_LOCKED:
    'Báo giá đã được gửi/duyệt nên không sửa được hạng mục. Xử lý báo giá theo quy trình.',
  JOB_CARD_TASKS_LOCKED: 'Hạng mục của phiếu đã bị khoá theo trạng thái phiếu sửa chữa.',
  JOB_TASK_APPROVAL_FORBIDDEN: 'Chỉ khách hàng hoặc Cố vấn dịch vụ được duyệt/từ chối hạng mục.',
  JOB_TASK_APPROVAL_STATUS_REQUIRED: 'Thiếu trạng thái duyệt hạng mục (APPROVED/REJECTED).',
  JOB_TASK_APPROVAL_STATUS_INVALID: 'Trạng thái duyệt hạng mục chỉ nhận APPROVED hoặc REJECTED.',
  JOB_TASK_REJECTION_REASON_REQUIRED: 'Vui lòng nhập lý do từ chối hạng mục.',
  JOB_TASK_INVALID_STATE: 'Hạng mục không ở trạng thái phù hợp để thao tác. Tải lại trang rồi thử lại.',
  JOB_TASK_ALREADY_DECIDED: 'Hạng mục này đã được duyệt/từ chối ở nơi khác. Tải lại trang.',
  PAYMENT_NOT_CONFIRMED:
    'Hệ thống Finance chưa xác nhận thanh toán đủ/đúng cho phiếu này nên chưa thể tiếp tục.',
  PAYMENT_AMOUNT_MISMATCH: 'Số tiền Finance xác nhận không khớp nghĩa vụ thanh toán của phiếu.',
  PAYMENT_SOURCE_MISMATCH: 'Nguồn xác nhận thanh toán không hợp lệ.',
  FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE:
    'Không kết nối được dịch vụ Finance để xác minh thanh toán. Thử lại sau ít phút.',
  INVALID_JOB_CARD_ID: 'Mã phiếu sửa chữa không hợp lệ.',
  NEW_CUSTOMER_ID_REQUIRED: 'Cần nhập mã khách hàng mới để chuyển chủ xe.',
  SAME_VEHICLE_OWNER: 'Khách hàng mới đang là chủ sở hữu hiện tại của xe này.',
  INVALID_VIN_FORMAT: 'VIN không đúng định dạng (cần 17 ký tự hợp lệ).',
  SALES_SYNC_DISABLED: 'Đồng bộ bàn giao từ Sales đang tắt trên máy chủ xưởng (WORKSHOP_SALES_SYNC_ENABLED=false).',
  SALES_SYNC_ALREADY_RUNNING: 'Một lượt đồng bộ Sales đang chạy. Chờ hoàn tất rồi thử lại.',
  SALES_SYNC_FAILED: 'Đồng bộ bàn giao từ Sales thất bại. Kiểm tra kết nối Sales rồi thử lại.',
  REQUEST_VERSION_CONFLICT: 'Phiên bản yêu cầu phụ kiện đã đổi ở nơi khác. Tải lại dữ liệu rồi thử lại.',
  WORK_ITEMS_HASH_MISMATCH: 'Dữ liệu hạng mục công việc không khớp mã băm; tải lại từ Sales.',
  WORK_ITEMS_HASH_INVALID: 'Mã băm hạng mục công việc không hợp lệ.',
  IDEMPOTENCY_KEY_REQUIRED: 'Thiếu khoá chống trùng (Idempotency-Key) cho thao tác này.',
  IDEMPOTENCY_KEY_INVALID: 'Khoá chống trùng không hợp lệ (cần UUID).',
  IDEMPOTENCY_KEY_REUSED: 'Khoá chống trùng đã được dùng cho nội dung khác.',
  PRE_DELIVERY_ACCESSORY_NOT_FOUND: 'Không tìm thấy yêu cầu phụ kiện trước giao xe.',
  PRE_DELIVERY_ACCESSORY_NOT_PRICEABLE: 'Yêu cầu phụ kiện chưa thể tính giá ở trạng thái hiện tại.',
  PRE_DELIVERY_ACCESSORY_NOT_CONFIRMABLE: 'Yêu cầu phụ kiện không còn ở trạng thái chờ duyệt để xác nhận.',
  PRE_DELIVERY_ACCESSORY_NOT_FEASIBLE: 'Có hạng mục phụ kiện không khả thi; không thể xác nhận.',
  PRE_DELIVERY_ACCESSORY_NOT_CONFIRMED: 'Yêu cầu phụ kiện chưa được xưởng xác nhận.',
  PRE_DELIVERY_ACCESSORY_PRICING_REQUIRED: 'Cần tính giá hợp lệ trước khi xác nhận yêu cầu phụ kiện.',
  PRE_DELIVERY_ACCESSORY_LOCKED: 'Yêu cầu phụ kiện đã bị khoá hoặc đã bắt đầu thực hiện nên không thể thay đổi.',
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
