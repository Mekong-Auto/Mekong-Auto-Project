/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ApiError } from '@mekong/api-client';
import { GaragePage } from '../GaragePage';

const mocks = vi.hoisted(() => ({
  listMyVehicles: vi.fn(),
  getMyVehicleLifecycle: vi.fn(),
}));

vi.mock('../../services/bookings', () => ({
  listMyVehicles: mocks.listMyVehicles,
}));

vi.mock('../../services/workshop', () => ({
  getMyVehicleLifecycle: mocks.getMyVehicleLifecycle,
}));

const VIN = 'RL4BZ3CDX00000001';

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <GaragePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  mocks.listMyVehicles.mockResolvedValue([
    {
      vin: VIN,
      brand: 'Mazda',
      model: 'CX-5',
      variant: '2.0 Luxury',
      licensePlate: '51A-12345',
      productionYear: 2026,
      currentMileage: 12000,
      warrantyEndDate: '2029-01-10',
      nextServiceKm: 15000,
    },
  ]);
  mocks.getMyVehicleLifecycle.mockResolvedValue({
    generatedAt: '2026-12-25T10:00:00+07:00',
    sortOrder: 'DESC',
    totalEvents: 2,
    vehicle: {
      vin: VIN,
      warranty: { eligible: true, endDate: '2029-01-10', kmLimit: 100000 },
    },
    events: [
      {
        eventType: 'JOB_CARD',
        occurredAt: '2026-12-20T09:00:00+07:00',
        referenceId: 'jc-1',
        referenceCode: 'JC-2026-0101',
        status: 'WAITING_PARTS',
        title: 'Thay cảm biến ABS',
        summary: 'Đang chờ phụ tùng từ kho trung tâm',
      },
      {
        eventType: 'PRE_DELIVERY_ACCESSORY',
        occurredAt: '2026-01-08T14:00:00+07:00',
        referenceId: 'req-1',
        referenceCode: 'REQ-PRE-01',
        status: 'COMPLETED',
        title: 'Lắp phụ kiện trước bàn giao',
        summary: 'Dán phim cách nhiệt 3M',
      },
      {
        eventType: 'APPOINTMENT',
        occurredAt: '2026-12-19T09:00:00+07:00',
        referenceId: 'appt-1',
        referenceCode: 'APT-01',
        status: 'CONFIRMED',
        title: 'Lịch hẹn bảo dưỡng',
        summary: 'Đã xác nhận',
      },
    ],
  });
});

afterEach(cleanup);

describe('GaragePage — Hồ sơ vòng đời xe 360°', () => {
  it('hiển thị vòng đời 360° của xe đang chọn, trạng thái bảo hành và lọc theo loại sự kiện', async () => {
    renderPage();

    expect(await screen.findByText('Hồ sơ vòng đời xe 360°')).toBeTruthy();
    await waitFor(() => expect(mocks.getMyVehicleLifecycle).toHaveBeenCalledWith(VIN));

    expect(await screen.findByText('Còn bảo hành')).toBeTruthy();
    expect(screen.getByText('Thay cảm biến ABS')).toBeTruthy();
    expect(screen.getByText('Chờ phụ tùng')).toBeTruthy();
    expect(screen.getByText('Lắp phụ kiện trước bàn giao')).toBeTruthy();
    // HIGH-2: Sự kiện APPOINTMENT trỏ đúng /customer/appointments (không trỏ 404 /customer/my-bookings).
    expect(screen.getByRole('link', { name: /Xem lịch hẹn/i }).getAttribute('href')).toBe(
      '/customer/appointments',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Phụ kiện trước giao (1)' }));
    expect(screen.getByText('Lắp phụ kiện trước bàn giao')).toBeTruthy();
    expect(screen.queryByText('Thay cảm biến ABS')).toBeNull();
  });

  it('hiển thị thông báo lỗi tiếng Việt rõ ràng khi BE trả 403 VEHICLE_ACCESS_FORBIDDEN', async () => {
    mocks.getMyVehicleLifecycle.mockRejectedValueOnce(
      new ApiError(403, 'Forbidden', { code: 'VEHICLE_ACCESS_FORBIDDEN' }),
    );

    renderPage();

    expect(await screen.findByText('Mazda CX-5 2.0 Luxury')).toBeTruthy();
    expect(
      await screen.findByText(/Xe này không thuộc quyền sở hữu của tài khoản hiện tại/i),
    ).toBeTruthy();
  });
});
