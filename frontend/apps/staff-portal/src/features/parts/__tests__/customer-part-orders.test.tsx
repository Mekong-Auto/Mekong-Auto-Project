/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { CurrentUser } from '@mekong/types';
import { StaffSidebar } from '../../../layouts/StaffSidebar';
import { CustomerPartOrdersTab } from '../components/CustomerPartOrdersTab';
import * as partsApi from '../services/parts-api';

const mockUseAuth = vi.fn();

vi.mock('@mekong/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/auth')>()),
  useAuth: () => mockUseAuth(),
}));

const warehouseStaffUser: CurrentUser = {
  id: 'staff-parts-1',
  username: 'kho.phutung',
  displayName: 'Ngô Thủ Kho Phụ Tùng',
  roles: ['WAREHOUSE_STAFF'],
  permissions: ['PARTS_VIEW', 'PARTS_ISSUE', 'BACKORDER_CREATE', 'VIN_VIEW'],
};

const vehicleWarehouseUser: CurrentUser = {
  id: 'staff-vehicle-1',
  username: 'kho.xe',
  displayName: 'Nhân viên kho xe',
  roles: ['VEHICLE_WAREHOUSE'],
  permissions: ['VIN_VIEW', 'PDI_UPDATE'],
};

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Staff Parts Sidebar & Customer Part Orders Tab', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('hides Kho xe & PDI and shows Lịch hẹn lắp đặt for WAREHOUSE_STAFF', () => {
    mockUseAuth.mockReturnValue({
      user: warehouseStaffUser,
      session: { accessToken: 'tok-staff', user: warehouseStaffUser },
      isAuthenticated: true,
      signOut: vi.fn(),
    });

    renderWithQuery(<StaffSidebar />);

    expect(screen.getByText('Tổng doanh thu phụ tùng')).toBeDefined();
    expect(screen.queryByText('Bảng điều khiển')).toBeNull();
    expect(screen.queryByText('Kho xe & PDI')).toBeNull();
    expect(screen.getByText('Lịch hẹn lắp đặt')).toBeDefined();
  });

  it('preserves Kho xe & PDI for VEHICLE_WAREHOUSE role', () => {
    mockUseAuth.mockReturnValue({
      user: vehicleWarehouseUser,
      session: { accessToken: 'tok-veh', user: vehicleWarehouseUser },
      isAuthenticated: true,
      signOut: vi.fn(),
    });

    renderWithQuery(<StaffSidebar />);

    expect(screen.queryByText('Tổng doanh thu phụ tùng')).toBeNull();
    expect(screen.getAllByText('Kho xe & PDI').length).toBeGreaterThan(0);
  });

  it('loads, confirms, completes, and cancels customer part installation appointments', async () => {
    mockUseAuth.mockReturnValue({
      user: warehouseStaffUser,
      session: { accessToken: 'tok-staff', user: warehouseStaffUser },
      isAuthenticated: true,
      signOut: vi.fn(),
    });

    const sampleOrder: partsApi.StaffCustomerPartOrderDTO = {
      orderId: 'ord-staff-1',
      orderNumber: 'PTORD-20261207-STAFF1',
      customerId: 'cus-1',
      partId: 'part-1',
      partNumber: 'PT-000001',
      partName: '[Corolla Cross] Bộ má phanh trước chính hãng - Akebono',
      unitPrice: 1850000,
      quantity: 1,
      totalAmount: 1850000,
      orderType: 'SERVICE',
      contactName: 'Nguyễn Văn An',
      contactPhone: '0908111222',
      vehicleInfo: 'Camry 60A-123.45',
      appointmentDate: '2026-12-08',
      notes: 'Ghế sáng 9h',
      status: 'PENDING',
      cancelReason: null,
      createdAt: '2026-12-07T06:00:00Z',
      updatedAt: '2026-12-07T06:00:00Z',
    };

    vi.spyOn(partsApi, 'fetchCustomerPartOrders')
      .mockResolvedValueOnce([sampleOrder])
      .mockResolvedValueOnce([{ ...sampleOrder, status: 'CONFIRMED' }])
      .mockResolvedValueOnce([{ ...sampleOrder, status: 'CANCELLED', cancelReason: 'Khách dời lịch' }]);

    const confirmSpy = vi
      .spyOn(partsApi, 'confirmCustomerPartOrder')
      .mockResolvedValue({ ...sampleOrder, status: 'CONFIRMED' });

    const cancelSpy = vi
      .spyOn(partsApi, 'staffCancelCustomerPartOrder')
      .mockResolvedValue({ ...sampleOrder, status: 'CANCELLED', cancelReason: 'Khách dời lịch' });

    renderWithQuery(<CustomerPartOrdersTab />);

    await waitFor(() => {
      expect(screen.getByText('PTORD-20261207-STAFF1')).toBeDefined();
    });
    expect(screen.getByText('Nguyễn Văn An')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận/i }));
    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledWith('ord-staff-1', 'tok-staff');
      expect(screen.getByText(/Đã xác nhận lịch hẹn PTORD-20261207-STAFF1/)).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /Huỷ/i }));
    fireEvent.change(screen.getByLabelText(/Lý do huỷ/i), {
      target: { value: 'Khách dời lịch' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận huỷ/i }));

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith('ord-staff-1', 'Khách dời lịch', 'tok-staff');
      expect(screen.getByText(/Đã huỷ lịch hẹn PTORD-20261207-STAFF1/)).toBeDefined();
    });
  });
});
