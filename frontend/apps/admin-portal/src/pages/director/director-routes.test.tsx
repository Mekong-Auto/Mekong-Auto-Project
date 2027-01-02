/** @vitest-environment jsdom */
import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';

const auth = vi.hoisted(() => ({ roles: ['GENERAL_MANAGER'], accessToken: 'director-test-token' }));

vi.mock('@mekong/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/auth')>()),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({
    isAuthenticated: true,
    isInitializing: false,
    user: { id: 'director', roles: auth.roles },
    session: { accessToken: auth.accessToken },
  }),
}));

const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ message: 'API test' }, { status: 503 }));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  auth.roles = ['GENERAL_MANAGER'];
  auth.accessToken = 'director-test-token';
  window.history.replaceState(null, '', '/');
});

function openPage(path: string) {
  window.history.replaceState(null, '', path);
  render(<App />);
}

describe('Quyền xem dữ liệu điều hành', () => {
  it('gộp menu theo vai trò và hiển thị mỗi đường dẫn một lần', () => {
    auth.roles = ['ROLE_GENERAL_MANAGER', 'SYSTEM_ADMIN', 'SALES_MANAGER'];
    auth.accessToken = 'demo.director';
    openPage('/admin/business');

    const links = within(screen.getByRole('navigation')).getAllByRole('link');
    const paths = links.map((link) => link.getAttribute('href'));
    expect(paths).toEqual(expect.arrayContaining([
      '/admin/executive', '/admin/business', '/admin/users',
      '/admin/sales-manager', '/admin/sales-manager/contracts',
    ]));
    expect(new Set(paths).size).toBe(paths.length);
  });

  it.each(['/admin/executive', '/admin/business'])('thông báo quyền xem cho SYSTEM_ADMIN tại %s', (path) => {
    auth.roles = ['SYSTEM_ADMIN'];
    openPage(path);

    expect(screen.getByRole('status').textContent).toContain('chỉ dành cho tài khoản Giám đốc đại lý');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['/admin/executive', '/admin/business'])('hiển thị thông báo phiên demo tại %s trước khi tải dữ liệu', (path) => {
    auth.accessToken = 'demo.director';
    openPage(path);

    expect(screen.getByRole('status').textContent).toContain('Phiên demo');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('dùng phiên Giám đốc thật để tải báo cáo Sales và danh sách hợp đồng', () => {
    openPage('/admin/executive');

    const requestOptions = expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer director-test-token' }),
    });
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/sales/analytics/staff-conversion'), requestOptions);

    fireEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Quản lý kinh doanh' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Hợp đồng' }));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/sales/contracts'), requestOptions);
  });

  it('chặn SYSTEM_ADMIN truy cập /admin/approvals vì BE chưa cấp quyền đọc workflow hợp đồng', () => {
    auth.roles = ['SYSTEM_ADMIN'];
    openPage('/admin/approvals');

    expect(screen.getByText(/403/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cho phép GENERAL_MANAGER vào /admin/reports để xem tổng quan và bảng tiền theo nhân viên', () => {
    openPage('/admin/reports');

    expect(screen.getByRole('heading', { name: 'Báo cáo' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Bảng tiền theo nhân viên/i })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/finance/reports/sales-staff-revenue'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer director-test-token' }),
      }),
    );
  });

  it('chuyển từ /admin/approvals sang /admin/reports và quay lại trong cùng phiên GENERAL_MANAGER', () => {
    openPage('/admin/approvals');
    expect(screen.getByRole('heading', { name: 'Theo dõi phê duyệt Sales' })).toBeTruthy();

    fireEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Báo cáo' }));
    expect(screen.getByRole('heading', { name: 'Báo cáo' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Bảng tiền theo nhân viên/i })).toBeTruthy();

    fireEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Phê duyệt' }));
    expect(screen.getByRole('heading', { name: 'Theo dõi phê duyệt Sales' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Báo giá chờ duyệt/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Giữ VIN đang hiệu lực/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hợp đồng chờ duyệt/ }));
    expect(screen.queryByRole('button', { name: /^(Duyệt hợp đồng|Từ chối|Xác minh chữ ký)$/i })).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/contracts/review-queue'))).toBe(false);
  });

  it('chặn GENERAL_MANAGER truy cập hàng chờ thao tác /admin/sales-manager/approvals', () => {
    openPage('/admin/sales-manager/approvals');

    expect(screen.getByText(/403/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('tải dữ liệu thật cho tab Tổng quan, Hiệu suất Sale và Tiến độ PDI & bàn giao tại /admin/business', async () => {
    const nowIso = new Date().toISOString();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname.endsWith('/api/v1/auth/internal/sales-staff')) {
        return Response.json({ data: [{ id: 'staff-1', name: 'Nguyễn Minh Khang' }] });
      }
      if (url.pathname.endsWith('/api/v1/sales/leads')) {
        return Response.json({
          data: [
            { id: 'lead-1', assignedSalesStaffId: 'staff-1', interestedModelId: 1, status: 'WON', createdAt: nowIso },
            { id: 'lead-2', assignedSalesStaffId: 'staff-1', interestedModelId: 1, status: 'NEW', createdAt: nowIso },
          ],
          meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 },
        });
      }
      if (url.pathname.endsWith('/api/v1/sales/test-drives')) {
        return Response.json({
          data: [{ id: 'td-1', salesStaffId: 'staff-1', status: 'COMPLETED', appointmentDate: nowIso, createdAt: nowIso }],
          meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
        });
      }
      if (url.pathname.endsWith('/api/v1/sales/quotations')) {
        return Response.json({
          data: [{ id: 'q-1', salesStaffId: 'staff-1', approvalStatus: 'APPROVED', requiresManagerApproval: false }],
          meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
        });
      }
      if (url.pathname.endsWith('/api/v1/sales/contracts')) {
        return Response.json({
          data: [{
            id: 'contract-1',
            contractNumber: 'HD-2027-001',
            customerId: 'cust-1',
            customer: { id: 'cust-1', fullName: 'Lê Thị Hùng', phone: '0901234567' },
            salesStaffId: 'staff-1',
            vin: 'RKLBB0BE7P0046008',
            totalPrice: 1200000000,
            paidAmount: 1200000000,
            contractStatus: 'FULLY_PAID',
            signedAt: nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
            items: [{ itemType: 'VEHICLE', itemName: 'Toyota Corolla Altis', quantity: 1, unitPrice: 1200000000, discountAmount: 0, lineTotal: 1200000000 }],
          }],
          meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
        });
      }
      if (url.pathname.endsWith('/api/v1/vehicles/batch-lookup')) {
        return Response.json({
          data: {
            RKLBB0BE7P0046008: { vin: 'RKLBB0BE7P0046008', modelName: 'Toyota Corolla Altis', variantName: '1.8G CVT' },
          },
        });
      }
      if (url.pathname.endsWith('/api/v1/vehicles/inventory')) {
        return Response.json({
          data: [{
            vin: 'RKLBB0BE7P0046008',
            modelId: 1,
            modelName: 'Toyota Corolla Altis',
            variantId: 1,
            variantName: '1.8G CVT',
            color: 'Bạc',
            status: 'DELIVERED',
            pdiStatus: 'PASSED',
            location: 'Showroom',
          }],
        });
      }
      if (url.pathname.endsWith('/api/v1/sales/vehicle-handovers')) {
        return Response.json({
          data: [{
            id: 'ho-1',
            contractId: 'contract-1',
            vin: ' rklbb0be7p0046008 ',
            salesStaffId: 'staff-1',
            status: 'COMPLETED',
            handoverDate: nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
          }],
          meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
        });
      }
      return Response.json({ data: [] });
    }));

    openPage('/admin/business');

    expect(await screen.findAllByText('1,2 tỷ')).toHaveLength(2);
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getAllByText('Toyota Corolla Altis').length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('tab', { name: 'Hiệu suất Sale' }));
    expect(await screen.findAllByText('Nguyễn Minh Khang')).toBeTruthy();
    expect(screen.getByText('STAFF-1')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Tiến độ PDI & bàn giao' }));
    expect(await screen.findByText('Lê Thị Hùng')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Ngày bàn giao' })).toBeTruthy();
    expect(screen.queryByText('Đang kiểm tra PDI')).toBeNull();
    expect(screen.queryByRole('option', { name: '—' })).toBeNull();
  });
});
