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
  RECEPTION_ITEM_REQUIRED:
    'Phiếu tiếp nhận chưa có hạng mục nào (RECEPTION_ITEM_REQUIRED). Cần thêm ít nhất một hạng mục không bị hủy trước khi chốt tiếp nhận.',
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
  INVOICE_NOT_FOUND:
    'Không tìm thấy hóa đơn đã duyệt để quyết toán. Kiểm tra báo giá đã duyệt hoặc chính sách chi trả của phiếu.',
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
  SCHEDULE_SHORTAGE_PAYLOAD_REQUIRED: 'Thiếu dữ liệu cập nhật lịch hoặc danh sách phụ kiện thiếu.',
  INVALID_SCHEDULE_RANGE: 'Thời gian dự kiến hoàn tất phải lớn hơn hoặc bằng thời gian dự kiến bắt đầu.',
  SHORTAGE_PART_NUMBER_REQUIRED: 'Mỗi dòng phụ kiện thiếu cần có mã phụ tùng hợp lệ.',
  SHORTAGE_QUANTITY_INVALID: 'Số lượng thiếu của mỗi phụ kiện phải lớn hơn 0.',
  TECHNICIAN_NOTES_ONLY: 'Kỹ thuật viên chỉ được cập nhật ghi chú kết quả kiểm tra, không được sửa trường khác.',
  JOB_TASK_UPDATE_EMPTY: 'Cần nhập ít nhất một thông tin cần cập nhật cho hạng mục.',
  INVALID_GROUP_BY: 'Chế độ gom nhóm biểu đồ chỉ nhận AUTO, DAY hoặc HOUR.',
  INVALID_DATE_RANGE_FOR_HOURLY_GROUP:
    'Chế độ gom nhóm theo giờ (HOUR) chỉ hỗ trợ khoảng thời gian tối đa 7 ngày (168 giờ).',
  INVALID_DATE_FORMAT: 'Định dạng ngày lọc không hợp lệ (cần yyyy-MM-dd hoặc ISO datetime).',
  INVALID_DATE_RANGE: 'Khoảng ngày lọc không hợp lệ (ngày bắt đầu không được lớn hơn ngày kết thúc).',
  INVALID_PAGINATION: 'Tham số phân trang không hợp lệ (page >= 0, size từ 1 đến 100).',
  VEHICLE_ACCESS_FORBIDDEN: 'Bạn không có quyền xem hồ sơ vòng đời của số khung (VIN) này.',
  CONFLICT_OWNERSHIP_DIFF:
    'Chủ sở hữu xe trên xưởng khác với khách mua bên Sales — kiểm tra lại customerId (identityUserId).',
  INVALID_SERVICE_TYPE: 'Loại dịch vụ không hợp lệ. Chọn một trong các loại dịch vụ xưởng hỗ trợ.',
  PRELIMINARY_DIAGNOSIS_REQUIRED:
    'Cần nhập chẩn đoán sơ bộ (hoặc chọn gói kiểm tra) trước khi lập Job Card sửa chữa chung.',
  SERVICE_TYPE_MISMATCH:
    'Loại dịch vụ của Job Card không khớp với dịch vụ đã ghi nhận trên phiếu tiếp nhận/lịch hẹn.',
  INVALID_RECEPTION_ODOMETER:
    'Số km tiếp nhận không được nhỏ hơn số km hiện tại của xe hoặc mốc km của lịch hẹn.',
  JOB_CARD_ODOMETER_INVALID:
    'Số km vào xưởng không được nhỏ hơn số km hiện tại của xe hoặc mốc km của lịch hẹn.',
  QUOTATION_NOT_APPROVED:
    'Cần báo giá đã được duyệt trước khi bắt đầu hoặc hoàn tất hạng mục sửa chữa của khách.',
  JOB_CARD_INCOMPLETE: 'Job Card còn hạng mục chưa hoàn tất; hoàn tất hoặc hủy đủ trước khi chuyển bước.',
  DISPATCH_REQUIRED: 'Cần phân công kỹ thuật viên và khoang làm việc trước khi bắt đầu thực hiện.',
  JOB_CARD_HAS_FINISHED_TASKS:
    'Job Card đã có hạng mục hoàn tất nên không thể thay đổi thông tin này.',
  BACKORDER_IN_TRANSIT: 'Phụ tùng đang trên đường về không thể hủy đặt hàng.',
  BACKORDER_CANCEL_FAILED: 'Không hủy được đặt hàng phụ tùng. Thử lại sau.',
  BACKORDER_CANCEL_BLOCKED: 'Đặt hàng phụ tùng đã ở trạng thái không thể hủy.',
  POLICY_PARTS_NOT_APPLICABLE:
    'Chỉ Job Card bảo hành/triệu hồi (hoặc có hạng mục chính sách) mới thao tác phụ tùng chính sách.',
  POLICY_PARTS_REQUIRED:
    'Cần nhập ít nhất một phụ tùng chính sách (hoặc Job Card có chiến dịch triệu hồi để tự lấy mã phụ tùng).',
  POLICY_PARTS_INVALID: 'Mã phụ tùng hoặc số lượng phụ tùng chính sách không hợp lệ.',
  PRE_DELIVERY_ACCESSORY_FORBIDDEN:
    'Bạn không có quyền hoặc không phải nhân viên Sales phụ trách yêu cầu phụ kiện này.',
  PRE_DELIVERY_ACCESSORY_NOT_PENDING_CANCELLATION:
    'Yêu cầu phụ kiện không còn ở trạng thái chờ xưởng đối soát hủy.',
  SALES_STAFF_ID_INVALID: 'Không xác định được mã nhân viên Sales từ phiên đăng nhập.',
  JOB_CARD_NOT_READY_FOR_CLAIM:
    'Chỉ Job Card đã QC đạt, chờ thanh toán, hoàn tất hoặc đã đóng mới lập được hồ sơ claim.',
  INVALID_CLAIM_TYPE: 'Loại claim chỉ nhận WARRANTY hoặc RECALL.',
  WARRANTY_CLAIM_ALREADY_EXISTS: 'Job Card này đã có hồ sơ claim cùng loại đang xử lý.',
  RECALL_CLAIM_NOT_APPLICABLE:
    'Job Card không thuộc chiến dịch triệu hồi hoặc không có hạng mục chính sách để lập claim RECALL.',
  WARRANTY_CLAIM_NOT_APPLICABLE: 'Job Card không có ngữ cảnh bảo hành để lập claim WARRANTY.',
  RECALL_CLAIM_STAFF_ONLY: 'Chỉ chuyên viên bảo hành phù hợp được lập claim triệu hồi.',
  INVALID_OEM_LABOR_RATE: 'Đơn giá công OEM không hợp lệ (không được âm).',
  CURRENT_MILEAGE_REQUIRED: 'Xe chưa có số km hiện tại nên không kiểm tra được điều kiện bảo hành.',
  WARRANTY_KM_EXCEEDED: 'Xe đã vượt giới hạn km bảo hành.',
  WARRANTY_EXPIRED: 'Xe đã hết hạn bảo hành.',
  RETURNED_PART_REQUEST_REQUIRED: 'Thiếu dữ liệu phụ tùng thu hồi.',
  RETURNED_PART_CLAIM_MISMATCH: 'Hồ sơ bảo hành trong đường dẫn và dữ liệu gửi lên không khớp.',
  RETURNED_PART_REFERENCE_REQUIRED: 'Cần chọn hồ sơ bảo hành hoặc Job Card cho phụ tùng thu hồi.',
  RETURNED_PART_NUMBER_INVALID: 'Mã phụ tùng thu hồi phải từ 1 đến 64 ký tự.',
  RETURNED_PART_NAME_INVALID: 'Tên phụ tùng thu hồi phải từ 1 đến 255 ký tự.',
  RETURNED_PART_QUANTITY_INVALID: 'Số lượng phụ tùng thu hồi phải lớn hơn 0.',
  RETURNED_PART_TRACKING_INVALID: 'Số vận đơn tối đa 120 ký tự.',
  RETURNED_PART_NOTE_INVALID: 'Ghi chú tối đa 1000 ký tự.',
  RETURNED_PART_NOT_FOUND: 'Không tìm thấy phụ tùng thu hồi.',
  RETURNED_PART_STATUS_INVALID: 'Trạng thái phụ tùng thu hồi không hợp lệ.',
  RETURNED_PART_INVALID_TRANSITION:
    'Không chuyển được phụ tùng thu hồi sang trạng thái này từ trạng thái hiện tại.',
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
