/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { CurrentUser } from '@mekong/types';
import { PartOrdersPage } from '../../pages/PartOrdersPage';
import * as partsService from '../../services/parts';

const mockCustomer: CurrentUser = {
  id: '11111111-1111-4111-8111-111111111201',
  username: 'kh.nguyenvanan',
  displayName: 'Nguyễn Văn An',
  email: 'nguyenvanan.bh@gmail.com',
  phone: '0908111222',
  userType: 'CUSTOMER',
  roles: ['CUSTOMER'],
  permissions: [],
};

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    session: { accessToken: 'tok-customer', user: mockCustomer },
    user: mockCustomer,
    isAuthenticated: true,
    isInitializing: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutAll: vi.fn(),
  }),
}));

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PartOrdersPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function getFutureDate(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('RepairTrackingPage - Customer Parts Installation Appointments', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('lists customer parts appointments, edits appointment info, and cancels appointment', async () => {
    const tomorrow = getFutureDate(1);
    const nextWeek = getFutureDate(7);

    const sampleOrder: partsService.CustomerPartOrderDTO = {
      orderId: 'ord-111',
      orderNumber: 'PTORD-20261207-ABC123',
      customerId: mockCustomer.id,
      partId: 'part-001',
      partNumber: 'PT-000001',
      partName: '[Corolla Cross] Bộ má phanh trước chính hãng - Akebono',
      unitPrice: 1850000,
      quantity: 1,
      totalAmount: 1850000,
      orderType: 'SERVICE',
      contactName: 'Nguyễn Văn An',
      contactPhone: '0908111222',
      vehicleInfo: 'Corolla Cross 60A-123.45',
      appointmentDate: tomorrow,
      notes: 'Ghế sáng 9h',
      status: 'PENDING',
      cancelReason: null,
      createdAt: '2026-12-07T06:00:00Z',
      updatedAt: '2026-12-07T06:00:00Z',
    };

    const listSpy = vi
      .spyOn(partsService, 'listMyCustomerPartOrders')
      .mockResolvedValueOnce([sampleOrder])
      .mockResolvedValueOnce([
        {
          ...sampleOrder,
          contactName: 'Trần Thị Bình',
          contactPhone: '0912345678',
          quantity: 2,
          totalAmount: 3700000,
          appointmentDate: nextWeek,
        },
      ])
      .mockResolvedValueOnce([
        {
          ...sampleOrder,
          contactName: 'Trần Thị Bình',
          contactPhone: '0912345678',
          quantity: 2,
          totalAmount: 3700000,
          appointmentDate: nextWeek,
          status: 'CANCELLED',
          cancelReason: 'Đổi sang tuần sau',
        },
      ]);

    const updateSpy = vi.spyOn(partsService, 'updateCustomerPartOrder').mockResolvedValue({
      ...sampleOrder,
      contactName: 'Trần Thị Bình',
      contactPhone: '0912345678',
      quantity: 2,
      totalAmount: 3700000,
      appointmentDate: nextWeek,
    });

    const cancelSpy = vi.spyOn(partsService, 'cancelCustomerPartOrder').mockResolvedValue({
      ...sampleOrder,
      status: 'CANCELLED',
      cancelReason: 'Đổi sang tuần sau',
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('PTORD-20261207-ABC123')).toBeDefined();
    });
    expect(listSpy).toHaveBeenCalledWith('tok-customer', mockCustomer.id);
    expect(screen.getByText('Bộ má phanh trước chính hãng - Akebono')).toBeDefined();

    // Edit appointment
    fireEvent.click(screen.getByRole('button', { name: /Chỉnh sửa lịch hẹn/i }));

    fireEvent.change(screen.getByLabelText(/Họ và tên người liên hệ/i), {
      target: { value: 'Trần Thị Bình' },
    });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), {
      target: { value: '0912345678' },
    });
    fireEvent.change(screen.getByLabelText(/Ngày hẹn mong muốn/i), {
      target: { value: nextWeek },
    });
    fireEvent.change(screen.getByLabelText(/Số lượng/i), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'tok-customer',
        'ord-111',
        expect.objectContaining({
          contactName: 'Trần Thị Bình',
          contactPhone: '0912345678',
          quantity: 2,
          appointmentDate: nextWeek,
        }),
        mockCustomer.id,
      );
    });
    await waitFor(() => {
      expect(screen.getByText(/Đã cập nhật lịch hẹn PTORD-20261207-ABC123/)).toBeDefined();
    });

    // Cancel appointment
    fireEvent.click(screen.getByRole('button', { name: /Huỷ lịch hẹn/i }));
    fireEvent.change(screen.getByLabelText(/Lý do huỷ/i), {
      target: { value: 'Đổi sang tuần sau' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận huỷ/i }));

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith(
        'tok-customer',
        'ord-111',
        'Đổi sang tuần sau',
        mockCustomer.id,
      );
    });
    await waitFor(() => {
      expect(screen.getByText(/Đã huỷ lịch hẹn PTORD-20261207-ABC123/)).toBeDefined();
    });
  });
});
