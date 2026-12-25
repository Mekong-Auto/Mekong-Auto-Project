/** @vitest-environment jsdom */
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';

const auth = vi.hoisted(() => ({ roles: ['SALES_MANAGER'] }));

vi.mock('@mekong/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/auth')>()),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({
    isAuthenticated: true,
    isInitializing: false,
    user: { id: 'sales-manager', roles: auth.roles },
    session: { accessToken: 'manager-test-token' },
  }),
}));

const fetchMock = vi.fn(async () => Response.json({ data: [] }));

beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  auth.roles = ['SALES_MANAGER'];
  window.history.replaceState(null, '', '/');
});

describe('Sales Manager trong Admin Portal', () => {
  it('mở hàng chờ hợp đồng và giữ các liên kết tạo hợp đồng trong Admin Portal', () => {
    window.history.replaceState(null, '', '/admin/sales-manager');
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Hàng chờ kiểm tra & ký' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/api/v1/sales/contracts/review-queue' }),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer manager-test-token' }) }),
    );
    fireEvent.click(screen.getByRole('link', { name: 'Hợp đồng mua bán' }));

    const create = screen.getByRole('link', { name: 'Tạo hợp đồng' });
    expect(create.getAttribute('href')).toBe('/admin/sales-manager/contracts/new');
    fireEvent.click(create);
    expect(screen.getByRole('heading', { name: 'Tạo hợp đồng mua bán' })).toBeTruthy();
  });

  it('chặn Giám đốc truy cập trực tiếp màn hình thao tác của Trưởng phòng kinh doanh', () => {
    auth.roles = ['GENERAL_MANAGER'];
    window.history.replaceState(null, '', '/admin/sales-manager/approvals');
    render(<App />);

    expect(screen.getByText(/403/)).toBeTruthy();
  });
});
