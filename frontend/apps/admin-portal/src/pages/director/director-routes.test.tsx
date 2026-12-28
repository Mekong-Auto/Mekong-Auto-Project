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

const fetchMock = vi.fn(async () => Response.json({ message: 'API test' }, { status: 503 }));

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
      '/admin/executive', '/admin/business', '/admin/system', '/admin/warranty',
      '/admin/workshop-catalog', '/admin/sales-manager', '/admin/sales-manager/contracts',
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
    expect(screen.queryByRole('button', { name: /Duyệt|Từ chối|Xác minh/i })).toBeNull();
  });

  it('chặn GENERAL_MANAGER truy cập hàng chờ thao tác /admin/sales-manager/approvals', () => {
    openPage('/admin/sales-manager/approvals');

    expect(screen.getByText(/403/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
