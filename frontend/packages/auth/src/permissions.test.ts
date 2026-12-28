import { describe, expect, it } from 'vitest';
import { permissionsForRoles } from './permissions';

describe('RBAC theo mô hình vận hành', () => {
  it('Giám đốc xem được nhưng không thao tác nghiệp vụ', () => {
    const permissions = permissionsForRoles(['GENERAL_MANAGER']);
    expect(permissions).not.toContain('QUOTE_APPROVE');
    expect(permissions).toContain('LEAD_VIEW');
    expect(permissions).not.toContain('QUOTE_CREATE');
    expect(permissions).toContain('JOB_CARD_VIEW');
    expect(permissions).toContain('WARRANTY_VIEW');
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

  it('Quản trị hệ thống chỉ quản lý tài khoản, báo cáo và xem bảo hành', () => {
    expect(permissionsForRoles(['SYSTEM_ADMIN'])).toEqual(['USER_MANAGE', 'REPORT_VIEW', 'WARRANTY_VIEW']);
  });

  it('Kỹ thuật viên không có quyền duyệt QC', () => {
    const permissions = permissionsForRoles(['TECHNICIAN']);
    expect(permissions).toContain('JOB_CARD_UPDATE');
    expect(permissions).not.toContain('QC_APPROVE');
  });

  it('nhiều vai trò thì hợp quyền (kiêm nhiệm)', () => {
    const permissions = permissionsForRoles(['TECHNICIAN', 'SALES_MANAGER']);
    expect(permissions).toContain('JOB_CARD_UPDATE');
    expect(permissions).toContain('QUOTE_CREATE');
    expect(permissions).toContain('QUOTE_APPROVE');
    expect(permissions).not.toContain('QC_APPROVE');

    const dualManager = permissionsForRoles(['GENERAL_MANAGER', 'SALES_MANAGER']);
    expect(dualManager).toContain('QUOTE_APPROVE');
  });

  it('Cố vấn dịch vụ có thể gửi báo giá sửa chữa nhưng không truy cập luồng báo giá kinh doanh', () => {
    const permissions = permissionsForRoles(['SERVICE_ADVISOR']);
    expect(permissions).toContain('JOB_CARD_VIEW');
    expect(permissions).toContain('WARRANTY_CLAIM_MANAGE');
    expect(permissions).not.toContain('LEAD_VIEW');
    expect(permissions).toContain('QUOTE_CREATE');
  });

  it('Chuyên viên bảo hành có quyền xử lý bảo hành và triệu hồi', () => {
    const permissions = permissionsForRoles(['WARRANTY_SPECIALIST']);
    expect(permissions).toContain('WARRANTY_CLAIM_MANAGE');
    expect(permissions).toContain('RECALL_MANAGE');
    expect(permissions).not.toContain('QUOTE_CREATE');
  });
});
