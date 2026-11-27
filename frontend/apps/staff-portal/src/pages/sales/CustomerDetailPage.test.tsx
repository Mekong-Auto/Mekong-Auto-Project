// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@mekong/auth';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { SalesLayout } from '../../features/sales/components/SalesLayout';
import { SalesCustomersGuard } from '../../features/sales/auth';
import { CustomerDetailPage } from './CustomerDetailPage';

const STAFF_01_ID = '11111111-1111-4111-8111-111111111104';
const MANAGER_ID = '11111111-1111-4111-8111-111111111103';
const ADMIN_ID = '11111111-1111-4111-8111-111111111101';

function makeCustomer(id: string, fullName: string, phone: string) {
  return {
    id,
    userId: null,
    identityNumber: '075091001234',
    fullName,
    phone,
    email: `${id}@example.com`,
    address: 'Biên Hòa, Đồng Nai',
    preferredContactMethod: 'PHONE' as const,
    consentMarketing: true,
    createdAt: '2026-11-26T08:00:00Z',
    updatedAt: '2026-11-26T08:00:00Z',
  };
}

function seedDevSession(userId = STAFF_01_ID, role = 'CAR_SALES_STAFF', displayName = 'Staff 01') {
  window.sessionStorage.setItem(
    'mekong.auth.session',
    JSON.stringify({
      accessToken: '',
      user: {
        id: userId,
        username: role.toLowerCase(),
        displayName,
        roles: [role],
        permissions: [],
      },
    }),
  );
}

const server = setupServer();

function renderProductionShell(
  initialEntry = '/staff/sales/customers',
  queryClient?: QueryClient,
) {
  const qc =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    });
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path="/staff/sales" element={<SalesLayout />}>
                <Route
                  path="customers"
                  element={
                    <SalesCustomersGuard>
                      <CustomerDetailPage />
                    </SalesCustomersGuard>
                  }
                />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    ),
  };
}

describe('CustomerDetailPage (production shell)', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  afterAll(() => {
    server.close();
  });

  beforeEach(() => {
    vi.stubEnv('VITE_SALES_DEV_AUTH_ENABLED', 'true');
    window.sessionStorage.clear();
    seedDevSession();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    server.resetHandlers();
    cleanup();
  });

  it('loads real list/detail, 1-based paging, search debounce, sort and pageSize resets page to 1', async () => {
    const listRequests: string[] = [];
    const c1 = makeCustomer('11111111-1111-4111-8111-000000000001', 'Nguyễn Văn An', '0908111222');
    const c2 = makeCustomer('11111111-1111-4111-8111-000000000002', 'Trần Thị Bình', '0909222333');

    server.use(
      http.get('/api/v1/sales/customers', ({ request }) => {
        listRequests.push(request.url);
        const url = new URL(request.url);
        const page = Number(url.searchParams.get('page') ?? '1');
        const q = url.searchParams.get('q') ?? '';
        if (q === 'Bình') {
          return HttpResponse.json({
            data: [c2],
            meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
          });
        }
        return HttpResponse.json({
          data: page === 2 ? [c2] : [c1],
          meta: { page, pageSize: Number(url.searchParams.get('pageSize') ?? '20'), total: 25, totalPages: 2 },
        });
      }),
      http.get('/api/v1/sales/customers/:id', ({ params }) => {
        if (params.id === c1.id) {
          return HttpResponse.json({ data: c1 });
        }
        return HttpResponse.json({ status: 404, code: 'CUSTOMER_NOT_FOUND', message: 'Not found' }, { status: 404 });
      }),
    );

    renderProductionShell();
    expect(screen.getByText(/Đang tải danh sách khách hàng/i)).toBeTruthy();

    await waitFor(() => expect(screen.getByText('Nguyễn Văn An')).toBeTruthy());
    expect(screen.getByText('25')).toBeTruthy();

    fireEvent.click(screen.getByText('Nguyễn Văn An'));
    await waitFor(() => expect(screen.getByText('075091001234')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('Trang sau'));
    await waitFor(() => expect(screen.getByText('Trần Thị Bình')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Sắp xếp khách hàng'), { target: { value: 'fullName,asc' } });
    await waitFor(() => {
      const sp = new URL(listRequests.at(-1) ?? 'http://localhost').searchParams;
      expect(sp.get('page')).toBe('1');
      expect(sp.get('sort')).toBe('fullName,asc');
    });

    fireEvent.click(screen.getByLabelText('Trang sau'));
    await waitFor(() => expect(new URL(listRequests.at(-1) ?? 'http://localhost').searchParams.get('page')).toBe('2'));
    fireEvent.change(screen.getByLabelText('Số dòng mỗi trang'), { target: { value: '10' } });
    await waitFor(() => {
      const sp = new URL(listRequests.at(-1) ?? 'http://localhost').searchParams;
      expect(sp.get('pageSize')).toBe('10');
      expect(sp.get('page')).toBe('1');
    });

    fireEvent.change(screen.getByLabelText('Tìm khách hàng'), { target: { value: 'Bình' } });
    await waitFor(() => {
      const sp = new URL(listRequests.at(-1) ?? 'http://localhost').searchParams;
      expect(sp.get('q')).toBe('Bình');
      expect(sp.get('page')).toBe('1');
    });
  });

  it('shows distinct empty and no-search-match states without demo fallback', async () => {
    server.use(
      http.get('/api/v1/sales/customers', () =>
        HttpResponse.json({ data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
      ),
    );

    renderProductionShell();
    await waitFor(() => expect(screen.getByText(/Chưa có hồ sơ khách hàng/i)).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Tìm khách hàng'), { target: { value: 'không tồn tại' } });
    await waitFor(() => expect(screen.getByText(/Không tìm thấy khách hàng phù hợp/i)).toBeTruthy());
    expect(screen.queryByText('Lê Hoàng Nam')).toBeNull();
  });

  it('renders 401, 403, 404 deep link, 503 and network errors with working retry and no mock fallback', async () => {
    let mode: '401' | '403' | '503' | 'network' | 'ok' = '401';
    let writeCalls = 0;
    server.use(
      http.post('*', () => {
        writeCalls++;
        return HttpResponse.json({}, { status: 500 });
      }),
      http.patch('*', () => {
        writeCalls++;
        return HttpResponse.json({}, { status: 500 });
      }),
      http.get('/api/v1/sales/customers', () => {
        if (mode === '401') return HttpResponse.json({ status: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' }, { status: 401 });
        if (mode === '403') return HttpResponse.json({ status: 403, code: 'FORBIDDEN', message: 'Forbidden' }, { status: 403 });
        if (mode === '503') return HttpResponse.json({ status: 503, code: 'DATABASE_UNAVAILABLE', message: 'DB down' }, { status: 503 });
        if (mode === 'network') return HttpResponse.error();
        return HttpResponse.json({
          data: [makeCustomer('c1', 'Khách Thật Sau Retry', '0908111222')],
          meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
        });
      }),
      http.get('/api/v1/sales/customers/:id', () =>
        HttpResponse.json({ status: 404, code: 'CUSTOMER_NOT_FOUND', message: 'Not found' }, { status: 404 }),
      ),
    );

    renderProductionShell('/staff/sales/customers?customerId=99999999-9999-4999-8999-999999999999');
    await waitFor(() => expect(screen.getByText(/Chưa xác thực phiên làm việc/i)).toBeTruthy());
    await waitFor(() => expect(screen.getByText(/Không tìm thấy hồ sơ khách hàng/i)).toBeTruthy());

    mode = '403';
    fireEvent.click(screen.getAllByText('Thử lại')[0]);
    await waitFor(() => expect(screen.getByText(/Không có quyền truy cập/i)).toBeTruthy());

    mode = '503';
    fireEvent.click(screen.getAllByText('Thử lại')[0]);
    await waitFor(() => expect(screen.getByText(/Dịch vụ tạm thời gián đoạn/i)).toBeTruthy());

    mode = 'network';
    fireEvent.click(screen.getAllByText('Thử lại')[0]);
    await waitFor(() => expect(screen.getByText(/Không kết nối được sales-service/i)).toBeTruthy());

    mode = 'ok';
    fireEvent.click(screen.getAllByText('Thử lại')[0]);
    await waitFor(() => expect(screen.getByText('Khách Thật Sau Retry')).toBeTruthy());
    expect(screen.queryByText('Lê Hoàng Nam')).toBeNull();
    expect(writeCalls).toBe(0);
  });

  it('prevents slow earlier search response from overwriting newer search results', async () => {
    let resolveSlow!: (res: Response) => void;

    server.use(
      http.get('/api/v1/sales/customers', ({ request }) => {
        const q = new URL(request.url).searchParams.get('q') ?? '';
        if (q === 'slow') {
          return new Promise<Response>((resolve) => {
            resolveSlow = resolve;
          });
        }
        if (q === 'fast') {
          return HttpResponse.json({
            data: [makeCustomer('c-fast', 'Kết Quả Mới Nhất', '0909888777')],
            meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
          });
        }
        return HttpResponse.json({
          data: [makeCustomer('c-init', 'Khách Ban Đầu', '0901000111')],
          meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
        });
      }),
    );

    renderProductionShell();
    await waitFor(() => expect(screen.getByText('Khách Ban Đầu')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Tìm khách hàng'), { target: { value: 'slow' } });
    await waitFor(() => expect(resolveSlow).toBeDefined());

    fireEvent.change(screen.getByLabelText('Tìm khách hàng'), { target: { value: 'fast' } });
    await waitFor(() => expect(screen.getByText('Kết Quả Mới Nhất')).toBeTruthy());

    resolveSlow(
      HttpResponse.json({
        data: [makeCustomer('c-slow', 'Kết Quả Cũ Bị Trễ', '0900000000')],
        meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      }),
    );

    await waitFor(() => expect(screen.getByText('Kết Quả Mới Nhất')).toBeTruthy());
    expect(screen.queryByText('Kết Quả Cũ Bị Trễ')).toBeNull();
  });

  it('cleans previous actor cache in SalesLayout without aborting new actor, handles denied role/logout and preserves workshop/parts caches', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
    qc.setQueryData(['workshop', 'jobs'], ['job-1']);
    qc.setQueryData(['parts', 'stock'], ['part-1']);

    let resolveStaffA!: (res: Response) => void;
    let managerBAborted = false;

    server.use(
      http.get('/api/v1/sales/customers', ({ request }) => {
        const userHeader = request.headers.get('X-Dev-User-Id');
        if (userHeader === STAFF_01_ID) {
          return new Promise<Response>((resolve) => {
            resolveStaffA = resolve;
          });
        }
        if (userHeader === MANAGER_ID) {
          request.signal.addEventListener('abort', () => {
            managerBAborted = true;
          });
          return HttpResponse.json({
            data: [makeCustomer('c-mgr', 'Khách Manager B', '0909000111')],
            meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
          });
        }
        return HttpResponse.json({ status: 403, code: 'FORBIDDEN', message: 'Forbidden' }, { status: 403 });
      }),
      http.get('/api/v1/sales/customers/:id', () =>
        HttpResponse.json({ status: 404, code: 'CUSTOMER_NOT_FOUND', message: 'Not found' }, { status: 404 }),
      ),
    );

    renderProductionShell('/staff/sales/customers?customerId=old-customer-id', qc);
    await waitFor(() => expect(resolveStaffA).toBeDefined());

    // Switch Staff A -> Manager B via real DevActorControl in SalesHeader
    const actorSelect = screen.getAllByLabelText('Chọn actor dev Sales')[0];
    fireEvent.change(actorSelect, { target: { value: `${MANAGER_ID}:SALES_MANAGER` } });

    await waitFor(() => expect(screen.getByText('Khách Manager B')).toBeTruthy());
    expect(managerBAborted).toBe(false);

    // Late response from Staff A must not reappear or pollute Manager B
    resolveStaffA(
      HttpResponse.json({
        data: [makeCustomer('c-old', 'Khách Staff A Cũ', '0908111222')],
        meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      }),
    );
    await waitFor(() => expect(screen.getByText('Khách Manager B')).toBeTruthy());
    expect(screen.queryByText('Khách Staff A Cũ')).toBeNull();
    expect(qc.getQueriesData({ queryKey: ['sales', `dev:${STAFF_01_ID}:CAR_SALES_STAFF`] })).toHaveLength(0);

    // Switch to SYSTEM_ADMIN -> SalesCustomersGuard unmounts page & useSalesAuthCacheSync clears Manager B cache
    fireEvent.change(screen.getAllByLabelText('Chọn actor dev Sales')[0], {
      target: { value: `${ADMIN_ID}:SYSTEM_ADMIN` },
    });
    await waitFor(() => expect(screen.getByTestId('customers-forbidden')).toBeTruthy());
    await waitFor(() => expect(qc.getQueriesData({ queryKey: ['sales'] })).toHaveLength(0));
    expect(qc.getQueryData(['workshop', 'jobs'])).toEqual(['job-1']);
    expect(qc.getQueryData(['parts', 'stock'])).toEqual(['part-1']);

    // Logout -> anonymous -> SalesCustomersGuard shows auth-required, caches stay intact
    fireEvent.click(screen.getAllByText('Đăng xuất dev')[0]);
    await waitFor(() => expect(screen.getByTestId('customers-auth-required')).toBeTruthy());
    expect(qc.getQueriesData({ queryKey: ['sales'] })).toHaveLength(0);
    expect(qc.getQueryData(['workshop', 'jobs'])).toEqual(['job-1']);
    expect(qc.getQueryData(['parts', 'stock'])).toEqual(['part-1']);
  });
});
