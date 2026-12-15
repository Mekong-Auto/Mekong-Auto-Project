import { describe, expect, it } from 'vitest';
import { changeLogActorLabel, describeJobCardChangeLog } from '../job-card-change-log';

function entry(overrides: Partial<Parameters<typeof describeJobCardChangeLog>[0]> = {}) {
  return {
    actionType: 'RO_UPDATED',
    fieldName: null,
    oldValue: null,
    newValue: null,
    reason: null,
    changedBy: 'advisor',
    ...overrides,
  };
}

describe('job-card-change-log', () => {
  it('translates action/actor and hides UUID-only technical fields', () => {
    const task = describeJobCardChangeLog(
      entry({
        actionType: 'TASK_CREATED',
        fieldName: 'source_request_item_id',
        newValue: '1bf44107-4a39-4e7c-9283-ae659574a4e3',
        reason: 'Tạo task từ hạng mục Reception.',
      }),
    );
    expect(task).toEqual({ actionLabel: 'Thêm hạng mục', actorLabel: 'Cố vấn dịch vụ' });

    const reception = describeJobCardChangeLog(
      entry({
        actionType: 'CREATED_FROM_RECEPTION',
        fieldName: 'reception_id',
        newValue: '54b63f0e-51bd-42a6-8328-ba92e0504a36',
      }),
    );
    expect(reception).toEqual({ actionLabel: 'Tạo từ phiếu tiếp nhận', actorLabel: 'Cố vấn dịch vụ' });
  });

  it('strips the workshop marker and hides marker-only symptom updates', () => {
    const display = describeJobCardChangeLog(
      entry({
        fieldName: 'initial_symptoms',
        oldValue: 'Ghi chú tiếp nhận: 0',
        newValue: 'Ghi chú tiếp nhận: 0\n[WORKSHOP-FLOW]\nrequestMode=INSPECT_THEN_REPAIR\n[/WORKSHOP-FLOW]',
        reason: 'Bổ sung thông tin phiếu sửa chữa.',
      }),
    );
    expect(display).toEqual({
      actionLabel: 'Cập nhật thông tin',
      detail: 'Cập nhật thông tin bàn giao xưởng.',
      actorLabel: 'Cố vấn dịch vụ',
    });

    const changed = describeJobCardChangeLog(
      entry({
        fieldName: 'initial_symptoms',
        oldValue: 'Tiếng gõ gầm trước',
        newValue: 'Tiếng gõ gầm trước khi qua đường xấu\n[WORKSHOP-FLOW]\nlane=INSPECT_FIRST\n[/WORKSHOP-FLOW]',
      }),
    );
    expect(changed.fieldLabel).toBe('Triệu chứng / ghi chú');
    expect(changed.oldValue).toBe('Tiếng gõ gầm trước');
    expect(changed.newValue).toBe('Tiếng gõ gầm trước khi qua đường xấu');
  });

  it('translates enum/number values and keeps meaningful reasons', () => {
    const fuel = describeJobCardChangeLog(
      entry({ fieldName: 'fuel_level', oldValue: 'HALF', newValue: 'FULL' }),
    );
    expect(fuel.fieldLabel).toBe('Mức nhiên liệu');
    expect(fuel.oldValue).toBe('1/2 bình');
    expect(fuel.newValue).toBe('Đầy bình');

    const approval = describeJobCardChangeLog(
      entry({
        actionType: 'TASK_APPROVAL_UPDATED',
        fieldName: 'approval_status',
        oldValue: 'PENDING_APPROVAL',
        newValue: 'APPROVED',
        reason: 'Khách đồng ý qua điện thoại.',
        changedBy: 'system',
      }),
    );
    expect(approval.fieldLabel).toBe('Trạng thái duyệt');
    expect(approval.oldValue).toBe('Chờ khách duyệt');
    expect(approval.newValue).toBe('Đã duyệt');
    expect(approval.detail).toBe('Khách đồng ý qua điện thoại.');
    expect(approval.actorLabel).toBe('Hệ thống');
  });

  it('falls back for unknown actions and actors, and uses reason when values are unchanged', () => {
    const preapproved = describeJobCardChangeLog(
      entry({
        actionType: 'POLICY_PREAPPROVED',
        fieldName: 'billing_mode',
        oldValue: 'WARRANTY_ONLY',
        newValue: 'WARRANTY_ONLY',
        reason: 'Chấp thuận trước luồng Job Card chỉ thanh toán theo chính sách.',
      }),
    );
    expect(preapproved).toEqual({
      actionLabel: 'Áp dụng thanh toán theo chính sách',
      detail: 'Chấp thuận trước luồng Job Card chỉ thanh toán theo chính sách.',
      actorLabel: 'Cố vấn dịch vụ',
    });

    expect(changeLogActorLabel('technician')).toBe('Kỹ thuật viên');
    expect(changeLogActorLabel('nguyenvana')).toBe('nguyenvana');
    expect(
      describeJobCardChangeLog(entry({ actionType: 'NEW_ACTION', reason: 'Ghi chú mới' })),
    ).toEqual({ actionLabel: 'NEW_ACTION', detail: 'Ghi chú mới', actorLabel: 'Cố vấn dịch vụ' });
  });
});
