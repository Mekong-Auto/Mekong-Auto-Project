/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ApiError, type StaffPreDeliveryAccessorySnapshot } from '@mekong/api-client';
import { PreDeliveryAccessoriesPage } from '../PreDeliveryAccessoriesPage';

const api = vi.hoisted(() => ({
  getStaffPreDeliveryAccessory: vi.fn(),
  evaluateStaffPreDeliveryPricing: vi.fn(),
  confirmStaffPreDeliveryAccessory: vi.fn(),
  requestRevisionStaffPreDeliveryAccessory: vi.fn(),
  rejectStaffPreDeliveryAccessory: vi.fn(),
  syncStaffPreDeliveryExecution: vi.fn(),
  cancelStaffPreDeliveryAccessory: vi.fn(),
  reconcileStaffPreDeliveryCancellation: vi.fn(),
  updateStaffPreDeliveryScheduleOrShortage: vi.fn(),
  createStaffCustomerVehicle: vi.fn(),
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

const REQUEST_ID = '11111111-1111-4111-8111-111111111111';
const JOB_ID = '22222222-2222-4222-8222-222222222222';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function snapshot(overrides: Partial<StaffPreDeliveryAccessorySnapshot> = {}): StaffPreDeliveryAccessorySnapshot {
  return {
    salesRequestId: REQUEST_ID,
    requestVersion: 2,
    contractId: 'contract-1',
    vin: 'VIN12345678901234',
    eventSequence: 5,
    workItemsHash: 'hash-1',
    confirmation: {
      status: 'PENDING_REVIEW',
      confirmedBy: null,
      confirmedAt: null,
      estimatedStartAt: null,
      estimatedCompletionAt: null,
      reason: null,
      advisorNotes: null,
    },
    sourcedPricing: {
      source: 'SALES_CATALOG',
      pricingReference: 'PR-1',
      currency: 'VND',
      partsTotalAmount: 1_000_000,
      laborTotalAmount: 200_000,
      estimatedTotalAmount: 1_200_000,
      note: 'Báo giá tham chiếu',
    },
    executionStatus: 'NOT_STARTED',
    mandatoryItemsCompleted: false,
    qcStatus: 'PENDING',
    jobCardId: JOB_ID,
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <PreDeliveryAccessoriesPage />
    </QueryClientProvider>,
  );
}

async function lookup(id = REQUEST_ID) {
  fireEvent.change(screen.getByPlaceholderText('00000000-0000-4000-8000-000000000000'), {
    target: { value: id },
  });
  fireEvent.click(screen.getByRole('button', { name: /Tra cứu/i }));
  await waitFor(() => expect(api.getStaffPreDeliveryAccessory).toHaveBeenCalledWith(id));
}

beforeEach(() => {
  authState.user = { id: 'u-1', fullName: 'Cố vấn', roles: ['SERVICE_ADVISOR'] };
  api.getStaffPreDeliveryAccessory.mockReset().mockResolvedValue(snapshot());
  api.evaluateStaffPreDeliveryPricing.mockReset().mockResolvedValue(snapshot());
  api.confirmStaffPreDeliveryAccessory.mockReset().mockResolvedValue(
    snapshot({ confirmation: { status: 'CONFIRMED', confirmedBy: 'u-1', confirmedAt: '2026-12-16T10:00:00+07:00' } }),
  );
  api.requestRevisionStaffPreDeliveryAccessory.mockReset().mockResolvedValue(snapshot());
  api.rejectStaffPreDeliveryAccessory.mockReset().mockResolvedValue(snapshot());
  api.syncStaffPreDeliveryExecution.mockReset().mockResolvedValue(
    snapshot({ executionStatus: 'IN_PROGRESS' }),
  );
  api.cancelStaffPreDeliveryAccessory.mockReset().mockResolvedValue(
    snapshot({ cancellation: { cancelOperationId: 'op-1', outcome: 'CANCELLED', reason: 'Khách đổi ý' } }),
  );
  api.reconcileStaffPreDeliveryCancellation.mockReset().mockResolvedValue(
    snapshot({ cancellation: { cancelOperationId: 'op-1', outcome: 'CANCELLED', reason: 'Khách đổi ý' } }),
  );
  api.updateStaffPreDeliveryScheduleOrShortage.mockReset().mockResolvedValue(
    snapshot({
      confirmation: {
        status: 'CONFIRMED',
        scheduleChangeReason: 'Thiếu phim cách nhiệt',
        shortageItems: [{ partNumber: 'ACC-FILM-3M', partName: 'Phim 3M', missingQuantity: 1 }],
      },
      executionStatus: 'WAITING_PARTS',
    }),
  );
  api.createStaffCustomerVehicle.mockReset().mockResolvedValue({ vin: 'RL4BZ3CDX00000099' });
});

afterEach(cleanup);

describe('Phụ kiện trước giao xe — BE pre-delivery-accessories', () => {
  it('chặn UUID lỗi, tra cứu theo salesRequestId và hiển thị snapshot tổng hợp', async () => {
    renderPage();

    fireEvent.change(screen.getByPlaceholderText('00000000-0000-4000-8000-000000000000'), {
      target: { value: 'abc' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu/i }));
    expect(await screen.findByText('salesRequestId phải là UUID hợp lệ.')).toBeTruthy();
    expect(api.getStaffPreDeliveryAccessory).not.toHaveBeenCalled();

    await lookup();
    expect(await screen.findByText('Xác nhận: PENDING_REVIEW')).toBeTruthy();
    expect(screen.getByText('Thực hiện: NOT_STARTED')).toBeTruthy();
    expect(screen.getByText('QC: PENDING')).toBeTruthy();
    expect(screen.getByText('VIN12345678901234')).toBeTruthy();
    expect(screen.getByText('1.200.000 đ')).toBeTruthy();
    expect(screen.getByText(/chưa trả danh sách hạng mục/)).toBeTruthy();
    // Vai trò xưởng không thấy nút hủy của Sales.
    expect(screen.queryByRole('button', { name: /Hủy yêu cầu/i })).toBeNull();
  });

  it('xưởng tính giá, xác nhận có payload lọc rỗng, yêu cầu chỉnh sửa/từ chối và đồng bộ thực hiện', async () => {
    renderPage();
    await lookup();
    await screen.findByText('Xác nhận: PENDING_REVIEW');

    fireEvent.click(screen.getByRole('button', { name: /Tính giá phụ kiện/i }));
    await waitFor(() => expect(api.evaluateStaffPreDeliveryPricing).toHaveBeenCalledWith(REQUEST_ID));

    fireEvent.change(screen.getByPlaceholderText('Không bắt buộc'), { target: { value: 'Đủ hàng' } });
    fireEvent.change(screen.getByPlaceholderText('Thông tin thêm cho Sales/khách'), {
      target: { value: 'Giao chiều' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận yêu cầu/i }));
    await waitFor(() =>
      expect(api.confirmStaffPreDeliveryAccessory).toHaveBeenCalledWith(REQUEST_ID, {
        reason: 'Đủ hàng',
        advisorNotes: 'Giao chiều',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Yêu cầu chỉnh sửa/i }));
    expect(await screen.findByText('Cần nhập lý do yêu cầu chỉnh sửa.')).toBeTruthy();
    expect(api.requestRevisionStaffPreDeliveryAccessory).not.toHaveBeenCalled();

    fireEvent.change(
      screen.getByPlaceholderText('Bắt buộc khi yêu cầu chỉnh sửa hoặc từ chối'),
      { target: { value: 'Thiếu mã phụ kiện' } },
    );
    fireEvent.click(screen.getByRole('button', { name: /Từ chối yêu cầu/i }));
    await waitFor(() =>
      expect(api.rejectStaffPreDeliveryAccessory).toHaveBeenCalledWith(REQUEST_ID, {
        reason: 'Thiếu mã phụ kiện',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Đồng bộ thực hiện/i }));
    await waitFor(() => expect(api.syncStaffPreDeliveryExecution).toHaveBeenCalledWith(REQUEST_ID, JOB_ID));
  });

  it('Sales hủy yêu cầu với requestVersion hiện tại và tự sinh Idempotency-Key UUID', async () => {
    authState.user = { id: 'u-9', fullName: 'Sales', roles: ['CAR_SALES_STAFF'] };
    renderPage();
    await lookup();
    await screen.findByText('Xác nhận: PENDING_REVIEW');

    expect(screen.queryByText('Xử lý tại xưởng')).toBeNull();
    fireEvent.change(screen.getByPlaceholderText('Không bắt buộc'), { target: { value: 'Khách đổi ý' } });
    fireEvent.click(screen.getByRole('button', { name: /Hủy yêu cầu/i }));

    await waitFor(() => expect(api.cancelStaffPreDeliveryAccessory).toHaveBeenCalledTimes(1));
    const [id, payload, idempotencyKey] = api.cancelStaffPreDeliveryAccessory.mock.calls[0];
    expect(id).toBe(REQUEST_ID);
    expect(payload).toEqual({ requestVersion: 2, reason: 'Khách đổi ý' });
    expect(idempotencyKey).toMatch(UUID_RE);
  });

  it('hiển thị lỗi nghiệp vụ BE khi xung đột phiên bản', async () => {
    api.evaluateStaffPreDeliveryPricing.mockRejectedValue(
      new ApiError(409, 'Conflict', { code: 'REQUEST_VERSION_CONFLICT' }),
    );
    renderPage();
    await lookup();
    await screen.findByText('Xác nhận: PENDING_REVIEW');

    fireEvent.click(screen.getByRole('button', { name: /Tính giá phụ kiện/i }));
    expect(
      await screen.findByText('Phiên bản yêu cầu phụ kiện đã đổi ở nơi khác. Tải lại dữ liệu rồi thử lại.'),
    ).toBeTruthy();
  });

  it('xưởng đối soát hủy đang chờ và cập nhật snapshot', async () => {
    api.getStaffPreDeliveryAccessory.mockResolvedValue(
      snapshot({
        cancellation: {
          cancelOperationId: 'op-1',
          outcome: 'CANCELLATION_PENDING_WORKSHOP',
          reason: 'Khách đổi ý',
        },
      }),
    );
    api.reconcileStaffPreDeliveryCancellation.mockResolvedValue(
      snapshot({
        cancellation: { cancelOperationId: 'op-1', outcome: 'CANCELLED', reason: 'Khách đổi ý' },
      }),
    );
    renderPage();
    await lookup();
    await screen.findByText('Hủy: CANCELLATION_PENDING_WORKSHOP');

    expect(screen.getByText('Đối soát hủy đang chờ')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Đối soát hủy' }));
    await waitFor(() =>
      expect(api.reconcileStaffPreDeliveryCancellation).toHaveBeenCalledWith(REQUEST_ID),
    );
    expect(await screen.findByText('Đã đối soát hủy yêu cầu phụ kiện.')).toBeTruthy();
  });

  it('xưởng báo thiếu phụ kiện sau CONFIRMED rồi gỡ thiếu hàng khi hàng về đủ', async () => {
    api.getStaffPreDeliveryAccessory.mockResolvedValue(
      snapshot({
        confirmation: { status: 'CONFIRMED', confirmedBy: 'u-1', confirmedAt: '2026-12-25T09:00:00+07:00' },
        executionStatus: 'NOT_STARTED',
      }),
    );
    renderPage();
    await lookup();
    await screen.findByText('Cập nhật dời lịch & thiếu phụ kiện');

    fireEvent.click(screen.getByRole('button', { name: /Thêm dòng thiếu hàng/i }));
    fireEvent.change(screen.getByPlaceholderText('VD: ACC-FILM-3M'), { target: { value: 'ACC-FILM-3M' } });
    fireEvent.change(screen.getByPlaceholderText('VD: Thiếu mã phim cách nhiệt, dự kiến về sau 2 ngày'), {
      target: { value: 'Thiếu phim cách nhiệt' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu lịch / báo thiếu hàng' }));

    await waitFor(() =>
      expect(api.updateStaffPreDeliveryScheduleOrShortage).toHaveBeenCalledWith(REQUEST_ID, {
        scheduleChangeReason: 'Thiếu phim cách nhiệt',
        shortageItems: [{ partNumber: 'ACC-FILM-3M', missingQuantity: 1 }],
      }),
    );
    expect(await screen.findByText('Thực hiện: WAITING_PARTS')).toBeTruthy();
    expect(screen.getByText('Danh sách phụ kiện đang thiếu (1)')).toBeTruthy();

    api.updateStaffPreDeliveryScheduleOrShortage.mockResolvedValueOnce(
      snapshot({
        confirmation: { status: 'CONFIRMED', shortageItems: [] },
        executionStatus: 'IN_PROGRESS',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Gỡ thiếu hàng (hàng về đủ)' }));
    await waitFor(() =>
      expect(api.updateStaffPreDeliveryScheduleOrShortage).toHaveBeenLastCalledWith(REQUEST_ID, {
        shortageItems: [],
        scheduleChangeReason: 'Thiếu phim cách nhiệt',
      }),
    );
    expect(await screen.findByText(/Đã gỡ trạng thái thiếu hàng/)).toBeTruthy();
  });

  it('cố vấn tạo hồ sơ xe mới trong xưởng (kiểm tra UUID customerId và biển số <= 16 ký tự)', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Tạo hồ sơ xe mới/i }));

    fireEvent.change(screen.getByPlaceholderText('17 ký tự VIN'), { target: { value: 'RL4BZ3CDX00000099' } });
    fireEvent.change(screen.getByPlaceholderText('UUID tài khoản khách hàng'), { target: { value: 'not-a-uuid' } });
    fireEvent.change(screen.getByPlaceholderText('VD: TAM-00123'), { target: { value: 'TAM-00123' } });
    fireEvent.change(screen.getByPlaceholderText('VD: Camry 2.5Q'), { target: { value: 'Camry 2.5Q' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ xe' }));
    expect(await screen.findByText(/customerId bắt buộc là UUID/)).toBeTruthy();
    expect(api.createStaffCustomerVehicle).not.toHaveBeenCalled();

    const customerUuid = '33333333-3333-4333-8333-333333333333';
    fireEvent.change(screen.getByPlaceholderText('UUID tài khoản khách hàng'), { target: { value: customerUuid } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ xe' }));

    await waitFor(() =>
      expect(api.createStaffCustomerVehicle).toHaveBeenCalledWith(
        expect.objectContaining({
          vin: 'RL4BZ3CDX00000099',
          customerId: customerUuid,
          licensePlate: 'TAM-00123',
          currentMileage: 0,
        }),
      ),
    );
    expect(await screen.findByText(/Đã tạo hồ sơ xe VIN RL4BZ3CDX00000099/)).toBeTruthy();
  });

  it('PR243-V2 HIGH-1: mở từ deep-link ?salesRequestId= không khóa ô tra cứu, đồng bộ URL và không reset form khi gõ', async () => {
    const SECOND_REQUEST_ID = '44444444-4444-4444-8444-444444444444';
    api.getStaffPreDeliveryAccessory.mockImplementation(async (reqId: string) =>
      snapshot({
        salesRequestId: reqId,
        vin: reqId === SECOND_REQUEST_ID ? 'VIN99999999999999' : 'VIN12345678901234',
      }),
    );

    function LocationProbe() {
      const loc = useLocation();
      return <span data-testid="router-search">{loc.search}</span>;
    }

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
    });
    render(
      <MemoryRouter initialEntries={[`/staff/service/pre-delivery-accessories?salesRequestId=${REQUEST_ID}`]}>
        <QueryClientProvider client={client}>
          <Routes>
            <Route
              path="/staff/service/pre-delivery-accessories"
              element={
                <>
                  <PreDeliveryAccessoriesPage />
                  <LocationProbe />
                </>
              }
            />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('VIN12345678901234')).toBeTruthy();
    const input = screen.getByPlaceholderText('00000000-0000-4000-8000-000000000000') as HTMLInputElement;
    expect(input.value).toBe(REQUEST_ID);

    // Gõ giá trị mới vào ô tra cứu không bị RouterQuerySync ghi đè về UUID_A
    fireEvent.change(input, { target: { value: SECOND_REQUEST_ID } });
    expect(input.value).toBe(SECOND_REQUEST_ID);

    // Tra cứu sang UUID_B cập nhật cả snapshot lẫn ?salesRequestId= trên URL
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu/i }));
    expect(await screen.findByText('VIN99999999999999')).toBeTruthy();
    expect(screen.getByTestId('router-search').textContent).toBe(`?salesRequestId=${SECOND_REQUEST_ID}`);

    // Gõ vào form thao tác bên dưới không bị bật ngược về UUID_A hay xóa dữ liệu đang nhập
    const reasonInput = screen.getByPlaceholderText('Không bắt buộc') as HTMLInputElement;
    fireEvent.change(reasonInput, { target: { value: 'Giữ nguyên dữ liệu form' } });
    expect(reasonInput.value).toBe('Giữ nguyên dữ liệu form');
    expect(screen.getByText('VIN99999999999999')).toBeTruthy();
  });
});
