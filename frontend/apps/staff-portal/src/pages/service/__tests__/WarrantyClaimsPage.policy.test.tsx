/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { StaffWarrantyClaim, StaffWarrantyReturnedPart } from '@mekong/api-client';
import { WarrantyClaimsPage } from '../WarrantyClaimsPage';

const api = vi.hoisted(() => ({
  listStaffWarrantyClaims: vi.fn(),
  submitStaffWarrantyClaimToOem: vi.fn(),
  payoutStaffWarrantyClaimFromOem: vi.fn(),
  updateStaffWarrantyClaimStatus: vi.fn(),
  createStaffWarrantyClaim: vi.fn(),
  createStaffWarrantyClaimFromJobCard: vi.fn(),
  listStaffWarrantyReturnedPartsByClaim: vi.fn(),
  createStaffWarrantyReturnedPartForClaim: vi.fn(),
  updateStaffWarrantyReturnedPartStatus: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: { id: 'u-1', fullName: 'Chuyên viên bảo hành', roles: ['WARRANTY_SPECIALIST'] } as Record<
    string,
    unknown
  >,
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

const JOB_ID = '22222222-2222-4222-8222-222222222222';

function claim(overrides: Partial<StaffWarrantyClaim> = {}): StaffWarrantyClaim {
  return {
    id: 7,
    vin: 'RL4BZ3CDX00000001',
    issueDescription: 'Đèn cảnh báo túi khí sáng liên tục',
    status: 'OPEN',
    claimDate: '2026-12-18',
    evidenceImages: '[]',
    ...overrides,
  };
}

function returnedPart(overrides: Partial<StaffWarrantyReturnedPart> = {}): StaffWarrantyReturnedPart {
  return {
    id: 'part-1',
    warrantyClaimId: 7,
    jobCardId: JOB_ID,
    partNumber: '1A0-18-110',
    partName: 'Cuộn đánh lửa',
    quantity: 1,
    returnStatus: 'PENDING_RETURN',
    trackingNumber: null,
    note: null,
    handledBy: 'u-1',
    createdAt: '2026-12-18T09:00:00+07:00',
    updatedAt: '2026-12-18T09:00:00+07:00',
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WarrantyClaimsPage />
    </QueryClientProvider>,
  );
}

async function openRow(id = 7) {
  fireEvent.click(await screen.findByText(`WC-${id}`));
  await screen.findByText(`Hồ sơ WC-${id}`);
}

beforeEach(() => {
  authState.user = { id: 'u-1', fullName: 'Chuyên viên bảo hành', roles: ['WARRANTY_SPECIALIST'] };
  api.listStaffWarrantyClaims.mockReset().mockResolvedValue([claim()]);
  api.submitStaffWarrantyClaimToOem.mockReset();
  api.payoutStaffWarrantyClaimFromOem.mockReset();
  api.updateStaffWarrantyClaimStatus.mockReset();
  api.createStaffWarrantyClaim.mockReset();
  api.createStaffWarrantyClaimFromJobCard.mockReset();
  api.listStaffWarrantyReturnedPartsByClaim.mockReset().mockResolvedValue([]);
  api.createStaffWarrantyReturnedPartForClaim.mockReset();
  api.updateStaffWarrantyReturnedPartStatus.mockReset();
});

afterEach(cleanup);

describe('WarrantyClaimsPage — claim từ Job Card và phụ tùng thu hồi', () => {
  it('lập claim từ Job Card với claimType, mô tả và đơn giá công OEM', async () => {
    api.createStaffWarrantyClaimFromJobCard.mockResolvedValue(
      claim({ id: 12, claimType: 'RECALL', status: 'SUBMITTED' }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Lập từ Job Card/i }));
    expect(await screen.findByText('Lập hồ sơ claim từ Job Card')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Job Card ID/), { target: { value: ` ${JOB_ID} ` } });
    fireEvent.change(screen.getByLabelText(/Loại claim/), { target: { value: 'RECALL' } });
    fireEvent.change(screen.getByLabelText('Nội dung lỗi'), { target: { value: '  Cập nhật phần mềm  ' } });
    fireEvent.change(screen.getByLabelText(/Đơn giá công OEM/), { target: { value: '300,000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo hồ sơ' }));

    await waitFor(() =>
      expect(api.createStaffWarrantyClaimFromJobCard).toHaveBeenCalledWith(JOB_ID, {
        claimType: 'RECALL',
        issueDescription: 'Cập nhật phần mềm',
        oemLaborRate: 300_000,
      }),
    );
    expect(await screen.findByText('Đã lập hồ sơ #12 từ Job Card.')).toBeTruthy();
  });

  it('chặn Job Card ID không phải UUID trước khi gọi BE', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Lập từ Job Card/i }));
    await screen.findByText('Lập hồ sơ claim từ Job Card');
    fireEvent.change(screen.getByLabelText(/Job Card ID/), { target: { value: 'job-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo hồ sơ' }));

    expect(await screen.findByText('Job Card ID phải là UUID hợp lệ.')).toBeTruthy();
    expect(api.createStaffWarrantyClaimFromJobCard).not.toHaveBeenCalled();
  });

  it('hiển thị loại claim, công/phụ tùng/tổng đề nghị và thao tác phụ tùng thu hồi', async () => {
    api.listStaffWarrantyClaims.mockResolvedValue([
      claim({
        claimType: 'WARRANTY',
        jobCardId: JOB_ID,
        laborAmount: 300_000,
        partsAmount: 150_000,
        claimedAmount: 450_000,
      }),
    ]);
    api.listStaffWarrantyReturnedPartsByClaim.mockResolvedValue([returnedPart()]);
    api.createStaffWarrantyReturnedPartForClaim.mockResolvedValue(
      returnedPart({ id: 'part-2', partNumber: 'B1A-18-110', partName: 'Bugi', quantity: 4 }),
    );
    api.updateStaffWarrantyReturnedPartStatus.mockResolvedValue(
      returnedPart({ returnStatus: 'SHIPPED_TO_OEM', trackingNumber: 'TRK-9' }),
    );
    renderPage();
    await openRow();

    expect(screen.getAllByText('Bảo hành').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Công OEM')).toBeTruthy();
    expect(screen.getByText('Phụ tùng OEM')).toBeTruthy();
    expect(screen.getByText('Tổng đề nghị')).toBeTruthy();
    expect(screen.getByText('450.000 ₫')).toBeTruthy();
    expect(await screen.findByText('1A0-18-110')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Thêm phụ tùng thu hồi/i }));
    await screen.findByText('Thêm phụ tùng thu hồi bảo hành');
    fireEvent.change(screen.getByLabelText(/Mã phụ tùng/), { target: { value: ' B1A-18-110 ' } });
    fireEvent.change(screen.getByLabelText(/Tên phụ tùng/), { target: { value: ' Bugi ' } });
    fireEvent.change(screen.getByLabelText(/Số lượng/), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText(/Số vận đơn/), { target: { value: ' TRK-1 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu phụ tùng' }));

    await waitFor(() =>
      expect(api.createStaffWarrantyReturnedPartForClaim).toHaveBeenCalledWith(7, {
        partNumber: 'B1A-18-110',
        partName: 'Bugi',
        quantity: 4,
        jobCardId: JOB_ID,
        trackingNumber: 'TRK-1',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật trạng thái' }));
    await screen.findByText('Cập nhật phụ tùng thu hồi · 1A0-18-110');
    fireEvent.change(screen.getByLabelText(/Trạng thái mới/), { target: { value: 'SHIPPED_TO_OEM' } });
    fireEvent.change(screen.getByLabelText(/Số vận đơn/), { target: { value: ' TRK-9 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }));

    await waitFor(() =>
      expect(api.updateStaffWarrantyReturnedPartStatus).toHaveBeenCalledWith('part-1', {
        returnStatus: 'SHIPPED_TO_OEM',
        trackingNumber: 'TRK-9',
      }),
    );
  });

  it('SERVICE_ADVISOR xem được phụ tùng thu hồi nhưng nút quản lý theo quyền', async () => {
    authState.user = { id: 'u-2', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] };
    api.listStaffWarrantyClaims.mockResolvedValue([claim({ jobCardId: JOB_ID })]);
    api.listStaffWarrantyReturnedPartsByClaim.mockResolvedValue([returnedPart()]);
    renderPage();
    await openRow();

    expect(await screen.findByText('1A0-18-110')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Thêm phụ tùng thu hồi/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cập nhật trạng thái' })).toBeTruthy();
  });
});
