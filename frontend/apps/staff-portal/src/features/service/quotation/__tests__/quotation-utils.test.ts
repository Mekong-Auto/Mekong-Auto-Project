import { describe, expect, it } from 'vitest';
import type { StaffJobTask, StaffQuotation } from '@mekong/api-client';
import {
  DEFAULT_TAX_RATE_PERCENT,
  isEligibleQuotationTask,
  laborOfTasks,
  parseQuotationParts,
  quotationTaxRatePercent,
} from '../quotation-utils';

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Thay dầu',
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'PENDING',
    taskType: 'MAINTENANCE',
    billingParty: 'CUSTOMER',
    approvalStatus: 'NOT_REQUIRED',
    ...overrides,
  };
}

function quotation(overrides: Partial<StaffQuotation> = {}): StaffQuotation {
  return {
    id: 'q-1',
    jobCardId: 'job-1',
    totalLaborCost: 200_000,
    totalPartsCost: 0,
    taxAmount: 20_000,
    grandTotal: 220_000,
    current: true,
    partsItems: '[]',
    quotationVersion: 1,
    status: 'DRAFT',
    ...overrides,
  };
}

describe('quotation-utils — thuế, taskId và điều kiện tính công BE', () => {
  it('parseQuotationParts giữ taskId hợp lệ và chuẩn hoá rỗng/không phải string thành null', () => {
    const parts = parseQuotationParts(
      JSON.stringify([
        { partNumber: 'P1', partName: 'Lọc', quantity: 2, unitPrice: 100, taskId: 'task-1' },
        { partNumber: 'P2', partName: 'Dầu', quantity: 1, unitPrice: 50, taskId: '' },
        { partNumber: 'P3', partName: 'Bugi', quantity: 4, unitPrice: 20, taskId: 123 },
      ]),
    );
    expect(parts[0].taskId).toBe('task-1');
    expect(parts[1].taskId).toBeNull();
    expect(parts[2].taskId).toBeNull();
  });

  it('parseQuotationParts chịu được JSON hỏng hoặc không phải mảng', () => {
    expect(parseQuotationParts('{broken')).toEqual([]);
    expect(parseQuotationParts('{"a":1}')).toEqual([]);
    expect(parseQuotationParts(null)).toEqual([]);
  });

  it('isEligibleQuotationTask khớp QuotationLineEligibility: CUSTOMER, chưa huỷ, không DIAGNOSIS, đã duyệt/không cần duyệt', () => {
    expect(isEligibleQuotationTask(task())).toBe(true);
    expect(isEligibleQuotationTask(task({ approvalStatus: 'APPROVED' }))).toBe(true);
    expect(isEligibleQuotationTask(task({ billingParty: 'WARRANTY' }))).toBe(false);
    expect(isEligibleQuotationTask(task({ billingParty: 'RECALL' }))).toBe(false);
    expect(isEligibleQuotationTask(task({ billingParty: undefined }))).toBe(false);
    expect(isEligibleQuotationTask(task({ status: 'CANCELLED' }))).toBe(false);
    expect(isEligibleQuotationTask(task({ taskType: 'DIAGNOSIS' }))).toBe(false);
    expect(isEligibleQuotationTask(task({ approvalStatus: 'PENDING_APPROVAL' }))).toBe(false);
    expect(isEligibleQuotationTask(task({ approvalStatus: 'REJECTED' }))).toBe(false);
  });

  it('laborOfTasks chỉ cộng hạng mục đủ điều kiện', () => {
    const labor = laborOfTasks([
      task({ id: 't1', standardLaborHours: 1, hourlyRate: 200_000 }),
      task({ id: 't2', standardLaborHours: 2, hourlyRate: 150_000, approvalStatus: 'APPROVED' }),
      task({ id: 't3', standardLaborHours: 5, hourlyRate: 999_000, billingParty: 'WARRANTY' }),
      task({ id: 't4', standardLaborHours: 3, hourlyRate: 999_000, status: 'CANCELLED' }),
      task({ id: 't5', standardLaborHours: 3, hourlyRate: 999_000, taskType: 'DIAGNOSIS' }),
      task({ id: 't6', standardLaborHours: 3, hourlyRate: 999_000, approvalStatus: 'PENDING_APPROVAL' }),
    ]);
    expect(labor).toBe(500_000);
  });

  it('quotationTaxRatePercent ưu tiên taxRate BE lưu dạng thập phân', () => {
    expect(quotationTaxRatePercent(null)).toBe(DEFAULT_TAX_RATE_PERCENT);
    expect(quotationTaxRatePercent(quotation({ taxRate: 0.08 }))).toBe('8');
    expect(quotationTaxRatePercent(quotation({ taxRate: 0.1 }))).toBe('10');
    expect(quotationTaxRatePercent(quotation({ taxRate: 0, taxAmount: 0 }))).toBe('0');
  });

  it('quotationTaxRatePercent fallback bản cũ suy ngược trên công + phụ tùng + phí kiểm tra', () => {
    const legacy = quotation({
      taxRate: undefined,
      totalLaborCost: 100_000,
      totalPartsCost: 100_000,
      totalInspectionFee: 50_000,
      taxAmount: 25_000,
    });
    expect(quotationTaxRatePercent(legacy)).toBe('10');

    const zeroBase = quotation({
      taxRate: undefined,
      totalLaborCost: 0,
      totalPartsCost: 0,
      totalInspectionFee: 0,
      taxAmount: 0,
    });
    expect(quotationTaxRatePercent(zeroBase)).toBe(DEFAULT_TAX_RATE_PERCENT);
  });
});
