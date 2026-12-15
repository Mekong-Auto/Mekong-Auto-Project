import { describe, expect, it } from 'vitest';
import { permissionsForRoles } from './permissions';

describe('RBAC theo mô hình vận hành', () => {
  it('Giám đốc xem được nhưng không thao tác nghiệp vụ', () => {
    const permissions = permissionsForRoles(['GENERAL_MANAGER']);
    expect(permissions).toContain('QUOTE_APPROVE');
    expect(permissions).toContain('JOB_CARD_VIEW');
    expect(permissions).toContain('VIN_HOLD');
    expect(permissions).not.toContain('JOB_CARD_UPDATE');
    expect(permissions).not.toContain('PARTS_ISSUE');
    expect(permissions).not.toContain('PAYMENT_CONFIRM');
  });

  it('thu ngân chỉ xem được danh sách giữ VIN', () => {
    const permissions = permissionsForRoles(['FINANCE_CASHIER']);
    expect(permissions).toContain('VIN_HOLD');
    expect(permissions).not.toContain('LEAD_VIEW');
  });

  it('Quản trị hệ thống chỉ quản lý tài khoản và báo cáo', () => {
    expect(permissionsForRoles(['SYSTEM_ADMIN'])).toEqual(['USER_MANAGE', 'REPORT_VIEW']);
  });

  it('Kỹ thuật viên không có quyền duyệt QC', () => {
    const permissions = permissionsForRoles(['TECHNICIAN']);
    expect(permissions).toContain('JOB_CARD_UPDATE');
    expect(permissions).not.toContain('QC_APPROVE');
  });

  it('nhiều vai trò thì hợp quyền (kiêm nhiệm)', () => {
    const permissions = permissionsForRoles(['TECHNICIAN', 'SERVICE_ADVISOR']);
    expect(permissions).toContain('JOB_CARD_UPDATE');
    expect(permissions).toContain('QUOTE_CREATE');
    expect(permissions).not.toContain('QC_APPROVE');
  });
});
