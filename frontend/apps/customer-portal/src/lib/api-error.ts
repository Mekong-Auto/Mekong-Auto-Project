import { ApiError } from '@mekong/api-client';

/** Mã lỗi ổn định BE cần trả kèm body lỗi (xem tài liệu handoff BE 2026-11-24 §3.3). */
const CODE_MESSAGES: Record<string, string> = {
  PARTS_UNAVAILABLE:
    'Phụ tùng cho hạng mục này đang tạm hết. Vui lòng liên hệ cố vấn dịch vụ để được giữ hàng hoặc dời lịch.',
  QUOTATION_INVALID_STATE:
    'Báo giá vừa thay đổi trạng thái nên thao tác chưa được ghi nhận. Vui lòng tải lại và thử lại.',
  RESERVATION_VERSION_CONFLICT:
    'Phụ tùng vừa được xưởng cập nhật. Vui lòng tải lại trang rồi thử lại.',
  SLOT_FULL:
    'Khung giờ bạn chọn đã đầy. Vui lòng chọn khung giờ khác hoặc liên hệ hotline 1900 6868.',
  CSAT_ALREADY_EXISTS: 'Bạn đã đánh giá lệnh sửa chữa này rồi.',
  VEHICLE_NOT_FOUND: 'Không tìm thấy xe này trong tài khoản của bạn.',
  UNSUPPORTED_VEHICLE_MODEL:
    'Dòng xe này chưa được hỗ trợ đặt lịch trực tuyến. Vui lòng chọn xe khác hoặc gọi hotline 1900 6868 để được đặt hộ.',
  ITEM_ALREADY_DECIDED: 'Hạng mục đã được duyệt hoặc huỷ trước đó. Vui lòng làm mới trang để xem trạng thái mới.',
  RECEPTION_CLOSED: 'Phiếu tiếp nhận đã đóng nên không duyệt hạng mục được nữa.',
  REJECTION_REASON_REQUIRED: 'Cần ghi lý do từ chối để xưởng tư vấn phương án khác.',
  CUSTOMER_APPROVAL_REQUIRED: 'Chỉ chủ xe đăng nhập mới được duyệt hạng mục này.',
  REQUEST_MODE_REQUIRED:
    'Vui lòng chọn hình thức yêu cầu (Chỉ kiểm tra hoặc Sửa chữa theo yêu cầu) cho lịch sửa chữa chung.',
  REQUEST_MODE_NOT_APPLICABLE:
    'Hình thức yêu cầu không áp dụng cho loại dịch vụ này. Vui lòng kiểm tra lại lựa chọn.',
  INSPECTION_SELECTION_REQUIRED:
    'Vui lòng chọn đầy đủ gói kiểm tra và ít nhất một hệ thống cần kiểm tra.',
  INSPECTION_SERVICE_TYPE_REQUIRED:
    'Gói kiểm tra chỉ áp dụng cho loại lịch kiểm tra theo gói. Vui lòng tải lại và chọn lại dịch vụ.',
  INSPECTION_FEE_UNAVAILABLE:
    'Xưởng chưa cấu hình hạng mục phí kiểm tra. Vui lòng liên hệ hotline 1900 6868 để được hỗ trợ.',
  INSPECTION_FEE_NOT_APPLICABLE:
    'Hạng mục phí kiểm tra chưa áp dụng cho dòng xe đã chọn. Vui lòng liên hệ xưởng để được tư vấn.',
  INVALID_SERVICE_TYPE:
    'Loại dịch vụ không khớp với hạng mục đã chọn. Vui lòng kiểm tra lại thông tin đặt lịch.',
  VEHICLE_ACCESS_FORBIDDEN:
    'Xe này không thuộc quyền sở hữu của tài khoản hiện tại nên bạn không thể xem hồ sơ chi tiết.',
  INVALID_DATE_FORMAT: 'Định dạng ngày không hợp lệ. Vui lòng chọn lại theo định dạng YYYY-MM-DD.',
  INVALID_DATE_RANGE: 'Khoảng ngày lọc không hợp lệ (ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc).',
};

export function getApiErrorCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const details = error.details as { code?: unknown } | undefined;
  return typeof details?.code === 'string' ? details.code : undefined;
}

/**
 * Chuyển lỗi API thành câu tiếng Việt hiển thị được.
 * `fallback` dùng cho 404/400 để câu phù hợp ngữ cảnh từng màn hình.
 */
export function describeApiError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) {
    return error instanceof Error && error.message.trim() ? error.message : fallback;
  }

  const code = getApiErrorCode(error);
  if (code && CODE_MESSAGES[code]) return CODE_MESSAGES[code];

  if (error.status === 0) {
    return 'Không kết nối được hệ thống. Vui lòng kiểm tra mạng và thử lại.';
  }
  if (error.status === 401 || error.status === 403) {
    return 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.';
  }
  if (error.status === 404) {
    return fallback;
  }
  if (error.status === 409) {
    return error.message.trim() || 'Dữ liệu vừa được cập nhật ở nơi khác. Vui lòng tải lại trang và thử lại.';
  }
  if (error.status === 400 || error.status === 422) {
    return fallback;
  }
  if (error.status >= 500) {
    return 'Hệ thống đang tạm gián đoạn. Vui lòng thử lại sau ít phút.';
  }
  return fallback;
}
