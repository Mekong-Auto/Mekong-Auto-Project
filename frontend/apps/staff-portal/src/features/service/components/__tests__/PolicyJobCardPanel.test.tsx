/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StaffWarrantyClaim } from '@mekong/api-client';
import { PolicyJobCardPanel } from '../PolicyJobCardPanel';

const api = vi.hoisted(() => ({
  reserveStaffPolicyParts: vi.fn(),
  issueStaffPolicyParts: vi.fn(),
  createStaffWarrantyClaimFromJobCard: vi.fn(),
  listStaffWarrantyReturnedParts: vi.fn(),
  createStaffWarrantyReturnedPart: vi.fn(),
  updateStaffWarrantyReturnedPartStatus: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: { id: 'u-1', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] } as Record<string, unknown>,
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

const JOB_ID = '22222222-2222-4222-8222-222222222222';

function renderPanel(overrides: Partial<React.ComponentProps<typeof PolicyJobCardPanel>> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PolicyJobCardPanel
        jobCardId={JOB_ID}
        jobStatus="QC_PASSED"
        serviceType="WARRANTY_CLAIM"
        billingMode="WARRANTY_ONLY"
        onReload={vi.fn()}
        onNotify={vi.fn()}
        {...overrides}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  authState.user = { id: 'u-1', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] };
  api.reserveStaffPolicyParts.mockReset().mockResolvedValue(undefined);
  api.issueStaffPolicyParts.mockReset().mockResolvedValue(undefined);
  api.createStaffWarrantyClaimFromJobCard.mockReset().mockResolvedValue({
    id: 21,
    vin: 'VIN123',
    status: 'SUBMITTED',
    claimType: 'WARRANTY',
    evidenceImages: '[]',
  } as StaffWarrantyClaim);
  api.listStaffWarrantyReturnedParts.mockReset().mockResolvedValue([]);
  api.createStaffWarrantyReturnedPart.mockReset();
  api.updateStaffWarrantyReturnedPartStatus.mockReset();
});

afterEach(cleanup);

describe('PolicyJobCardPanel — phụ tùng chính sách, claim từ Job Card, phụ tùng thu hồi', () => {
  it('giữ chỗ/xuất kho phụ tùng chính sách với items đã trim và thông báo', async () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText(/Mã phụ tùng #1/), { target: { value: ' 1A0-18-110 ' } });
    fireEvent.change(screen.getByLabelText('Số lượng'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Giữ chỗ phụ tùng chính sách' }));

    await waitFor(() =>
      expect(api.reserveStaffPolicyParts).toHaveBeenCalledWith(JOB_ID, {
        items: [{ partNumber: '1A0-18-110', quantity: 2 }],
      }),
    );
    expect(await screen.findByText('Đã giữ chỗ phụ tùng chính sách cho Job Card.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xuất kho phụ tùng chính sách' }));
    await waitFor(() =>
      expect(api.issueStaffPolicyParts).toHaveBeenCalledWith(JOB_ID, {
        items: [{ partNumber: '1A0-18-110', quantity: 2 }],
      }),
    );
  });

  it('Job Card triệu hồi cho phép bỏ trống items để BE tự lấy requiredPartCode', async () => {
    renderPanel({
      serviceType: 'RECALL_SERVICE',
      billingMode: 'RECALL_ONLY',
      recallCampaignId: 'camp-1',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Giữ chỗ phụ tùng chính sách' }));
    await waitFor(() => expect(api.reserveStaffPolicyParts).toHaveBeenCalledWith(JOB_ID, {}));
  });

  it('chặn số lượng không nguyên dương trước khi gọi BE', async () => {
    renderPanel();
    fireEvent.change(screen.getByLabelText(/Mã phụ tùng #1/), { target: { value: 'P1' } });
    fireEvent.change(screen.getByLabelText('Số lượng'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Giữ chỗ phụ tùng chính sách' }));

    expect(await screen.findByText('Số lượng cho mã P1 phải là số nguyên lớn hơn 0.')).toBeTruthy();
    expect(api.reserveStaffPolicyParts).not.toHaveBeenCalled();
  });

  it('lập claim từ Job Card sau QC với loại claim, mô tả, đơn giá công; gọi returned-parts theo jobCardId', async () => {
    renderPanel();
    expect(api.listStaffWarrantyReturnedParts).toHaveBeenCalledWith({ jobCardId: JOB_ID });

    fireEvent.click(screen.getByRole('button', { name: 'Lập claim từ Job Card' }));
    await screen.findByText('Lập hồ sơ claim từ Job Card');
    fireEvent.change(screen.getByLabelText(/Loại claim/), { target: { value: 'RECALL' } });
    fireEvent.change(screen.getByLabelText('Nội dung lỗi'), { target: { value: '  Triệu hồi túi khí  ' } });
    fireEvent.change(screen.getByLabelText(/Đơn giá công OEM/), { target: { value: '250000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo claim' }));

    await waitFor(() =>
      expect(api.createStaffWarrantyClaimFromJobCard).toHaveBeenCalledWith(JOB_ID, {
        claimType: 'RECALL',
        issueDescription: 'Triệu hồi túi khí',
        oemLaborRate: 250_000,
      }),
    );
  });

  it('không cho lập claim khi Job Card chưa QC đạt', async () => {
    renderPanel({ jobStatus: 'IN_PROGRESS' });
    const button = screen.getByRole('button', { name: 'Lập claim từ Job Card' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/Chờ Job Card chuyển sang QC_PASSED/)).toBeTruthy();
  });

  it('khoá thao tác phụ tùng chính sách ở trạng thái BE không cho phép', async () => {
    renderPanel({ jobStatus: 'COMPLETED' });
    const reserve = screen.getByRole('button', { name: 'Giữ chỗ phụ tùng chính sách' }) as HTMLButtonElement;
    const issue = screen.getByRole('button', { name: 'Xuất kho phụ tùng chính sách' }) as HTMLButtonElement;
    expect(reserve.disabled).toBe(true);
    expect(issue.disabled).toBe(true);
    expect(screen.getByText(/BE không cho thao tác phụ tùng chính sách/)).toBeTruthy();
  });

  it('thêm phụ tùng thu hồi theo Job Card', async () => {
    api.createStaffWarrantyReturnedPart.mockResolvedValue({
      id: 'part-9',
      jobCardId: JOB_ID,
      partNumber: 'P9',
      partName: 'Phụ tùng 9',
      quantity: 1,
      returnStatus: 'PENDING_RETURN',
    });
    renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /Thêm phụ tùng thu hồi/i }));
    await screen.findByText('Thêm phụ tùng thu hồi bảo hành');
    fireEvent.change(screen.getAllByLabelText(/Mã phụ tùng/).at(-1)!, { target: { value: 'P9' } });
    fireEvent.change(screen.getByLabelText(/Tên phụ tùng/), { target: { value: 'Phụ tùng 9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phụ tùng' }));

    await waitFor(() =>
      expect(api.createStaffWarrantyReturnedPart).toHaveBeenCalledWith({
        partNumber: 'P9',
        partName: 'Phụ tùng 9',
        quantity: 1,
        jobCardId: JOB_ID,
      }),
    );
  });
});
