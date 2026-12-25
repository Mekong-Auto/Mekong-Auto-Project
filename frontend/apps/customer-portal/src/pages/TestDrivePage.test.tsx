/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { TestDrivePage } from './TestDrivePage';

const authState = vi.hoisted(() => ({
  isAuthenticated: false,
  isInitializing: false,
  user: null as { id: string; roles: string[] } | null,
  session: null as { accessToken: string } | null,
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => authState,
}));

vi.mock('../components/ui/DatePicker', () => ({
  DatePicker: ({
    id,
    label,
    value,
    onChange,
  }: {
    id?: string;
    label?: string;
    value: string;
    onChange: (iso: string) => void;
  }) => (
    <input
      id={id}
      aria-label={label ?? 'Ngày lái thử'}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

vi.mock('@mekong/api-client', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public readonly status: number,
      message: string,
      public readonly details?: unknown,
    ) {
      super(message);
    }
  },
  apiEndpoints: { sales: 'http://sales.test' },
}));

function LoginProbe() {
  const loc = useLocation();
  return (
    <div data-testid="login-page">
      {String((loc.state as { from?: string } | null)?.from ?? '')}
    </div>
  );
}

function renderTestDrive(initialEntry = '/customer/test-drives?model=CAMRY') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/customer/test-drives" element={<TestDrivePage />} />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function fillValidForm() {
  fireEvent.change(screen.getByLabelText(/Họ và tên/), { target: { value: 'Nguyen Van A' } });
  fireEvent.change(screen.getByLabelText(/Số điện thoại/), { target: { value: '0901234567' } });
  fireEvent.change(screen.getByLabelText('Ngày lái thử'), { target: { value: '2030-05-10' } });
  fireEvent.click(screen.getByRole('button', { name: '09:00 – 09:30' }));
  fireEvent.click(screen.getByRole('checkbox'));
}

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  sessionStorage.clear();
  authState.isAuthenticated = false;
  authState.isInitializing = false;
  authState.user = null;
  authState.session = null;
});

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe('TestDrivePage', () => {
  it('redirects unauthenticated customer to /login with model & trim state.from without calling API', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    renderTestDrive('/customer/test-drives?model=camry');
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu lái thử/ }));

    const login = await screen.findByTestId('login-page');
    expect(login.textContent).toContain('/customer/test-drives?model=camry');
    expect(login.textContent).toContain('trim=');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits real request, displays requestCode & PENDING status without claiming official booking, and blocks double-click', async () => {
    authState.isAuthenticated = true;
    authState.user = { id: 'cust-1', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'real-customer-jwt' };

    let resolveFetch!: (res: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderTestDrive();
    fillValidForm();

    const submitBtn = screen.getByRole('button', { name: /Gửi yêu cầu lái thử/ });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    resolveFetch(
      Response.json(
        {
          data: {
            id: 'req-1',
            requestCode: 'TDR-2026-0001',
            status: 'PENDING',
            modelCode: 'CAMRY',
            trimId: 'camry-2-0q',
            trimName: 'Camry 2.0Q 2026',
            preferredStartAt: '2030-05-10T02:00:00Z',
            preferredEndAt: '2030-05-10T02:30:00Z',
            location: 'Showroom Mekong Auto — Biên Hòa',
          },
        },
        { status: 201 },
      ),
    );

    expect(await screen.findByText('Đã gửi yêu cầu lái thử')).toBeDefined();
    expect(screen.getByText('TDR-2026-0001')).toBeDefined();
    expect(screen.getByText('Chờ đại lý xác nhận')).toBeDefined();
    expect(screen.getByText(/chưa được giữ chỗ/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Theo dõi lịch lái thử' }).getAttribute('href')).toBe(
      '/customer/appointments?tab=test-drive',
    );
  });

  it('recovers pending request from sessionStorage after reload, ignores edited form, and renders CONFIRMED replay', async () => {
    authState.isAuthenticated = true;
    authState.user = { id: 'cust-1', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'real-customer-jwt' };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        Response.json(
          {
            data: {
              id: 'req-2',
              requestCode: 'TDR-2026-0002',
              status: 'CONFIRMED',
              modelCode: 'CAMRY',
              trimName: 'Camry 2.0Q 2026',
              preferredStartAt: '2030-05-10T02:00:00Z',
              preferredEndAt: '2030-05-10T02:30:00Z',
              location: 'Showroom Mekong Auto — Biên Hòa',
              confirmedAppointment: {
                status: 'SCHEDULED',
                appointmentDate: '2030-05-11T03:00:00Z',
                vin: 'RL4BY9F38T0001001',
              },
            },
          },
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const firstMount = renderTestDrive();
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu lái thử/ }));
    await screen.findByRole('alert');

    // Verify JWT is not stored in sessionStorage
    const storedRaw = sessionStorage.getItem('mekong.td.pending.v1:cust-1');
    expect(storedRaw).toBeTruthy();
    expect(storedRaw).not.toContain('real-customer-jwt');

    // Simulate page reload (blank form) -> no auto-POST, recovery button works without re-filling form
    firstMount.unmount();
    renderTestDrive();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText(/Họ và tên/) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(/Số điện thoại/) as HTMLInputElement).value).toBe('');

    // Even if user edits form fields, single retry button must send the original pending payload and Idempotency-Key
    fireEvent.change(screen.getByLabelText(/Họ và tên/), { target: { value: 'Edited Name' } });
    const retryButton = await screen.findByRole('button', { name: /Kiểm tra lại yêu cầu/ });
    expect(screen.queryByRole('button', { name: /Gửi yêu cầu lái thử/ })).toBeNull();
    fireEvent.click(retryButton);

    expect(await screen.findByText('Yêu cầu lái thử đã được xác nhận')).toBeDefined();
    expect(screen.getByText('TDR-2026-0002')).toBeDefined();
    expect(screen.getByText('RL4BY9F38T0001001')).toBeDefined();
    expect(screen.getByText(/10:00 · 11\/05\/2030/)).toBeDefined();
    expect(sessionStorage.getItem('mekong.td.pending.v1:cust-1')).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const key1 = new Headers(fetchMock.mock.calls[0][1]?.headers).get('Idempotency-Key');
    const key2 = new Headers(fetchMock.mock.calls[1][1]?.headers).get('Idempotency-Key');
    expect(key1).toBeTruthy();
    expect(key1).toBe(key2);
    expect(fetchMock.mock.calls[0][1]?.body).toBe(fetchMock.mock.calls[1][1]?.body);
  });

  it('does not call API while auth is initializing and isolates pending storage across accounts', async () => {
    sessionStorage.setItem(
      'mekong.td.pending.v1:cust-1',
      JSON.stringify({
        userId: 'cust-1',
        idempotencyKey: 'key-a',
        createdAt: Date.now(),
        payload: {
          fullName: 'Customer A',
          phone: '0901234567',
          modelCode: 'camry',
          date: '2030-05-10',
          timeSlot: '09:00 – 09:30',
          location: 'Showroom',
        },
      }),
    );
    sessionStorage.setItem('mekong.td.pending.v1:cust-2', '{corrupted-json');

    authState.isInitializing = true;
    authState.isAuthenticated = false;
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    const view = renderTestDrive();
    expect((screen.getByRole('button', { name: /Đang kiểm tra phiên/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();

    authState.isInitializing = false;
    authState.isAuthenticated = true;
    authState.user = { id: 'cust-2', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt-cust-2' };
    view.rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/customer/test-drives?model=camry']}>
          <Routes>
            <Route path="/customer/test-drives" element={<TestDrivePage />} />
            <Route path="/login" element={<LoginProbe />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.queryByText(/Customer A/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Kiểm tra lại yêu cầu/ })).toBeNull();
    expect(sessionStorage.getItem('mekong.td.pending.v1:cust-2')).toBeNull();
  });

  it('isolates in-flight request, UI result, form PII, and submit lock when switching accounts mid-flight', async () => {
    authState.isAuthenticated = true;
    authState.user = { id: 'cust-1', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt-cust-1' };

    let resolveCustA!: (res: Response) => void;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCustA = resolve;
          }),
      )
      .mockResolvedValueOnce(
        Response.json(
          {
            data: {
              id: 'req-b',
              requestCode: 'TDR-B-002',
              status: 'PENDING',
              modelCode: 'CAMRY',
              trimName: 'Camry 2.0Q 2026',
              preferredStartAt: '2030-05-10T02:00:00Z',
              preferredEndAt: '2030-05-10T02:30:00Z',
              location: 'Showroom Mekong Auto — Biên Hòa',
            },
          },
          { status: 201 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/customer/test-drives?model=camry']}>
          <Routes>
            <Route path="/customer/test-drives" element={<TestDrivePage />} />
            <Route path="/login" element={<LoginProbe />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu lái thử/ }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    // Switch to Customer B while Customer A's request is still in flight
    authState.user = { id: 'cust-2', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt-cust-2' };
    view.rerender(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/customer/test-drives?model=camry']}>
          <Routes>
            <Route path="/customer/test-drives" element={<TestDrivePage />} />
            <Route path="/login" element={<LoginProbe />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Customer A's PII must not remain in Customer B's form, and B's submit must not be locked
    expect((screen.getByLabelText(/Họ và tên/) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(/Số điện thoại/) as HTMLInputElement).value).toBe('');
    const submitBtnB = screen.getByRole('button', { name: /Gửi yêu cầu lái thử/ }) as HTMLButtonElement;
    expect(submitBtnB.disabled).toBe(false);

    // Customer A's late response must not update Customer B's UI
    resolveCustA(
      Response.json(
        {
          data: {
            id: 'req-a',
            requestCode: 'TDR-A-001',
            status: 'PENDING',
            modelCode: 'CAMRY',
            trimName: 'Camry 2.0Q 2026',
            preferredStartAt: '2030-05-10T02:00:00Z',
            preferredEndAt: '2030-05-10T02:30:00Z',
            location: 'Showroom Mekong Auto — Biên Hòa',
          },
        },
        { status: 201 },
      ),
    );
    await waitFor(() => expect(sessionStorage.getItem('mekong.td.pending.v1:cust-1')).toBeNull());
    expect(screen.queryByText('TDR-A-001')).toBeNull();

    // Customer B can submit independently
    fireEvent.change(screen.getByLabelText(/Họ và tên/), { target: { value: 'Customer B' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/), { target: { value: '0909998888' } });
    fireEvent.change(screen.getByLabelText('Ngày lái thử'), { target: { value: '2030-05-10' } });
    fireEvent.click(screen.getByRole('button', { name: '09:00 – 09:30' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu lái thử/ }));

    expect(await screen.findByText('TDR-B-002')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('Authorization')).toBe('Bearer jwt-cust-2');
  });
});
