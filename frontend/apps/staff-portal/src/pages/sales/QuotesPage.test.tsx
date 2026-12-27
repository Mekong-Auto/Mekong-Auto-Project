/** @vitest-environment jsdom */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { QuotesPage } from '@mekong/sales/pages/QuotesPage';

const authMock = vi.hoisted(() => ({ roles: ['CAR_SALES_STAFF'] as string[] }));

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: { sales: 'http://localhost:8082' },
}));
vi.mock('@mekong/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/auth')>(),
  useAuth: () => ({
    session: { accessToken: 'test-token' },
    user: { id: 'staff-1', roles: authMock.roles },
  }),
}));

const quotation = {
  id: 'quote-1',
  quotationCode: 'BG-2026-0001',
  leadId: 'lead-1',
  salesStaffId: 'staff-1',
  variantId: 7,
  basePrice: 725_000_000,
  discountAmount: 0,
  accessoriesAmount: 1_850_000,
  registrationFeeEstimated: 0,
  insuranceEstimated: 0,
  totalAmount: 726_850_000,
  requiresManagerApproval: false,
  approvalStatus: 'DRAFT',
  createdAt: '2026-12-10T03:00:00Z',
  updatedAt: '2026-12-10T03:00:00Z',
  versionNo: 1,
  validUntil: '2027-01-09T23:59:00Z',
  approvedByManagerId: null,
  approvedAt: null,
  rejectionReason: null,
};
const lead = {
  id: 'lead-1',
  customerId: null,
  customer: null,
  contactFullName: 'Nguyễn Minh Khoa',
  contactPhone: '0901234567',
  contactEmail: null,
  assignedSalesStaffId: 'staff-1',
  interestedModelId: 2,
  source: 'SHOWROOM',
  status: 'NEGOTIATING',
  score: null,
  temperature: null,
  lastContactDate: null,
  nextFollowUpDate: null,
  createdAt: '2026-12-10T03:00:00Z',
  updatedAt: '2026-12-10T03:00:00Z',
  leadCode: 'LEAD-2026-0001',
  budgetMin: null,
  budgetMax: null,
  priority: 'NORMAL',
  lostReason: null,
  createdBy: 'staff-1',
  customerConvertedAt: null,
  customerConvertedBy: null,
};

function response(data: unknown, status = 200, meta?: unknown) {
  return {
    ok: status < 400,
    status,
    text: async () => JSON.stringify(status >= 400 ? data : { data, meta }),
  };
}

function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={['/staff/sales/quotes']}>
      <QueryClientProvider client={client}>
        <QuotesPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  authMock.roles = ['CAR_SALES_STAFF'];
});

describe('Quotes page', () => {
  it('shows a live quotation, opens its details, and submits a draft for approval', async () => {
    let submitted = false;
    const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/quotations/quote-1/submit') && init?.method === 'POST') {
        submitted = true;
        return response({ ...quotation, approvalStatus: 'PENDING' });
      }
      if (url.pathname.endsWith('/sales/quotations')) {
        const row = submitted ? { ...quotation, approvalStatus: 'PENDING' } : quotation;
        return response([row], 200, { page: 1, pageSize: 100, total: 1, totalPages: 1 });
      }
      if (url.pathname.endsWith('/sales/leads')) {
        return response([lead], 200, { page: 1, pageSize: 100, total: 1, totalPages: 1 });
      }
      if (url.pathname.endsWith('/sales/vehicle-catalog/models')) {
        return response([
          {
            id: 2,
            modelCode: 'COROLLA-ALTIS',
            modelName: 'Toyota Corolla Altis',
            segment: 'SEDAN',
            manufacturer: 'Toyota',
          },
        ]);
      }
      if (url.pathname.endsWith('/sales/vehicle-catalog/models/2/variants')) {
        return response([
          { id: 7, modelId: 2, name: 'Corolla Altis 1.8G CVT', price: 725_000_000 },
        ]);
      }
      return response({ message: 'Unexpected request' }, 404);
    });
    vi.stubGlobal('fetch', fetchMock);
    mount();

    await screen.findByText('Nguyễn Minh Khoa');
    expect(screen.getByText('Toyota Corolla Altis · Corolla Altis 1.8G CVT')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xem báo giá BG-2026-0001' }));
    const details = screen.getByRole('dialog', { name: 'Chi tiết báo giá' });
    expect(details.textContent).toContain('726.850.000');
    expect(details.textContent).toContain('0901234567');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng chi tiết báo giá' }));

    fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt báo giá BG-2026-0001' }));
    await screen.findByText('Báo giá BG-2026-0001 đã được gửi quản lý duyệt.');

    await waitFor(() => expect(submitted).toBe(true));
    const submitCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        new URL(String(input)).pathname.endsWith('/quotations/quote-1/submit') &&
        init?.method === 'POST',
    );
    expect(submitCall).toBeDefined();
  });

  it('lets a general manager view the team quotes without a create action', async () => {
    authMock.roles = ['GENERAL_MANAGER'];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response([], 200, { page: 1, pageSize: 100, total: 0, totalPages: 0 })),
    );
    mount();

    await screen.findByText('Chưa có báo giá trong danh sách này.');
    expect(screen.getByRole('heading', { name: 'Quản lý báo giá' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Tạo báo giá/ })).toBeNull();
  });

  it('aligns the total footer under the total column for team quotes', async () => {
    authMock.roles = ['GENERAL_MANAGER'];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: unknown) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith('/sales/quotations')) {
          return response([quotation], 200, { page: 1, pageSize: 100, total: 1, totalPages: 1 });
        }
        if (path.endsWith('/sales/leads')) {
          return response([lead], 200, { page: 1, pageSize: 100, total: 1, totalPages: 1 });
        }
        return response([], 200, { page: 1, pageSize: 100, total: 0, totalPages: 0 });
      }),
    );
    mount();

    const totalLabel = await screen.findByText('Tổng giá trị 1 báo giá');
    const footerRow = totalLabel.closest('tr');

    expect(footerRow).not.toBeNull();
    expect(Array.from(footerRow!.querySelectorAll('td')).map((cell) => cell.colSpan)).toEqual([6, 1, 3]);
  });
});
