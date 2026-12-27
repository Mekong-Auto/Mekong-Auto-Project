/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { TestDrivesPage } from './TestDrivesPage';

const authState = vi.hoisted(() => ({
  roles: ['SALES_MANAGER'],
  userId: '11111111-1111-4111-8111-111111111103',
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    user: { id: authState.userId, displayName: 'Test User', roles: authState.roles },
    session: { accessToken: 'real-jwt-token' },
  }),
}));

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: {
    sales: 'http://gateway.test/api/v1/sales',
    auth: 'http://gateway.test/api/v1/auth',
  },
}));

const STAFF_1 = { id: '11111111-1111-4111-8111-111111111104', name: 'Nguyễn Minh Tư Vấn 1' };
const STAFF_2 = { id: '11111111-1111-4111-8111-111111111105', name: 'Lê Hoàng Tư Vấn 2' };
const FUTURE_START = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
const FUTURE_END = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
const PAST_START = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
const PAST_END = new Date(Date.now() - 60 * 60 * 1000).toISOString();

function makeAppointment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'td-0001-aaaa-bbbb',
    leadId: 'lead-1',
    vehicleInventoryId: null,
    vin: 'RL4BY9F38T0001001',
    modelId: 4,
    modelName: 'Toyota Camry',
    variantId: 13,
    variantName: 'Camry HEV',
    salesStaffId: STAFF_1.id,
    appointmentDate: FUTURE_START,
    endAt: FUTURE_END,
    licenseImageUrl: null,
    status: 'SCHEDULED',
    feedbackNotes: null,
    createdAt: '2026-12-24T01:00:00Z',
    customer: { fullName: 'Nguyễn Văn Khách', phone: '0909123456' },
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/admin/sales-manager/test-drives']}>
        <TestDrivesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  authState.roles = ['SALES_MANAGER'];
  authState.userId = '11111111-1111-4111-8111-111111111103';
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TestDrivesPage — Phân công lại lịch lái thử', () => {
  it('cho phép SALES_MANAGER phân công lại, chặn gửi lặp khi đang lưu và cập nhật bảng + ngăn chi tiết', async () => {
    let currentStaffId = STAFF_1.id;
    let resolveAssign!: (resp: Response) => void;
    let assignCalls = 0;

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/leads/assignees')) {
        return Response.json({ data: [STAFF_1, STAFF_2] });
      }
      if (url.includes('/leads?')) {
        return Response.json({ data: [], meta: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 } });
      }
      if (url.includes('/vin-reservations/inventory')) {
        return Response.json({ data: [] });
      }
      if (url.includes('/test-drives/td-0001-aaaa-bbbb/assignment') && init?.method === 'PATCH') {
        assignCalls += 1;
        currentStaffId = STAFF_2.id;
        return new Promise<Response>((resolve) => {
          resolveAssign = resolve;
        });
      }
      if (url.includes('/test-drives')) {
        return Response.json({
          data: [makeAppointment({ salesStaffId: currentStaffId })],
          meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
        });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPage();

    // Switch to LIST mode to see the table row and open detail drawer
    fireEvent.click(await screen.findByRole('button', { name: /Danh sách/i }));
    const detailBtn = await screen.findByRole('button', { name: 'Xem chi tiết' });
    fireEvent.click(detailBtn);

    const select = (await screen.findByLabelText('Phân công lại nhân viên')) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: STAFF_2.id } });

    const submitBtn = screen.getByRole('button', { name: 'Phân công lại' }) as HTMLButtonElement;
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    await waitFor(() => expect(assignCalls).toBe(1));
    expect(submitBtn.disabled).toBe(true);

    resolveAssign(Response.json({ data: makeAppointment({ salesStaffId: STAFF_2.id }) }));

    expect(await screen.findByText('Đã phân công lại nhân viên phụ trách.')).toBeDefined();
    // Table & detail drawer both reflect STAFF_2
    expect((await screen.findAllByText(STAFF_2.name)).length).toBeGreaterThanOrEqual(2);
  });

  it('giữ lựa chọn và báo lỗi cụ thể khi gặp 409 TEST_DRIVE_CONFLICT', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/leads/assignees')) return Response.json({ data: [STAFF_1, STAFF_2] });
      if (url.includes('/leads?')) return Response.json({ data: [], meta: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 } });
      if (url.includes('/vin-reservations/inventory')) return Response.json({ data: [] });
      if (url.includes('/test-drives/td-0001-aaaa-bbbb/assignment') && init?.method === 'PATCH') {
        return Response.json(
          { code: 'TEST_DRIVE_CONFLICT', message: 'Conflict' },
          { status: 409 },
        );
      }
      return Response.json({
        data: [makeAppointment()],
        meta: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Danh sách/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }));

    const select = (await screen.findByLabelText('Phân công lại nhân viên')) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: STAFF_2.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Phân công lại' }));

    expect(
      await screen.findByText('Nhân viên đã có lịch trong khung giờ này. Vui lòng chọn người khác.'),
    ).toBeDefined();
    expect(select.value).toBe(STAFF_2.id);
  });

  it('ẩn Phân công lại với lịch đã bắt đầu hoặc role không phải SALES_MANAGER, và báo riêng khi backend trả TEST_DRIVE_ALREADY_STARTED', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/leads/assignees')) return Response.json({ data: [STAFF_1, STAFF_2] });
      if (url.includes('/leads?')) return Response.json({ data: [], meta: { page: 1, pageSize: 100, totalItems: 0, totalPages: 1 } });
      if (url.includes('/vin-reservations/inventory')) return Response.json({ data: [] });
      if (url.includes('/test-drives/td-0001-aaaa-bbbb/assignment') && init?.method === 'PATCH') {
        return Response.json(
          { code: 'TEST_DRIVE_ALREADY_STARTED', message: 'Already started' },
          { status: 422 },
        );
      }
      return Response.json({
        data: [
          makeAppointment(),
          makeAppointment({ id: 'td-past-0002', appointmentDate: PAST_START, endAt: PAST_END }),
        ],
        meta: { page: 1, pageSize: 100, totalItems: 2, totalPages: 1 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Danh sách/i }));
    const detailBtns = await screen.findAllByRole('button', { name: 'Xem chi tiết' });

    // Past appointment does not render Phân công lại
    fireEvent.click(detailBtns[1]!);
    expect(screen.queryByLabelText('Phân công lại nhân viên')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Đóng/i }));

    // Future appointment hits TEST_DRIVE_ALREADY_STARTED on submit
    fireEvent.click(detailBtns[0]!);
    const select = (await screen.findByLabelText('Phân công lại nhân viên')) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: STAFF_2.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Phân công lại' }));
    expect(
      await screen.findByText('Lịch lái thử đã bắt đầu nên không thể phân công lại.'),
    ).toBeDefined();

    // GENERAL_MANAGER cannot see Phân công lại
    cleanup();
    authState.roles = ['GENERAL_MANAGER'];
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Danh sách/i }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Xem chi tiết' }))[0]!);
    expect(screen.queryByLabelText('Phân công lại nhân viên')).toBeNull();
  });
});

describe('Customer test drive intake', () => {
  it('uses the manager-only assignment route and preserves a conflict on screen', async () => {
    const row = { id: 'req-1', requestCode: 'TD-X01', contactFullName: 'Anh An', status: 'PENDING',
      preferredStartAt: FUTURE_START, preferredEndAt: FUTURE_END, assignedSalesStaffId: null };
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/leads/assignees')) return Response.json({ data: [STAFF_1] });
      if (url.endsWith('/test-drive-requests/req-1/assignment')) {
        expect(init?.method).toBe('PATCH');
        expect(JSON.parse(String(init?.body))).toEqual({ salesStaffId: STAFF_1.id });
        return Response.json({ code: 'TEST_DRIVE_CONCURRENT_CHANGE' }, { status: 409 });
      }
      if (url.endsWith('/test-drive-requests/req-1')) return Response.json({ data: row });
      if (url.includes('/test-drive-requests?')) return Response.json({ data: [row] });
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Xem yêu cầu' }));
    fireEvent.change(await screen.findByLabelText('Phân công yêu cầu'), { target: { value: STAFF_1.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Phân công yêu cầu' }));
    expect(await screen.findByText(/Dữ liệu vừa thay đổi/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xác nhận lịch' })).toBeTruthy();
  });
});
