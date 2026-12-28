/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StaffJobTask, StaffQuotation } from '@mekong/api-client';
import { QuotationComposer } from '../QuotationComposer';

const api = vi.hoisted(() => ({
  createStaffQuotation: vi.fn(),
  listStaffJobTasks: vi.fn(),
  describeWorkshopError: vi.fn((error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
  ),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function task(overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Thay dầu động cơ',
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
    totalPartsCost: 100_000,
    totalInspectionFee: 50_000,
    taxRate: 0.08,
    taxAmount: 28_000,
    grandTotal: 378_000,
    current: true,
    partsItems: JSON.stringify([
      { partNumber: 'P-ABC', partName: 'Lọc dầu', quantity: 2, unitPrice: 50_000, taskId: 'task-1' },
    ]),
    quotationVersion: 2,
    status: 'DRAFT',
    ...overrides,
  };
}

function renderComposer(props: Partial<React.ComponentProps<typeof QuotationComposer>> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  const onCreated = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <QueryClientProvider client={client}>
      <QuotationComposer
        open
        onClose={onClose}
        jobCardOptions={[{ id: 'job-1', label: 'JC-01' }]}
        initialJobCardId="job-1"
        onCreated={onCreated}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { ...view, onCreated, onClose };
}

beforeEach(() => {
  api.createStaffQuotation.mockReset().mockResolvedValue(quotation({ id: 'q-new' }));
  api.listStaffJobTasks.mockReset().mockResolvedValue([
    task({ id: 'task-1', taskName: 'Thay dầu động cơ', standardLaborHours: 1, hourlyRate: 200_000 }),
    task({
      id: 'task-2',
      taskName: 'Vệ sinh khoang máy',
      standardLaborHours: 2,
      hourlyRate: 100_000,
      approvalStatus: 'PENDING_APPROVAL',
    }),
  ]);
});

afterEach(cleanup);

describe('QuotationComposer — taskId phụ tùng & thuế suất thập phân', () => {
  it('chỉnh sửa báo giá nạp taxRate 8% từ BE, giữ taskId phụ tùng và gửi taxRate/100', async () => {
    renderComposer({ initialQuotation: quotation() });
    await screen.findAllByText('Thay dầu động cơ');

    expect((screen.getByLabelText(/Thuế GTGT/) as HTMLInputElement).value).toBe('8');
    expect(
      screen.getByRole('combobox', { name: 'Hạng mục cho phụ tùng P-ABC' }).textContent,
    ).toContain('Thay dầu động cơ');
    expect(screen.getByText(/Phí kiểm tra/)).toBeTruthy();
    expect(screen.getByText('2 hạng mục · 1 đủ điều kiện tính công · BE tính lại khi tạo báo giá')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản chỉnh sửa' }));
    await waitFor(() =>
      expect(api.createStaffQuotation).toHaveBeenCalledWith('job-1', {
        parts: [{ partNumber: 'P-ABC', quantity: 2, taskId: 'task-1' }],
        taxRate: 0.08,
      }),
    );
  });

  it('tạo mới: nhập % thuế, gắn phụ tùng vào hạng mục và gửi taskId + tỷ lệ thập phân', async () => {
    renderComposer();
    await screen.findAllByText('Thay dầu động cơ');

    fireEvent.change(screen.getByLabelText(/Thuế GTGT/), { target: { value: '8' } });
    fireEvent.change(screen.getByPlaceholderText(/Mã phụ tùng/), { target: { value: '  P-ABC  ' } });
    fireEvent.click(screen.getByRole('combobox', { name: 'Hạng mục cho phụ tùng P-ABC' }));
    fireEvent.click(screen.getByRole('option', { name: 'Thay dầu động cơ' }));

    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp' }));
    await waitFor(() =>
      expect(api.createStaffQuotation).toHaveBeenCalledWith('job-1', {
        parts: [{ partNumber: 'P-ABC', quantity: 1, taskId: 'task-1' }],
        taxRate: 0.08,
      }),
    );
  });

  it('chặn thuế ngoài 0–100% và lý do BE trả về khi tạo thất bại', async () => {
    renderComposer();
    await screen.findAllByText('Thay dầu động cơ');
    fireEvent.change(screen.getByPlaceholderText(/Mã phụ tùng/), { target: { value: 'P-ABC' } });

    fireEvent.change(screen.getByLabelText(/Thuế GTGT/), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp' }));
    expect(await screen.findByText('Thuế GTGT (%) phải là số từ 0 đến 100.')).toBeTruthy();
    expect(api.createStaffQuotation).not.toHaveBeenCalled();

    api.createStaffQuotation.mockRejectedValueOnce(new Error('Mã phụ tùng không tồn tại trong catalog.'));
    fireEvent.change(screen.getByLabelText(/Thuế GTGT/), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bản nháp' }));
    expect(await screen.findByText('Mã phụ tùng không tồn tại trong catalog.')).toBeTruthy();
  });
});
