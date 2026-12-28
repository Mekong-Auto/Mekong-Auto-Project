/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, type StaffWarrantyClaim } from '@mekong/api-client';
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

function claim(overrides: Partial<StaffWarrantyClaim> = {}): StaffWarrantyClaim {
  return {
    id: 7,
    vin: 'RL4BZ3CDX00000001',
    customerName: 'Nguyễn Văn A',
    customerPhone: '0909123456',
    licensePlate: '30A-12345',
    vehicleModel: 'CX-5',
    soldAt: '2025-01-10',
    issueDescription: 'Đèn cảnh báo túi khí sáng liên tục',
    status: 'OPEN',
    claimDate: '2026-12-18',
    evidenceImages: '[]',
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

describe('WarrantyClaimsPage — submit-oem / payout-oem và fallback PATCH /status', () => {
  it('gửi hãng qua modal với claimedAmount/notes, hiển thị oemRef trả về', async () => {
    api.submitStaffWarrantyClaimToOem.mockResolvedValue(
      claim({ status: 'OPEN', oemRef: 'OEM-77' }),
    );
    renderPage();
    await openRow();

    fireEvent.click(screen.getByRole('button', { name: /Gửi hãng \(OEM\)/i }));
    expect(await screen.findByText('Gửi hãng bảo hành · WC-7')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Số tiền đề nghị/), {
      target: { value: '2,500,000' },
    });
    fireEvent.change(screen.getByLabelText('Ghi chú gửi hãng'), {
      target: { value: '  Kèm ảnh chẩn đoán  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hãng' }));

    await waitFor(() =>
      expect(api.submitStaffWarrantyClaimToOem).toHaveBeenCalledWith(7, {
        claimedAmount: 2_500_000,
        notes: 'Kèm ảnh chẩn đoán',
      }),
    );
    expect(
      await screen.findByText('Đã gửi hồ sơ #7 sang hãng · mã OEM OEM-77 → Đang xử lý.'),
    ).toBeTruthy();
  });

  it('claim APPROVED có oemRef: hiển thị mã/duyệt/chi trả và gọi payout-oem', async () => {
    api.listStaffWarrantyClaims.mockResolvedValue([
      claim({
        status: 'APPROVED',
        oemRef: 'OEM-77',
        approvedAmount: 2_000_000,
        paidAt: '2026-12-19T10:00:00+07:00',
      }),
    ]);
    api.payoutStaffWarrantyClaimFromOem.mockResolvedValue(
      claim({
        status: 'PAID',
        oemRef: 'OEM-77',
        approvedAmount: 2_000_000,
        paidAt: '2026-12-19T10:00:00+07:00',
      }),
    );
    renderPage();
    await openRow();

    expect(screen.getAllByText('OEM-77').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Mã hồ sơ hãng (OEM)')).toBeTruthy();
    expect(screen.getByText('Hãng duyệt')).toBeTruthy();
    expect(screen.getByText('Hãng chi trả lúc')).toBeTruthy();
    expect(screen.getByText('2.000.000 ₫')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: /Xác nhận hãng đã chi trả \(OEM\)/i }),
    );
    await waitFor(() => expect(api.payoutStaffWarrantyClaimFromOem).toHaveBeenCalledWith(7));
    expect(api.updateStaffWarrantyClaimStatus).not.toHaveBeenCalled();
    expect(await screen.findByText(/Hãng đã chi trả hồ sơ #7/)).toBeTruthy();
  });

  it('claim APPROVED không có oemRef: fallback PATCH /status PAID', async () => {
    api.listStaffWarrantyClaims.mockResolvedValue([claim({ status: 'APPROVED' })]);
    api.updateStaffWarrantyClaimStatus.mockResolvedValue(claim({ status: 'PAID' }));
    renderPage();
    await openRow();

    expect(
      screen.queryByRole('button', { name: /Xác nhận hãng đã chi trả \(OEM\)/i }),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hãng đã chi trả' }));

    await waitFor(() =>
      expect(api.updateStaffWarrantyClaimStatus).toHaveBeenCalledWith(7, 'PAID', undefined),
    );
    expect(api.payoutStaffWarrantyClaimFromOem).not.toHaveBeenCalled();
    expect(await screen.findByText('Hồ sơ #7 → Hãng đã chi trả.')).toBeTruthy();
  });

  it('SERVICE_ADVISOR không thấy nút quyết định/OEM mà thấy thông báo phân quyền', async () => {
    authState.user = { id: 'u-2', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] };
    api.listStaffWarrantyClaims.mockResolvedValue([claim({ status: 'APPROVED' })]);
    renderPage();
    await openRow();

    expect(screen.queryByRole('button', { name: /Xác nhận hãng đã chi trả/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Gửi hãng \(OEM\)/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Duyệt hồ sơ/i })).toBeNull();
    expect(
      screen.getByText(
        'Chỉ chuyên viên/quản lý bảo hành được duyệt, gửi hãng, xác nhận chi trả hoặc đóng hồ sơ.',
      ),
    ).toBeTruthy();
  });

  it('lỗi OEM từ BE hiển thị thông điệp thân thiện thay vì raw error', async () => {
    api.submitStaffWarrantyClaimToOem.mockRejectedValue(
      new ApiError(502, 'Bad Gateway', { code: 'OEM_WARRANTY_UNAVAILABLE' }),
    );
    renderPage();
    await openRow();

    fireEvent.click(screen.getByRole('button', { name: /Gửi hãng \(OEM\)/i }));
    await screen.findByText('Gửi hãng bảo hành · WC-7');
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hãng' }));

    expect(await screen.findByText(/hệ thống bảo hành của hãng/i)).toBeTruthy();
  });

  it('từ chối hồ sơ dùng modal bắt buộc lý do thay vì window.prompt', async () => {
    const promptSpy = vi.spyOn(window, 'prompt');
    api.updateStaffWarrantyClaimStatus.mockResolvedValue(claim({ status: 'REJECTED' }));
    renderPage();
    await openRow();

    const rejectButtons = screen.getAllByRole('button', { name: /Từ chối/ });
    fireEvent.click(rejectButtons[rejectButtons.length - 1]);
    expect(await screen.findByText('Từ chối hồ sơ · WC-7')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }));
    expect(await screen.findByText(/Cần nhập lý do khi từ chối/)).toBeTruthy();
    expect(api.updateStaffWarrantyClaimStatus).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Lý do từ chối/), {
      target: { value: '  Không đủ điều kiện  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }));
    await waitFor(() =>
      expect(api.updateStaffWarrantyClaimStatus).toHaveBeenCalledWith(
        7,
        'REJECTED',
        'Không đủ điều kiện',
      ),
    );
    expect(await screen.findByText('Hồ sơ #7 → Từ chối.')).toBeTruthy();
    expect(promptSpy).not.toHaveBeenCalled();
  });
});
