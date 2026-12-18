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
});
