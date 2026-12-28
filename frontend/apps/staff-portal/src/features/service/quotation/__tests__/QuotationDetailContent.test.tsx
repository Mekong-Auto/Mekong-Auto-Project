/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { StaffJobTask, StaffQuotation } from '@mekong/api-client';
import { QuotationDetailContent } from '../QuotationDetailContent';
import { statusOf } from '../../../../shared/lib/status';

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Thay dầu động cơ',
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'PENDING',
    ...overrides,
  };
}

function quotation(overrides: Partial<StaffQuotation> = {}): StaffQuotation {
  return {
    id: 'q-1',
    jobCardId: 'job-1',
    totalLaborCost: 200_000,
    totalPartsCost: 100_000,
    totalInspectionFee: 50_000,
    taxRate: 0.08,
    taxAmount: 28_000,
    grandTotal: 378_000,
    current: true,
    partsItems: JSON.stringify([
      { partNumber: 'P-ABC', partName: 'Lọc dầu', quantity: 2, unitPrice: 50_000, taskId: 'task-1' },
      { partNumber: 'P-XYZ', partName: 'Dầu máy', quantity: 1, unitPrice: 40_000, taskId: 'task-missing' },
    ]),
    quotationVersion: 2,
    status: 'PARTIALLY_APPROVED',
    ...overrides,
  };
}

afterEach(cleanup);

describe('QuotationDetailContent — tên hạng mục, phí kiểm tra, thuế suất', () => {
  it('hiển thị tên hạng mục theo taskId, fallback UUID rút gọn và phí kiểm tra/thuế %', () => {
    render(<QuotationDetailContent quotation={quotation()} tasks={[task()]} />);

    expect(screen.getByText('Thay dầu động cơ')).toBeTruthy();
    expect(screen.getByText('Hạng mục task-mis')).toBeTruthy();
    expect(screen.getByText('Lọc dầu')).toBeTruthy();
    expect(screen.getByText('Phí kiểm tra')).toBeTruthy();
    expect(screen.getByText('Thuế GTGT (8%)')).toBeTruthy();
    expect(screen.getByText('Khách duyệt một phần')).toBeTruthy();
    expect(screen.getByText(/bị loại khỏi tổng/)).toBeTruthy();
  });

  it('hiển thị nhãn PARTIALLY_APPROVED và trạng thái đã duyệt', () => {
    expect(statusOf('PARTIALLY_APPROVED')).toEqual({ label: 'Khách duyệt một phần', tone: 'warn' });
    expect(statusOf('APPROVED').label).toBeTruthy();
  });
});
