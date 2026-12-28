/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { VehicleLifecyclePage } from '../VehicleLifecyclePage';

const api = vi.hoisted(() => ({
  getStaffVehicleLifecycle: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'u-sa',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_VIEW', 'WARRANTY_VIEW', 'RECALL_VIEW', 'APPOINTMENT_VIEW'],
  },
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function renderPage(initialEntry = '/staff/service/vehicle-lifecycle') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>
        <VehicleLifecyclePage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const VALID_VIN = 'RL4BZ3CDX00000001';

const sampleLifecycle = {
  vin: VALID_VIN,
  generatedAt: '2026-12-25T10:00:00+07:00',
  sortOrder: 'DESC',
  totalEvents: 2,
  vehicle: {
    vin: VALID_VIN,
    licensePlate: '51A-12345',
    brand: 'Mazda',
    model: 'CX-5',
    variant: '2.0 Luxury',
    modelCode: 'CX5-20L',
    productionYear: 2026,
    color: 'Đỏ',
    currentMileage: 12000,
    currentOwnerName: 'Nguyễn Văn A',
    currentOwnerPhone: '0901234567',
    deliveredAt: '2026-01-10T09:00:00+07:00',
    warranty: {
      eligible: true,
      endDate: '2029-01-10',
      kmLimit: 100000,
    },
  },
  events: [
    {
      eventType: 'JOB_CARD',
      occurredAt: '2026-12-20T09:00:00+07:00',
      title: 'Bảo dưỡng cấp 10.000 km',
      summary: 'Hoàn tất thay dầu và lọc nhớt',
      status: 'COMPLETED',
      referenceId: 'jc-101',
      referenceCode: 'JC-2026-0101',
      details: { mileage: 10500 },
    },
    {
      eventType: 'PRE_DELIVERY_ACCESSORY',
      occurredAt: '2026-01-08T14:00:00+07:00',
      title: 'Lắp phụ kiện trước bàn giao',
      summary: 'Dán phim cách nhiệt 3M',
      status: 'COMPLETED',
      referenceId: 'req-pre-101',
      referenceCode: 'REQ-PRE-101',
      details: { mandatoryCompleted: true },
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  authState.user = {
    id: 'u-sa',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_VIEW', 'WARRANTY_VIEW', 'RECALL_VIEW', 'APPOINTMENT_VIEW'],
  };
  api.getStaffVehicleLifecycle.mockResolvedValue(sampleLifecycle);
});

afterEach(cleanup);

describe('VehicleLifecyclePage (VIN 360°)', () => {
  it('chặn VIN sai định dạng trước khi gọi API', async () => {
    renderPage();

    fireEvent.change(screen.getByPlaceholderText('VD: RL4BZ3CDX00000001'), {
      target: { value: 'VIN-SAI' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu VIN 360°/i }));

    expect(
      await screen.findByText(/VIN phải gồm đúng 17 ký tự hợp lệ/i),
    ).toBeTruthy();
    expect(api.getStaffVehicleLifecycle).not.toHaveBeenCalled();
  });

  it('tự tải hồ sơ VIN từ query param ?vin= và cho phép lọc theo loại sự kiện', async () => {
    renderPage(`/staff/service/vehicle-lifecycle?vin=${VALID_VIN}`);

    await waitFor(() =>
      expect(api.getStaffVehicleLifecycle).toHaveBeenCalledWith(VALID_VIN, {}),
    );

    expect(await screen.findByText('Mazda CX-5 · 2.0 Luxury')).toBeTruthy();
    expect(screen.getByText('Còn bảo hành')).toBeTruthy();
    expect(screen.getByText('Bảo dưỡng cấp 10.000 km')).toBeTruthy();
    expect(screen.getByText('Lắp phụ kiện trước bàn giao')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Phụ kiện trước bàn giao (1)' }));
    expect(screen.getByText('Lắp phụ kiện trước bàn giao')).toBeTruthy();
    expect(screen.queryByText('Bảo dưỡng cấp 10.000 km')).toBeNull();

    const detailLink = screen.getByRole('link', { name: /Mở chi tiết/i });
    expect(detailLink.getAttribute('href')).toBe(
      '/staff/service/pre-delivery-accessories?salesRequestId=req-pre-101',
    );
  });

  it('không gọi API khi đang sửa fromDate > toDate trước khi bấm tra cứu (Medium #4)', async () => {
    renderPage(`/staff/service/vehicle-lifecycle?vin=${VALID_VIN}`);
    await waitFor(() => expect(api.getStaffVehicleLifecycle).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText(/Từ ngày/), { target: { value: '2026-12-25' } });
    fireEvent.change(screen.getByLabelText(/Đến ngày/), { target: { value: '2026-12-20' } });
    expect(api.getStaffVehicleLifecycle).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Tra cứu VIN 360°/i }));
    expect(await screen.findByText('Ngày bắt đầu không được lớn hơn ngày kết thúc.')).toBeTruthy();
    expect(api.getStaffVehicleLifecycle).toHaveBeenCalledTimes(1);
  });
});
