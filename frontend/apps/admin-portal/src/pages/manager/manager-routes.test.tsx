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

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => Response.json({ data: [] }));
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

  it('mở danh sách bàn giao từ menu và giữ liên kết biên bản trong Admin Portal', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/vehicle-handovers') && url.searchParams.get('status') !== 'DRAFT') {
        return Response.json({
          data: [{ id: 'handover-1', contractId: 'contract-1', vin: 'RLLAB12C3S0000001', status: 'COMPLETED' }],
          meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
        });
      }
      return Response.json({ data: [] });
    });
    window.history.replaceState(null, '', '/admin/sales-manager');
    render(<App />);

    fireEvent.click(screen.getByRole('link', { name: 'Bàn giao xe' }));
    expect(screen.getByRole('heading', { name: 'Bàn giao xe' })).toBeTruthy();
    expect(await screen.findByText('RLLAB12C3S0000001')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Mở biên bản' }).getAttribute('href'))
      .toBe('/admin/sales-manager/contracts/contract-1#vehicle-handover');

    fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái' }), { target: { value: 'DRAFT' } });
    expect(await screen.findByText('Không có biên bản ở trạng thái này')).toBeTruthy();
    const draftRequest = fetchMock.mock.calls.find(([input]) => {
      const url = new URL(String(input));
      return url.pathname === '/api/v1/sales/vehicle-handovers' && url.searchParams.get('status') === 'DRAFT';
    });
    expect(draftRequest).toBeDefined();
    expect(new Headers(draftRequest?.[1]?.headers).get('Authorization')).toBe('Bearer manager-test-token');
  });
});
