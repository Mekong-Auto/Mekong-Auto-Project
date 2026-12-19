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
      ['FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE', 503, 'dịch vụ Finance'],
      ['SAME_VEHICLE_OWNER', 409, 'chủ sở hữu hiện tại'],
      ['NEW_CUSTOMER_ID_REQUIRED', 400, 'mã khách hàng mới'],
      ['INVALID_VIN_FORMAT', 400, '17 ký tự'],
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
