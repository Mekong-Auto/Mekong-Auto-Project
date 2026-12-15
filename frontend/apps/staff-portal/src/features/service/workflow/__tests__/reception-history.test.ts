import { describe, expect, it } from 'vitest';
import {
  receptionEventLabel,
  receptionHistoryReason,
  receptionHistoryTransition,
  receptionRoleLabel,
  receptionStatusLabel,
} from '../reception-history';

describe('reception history labels', () => {
  it('dịch trạng thái, vai trò và sự kiện sang nhãn tiếng Việt', () => {
    expect(receptionStatusLabel('CHECKING')).toBe('Đang kiểm tra');
    expect(receptionStatusLabel('RECEIVED')).toBe('Đã tiếp nhận');
    expect(receptionRoleLabel('SERVICE_ADVISOR')).toBe('Cố vấn dịch vụ');
    expect(receptionRoleLabel('ROLE_FOREMAN_QC')).toBe('Quản đốc xưởng / QC');
    expect(receptionRoleLabel('UNKNOWN_ROLE')).toBe('UNKNOWN_ROLE');
    expect(receptionEventLabel('REOPENED')).toBe('Tạo lại phiếu tiếp nhận');
    expect(receptionEventLabel('RETURNED_TO_WAITING')).toBe('Trả về chờ khoang');
    expect(receptionEventLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });

  it('dựng dòng chuyển trạng thái và bỏ trạng thái cũ trùng trạng thái mới', () => {
    expect(receptionHistoryTransition({ previousStatus: 'CHECKING', newStatus: 'RECEIVED' })).toBe(
      'Đang kiểm tra → Đã tiếp nhận',
    );
    expect(receptionHistoryTransition({ previousStatus: null, newStatus: 'CHECKING' })).toBe(
      'Đang kiểm tra',
    );
    expect(receptionHistoryTransition({ previousStatus: 'CHECKING', newStatus: 'CHECKING' })).toBe(
      'Đang kiểm tra',
    );
  });

  it('gắn nhãn lý do đúng ngữ cảnh và dịch chuỗi hệ thống BE', () => {
    expect(
      receptionHistoryReason({ eventType: 'CREATED', reason: '0' }),
    ).toEqual({ label: 'Ghi chú check-in', text: '0' });
    expect(
      receptionHistoryReason({
        eventType: 'RECEIVED',
        reason: 'Customer handover acknowledged',
      }),
    ).toEqual({ label: 'Xác nhận', text: 'Khách đã ký xác nhận bàn giao' });
    expect(
      receptionHistoryReason({ eventType: 'CANCELLED', reason: 'Khách đổi lịch' }),
    ).toEqual({ label: 'Lý do huỷ', text: 'Khách đổi lịch' });
    expect(receptionHistoryReason({ eventType: 'CREATED', reason: '   ' })).toBeNull();
  });
});
