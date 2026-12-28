/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { MyContractsPage } from './MyContractsPage';
import { CustomerRoutes } from '../routes/customer-routes';
import type { CustomerContractSummaryDto } from '../services/customer-contracts';

const authState = vi.hoisted(() => ({
  isAuthenticated: true,
  isInitializing: false,
  user: {
    id: 'cust-user-1',
    displayName: 'Nguyễn Văn Khách',
    roles: ['CUSTOMER'],
  },
  session: {
    accessToken: 'jwt.customer.1',
  },
  signOut: vi.fn(),
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => authState,
  loginWithIdentity: vi.fn(),
}));

vi.mock('../services/bookings', () => ({
  listMyVehicles: vi.fn(async () => []),
  listMyReceptions: vi.fn(async () => []),
  listMyAppointments: vi.fn(async () => []),
}));

vi.mock('../services/workshop', () => ({
  listJobCardSummaries: vi.fn(async () => []),
  listMyWarrantyClaims: vi.fn(async () => []),
}));

const CONTRACT_UUID_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CONTRACT_UUID_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeSummary(overrides: Partial<CustomerContractSummaryDto> = {}): CustomerContractSummaryDto {
  return {
    id: CONTRACT_UUID_1,
    contractNumber: 'HDMB-2026-0001',
    vin: 'RL4BY9F38T0001001',
    contractStatus: 'DEPOSITED',
    paymentMethodExpected: 'BANK_TRANSFER',
    totalPrice: 1200000000,
    paidAmount: 200000000,
    remainingAmount: 1000000000,
    pdiPassedSnapshot: false,
    signedAt: null,
    createdAt: '2026-12-20T09:00:00Z',
    updatedAt: '2026-12-20T09:00:00Z',
    ...overrides,
  };
}

function renderWithQuery(ui: React.ReactNode, initialEntries = ['/customer/contracts']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}

describe('MyContractsPage & CustomerRoutes', () => {
  beforeEach(() => {
    authState.isAuthenticated = true;
    authState.isInitializing = false;
    authState.user = { id: 'cust-user-1', displayName: 'Nguyễn Văn Khách', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt.customer.1' };
    vi.stubGlobal('scrollTo', vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('hiển thị danh sách hợp đồng với link chi tiết dùng contract.id và không hiển thị UUID làm mã hợp đồng', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          data: [makeSummary()],
          meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
        }),
      ),
    );

    renderWithQuery(<MyContractsPage />);

    expect(await screen.findByText('HDMB-2026-0001')).toBeDefined();
    expect(screen.getByText(/RL4BY9F38T0001001/)).toBeDefined();
    expect(screen.queryByText(CONTRACT_UUID_1)).toBeNull();
    const link = screen.getByRole('link', { name: /Xem tiến độ/i });
    expect(link.getAttribute('href')).toBe(`/customer/contracts/${CONTRACT_UUID_1}/progress`);
  });

  it('hiển thị danh sách rỗng khi khách chưa có hợp đồng và tổng bằng 0', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          data: [],
          meta: { page: 1, pageSize: 10, total: 0, totalPages: 0 },
        }),
      ),
    );

    renderWithQuery(<MyContractsPage />);
    expect(await screen.findByText('Chưa có hợp đồng phù hợp')).toBeDefined();
  });

  it('hiển thị đúng meta.total=25 cho trang 1 (10 dòng) và trang 3 (5 dòng), và lọc trạng thái', async () => {
    const requestedUrls: string[] = [];
    const makePageRows = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, idx) =>
        makeSummary({
          id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
          contractNumber: `${prefix}-${idx + 1}`,
        }),
      );

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockImplementation(async (input) => {
        const url = String(input);
        requestedUrls.push(url);
        if (url.includes('page=2')) {
          return Response.json({
            data: makePageRows('HD-P2', 10),
            meta: { page: 2, pageSize: 10, total: 25, totalPages: 3 },
          });
        }
        if (url.includes('page=3')) {
          return Response.json({
            data: makePageRows('HD-P3', 5),
            meta: { page: 3, pageSize: 10, total: 25, totalPages: 3 },
          });
        }
        return Response.json({
          data: makePageRows('HD-P1', 10),
          meta: { page: 1, pageSize: 10, total: 25, totalPages: 3 },
        });
      }),
    );

    renderWithQuery(<MyContractsPage />);
    expect(await screen.findByText('HD-P1-10')).toBeDefined();
    expect(screen.getByText((_, el) => el?.textContent === 'Trang 1 / 3 · Tổng 25 hợp đồng')).toBeDefined();

    // Sang trang 2 rồi trang 3 (chỉ có 5 dòng nhưng tổng vẫn 25)
    fireEvent.click(screen.getByRole('button', { name: /Sau/i }));
    expect(await screen.findByText('HD-P2-1')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Sau/i }));
    expect(await screen.findByText('HD-P3-5')).toBeDefined();
    expect(screen.getByText((_, el) => el?.textContent === 'Trang 3 / 3 · Tổng 25 hợp đồng')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Lọc trạng thái hợp đồng'), {
      target: { value: 'FULLY_PAID' },
    });
    await waitFor(() => {
      expect(requestedUrls.some((u) => u.includes('contractStatus=FULLY_PAID') && u.includes('page=1'))).toBe(true);
    });
  });

  it('hiển thị lỗi 401, 403, 503 và không lộ dữ liệu khi đổi tài khoản', async () => {
    let currentStatus = 401;
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
        const token = new Headers(init?.headers).get('Authorization');
        if (token === 'Bearer jwt.customer.2') {
          return Response.json({
            data: [makeSummary({ id: CONTRACT_UUID_2, contractNumber: 'HDMB-2026-USER2' })],
            meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
          });
        }
        if (currentStatus === 200) {
          return Response.json({
            data: [makeSummary({ contractNumber: 'HDMB-2026-USER1' })],
            meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
          });
        }
        return Response.json({ message: 'err' }, { status: currentStatus });
      }),
    );

    const { rerender, queryClient } = renderWithQuery(<MyContractsPage />);
    expect(await screen.findByText('Phiên đăng nhập đã hết hạn')).toBeDefined();

    currentStatus = 403;
    fireEvent.click(screen.getByRole('button', { name: /Làm mới/i }));
    expect(await screen.findByText('Không đủ quyền truy cập')).toBeDefined();

    currentStatus = 503;
    fireEvent.click(screen.getByRole('button', { name: /Làm mới/i }));
    expect(await screen.findByText('Dịch vụ tạm thời chưa khả dụng')).toBeDefined();

    // Tải dữ liệu User 1
    currentStatus = 200;
    fireEvent.click(screen.getByRole('button', { name: /Làm mới/i }));
    expect(await screen.findByText('HDMB-2026-USER1')).toBeDefined();

    // Đổi sang User 2 -> không còn hiện dữ liệu User 1
    authState.user = { id: 'cust-user-2', displayName: 'Trần Thị B', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt.customer.2' };
    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/customer/contracts']}>
          <MyContractsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('HDMB-2026-USER2')).toBeDefined();
    expect(screen.queryByText('HDMB-2026-USER1')).toBeNull();
  });

  it('menu Hợp đồng của tôi và route hoạt động ngay cả khi khách chưa có xe trong Garage', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          data: [makeSummary()],
          meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
        }),
      ),
    );

    renderWithQuery(<CustomerRoutes />, ['/customer/contracts']);

    expect(await screen.findByRole('link', { name: 'Hợp đồng của tôi' })).toBeDefined();
    expect(await screen.findByText('Chưa có xe trong tài khoản')).toBeDefined();
    expect(await screen.findByText('HDMB-2026-0001')).toBeDefined();

    // Kiểm tra class chống tràn ngang trên mobile 390px của CustomerLayout
    const contractsLink = await screen.findByRole('link', { name: 'Hợp đồng của tôi' });
    const nav = contractsLink.closest('nav');
    expect(nav).not.toBeNull();
    expect(nav?.className).toContain('overflow-x-auto');
    expect(nav?.className).toContain('max-w-full');
    expect(nav?.parentElement?.tagName).toBe('ASIDE');
    expect(nav?.parentElement?.className).toContain('min-w-0');
    expect(nav?.parentElement?.parentElement?.className).toContain('grid-cols-1');
  });
});
