import { describe, expect, it } from 'vitest';
import type { StaffJobTask } from '@mekong/api-client';
import {
  branchTasksOf,
  evaluateWarrantyPolicy,
  findOpenWarrantyClaim,
  isRecallTask,
  isRecallVinReadyForHandoff,
  isWarrantyTask,
  isZeroCostTask,
  orderedRecallCampaigns,
  resolveReceptionBillingMode,
  resolveWarrantyOverride,
  verifyHandoffValidationError,
  zeroCostTasksOf,
} from '../warranty-recall';

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Hạng mục',
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'PENDING',
    taskType: 'REPAIR',
    approvalStatus: 'NOT_REQUIRED',
    ...overrides,
  };
}

describe('chính sách bảo hành/triệu hồi — quy tắc tiếp nhận', () => {
  it('phân billingMode: không xác minh → CUSTOMER_PAY; có việc ngoài → MIXED; còn lại giữ 0đ', () => {
    expect(resolveReceptionBillingMode(null, false)).toBe('CUSTOMER_PAY');
    expect(resolveReceptionBillingMode(null, true)).toBe('CUSTOMER_PAY');
    expect(resolveReceptionBillingMode('WARRANTY', false)).toBe('WARRANTY_ONLY');
    expect(resolveReceptionBillingMode('WARRANTY', true)).toBe('MIXED');
    expect(resolveReceptionBillingMode('RECALL', false)).toBe('RECALL_ONLY');
    expect(resolveReceptionBillingMode('RECALL', true)).toBe('MIXED');
  });

  it('ghi đè bảo hành chỉ hợp lệ khi quản lý tick và có lý do', () => {
    expect(resolveWarrantyOverride(true, true, '  Khách VIP  ')).toEqual({ valid: true, reason: 'Khách VIP' });
    expect(resolveWarrantyOverride(true, true, '   ').valid).toBe(false);
    expect(resolveWarrantyOverride(true, false, 'Lý do').valid).toBe(false);
    expect(resolveWarrantyOverride(false, true, 'Lý do').valid).toBe(false);
  });

  it('chặn VIN không thuộc chiến dịch/đã resolved, bỏ qua khi đang tải hoặc lỗi', () => {
    expect(isRecallVinReadyForHandoff({ campaignSelected: true, matchedVin: { resolved: false }, loading: false, failed: false })).toBe(true);
    expect(isRecallVinReadyForHandoff({ campaignSelected: true, matchedVin: { resolved: true }, loading: false, failed: false })).toBe(false);
    expect(isRecallVinReadyForHandoff({ campaignSelected: false, matchedVin: { resolved: false }, loading: false, failed: false })).toBe(false);
    expect(isRecallVinReadyForHandoff({ campaignSelected: true, matchedVin: null, loading: false, failed: false })).toBe(false);
    expect(isRecallVinReadyForHandoff({ campaignSelected: true, matchedVin: { resolved: false }, loading: true, failed: false })).toBe(false);
    expect(isRecallVinReadyForHandoff({ campaignSelected: true, matchedVin: { resolved: false }, loading: false, failed: true })).toBe(false);
  });

  it('quá hạn bảo hành/lố km chặn tạo phiếu 0đ, trừ khi quản lý ghi đè kèm lý do', () => {
    const base = {
      isVerifyReception: true,
      branch: 'WARRANTY' as const,
      campaignSelected: false,
      matchedVin: null,
      warrantyState: 'EXPIRED' as const,
      canOverride: false,
      overrideChecked: false,
      overrideReason: '',
    };
    expect(verifyHandoffValidationError({ ...base, isVerifyReception: false })).toBeNull();
    expect(verifyHandoffValidationError({ ...base, branch: null })).toContain('Chọn nhánh xác minh');
    expect(verifyHandoffValidationError(base)).toContain('chặn tạo phiếu 0đ');
    expect(verifyHandoffValidationError({ ...base, canOverride: true })).toContain('đánh dấu duyệt ghi đè');
    expect(verifyHandoffValidationError({ ...base, canOverride: true, overrideChecked: true })).toContain('ghi lý do');
    expect(
      verifyHandoffValidationError({
        ...base,
        canOverride: true,
        overrideChecked: true,
        overrideReason: 'Hãng chấp thuận ngoại lệ',
      }),
    ).toBeNull();
    expect(verifyHandoffValidationError({ ...base, warrantyState: 'ACTIVE' })).toBeNull();
  });

  it('triệu hồi: bắt buộc chiến dịch, VIN thuộc danh sách và chưa resolved', () => {
    const base = {
      isVerifyReception: true,
      branch: 'RECALL' as const,
      campaignSelected: true,
      matchedVin: { resolved: false },
      warrantyState: 'ACTIVE' as const,
      canOverride: false,
      overrideChecked: false,
      overrideReason: '',
    };
    expect(verifyHandoffValidationError(base)).toBeNull();
    expect(verifyHandoffValidationError({ ...base, campaignSelected: false })).toContain('Chưa chọn chiến dịch');
    expect(verifyHandoffValidationError({ ...base, matchedVin: null })).toContain('không thuộc danh sách');
    expect(verifyHandoffValidationError({ ...base, matchedVin: { resolved: true } })).toContain('không tạo phiếu 0đ trùng');
  });
});

describe('evaluateWarrantyPolicy ưu tiên summary BE trả kèm hồ sơ xe', () => {
  it('eligible → ACTIVE', () => {
    const policy = evaluateWarrantyPolicy({
      warrantyEndDate: '2027-01-01',
      warrantyKmLimit: 100000,
      currentMileage: 40000,
      warrantyPolicy: { eligible: true, endDate: '2027-01-01', kmLimit: 100000, currentMileage: 40000, kmRemaining: 60000 },
    });
    expect(policy.state).toBe('ACTIVE');
    expect(policy.kmRemaining).toBe(60000);
    expect(policy.reasons).toEqual([]);
  });

  it('lố km → EXPIRED kèm lý do số km vượt', () => {
    const policy = evaluateWarrantyPolicy({
      warrantyEndDate: '2027-01-01',
      warrantyKmLimit: 100000,
      currentMileage: 120000,
      warrantyPolicy: { eligible: false, reason: 'WARRANTY_KM_EXCEEDED', kmLimit: 100000, currentMileage: 120000, kmRemaining: -20000 },
    });
    expect(policy.state).toBe('EXPIRED');
    expect(policy.reasons.join(' ')).toContain('vượt hạn mức');
    expect(policy.reasons.join(' ')).toContain('20.000 km');
  });

  it('chưa cấu hình/thiếu km → UNKNOWN; quá hạn → EXPIRED', () => {
    expect(
      evaluateWarrantyPolicy({ warrantyPolicy: { eligible: false, reason: 'WARRANTY_NOT_CONFIGURED' } }).state,
    ).toBe('UNKNOWN');
    expect(
      evaluateWarrantyPolicy({ warrantyPolicy: { eligible: false, reason: 'CURRENT_MILEAGE_UNAVAILABLE' } }).state,
    ).toBe('UNKNOWN');
    expect(
      evaluateWarrantyPolicy({ warrantyPolicy: { eligible: false, reason: 'WARRANTY_EXPIRED' } }).state,
    ).toBe('EXPIRED');
  });

  it('không có summary thì fallback theo ngày/km hồ sơ xe', () => {
    expect(
      evaluateWarrantyPolicy({ warrantyEndDate: '2020-01-01', warrantyKmLimit: 100000, currentMileage: 20000 }).state,
    ).toBe('EXPIRED');
    expect(
      evaluateWarrantyPolicy({ warrantyEndDate: '2099-01-01', warrantyKmLimit: 100000, currentMileage: 20000 }).state,
    ).toBe('ACTIVE');
  });
});

describe('hạng mục 0đ theo billingParty', () => {
  it('nhận diện bảo hành/triệu hồi theo billingParty, fallback tên/taskType cũ', () => {
    expect(isRecallTask({ taskType: 'REPAIR', billingParty: 'RECALL' })).toBe(true);
    expect(isRecallTask({ taskType: 'RECALL', billingParty: null })).toBe(true);
    expect(isWarrantyTask({ taskName: 'Bảo hành: Kêu gầm', notes: '', billingParty: 'WARRANTY' })).toBe(true);
    expect(isWarrantyTask({ taskName: '[BẢO HÀNH] Thay bơm', notes: '', billingParty: null })).toBe(true);
    expect(isWarrantyTask({ taskName: 'Thay dầu', notes: '[WARRANTY]', billingParty: null })).toBe(true);
    expect(isWarrantyTask({ taskName: 'Thay dầu', notes: '', billingParty: 'CUSTOMER' })).toBe(false);
  });

  it('lọc task đã hủy và tách đúng nhánh chi trả', () => {
    const tasks = [
      task({ id: 'w1', taskName: 'Bảo hành A', billingParty: 'WARRANTY', status: 'PENDING' }),
      task({ id: 'r1', taskType: 'RECALL', billingParty: 'RECALL', status: 'PENDING' }),
      task({ id: 'c1', taskName: 'Khách trả', billingParty: 'CUSTOMER', status: 'PENDING' }),
      task({ id: 'w2', taskName: 'Bảo hành hủy', billingParty: 'WARRANTY', status: 'CANCELLED' }),
    ];
    expect(isZeroCostTask(tasks[2])).toBe(false);
    expect(zeroCostTasksOf(tasks).map((t) => t.id)).toEqual(['w1', 'r1']);
    expect(branchTasksOf(tasks, 'WARRANTY').map((t) => t.id)).toEqual(['w1']);
    expect(branchTasksOf(tasks, 'RECALL').map((t) => t.id)).toEqual(['r1']);
  });

  it('tái sử dụng claim bảo hành còn mở', () => {
    expect(findOpenWarrantyClaim([])).toBeNull();
    expect(
      findOpenWarrantyClaim([
        { id: 1, vin: 'VIN', status: 'CLOSED', evidenceImages: '[]' },
        { id: 2, vin: 'VIN', status: 'APPROVED', evidenceImages: '[]' },
      ])?.id,
    ).toBe(2);
  });
});

describe('orderedRecallCampaigns — an toàn với dữ liệu triệu hồi legacy', () => {
  it('không crash khi chiến dịch thiếu cả issuedAt và createdAt; ACTIVE đứng trước', () => {
    const campaigns = [
      { id: 'old', campaignCode: 'OLD', title: 'Cũ', defaultTaskName: 'Cũ', status: 'INACTIVE', createdAt: '' },
      { id: 'new', campaignCode: 'NEW', title: 'Mới', defaultTaskName: 'Mới', status: 'ACTIVE', createdAt: '' },
    ];
    expect(orderedRecallCampaigns(campaigns).map((campaign) => campaign.id)).toEqual(['new', 'old']);
  });

  it('sắp xếp theo issuedAt rồi createdAt, thiếu ngày xếp sau ngày có dữ liệu', () => {
    const campaigns = [
      { id: 'no-date', campaignCode: 'A', title: 'A', defaultTaskName: 'A', status: 'ACTIVE', createdAt: '' },
      { id: 'issued', campaignCode: 'B', title: 'B', defaultTaskName: 'B', status: 'ACTIVE', createdAt: '', issuedAt: '2026-12-01T00:00:00+07:00' },
      { id: 'created', campaignCode: 'C', title: 'C', defaultTaskName: 'C', status: 'ACTIVE', createdAt: '2026-12-02T00:00:00+07:00' },
    ];
    expect(orderedRecallCampaigns(campaigns).map((campaign) => campaign.id)).toEqual([
      'created',
      'issued',
      'no-date',
    ]);
  });
});
