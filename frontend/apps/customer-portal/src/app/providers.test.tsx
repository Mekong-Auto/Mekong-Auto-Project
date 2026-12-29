// @vitest-environment jsdom
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthScopedQueryProvider } from './providers';
import { CustomerLayout } from '../layouts/CustomerLayout';
import { useCustomerContracts } from '../hooks/use-customer-contracts';
import { useCustomerTestDriveRequests } from '../hooks/use-customer-test-drive-requests';

const authState: {
  isAuthenticated: boolean;
  isInitializing: boolean;
  user: { id: string; displayName: string; roles: string[] } | null;
  session: { accessToken: string } | null;
  signOut: ReturnType<typeof vi.fn>;
  signOutAll: ReturnType<typeof vi.fn>;
} = {
  isAuthenticated: true,
  isInitializing: false,
  user: { id: 'cust-a', displayName: 'Khách A', roles: ['CUSTOMER'] },
  session: { accessToken: 'jwt-a' },
  signOut: vi.fn(),
  signOutAll: vi.fn(),
};

vi.mock('@mekong/auth', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAuth: () => authState,
}));

const bookingsMock = vi.hoisted(() => ({
  listMyVehicles: vi.fn(),
  listMyReceptions: vi.fn(),
  listMyAppointments: vi.fn(),
}));

const workshopMock = vi.hoisted(() => ({
  listMyWarrantyClaims: vi.fn(),
  listJobCardSummaries: vi.fn(),
}));

const contractsMock = vi.hoisted(() => ({
  listMyContracts: vi.fn(),
  getMyContractProgress: vi.fn(),
}));

const testDriveMock = vi.hoisted(() => ({
  listCustomerTestDriveRequests: vi.fn(),
}));

vi.mock('../services/bookings', () => bookingsMock);
vi.mock('../services/workshop', () => workshopMock);
vi.mock('../services/customer-contracts', () => contractsMock);
vi.mock('../services/sales-test-drive-requests', () => testDriveMock);

function CustomerProbePage() {
  const queryClient = useQueryClient();
  const appointments = useQuery({
    queryKey: ['my-appointments'],
    queryFn: bookingsMock.listMyAppointments,
    enabled: authState.isAuthenticated && !authState.isInitializing,
    staleTime: 60_000,
  });
  const contracts = useCustomerContracts({ page: 1, pageSize: 20 });
  const testDrives = useCustomerTestDriveRequests({ page: 1, pageSize: 20 });

  return (
    <div>
      <span data-testid="qc-id">{String((queryClient as unknown as { __testId?: number }).__testId ?? 'ok')}</span>
      <div data-testid="appointments-probe">
        {appointments.data?.map((a: { id: string }) => a.id).join(',') || 'no-appointments'}
      </div>
      <div data-testid="contracts-probe">
        {contracts.data?.data?.map((c) => c.contractNumber).join(',') || 'no-contracts'}
      </div>
      <div data-testid="td-probe">
        {testDrives.data?.items?.map((t: { requestCode: string }) => t.requestCode).join(',') || 'no-td'}
      </div>
      <button
        type="button"
        onClick={() => void queryClient.invalidateQueries({ queryKey: ['my-appointments'] })}
      >
        Làm mới lịch hẹn
      </button>
    </div>
  );
}

function renderApp() {
  return (
    <MemoryRouter initialEntries={['/customer/garage']}>
      <AuthScopedQueryProvider>
        <Routes>
          <Route path="/customer" element={<CustomerLayout />}>
            <Route path="garage" element={<CustomerProbePage />} />
          </Route>
        </Routes>
      </AuthScopedQueryProvider>
    </MemoryRouter>
  );
}

describe('AuthScopedQueryProvider & CustomerLayout account isolation', () => {
  beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
    sessionStorage.clear();
    localStorage.clear();
    authState.isAuthenticated = true;
    authState.isInitializing = false;
    authState.user = { id: 'cust-a', displayName: 'Khách A', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt-a' };

    bookingsMock.listMyReceptions.mockResolvedValue([]);
    workshopMock.listMyWarrantyClaims.mockResolvedValue([]);
    workshopMock.listJobCardSummaries.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('isolates vehicles, appointments, contracts, test-drives, late responses, and preserves cache on token refresh', async () => {
    // Seed pending Idempotency-Key for Customer A in sessionStorage
    sessionStorage.setItem(
      'mekong.td.pending.v1:cust-a',
      JSON.stringify({ userId: 'cust-a', idempotencyKey: 'idem-a', createdAt: Date.now() }),
    );

    bookingsMock.listMyVehicles.mockResolvedValueOnce([
      {
        vin: 'RL4BY9F38T0001001',
        brand: 'Toyota',
        model: 'Camry',
        variant: '2.0Q',
        licensePlate: '51A-111.11',
        color: 'Đen',
      },
    ]);
    bookingsMock.listMyAppointments.mockResolvedValue([
      { id: 'APT-A-001', status: 'CONFIRMED' },
    ]);
    contractsMock.listMyContracts.mockResolvedValueOnce({
      data: [{ id: 'c-a', contractNumber: 'HD-A-001' }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    testDriveMock.listCustomerTestDriveRequests.mockResolvedValueOnce({
      items: [{ id: 'td-a', requestCode: 'TDR-A-001' }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    const view = render(renderApp());

    expect(await screen.findByText('Toyota Camry 2.0Q')).toBeDefined();
    expect(screen.getByText('51A-111.11 · Đen')).toBeDefined();
    expect(screen.getByTestId('appointments-probe').textContent).toBe('APT-A-001');
    expect(screen.getByTestId('contracts-probe').textContent).toBe('HD-A-001');
    expect(screen.getByTestId('td-probe').textContent).toBe('TDR-A-001');

    // Prepare pending promises for Customer B so we can assert B's very first render has ZERO A data
    let resolveVehiclesB!: (v: unknown) => void;
    const resolveAppointmentsB: Array<(v: unknown) => void> = [];
    let resolveContractsB!: (v: unknown) => void;
    let resolveTestDrivesB!: (v: unknown) => void;

    bookingsMock.listMyVehicles.mockImplementationOnce(
      () => new Promise((r) => { resolveVehiclesB = r; }),
    );
    bookingsMock.listMyAppointments.mockImplementation(
      () => new Promise((r) => { resolveAppointmentsB.push(r); }),
    );
    contractsMock.listMyContracts.mockImplementationOnce(
      () => new Promise((r) => { resolveContractsB = r; }),
    );
    testDriveMock.listCustomerTestDriveRequests.mockImplementationOnce(
      () => new Promise((r) => { resolveTestDrivesB = r; }),
    );

    // 1) A logs out (same SPA, no unmount)
    authState.isAuthenticated = false;
    authState.user = null;
    authState.session = null;
    view.rerender(renderApp());

    // 2) B logs in immediately in the same SPA
    authState.isAuthenticated = true;
    authState.user = { id: 'cust-b', displayName: 'Khách B', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt-b' };
    view.rerender(renderApp());

    // Very first render of B while B's APIs are still pending: ZERO data from A!
    expect(screen.queryByText('Toyota Camry 2.0Q')).toBeNull();
    expect(screen.queryByText('51A-111.11 · Đen')).toBeNull();
    expect(screen.getByTestId('appointments-probe').textContent).toBe('no-appointments');
    expect(screen.getByTestId('contracts-probe').textContent).toBe('no-contracts');
    expect(screen.getByTestId('td-probe').textContent).toBe('no-td');

    // Pending Idempotency-Key for A in sessionStorage is NOT broken
    expect(sessionStorage.getItem('mekong.td.pending.v1:cust-a')).toContain('idem-a');

    // Resolve B's APIs
    resolveVehiclesB([
      {
        vin: 'MR0HA8CD5T0002002',
        brand: 'Toyota',
        model: 'Fortuner',
        variant: 'Legender',
        licensePlate: '51B-222.22',
        color: 'Trắng',
      },
    ]);
    resolveAppointmentsB.forEach((r) => r([{ id: 'APT-B-002', status: 'CONFIRMED' }]));
    resolveContractsB({
      data: [{ id: 'c-b', contractNumber: 'HD-B-002' }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });
    resolveTestDrivesB({
      items: [{ id: 'td-b', requestCode: 'TDR-B-002' }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    expect(await screen.findByText('Toyota Fortuner Legender')).toBeDefined();
    await waitFor(() => {
      expect(screen.getByTestId('appointments-probe').textContent).toBe('APT-B-002');
      expect(screen.getByTestId('contracts-probe').textContent).toBe('HD-B-002');
      expect(screen.getByTestId('td-probe').textContent).toBe('TDR-B-002');
    });

    // 3) Same-account token refresh for B must NOT clear B's QueryClient cache
    const callsBeforeRefresh = contractsMock.listMyContracts.mock.calls.length;
    authState.session = { accessToken: 'jwt-b-refreshed' };
    view.rerender(renderApp());
    expect(screen.getByText('Toyota Fortuner Legender')).toBeDefined();
    expect(screen.getByTestId('contracts-probe').textContent).toBe('HD-B-002');
    expect(contractsMock.listMyContracts.mock.calls.length).toBe(callsBeforeRefresh);

    // 4) invalidateQueries on B's client actually refetches B's QueryObserver (not bound to A's client)
    bookingsMock.listMyAppointments.mockResolvedValue([{ id: 'APT-B-003', status: 'CONFIRMED' }]);
    const apptCallsBeforeInvalidate = bookingsMock.listMyAppointments.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới lịch hẹn' }));
    await waitFor(() => {
      expect(bookingsMock.listMyAppointments.mock.calls.length).toBeGreaterThan(apptCallsBeforeInvalidate);
      expect(screen.getByTestId('appointments-probe').textContent).toBe('APT-B-003');
    });
  });

  it('works cleanly under React.StrictMode when switching accounts with late responses from A', async () => {
    let resolveLateVehiclesA!: (v: unknown) => void;
    bookingsMock.listMyVehicles.mockImplementation(
      () => new Promise((r) => { resolveLateVehiclesA = r; }),
    );
    bookingsMock.listMyAppointments.mockResolvedValue([{ id: 'APT-A-STRICT', status: 'CONFIRMED' }]);
    contractsMock.listMyContracts.mockResolvedValue({
      data: [],
      meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    });
    testDriveMock.listCustomerTestDriveRequests.mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    });

    const view = render(<StrictMode>{renderApp()}</StrictMode>);
    await waitFor(() => expect(bookingsMock.listMyVehicles).toHaveBeenCalled());

    bookingsMock.listMyVehicles.mockResolvedValue([
      {
        vin: 'MR0HA8CD5T0002002',
        brand: 'Toyota',
        model: 'Innova',
        variant: 'Cross',
        licensePlate: '51B-777.77',
        color: 'Trắng',
      },
    ]);
    bookingsMock.listMyAppointments.mockResolvedValue([{ id: 'APT-B-STRICT', status: 'CONFIRMED' }]);

    authState.user = { id: 'cust-b', displayName: 'Khách B', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt-b' };
    view.rerender(<StrictMode>{renderApp()}</StrictMode>);

    const sidebar = screen.getByRole('complementary');
    expect(await within(sidebar).findByText('Toyota Innova Cross')).toBeDefined();
    expect(within(sidebar).getByText('51B-777.77 · Trắng')).toBeDefined();
    await waitFor(() => {
      expect(screen.getByTestId('appointments-probe').textContent).toBe('APT-B-STRICT');
    });

    // Late response from A arrives under StrictMode
    resolveLateVehiclesA([
      {
        vin: 'RL4BY9F38T0001001',
        brand: 'Toyota',
        model: 'Camry',
        variant: 'LATE-STRICT-A',
        licensePlate: '51A-000.00',
        color: 'Đen',
      },
    ]);

    await waitFor(() => {
      expect(screen.queryByText(/LATE-STRICT-A/)).toBeNull();
    });
    expect(within(sidebar).getByText('Toyota Innova Cross')).toBeDefined();
    expect(within(sidebar).getByText('51B-777.77 · Trắng')).toBeDefined();
  });

  it('drops late in-flight response from Customer A when switching directly to Customer B', async () => {
    let resolveLateVehiclesA!: (v: unknown) => void;
    let resolveLateContractsA!: (v: unknown) => void;

    bookingsMock.listMyVehicles.mockImplementationOnce(
      () => new Promise((r) => { resolveLateVehiclesA = r; }),
    );
    bookingsMock.listMyAppointments.mockResolvedValue([]);
    contractsMock.listMyContracts.mockImplementationOnce(
      () => new Promise((r) => { resolveLateContractsA = r; }),
    );
    testDriveMock.listCustomerTestDriveRequests.mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    });

    const view = render(renderApp());
    await waitFor(() => expect(bookingsMock.listMyVehicles).toHaveBeenCalledTimes(1));

    // Switch directly from A to B while A's requests are still in flight
    bookingsMock.listMyVehicles.mockResolvedValueOnce([
      {
        vin: 'MR0HA8CD5T0002002',
        brand: 'Toyota',
        model: 'Vios',
        variant: 'G',
        licensePlate: '51B-999.99',
        color: 'Bạc',
      },
    ]);
    contractsMock.listMyContracts.mockResolvedValueOnce({
      data: [{ id: 'c-b', contractNumber: 'HD-B-999' }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    authState.user = { id: 'cust-b', displayName: 'Khách B', roles: ['CUSTOMER'] };
    authState.session = { accessToken: 'jwt-b' };
    view.rerender(renderApp());

    expect(await screen.findByText('Toyota Vios G')).toBeDefined();
    expect(screen.getByTestId('contracts-probe').textContent).toBe('HD-B-999');

    // Now A's late responses arrive — they must NOT overwrite B's UI
    resolveLateVehiclesA([
      {
        vin: 'RL4BY9F38T0001001',
        brand: 'Toyota',
        model: 'Camry',
        variant: 'LATE-A',
        licensePlate: '51A-000.00',
        color: 'Đỏ',
      },
    ]);
    resolveLateContractsA({
      data: [{ id: 'c-a', contractNumber: 'HD-LATE-A' }],
      meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
    });

    await waitFor(() => {
      expect(screen.queryByText(/LATE-A/)).toBeNull();
      expect(screen.queryByText(/HD-LATE-A/)).toBeNull();
    });
    expect(screen.getByText('Toyota Vios G')).toBeDefined();
    expect(screen.getByTestId('contracts-probe').textContent).toBe('HD-B-999');
  });
});
