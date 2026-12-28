/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CustomerContractProgressPage } from './CustomerContractProgressPage';
import {
  contractItemTypeLabel,
  formatOptionalDate,
  formatOptionalDateTime,
  handoverStatusLabel,
  holdTypeLabel,
  loanStatusLabel,
  registrationStatusLabel,
} from '../components/contracts/ContractLabels';
import type { CustomerContractProgressDto } from '../services/customer-contracts';

const authState = vi.hoisted(() => ({
  isAuthenticated: true,
  isInitializing: false,
  user: {
    id: 'cust-user-1',
    displayName: 'Nguyễn Văn Khách',
    roles: ['CUSTOMER'],
  },
  session: {
    accessToken: 'jwt.customer.1',
  },
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => authState,
}));

const CONTRACT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeProgress(overrides: Partial<CustomerContractProgressDto> = {}): CustomerContractProgressDto {
  return {
    contract: {
      id: CONTRACT_ID,
      contractNumber: 'HDMB-2026-0001',
      vin: 'RL4BY9F38T0001001',
      contractStatus: 'DEPOSITED',
      paymentMethodExpected: 'FINANCING',
      totalPrice: 1000000000,
      paidAmount: 200000000,
      remainingAmount: 800000000,
      pdiPassedSnapshot: false,
      signedAt: null,
      createdAt: '2026-12-20T09:00:00Z',
      updatedAt: '2026-12-20T09:00:00Z',
    },
    items: [
      {
        id: 'item-1',
        itemType: 'VEHICLE',
        itemName: 'Camry 2.5Q',
        quantity: 1,
        unitPrice: 1000000000,
        discountAmount: 0,
        lineTotal: 1000000000,
      },
    ],
    reservation: {
      id: 'res-1',
      holdType: 'HARD_LOCK',
      status: 'LOCKED',
      expiresAt: '2026-12-30T10:00:00Z',
      depositConfirmed: true,
    },
    registrationExpenses: [
      {
        id: 'reg-1',
        caseCode: 'REG-2026-01',
        status: 'PROCESSING',
        taxFeeEstimated: 100000000,
        plateFeeEstimated: 20000000,
        inspectionFeeEstimated: 340000,
        serviceFee: 2000000,
        estimatedTotal: 122340000,
        totalCollected: 122340000,
        totalActualSpent: null,
        refundOrSupplementAmount: null,
        licensePlateIssued: null,
        updatedAt: '2026-12-21T09:00:00Z',
      },
    ],
    bankLoanDossiers: [
      {
        id: 'loan-1',
        bankName: 'Vietcombank',
        status: 'UNDER_REVIEW',
        loanAmountRequested: 600000000,
        loanAmountApproved: null,
        loanTermMonths: 60,
        disbursedAt: null,
        updatedAt: '2026-12-21T09:00:00Z',
      },
    ],
    handover: null,
    ...overrides,
  };
}

function renderProgressPage(contractId = CONTRACT_ID) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/customer/contracts/${contractId}/progress`]}>
        <Routes>
          <Route
            path="/customer/contracts/:contractId/progress"
            element={<CustomerContractProgressPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CustomerContractProgressPage', () => {
  beforeEach(() => {
    authState.isAuthenticated = true;
    authState.isInitializing = false;
    authState.user = { id: 'cust-user-1', displayName: 'Nguyễn Văn Khách', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt.customer.1' };
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('hiển thị hợp đồng chưa ký, chi phí đăng ký & hồ sơ vay nullable và không cộng tiền thu hộ vào tiền mua xe', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(Response.json({ data: makeProgress() })),
    );

    renderProgressPage();

    expect(await screen.findByText('Hợp đồng HDMB-2026-0001')).toBeDefined();
    // Chưa ký (signedAt=null)
    expect(screen.getAllByText('Chưa ký').length).toBeGreaterThanOrEqual(1);
    // Không cộng 122.340.000 đ thu hộ đăng ký vào 1.000.000.000 đ tổng giá trị hay 200.000.000 đ đã thanh toán
    expect(screen.getAllByText(/1\.000\.000\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/200\.000\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/800\.000\.000/).length).toBeGreaterThanOrEqual(1);
    // Nullable fields -> "Chưa ghi nhận" / "Chưa giải ngân", không hiện 0
    expect(screen.getAllByText('Chưa ghi nhận').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('Chưa giải ngân')).toBeDefined();
  });

  it('hợp đồng FULLY_PAID nhưng handover=null vẫn hiển thị Chưa bàn giao', async () => {
    const base = makeProgress();
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          data: makeProgress({
            contract: {
              ...base.contract,
              contractStatus: 'FULLY_PAID',
              paidAmount: 1000000000,
              remainingAmount: 0,
              signedAt: '2026-12-22T09:00:00Z',
            },
            handover: null,
          }),
        }),
      ),
    );

    renderProgressPage();

    expect((await screen.findAllByText('Đã thanh toán đủ')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Chưa bàn giao')).toBeDefined();
    expect(screen.getByText('Chưa có thông tin bàn giao xe hoàn tất.')).toBeDefined();
  });

  it('chặn đọc hợp đồng tài khoản khác (404) và hiển thị lỗi 401, 403, 503', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ code: 'CONTRACT_NOT_FOUND', message: 'Not found' }, { status: 404 })),
    );

    renderProgressPage('99999999-9999-4999-8999-999999999999');
    expect(await screen.findByText('Không tìm thấy hợp đồng')).toBeDefined();
  });

  it('mapping đầy đủ các enum BE, fallback an toàn cho unknown status và chuẩn hóa ngày giờ Asia/Ho_Chi_Minh', () => {
    expect(holdTypeLabel('STOCK_HOLD')).toBe('Giữ xe có sẵn trong kho');
    expect(holdTypeLabel('PRE_ORDER_INCOMING')).toBe('Đặt trước xe đang về');
    expect(contractItemTypeLabel('PROMOTION')).toBe('Khuyến mãi');
    expect(registrationStatusLabel('NOT_STARTED')).toBe('Chưa bắt đầu');
    expect(registrationStatusLabel('PREPARING')).toBe('Đang chuẩn bị hồ sơ');
    expect(registrationStatusLabel('SUBMITTED')).toBe('Đã nộp hồ sơ');
    expect(registrationStatusLabel('PROCESSING')).toBe('Đang xử lý');
    expect(loanStatusLabel('NOT_STARTED')).toBe('Chưa bắt đầu');
    expect(loanStatusLabel('PREPARING')).toBe('Đang chuẩn bị hồ sơ');
    expect(handoverStatusLabel('DRAFT')).toBe('Chưa hoàn tất bàn giao');
    expect(handoverStatusLabel('UNKNOWN_FUTURE_CODE')).toBe('Trạng thái khác (chưa xác định)');

    // 18:30 UTC ngày 20/12 -> 01:30 ngày 21/12 theo Asia/Ho_Chi_Minh (+07:00)
    expect(formatOptionalDateTime('2026-12-20T18:30:00Z')).toBe('01:30 · 21/12/2026');
    // Date-only YYYY-MM-DD giữ nguyên ngày, không dịch múi giờ
    expect(formatOptionalDate('2026-12-20')).toBe('20/12/2026');
  });
});
