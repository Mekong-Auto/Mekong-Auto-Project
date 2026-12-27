/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomersPage } from './CustomersPage';
import { SalesNavigationProvider } from './sales-navigation';
import type { CustomerResponse } from '../../features/sales/types';

const auth = vi.hoisted(() => ({ role: 'ROLE_CAR_SALES_STAFF', token: 'sales-token' }));

vi.mock('@mekong/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/auth')>(),
  useAuth: () => ({ session: { accessToken: auth.token }, user: { id: 'staff-1', roles: [auth.role] } }),
}));

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: { sales: 'http://gateway.test' },
}));

const customer: CustomerResponse = {
  id: 'customer-123', fullName: 'Nguyễn An', phone: '0900000123', email: 'an@example.test',
  userId: null, salesStaffId: 'staff-1', identityNumber: null, address: null,
  preferredContactMethod: 'PHONE', consentMarketing: false, createdAt: '2026-12-27T08:00:00Z', updatedAt: null,
};

function renderPage(demoOnly = false, managerView = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const basePath = managerView ? '/admin/sales-manager' : '/staff/sales';
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`${basePath}/customers`]}>
        <SalesNavigationProvider value={basePath}>
          <CustomersPage demoOnly={demoOnly} managerView={managerView} canManage={managerView} />
        </SalesNavigationProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function mockSales(create: () => Promise<Response>, listedCustomer = customer) {
  let created = false;
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (path.endsWith('/customers') && init?.method === 'POST') {
      const result = await create();
      created = result.ok;
      return result;
    }
    if (path.endsWith('/customers') || path.endsWith('/leads') || path.endsWith('/leads/assignees')) {
      const data = path.endsWith('/customers') && created ? [listedCustomer] : [];
      return Response.json({ data, meta: { page: 1, pageSize: 10, total: data.length, totalPages: 1 } });
    }
    throw new Error(`Unexpected API: ${path}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function openForm() {
  fireEvent.click(screen.getByRole('button', { name: 'Tạo khách hàng' }));
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Họ và tên'), { target: { value: ' Nguyễn An ' } });
  fireEvent.change(dialog.getByLabelText('Số điện thoại'), { target: { value: '090 000 0123' } });
  return dialog;
}

beforeEach(() => {
  auth.role = 'ROLE_CAR_SALES_STAFF';
  auth.token = 'sales-token';
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Hồ sơ khách hàng của nhân viên Sales', () => {
  it('gửi POST có Bearer, chặn gửi lặp và nạp lại hồ sơ từ API khi lưu thành công', async () => {
    let respond!: (result: Response) => void;
    const fetchMock = mockSales(() => new Promise((resolve) => { respond = resolve; }));
    renderPage();
    await screen.findByText('Không tìm thấy khách hàng phù hợp');
    expect(screen.queryByText('SALES API', { exact: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Xem dữ liệu minh họa' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Làm mới' })).toBeDefined();
    const dialog = openForm();
    fireEvent.change(dialog.getByLabelText('Email'), { target: { value: 'an@example.test' } });
    const submit = dialog.getByRole('button', { name: 'Lưu khách hàng' });
    fireEvent.click(submit);
    fireEvent.click(submit);
    await dialog.findByRole('button', { name: 'Đang lưu…' });

    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts).toHaveLength(1);
    const [url, init] = posts[0];
    expect(String(url)).toBe('http://gateway.test/api/v1/sales/customers');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer sales-token');
    expect(JSON.parse(String(init?.body))).toEqual({
      fullName: 'Nguyễn An', phone: '0900000123', email: 'an@example.test',
    });
    expect(screen.queryByText('Đã tạo khách hàng.')).toBeNull();

    respond(Response.json({ data: customer }, { status: 201 }));
    expect(await screen.findByText('Đã tạo khách hàng.')).toBeDefined();
    expect(await screen.findByRole('cell', { name: /Nguyễn An/ })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Mở hồ sơ vừa tạo' }).getAttribute('href'))
      .toBe('/staff/sales/customers/customer-123');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock.mock.calls.filter(([request, options]) =>
      new URL(String(request)).pathname.endsWith('/customers') && !options?.method,
    )).toHaveLength(2);
  });

  it('hiển thị lỗi trùng số, giữ nguyên dữ liệu và không báo tạo thành công khi API trả 409', async () => {
    const fetchMock = mockSales(async () => Response.json({ code: 'CUSTOMER_CONFLICT' }, { status: 409 }));
    renderPage();
    await screen.findByText('Không tìm thấy khách hàng phù hợp');
    const dialog = openForm();
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu khách hàng' }));

    expect((await dialog.findByRole('alert')).textContent).toContain('Số điện thoại này đã tồn tại');
    expect((dialog.getByLabelText('Số điện thoại') as HTMLInputElement).value).toBe('090 000 0123');
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    expect(screen.queryByText('Đã tạo khách hàng.')).toBeNull();
  });

  it('quản lý Sales tạo được hồ sơ chưa phân công và mở hồ sơ trên cổng quản lý', async () => {
    auth.role = 'ROLE_SALES_MANAGER';
    const unassignedCustomer = { ...customer, salesStaffId: null };
    const fetchMock = mockSales(async () => Response.json({ data: unassignedCustomer }, { status: 201 }), unassignedCustomer);
    renderPage(false, true);
    expect(screen.getByRole('heading', { name: 'Quản lý khách hàng' })).toBeDefined();
    await screen.findByText('Không tìm thấy khách hàng phù hợp');

    const dialog = openForm();
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu khách hàng' }));
    expect(await screen.findByRole('cell', { name: /Nguyễn An/ })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Mở hồ sơ vừa tạo' }).getAttribute('href'))
      .toBe('/admin/sales-manager/customers/customer-123');

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(String(post?.[0])).toBe('http://gateway.test/api/v1/sales/customers');
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ fullName: 'Nguyễn An', phone: '0900000123' });
  });

  it('ẩn nút tạo ở chế độ minh họa và khi xem bằng vai trò Director', async () => {
    mockSales(async () => Response.json({ data: customer }, { status: 201 }));
    auth.token = 'demo.sales';
    const staff = renderPage(true);
    expect(screen.queryByRole('button', { name: 'Tạo khách hàng' })).toBeNull();
    staff.unmount();

    auth.token = 'sales-token';
    auth.role = 'GENERAL_MANAGER';
    renderPage(false, true);
    await screen.findByText('Không tìm thấy khách hàng phù hợp');
    expect(screen.queryByRole('button', { name: 'Tạo khách hàng' })).toBeNull();
  });
});
