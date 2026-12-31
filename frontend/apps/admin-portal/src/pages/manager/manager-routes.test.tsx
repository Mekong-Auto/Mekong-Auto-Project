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
    const request = fetchMock.mock.calls.find(([input]) => new URL(String(input)).pathname.endsWith('/contracts/review-queue'));
    expect(new Headers(request?.[1]?.headers).get('Authorization')).toBe('Bearer manager-test-token');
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
    expect(fetchMock.mock.calls.some(([input]) => new URL(String(input)).searchParams.get('approvalStatus') === 'PENDING')).toBe(false);
  });

  it('hiển thị tổng báo giá và hợp đồng chờ xử lý trên sidebar của quản lý', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/quotations') && url.searchParams.get('approvalStatus') === 'PENDING') {
        return Response.json({ data: [], meta: { page: 1, pageSize: 1, total: 3, totalPages: 3 } });
      }
      if (url.pathname.endsWith('/contracts/review-queue')) return Response.json({ data: [{
        contractId: 'contract-1', contractNumber: 'HD-01', vin: 'RLLAB12C3S0000001', customerId: 'customer-1',
        customerName: 'Khách thử', salesStaffId: 'staff-1', totalPrice: 500_000_000, paymentStatus: 'DRAFT',
        workflowStatus: 'PENDING_REVIEW', createdAt: '2026-12-26T03:00:00Z', latestSignedDocument: null,
      }] });
      return Response.json({ data: [] });
    });
    window.history.replaceState(null, '', '/admin/sales-manager');
    render(<App />);
    const badge = await screen.findByLabelText('4 hồ sơ chờ duyệt');
    expect(badge.closest('a')?.getAttribute('href')).toBe('/admin/sales-manager/approvals');
    expect(badge.textContent).toBe('4');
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
    expect(screen.getByRole('link', { name: 'Tạo bàn giao xe' }).getAttribute('href'))
      .toBe('/admin/sales-manager/vehicle-handovers/new');
    expect(screen.getByRole('link', { name: 'Mở biên bản' }).getAttribute('href'))
      .toBe('/admin/sales-manager/vehicle-handovers/handover-1');

    fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái' }), { target: { value: 'DRAFT' } });
    expect(await screen.findByText('Không có biên bản ở trạng thái này')).toBeTruthy();
    const draftRequest = fetchMock.mock.calls.find(([input]) => {
      const url = new URL(String(input));
      return url.pathname === '/api/v1/sales/vehicle-handovers' && url.searchParams.get('status') === 'DRAFT';
    });
    expect(draftRequest).toBeDefined();
    expect(new Headers(draftRequest?.[1]?.headers).get('Authorization')).toBe('Bearer manager-test-token');

    fireEvent.click(screen.getByRole('link', { name: 'Tạo bàn giao xe' }));
    expect(screen.getByRole('heading', { name: 'Tạo bàn giao xe' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bàn giao xe' }).getAttribute('aria-current')).toBe('page');
  });

  it('mở trực tiếp biên bản của quản lý và yêu cầu nộp bản scan trước khi hoàn tất', async () => {
    fetchMock.mockImplementation(async (input) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/vehicle-handovers/handover-1')) return Response.json({ data: {
        id: 'handover-1', contractId: 'contract-1', vin: 'RLLAB12C3S0000001', status: 'DRAFT',
        handoverDate: '2026-12-26T09:00:00Z', odometerReading: 18, checklistResult: { chiaKhoa: true },
      } });
      if (path.endsWith('/contracts/contract-1')) return Response.json({ data: {
        id: 'contract-1', contractNumber: 'HD-01', quotationId: null, reservationId: null,
        leadId: 'lead-1', customerId: 'customer-1', salesStaffId: 'staff-1', vin: 'RLLAB12C3S0000001',
        contractStatus: 'FULLY_PAID', paymentMethodExpected: 'CASH', totalPrice: 700_000_000, paidAmount: 700_000_000,
        pdiPassedSnapshot: true, signedAt: '2026-12-20T09:00:00Z', createdAt: '2026-12-20T09:00:00Z',
        updatedAt: '2026-12-26T09:00:00Z',
      } });
      return Response.json({ data: [] });
    });
    window.history.replaceState(null, '', '/admin/sales-manager/vehicle-handovers/handover-1');
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Biên bản bàn giao xe' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bàn giao xe' }).getAttribute('aria-current')).toBe('page');
    expect(fetchMock.mock.calls.some(([input]) => new URL(String(input)).pathname.endsWith('/vehicle-handovers/handover-1')))
      .toBe(true);
    expect(await screen.findByRole('heading', { name: 'In & Nộp bản scan đã ký' })).toBeTruthy();
    expect(screen.getByLabelText(/Chọn bản scan đã ký/)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Hoàn tất bàn giao' }).disabled).toBe(true);
  });
});
