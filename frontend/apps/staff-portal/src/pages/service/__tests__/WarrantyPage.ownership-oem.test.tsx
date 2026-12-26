/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  ApiError,
  type StaffRecallCampaign,
  type StaffVehicleOwnershipHistoryEntry,
  type StaffVehicleProfile,
  type StaffWarrantyClaim,
} from '@mekong/api-client';
import { WarrantyPage } from '../WarrantyPage';

const api = vi.hoisted(() => ({
  listStaffWarrantyClaims: vi.fn(),
  listStaffRecallCampaigns: vi.fn(),
  getStaffVehicle: vi.fn(),
  checkStaffRecallByVin: vi.fn(),
  listStaffVehicleOwnershipHistory: vi.fn(),
  transferStaffVehicleOwnership: vi.fn(),
  submitStaffWarrantyClaimToOem: vi.fn(),
  payoutStaffWarrantyClaimFromOem: vi.fn(),
  updateStaffWarrantyClaimStatus: vi.fn(),
  inviteStaffRecallVins: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: { id: 'u-1', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'], permissions: [] } as Record<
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

const VIN = 'RL4BZ3CDX00000001';

function claim(overrides: Partial<StaffWarrantyClaim> = {}): StaffWarrantyClaim {
  return {
    id: 7,
    vin: VIN,
    customerName: 'Nguyễn Văn A',
    issueDescription: 'Đèn cảnh báo túi khí sáng',
    status: 'OPEN',
    claimDate: '2026-12-18',
    evidenceImages: '[]',
    ...overrides,
  };
}

function vehicle(overrides: Partial<StaffVehicleProfile> = {}): StaffVehicleProfile {
  return {
    vin: VIN,
    brand: 'Mazda',
    model: 'CX-5',
    variant: '2.0',
    currentMileage: 10_000,
    warrantyEndDate: '2027-01-01',
    warrantyKmLimit: 100_000,
    ...overrides,
  };
}

function history(
  overrides: Partial<StaffVehicleOwnershipHistoryEntry> = {},
): StaffVehicleOwnershipHistoryEntry {
  return {
    id: 'hist-1',
    vin: VIN,
    fromCustomerId: 'cust-old',
    fromCustomerName: 'Trần Văn Cũ',
    toCustomerId: 'cust-mid',
    toCustomerName: 'Nguyễn Văn Giữa',
    toCustomerPhone: '0909000001',
    transferredAt: '2026-11-01T09:00:00+07:00',
    transferredBy: 'Cố vấn',
    reason: 'Mua bán',
    evidenceRef: 'HD-01',
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/staff/service/warranty']}>
      <WarrantyPage />
    </MemoryRouter>,
  );
}

async function lookupVin() {
  const input = await screen.findByPlaceholderText(/Nhập số VIN 17 ký tự/);
  fireEvent.change(input, { target: { value: VIN.toLowerCase() } });
  fireEvent.click(screen.getByRole('button', { name: 'Tra cứu VIN' }));
}

beforeEach(() => {
  authState.user = {
    id: 'u-1',
    fullName: 'Cố vấn',
    roles: ['SERVICE_ADVISOR'],
    permissions: [],
  };
  api.listStaffWarrantyClaims.mockReset().mockResolvedValue([]);
  api.listStaffRecallCampaigns.mockReset().mockResolvedValue([] as StaffRecallCampaign[]);
  api.getStaffVehicle.mockReset().mockResolvedValue(vehicle());
  api.checkStaffRecallByVin.mockReset().mockResolvedValue({ recallFound: false, campaigns: [] });
  api.listStaffVehicleOwnershipHistory
    .mockReset()
    .mockResolvedValue([history()]);
  api.transferStaffVehicleOwnership.mockReset();
  api.submitStaffWarrantyClaimToOem.mockReset();
  api.payoutStaffWarrantyClaimFromOem.mockReset();
  api.updateStaffWarrantyClaimStatus.mockReset();
  api.inviteStaffRecallVins.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe('WarrantyPage — lịch sử/chuyển chủ sở hữu xe', () => {
  it('SERVICE_ADVISOR tra VIN thấy lịch sử chủ xe, chuyển chủ gửi đúng payload và cập nhật lịch sử', async () => {
    api.listStaffVehicleOwnershipHistory
      .mockResolvedValueOnce([history()])
      .mockResolvedValueOnce([
        history({
          id: 'hist-2',
          fromCustomerName: 'Nguyễn Văn Giữa',
          toCustomerName: 'Lê Văn B',
          toCustomerId: 'cust-new',
        }),
        history(),
      ]);
    api.transferStaffVehicleOwnership.mockResolvedValue({
      vehicle: vehicle({ customerName: 'Lê Văn B' }),
      history: history({
        id: 'hist-2',
        fromCustomerName: 'Nguyễn Văn Giữa',
        toCustomerName: 'Lê Văn B',
        toCustomerId: 'cust-new',
      }),
    });
    renderPage();
    await screen.findByText('Chưa có warranty claim nào trong hệ thống.');

    await lookupVin();
    expect(await screen.findByText('Lịch sử chuyển chủ sở hữu')).toBeTruthy();
    expect(await screen.findByText(/Trần Văn Cũ/)).toBeTruthy();
    expect(screen.getByText(/Chứng từ: HD-01/)).toBeTruthy();
    expect(api.listStaffVehicleOwnershipHistory).toHaveBeenCalledWith(VIN);

    fireEvent.change(screen.getByLabelText(/Mã khách hàng mới \(UUID\)/), {
      target: { value: 'cust-new' },
    });
    fireEvent.change(screen.getByLabelText('Tên khách hàng mới'), {
      target: { value: 'Lê Văn B' },
    });
    fireEvent.change(screen.getByLabelText('Số điện thoại khách mới'), {
      target: { value: '0909000111' },
    });
    fireEvent.change(screen.getByLabelText('Lý do chuyển chủ'), {
      target: { value: 'Bán xe' },
    });
    fireEvent.change(screen.getByLabelText('Mã chứng từ'), {
      target: { value: 'HD-99' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận chuyển chủ sở hữu' }));

    await waitFor(() =>
      expect(api.transferStaffVehicleOwnership).toHaveBeenCalledWith(VIN, {
        newCustomerId: 'cust-new',
        newCustomerName: 'Lê Văn B',
        newCustomerPhone: '0909000111',
        reason: 'Bán xe',
        evidenceRef: 'HD-99',
      }),
    );
    expect(
      await screen.findByText('Đã chuyển chủ xe VIN RL4BZ3CDX00000001 sang Lê Văn B.'),
    ).toBeTruthy();
    expect(await screen.findByText(/Nguyễn Văn Giữa →\s*Lê Văn B/)).toBeTruthy();
  });

  it('lỗi SAME_VEHICLE_OWNER hiển thị thông điệp thân thiện và giữ nguyên form', async () => {
    api.transferStaffVehicleOwnership.mockRejectedValue(
      new ApiError(409, 'Conflict', { code: 'SAME_VEHICLE_OWNER' }),
    );
    renderPage();
    await lookupVin();
    await screen.findByText(/Trần Văn Cũ/);

    fireEvent.change(screen.getByLabelText(/Mã khách hàng mới \(UUID\)/), {
      target: { value: 'cust-old' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận chuyển chủ sở hữu' }));

    expect(await screen.findByText(/Khách hàng mới đang là chủ sở hữu hiện tại/)).toBeTruthy();
    expect((screen.getByLabelText(/Mã khách hàng mới \(UUID\)/) as HTMLInputElement).value).toBe(
      'cust-old',
    );
  });

  it('TECHNICIAN không thấy khối chuyển chủ sở hữu dù tra được VIN', async () => {
    authState.user = {
      id: 'u-2',
      fullName: 'KTV',
      roles: ['TECHNICIAN'],
      permissions: [],
    };
    renderPage();
    await lookupVin();
    expect(await screen.findByText('Chính sách bảo hành')).toBeTruthy();

    expect(screen.queryByText('Lịch sử chuyển chủ sở hữu')).toBeNull();
    expect(api.listStaffVehicleOwnershipHistory).not.toHaveBeenCalled();
  });
});

describe('WarrantyPage — nút OEM cho hồ sơ bảo hành', () => {
  it('WARRANTY_SPECIALIST gửi hãng bằng modal có kiểm tra và xác nhận chi trả OEM', async () => {
    authState.user = {
      id: 'u-3',
      fullName: 'Chuyên viên bảo hành',
      roles: ['WARRANTY_SPECIALIST'],
      permissions: [],
    };
    api.listStaffWarrantyClaims.mockResolvedValue([
      claim({ id: 7, status: 'OPEN' }),
      claim({ id: 8, status: 'APPROVED', oemRef: 'OEM-88', approvedAmount: 1_500_000 }),
    ]);
    const promptSpy = vi.spyOn(window, 'prompt');
    api.submitStaffWarrantyClaimToOem.mockResolvedValue(
      claim({ id: 7, status: 'OPEN', oemRef: 'OEM-77' }),
    );
    api.payoutStaffWarrantyClaimFromOem.mockResolvedValue(
      claim({
        id: 8,
        status: 'PAID',
        oemRef: 'OEM-88',
        approvedAmount: 1_500_000,
        paidAt: '2026-12-19T10:00:00+07:00',
      }),
    );
    renderPage();
    await screen.findByText('OEM-88');

    fireEvent.click(screen.getAllByRole('button', { name: 'Gửi hãng (OEM)' })[0]);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Số tiền đề nghị (VND)'), {
      target: { value: '2,000,000' },
    });
    fireEvent.change(screen.getByLabelText('Ghi chú gửi hãng'), {
      target: { value: '  Kèm ảnh  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hãng' }));
    await waitFor(() =>
      expect(api.submitStaffWarrantyClaimToOem).toHaveBeenCalledWith(7, {
        claimedAmount: 2_000_000,
        notes: 'Kèm ảnh',
      }),
    );
    expect(await screen.findByText(/Đã gửi hồ sơ #7 sang hãng/)).toBeTruthy();
    expect(promptSpy).not.toHaveBeenCalled();

    fireEvent.click(await screen.findByRole('button', { name: 'Hãng đã chi trả (OEM)' }));
    await waitFor(() => expect(api.payoutStaffWarrantyClaimFromOem).toHaveBeenCalledWith(8));
    expect(await screen.findByText(/Đã cập nhật|Hãng đã chi trả hồ sơ #8/)).toBeTruthy();
  });

  it('modal gửi hãng hủy thì không gọi API và chặn số tiền âm', async () => {
    authState.user = {
      id: 'u-5',
      fullName: 'Chuyên viên bảo hành',
      roles: ['WARRANTY_SPECIALIST'],
      permissions: [],
    };
    api.listStaffWarrantyClaims.mockResolvedValue([claim({ id: 10, status: 'OPEN' })]);
    renderPage();
    await screen.findByText(/#10/);

    fireEvent.click(screen.getByRole('button', { name: 'Gửi hãng (OEM)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Gửi hãng (OEM)' }));
    fireEvent.change(screen.getByLabelText('Số tiền đề nghị (VND)'), {
      target: { value: '-1000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hãng' }));
    expect(await screen.findByText(/Số tiền đề nghị hãng bảo hành không hợp lệ/)).toBeTruthy();
    expect(api.submitStaffWarrantyClaimToOem).not.toHaveBeenCalled();
  });

  it('modal từ chối chặn lý do rỗng và gửi lý do đã nhập', async () => {
    authState.user = {
      id: 'u-6',
      fullName: 'Chuyên viên bảo hành',
      roles: ['WARRANTY_SPECIALIST'],
      permissions: [],
    };
    api.listStaffWarrantyClaims.mockResolvedValue([claim({ id: 11, status: 'OPEN' })]);
    api.updateStaffWarrantyClaimStatus.mockResolvedValue(claim({ id: 11, status: 'REJECTED' }));
    renderPage();
    await screen.findByText(/#11/);

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận từ chối' }));
    expect(await screen.findByText(/Cần nhập lý do khi từ chối/)).toBeTruthy();
    expect(api.updateStaffWarrantyClaimStatus).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Lý do từ chối/), {
      target: { value: '  Không đủ điều kiện bảo hành  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận từ chối' }));
    await waitFor(() =>
      expect(api.updateStaffWarrantyClaimStatus).toHaveBeenCalledWith(
        11,
        'REJECTED',
        'Không đủ điều kiện bảo hành',
      ),
    );
    expect(await screen.findByText(/Đã cập nhật hồ sơ #11/)).toBeTruthy();
  });

  it('modal gửi hãng giữ nguyên form và hiển thị lỗi khi API thất bại', async () => {
    authState.user = {
      id: 'u-7',
      fullName: 'Chuyên viên bảo hành',
      roles: ['WARRANTY_SPECIALIST'],
      permissions: [],
    };
    api.listStaffWarrantyClaims.mockResolvedValue([claim({ id: 12, status: 'OPEN' })]);
    api.submitStaffWarrantyClaimToOem.mockRejectedValue(new ApiError(503, 'Unavailable'));
    renderPage();
    await screen.findByText(/#12/);

    fireEvent.click(screen.getByRole('button', { name: 'Gửi hãng (OEM)' }));
    fireEvent.change(screen.getByLabelText('Số tiền đề nghị (VND)'), {
      target: { value: '500000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hãng' }));

    expect(await screen.findByText(/Hệ thống xưởng đang gián đoạn/)).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect((screen.getByLabelText('Số tiền đề nghị (VND)') as HTMLInputElement).value).toBe('500000');
  });

  it('hồ sơ APPROVED thiếu oemRef dùng fallback PATCH /status thay vì payout-oem', async () => {
    authState.user = {
      id: 'u-4',
      fullName: 'Chuyên viên bảo hành',
      roles: ['WARRANTY_SPECIALIST'],
      permissions: [],
    };
    api.listStaffWarrantyClaims.mockResolvedValue([claim({ id: 9, status: 'APPROVED' })]);
    api.updateStaffWarrantyClaimStatus.mockResolvedValue(claim({ id: 9, status: 'PAID' }));
    renderPage();
    await screen.findByText(/#9/);

    expect(screen.queryByRole('button', { name: /Hãng đã chi trả \(OEM\)/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hãng đã chi trả' }));
    await waitFor(() =>
      expect(api.updateStaffWarrantyClaimStatus).toHaveBeenCalledWith(9, 'PAID', undefined),
    );
  });

  it('HIGH-5 & Medium #7e: tra VIN lần 2 lỗi reset lookupVin tránh chuyển nhầm chủ cũ; thiếu số km không coi là đủ điều kiện bảo hành', async () => {
    api.getStaffVehicle
      .mockResolvedValueOnce(vehicle({ currentMileage: null, warrantyKmLimit: 100_000 }))
      .mockRejectedValueOnce(new ApiError(404, 'Not Found'));
    renderPage();

    await lookupVin();
    expect(await screen.findByText(/Không đủ điều kiện|Chưa cập nhật số km/)).toBeTruthy();
    expect(screen.getByText('Lịch sử chuyển chủ sở hữu')).toBeTruthy();

    const input = screen.getByPlaceholderText(/Nhập số VIN 17 ký tự/);
    fireEvent.change(input, { target: { value: 'RL4BZ3CDX00000099' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu VIN' }));

    await waitFor(() => expect(screen.queryByText('Lịch sử chuyển chủ sở hữu')).toBeNull());
  });

  it('HIGH-10 & EXTRA-5: GENERAL_MANAGER không gọi /recalls/check khi tra VIN, ẩn Mời VIN xử lý, và claim COMPLETED có nút chi trả/đóng', async () => {
    authState.user = {
      id: 'u-gm',
      fullName: 'Giám đốc',
      roles: ['GENERAL_MANAGER'],
      permissions: [],
    };
    api.listStaffRecallCampaigns.mockResolvedValue([
      {
        id: 'camp-1',
        campaignCode: 'R26',
        title: 'Triệu hồi bơm xăng',
        defaultTaskName: 'Thay bơm xăng',
        status: 'ACTIVE',
        createdAt: '2026-12-01T08:00:00+07:00',
      },
    ]);
    api.listStaffWarrantyClaims.mockResolvedValue([
      claim({ id: 15, status: 'COMPLETED', oemRef: 'OEM-15', approvedAmount: 900_000 }),
    ]);

    renderPage();
    expect(await screen.findByText('OEM-15')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hãng đã chi trả (OEM)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mời VIN xử lý' })).toBeNull();

    await lookupVin();
    expect(await screen.findByText('Chính sách bảo hành')).toBeTruthy();
    expect(api.checkStaffRecallByVin).not.toHaveBeenCalled();
  });
});
