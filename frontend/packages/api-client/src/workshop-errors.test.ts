import { describe, expect, it } from 'vitest';
import { ApiError } from './http-client';
import { describeWorkshopError, getWorkshopErrorCode } from './workshop-errors';

describe('map lỗi workshop', () => {
  it('đọc code từ body ApiError và ưu tiên message tiếng Việt theo mã', () => {
    const error = new ApiError(409, 'Slot is full', { code: 'SLOT_FULL' });
    expect(getWorkshopErrorCode(error)).toBe('SLOT_FULL');
    expect(describeWorkshopError(error, 'fallback')).toContain('đủ chỗ');
  });

  it('403 báo thiếu quyền theo vai trò', () => {
    expect(describeWorkshopError(new ApiError(403, 'Forbidden'), 'fallback')).toContain('không có quyền');
  });

  it('lỗi nghiệp vụ không có mã dùng fallback của màn hình', () => {
    expect(describeWorkshopError(new ApiError(422, 'Warranty period has expired'), 'Hết hạn bảo hành')).toBe(
      'Hết hạn bảo hành',
    );
  });

  it('lỗi không phải ApiError vẫn trả message gốc', () => {
    expect(describeWorkshopError(new Error('Mất mạng'), 'fallback')).toBe('Mất mạng');
  });

  it('map message tiếng Việt cho mã OEM/warranty/task/quotation/finance/ownership mới', () => {
    const cases: Array<[string, number, string]> = [
      ['OEM_WARRANTY_UNAVAILABLE', 502, 'hệ thống bảo hành của hãng'],
      ['WARRANTY_CLAIM_ALREADY_SUBMITTED_TO_OEM', 409, 'đã được gửi sang hãng'],
      ['WARRANTY_CLAIM_NOT_SUBMITTED_TO_OEM', 409, 'chưa được gửi sang hãng'],
      ['CUSTOMER_ACTION_REQUIRED', 409, 'cổng khách hàng'],
      ['CUSTOMER_PORTAL_LOOKUP_UNAVAILABLE', 503, 'tài khoản cổng khách hàng'],
      ['JOB_TASK_REJECTION_REASON_REQUIRED', 400, 'lý do từ chối hạng mục'],
      ['JOB_TASK_ALREADY_DECIDED', 409, 'đã được duyệt/từ chối'],
      ['TASK_APPROVAL_PENDING', 409, 'chờ khách duyệt'],
      ['QUOTATION_TAX_RATE_INVALID', 400, '0 đến 1'],
      ['PAYMENT_NOT_CONFIRMED', 409, 'Finance'],
      ['PAYMENT_AMOUNT_MISMATCH', 409, 'Số tiền Finance'],
      ['PAYMENT_SOURCE_MISMATCH', 409, 'Nguồn xác nhận thanh toán'],
      ['FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE', 503, 'dịch vụ Finance'],
      ['INVOICE_NOT_FOUND', 409, 'hóa đơn đã duyệt'],
      ['SAME_VEHICLE_OWNER', 409, 'chủ sở hữu hiện tại'],
      ['NEW_CUSTOMER_ID_REQUIRED', 400, 'mã khách hàng mới'],
      ['INVALID_VIN_FORMAT', 400, '17 ký tự'],
      ['INVALID_SERVICE_TYPE', 400, 'Loại dịch vụ không hợp lệ'],
      ['PRELIMINARY_DIAGNOSIS_REQUIRED', 422, 'chẩn đoán sơ bộ'],
      ['SERVICE_TYPE_MISMATCH', 409, 'không khớp với dịch vụ'],
      ['INVALID_RECEPTION_ODOMETER', 400, 'Số km tiếp nhận'],
      ['RECEPTION_ITEM_REQUIRED', 422, 'RECEPTION_ITEM_REQUIRED'],
      ['JOB_CARD_ODOMETER_INVALID', 400, 'Số km vào xưởng'],
      ['QUOTATION_NOT_APPROVED', 409, 'báo giá đã được duyệt'],
      ['JOB_CARD_INCOMPLETE', 409, 'còn hạng mục chưa hoàn tất'],
      ['DISPATCH_REQUIRED', 409, 'phân công kỹ thuật viên'],
      ['JOB_CARD_HAS_FINISHED_TASKS', 409, 'đã có hạng mục hoàn tất'],
      ['BACKORDER_IN_TRANSIT', 409, 'trên đường về'],
      ['BACKORDER_CANCEL_FAILED', 502, 'Không hủy được đặt hàng'],
      ['BACKORDER_CANCEL_BLOCKED', 409, 'không thể hủy'],
      ['POLICY_PARTS_NOT_APPLICABLE', 422, 'bảo hành/triệu hồi'],
      ['POLICY_PARTS_REQUIRED', 400, 'ít nhất một phụ tùng chính sách'],
      ['POLICY_PARTS_INVALID', 400, 'Mã phụ tùng hoặc số lượng'],
      ['PRE_DELIVERY_ACCESSORY_FORBIDDEN', 403, 'nhân viên Sales phụ trách'],
      ['PRE_DELIVERY_ACCESSORY_NOT_PENDING_CANCELLATION', 409, 'chờ xưởng đối soát hủy'],
      ['SALES_STAFF_ID_INVALID', 403, 'mã nhân viên Sales'],
      ['JOB_CARD_NOT_READY_FOR_CLAIM', 409, 'QC đạt'],
      ['INVALID_CLAIM_TYPE', 400, 'WARRANTY hoặc RECALL'],
      ['WARRANTY_CLAIM_ALREADY_EXISTS', 409, 'cùng loại đang xử lý'],
      ['RECALL_CLAIM_NOT_APPLICABLE', 422, 'chiến dịch triệu hồi'],
      ['WARRANTY_CLAIM_NOT_APPLICABLE', 422, 'ngữ cảnh bảo hành'],
      ['RECALL_CLAIM_STAFF_ONLY', 403, 'claim triệu hồi'],
      ['INVALID_OEM_LABOR_RATE', 400, 'Đơn giá công OEM'],
      ['CURRENT_MILEAGE_REQUIRED', 422, 'số km hiện tại'],
      ['WARRANTY_KM_EXCEEDED', 422, 'giới hạn km'],
      ['WARRANTY_EXPIRED', 422, 'hết hạn bảo hành'],
      ['RETURNED_PART_REQUEST_REQUIRED', 400, 'Thiếu dữ liệu phụ tùng thu hồi'],
      ['RETURNED_PART_CLAIM_MISMATCH', 400, 'không khớp'],
      ['RETURNED_PART_REFERENCE_REQUIRED', 400, 'hồ sơ bảo hành hoặc Job Card'],
      ['RETURNED_PART_NUMBER_INVALID', 400, '1 đến 64 ký tự'],
      ['RETURNED_PART_NAME_INVALID', 400, '1 đến 255 ký tự'],
      ['RETURNED_PART_QUANTITY_INVALID', 400, 'lớn hơn 0'],
      ['RETURNED_PART_TRACKING_INVALID', 400, 'tối đa 120 ký tự'],
      ['RETURNED_PART_NOTE_INVALID', 400, 'tối đa 1000 ký tự'],
      ['RETURNED_PART_NOT_FOUND', 404, 'Không tìm thấy phụ tùng thu hồi'],
      ['RETURNED_PART_STATUS_INVALID', 400, 'Trạng thái phụ tùng thu hồi'],
      ['RETURNED_PART_INVALID_TRANSITION', 409, 'Không chuyển được phụ tùng thu hồi'],
      ['SCHEDULE_SHORTAGE_PAYLOAD_REQUIRED', 400, 'dữ liệu cập nhật lịch'],
      ['INVALID_SCHEDULE_RANGE', 400, 'dự kiến hoàn tất'],
      ['SHORTAGE_PART_NUMBER_REQUIRED', 400, 'mã phụ tùng'],
      ['SHORTAGE_QUANTITY_INVALID', 400, 'lớn hơn 0'],
      ['TECHNICIAN_NOTES_ONLY', 400, 'ghi chú kết quả kiểm tra'],
      ['JOB_TASK_UPDATE_EMPTY', 400, 'ít nhất một thông tin'],
      ['INVALID_GROUP_BY', 400, 'AUTO, DAY hoặc HOUR'],
      ['INVALID_DATE_RANGE_FOR_HOURLY_GROUP', 400, 'tối đa 7 ngày'],
      ['INVALID_DATE_FORMAT', 400, 'Định dạng ngày lọc'],
      ['INVALID_DATE_RANGE', 400, 'Khoảng ngày lọc'],
      ['INVALID_PAGINATION', 400, 'phân trang không hợp lệ'],
      ['VEHICLE_ACCESS_FORBIDDEN', 403, 'vòng đời của số khung'],
      ['CONFLICT_OWNERSHIP_DIFF', 409, 'identityUserId'],
    ];
    for (const [code, status, expected] of cases) {
      const message = describeWorkshopError(
        new ApiError(status, 'backend detail', { code }),
        'fallback',
      );
      expect(message).toContain(expected);
      expect(message).not.toBe('fallback');
    }
  });
});
