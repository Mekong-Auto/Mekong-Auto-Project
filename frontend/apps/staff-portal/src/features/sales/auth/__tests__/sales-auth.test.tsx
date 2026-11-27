// @vitest-environment jsdom
import { useEffect } from 'react';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@mekong/auth';
import { SalesLayout } from '../../components/SalesLayout';
import {
  buildSalesAuthHeaders,
  canReadCustomers,
  DevActorControl,
  isSalesDevAuthEnabled,
  normalizeRoleCode,
  resolveSalesAuthSnapshot,
  SALES_DEV_ACTORS,
  SalesCustomersGuard,
  useSalesAuth,
} from '../index';

function ProtectedProbe({ onFetch }: { onFetch: (actorKey: string) => void }) {
  const { snapshot } = useSalesAuth();
  useEffect(() => {
    onFetch(snapshot.actorKey);
  }, [snapshot.actorKey, onFetch]);
  return <div data-testid="customers-protected-content">Loaded for {snapshot.actorKey}</div>;
}

function SessionSetter({
  accessToken,
  id,
  roles,
}: {
  accessToken: string;
  id: string;
  roles: string[];
}) {
  const { signIn } = useAuth();
  useEffect(() => {
    signIn({
      accessToken,
      user: {
        id,
        username: 'test.user',
        displayName: 'Test User',
        roles,
        permissions: [],
      },
    });
  }, [accessToken, id, roles, signIn]);
  return null;
}

describe('sales auth contract & guard', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it('disables dev auth unless both DEV and VITE_SALES_DEV_AUTH_ENABLED=true', () => {
    expect(isSalesDevAuthEnabled({ DEV: false, VITE_SALES_DEV_AUTH_ENABLED: 'true' })).toBe(false);
    expect(isSalesDevAuthEnabled({ DEV: true, VITE_SALES_DEV_AUTH_ENABLED: 'false' })).toBe(false);
    expect(isSalesDevAuthEnabled({ DEV: true, VITE_SALES_DEV_AUTH_ENABLED: undefined })).toBe(false);
    expect(isSalesDevAuthEnabled({ DEV: true, VITE_SALES_DEV_AUTH_ENABLED: 'true' })).toBe(true);
  });

  it('never sends Authorization and X-Dev-* together and ignores stale dev sessions when flag is off', () => {
    const devSession = {
      accessToken: '',
      user: {
        id: '11111111-1111-4111-8111-111111111104',
        username: 'sales.staff01',
        displayName: 'Staff 01',
        roles: ['ROLE_CAR_SALES_STAFF'],
        permissions: [],
      },
    };

    const disabledSnap = resolveSalesAuthSnapshot(devSession, false);
    expect(disabledSnap.mode).toBe('anonymous');
    expect(buildSalesAuthHeaders(disabledSnap)).toEqual({});

    const enabledSnap = resolveSalesAuthSnapshot(devSession, true);
    expect(enabledSnap).toEqual({
      mode: 'dev',
      userId: '11111111-1111-4111-8111-111111111104',
      role: 'CAR_SALES_STAFF',
      actorKey: 'dev:11111111-1111-4111-8111-111111111104:CAR_SALES_STAFF',
    });
    const devHeaders = buildSalesAuthHeaders(enabledSnap);
    expect(devHeaders).toEqual({
      'X-Dev-User-Id': '11111111-1111-4111-8111-111111111104',
      'X-Dev-Role': 'CAR_SALES_STAFF',
    });
    expect(devHeaders.Authorization).toBeUndefined();

    const jwtSnap = resolveSalesAuthSnapshot(
      {
        accessToken: 'real-jwt-token',
        user: {
          id: '11111111-1111-4111-8111-111111111103',
          username: 'sales.manager',
          displayName: 'Manager',
          roles: ['ROLE_SALES_MANAGER'],
          permissions: [],
        },
      },
      true,
    );
    expect(jwtSnap.mode).toBe('jwt');
    const jwtHeaders = buildSalesAuthHeaders(jwtSnap);
    expect(jwtHeaders).toEqual({ Authorization: 'Bearer real-jwt-token' });
    expect(jwtHeaders['X-Dev-User-Id']).toBeUndefined();
    expect(jwtHeaders['X-Dev-Role']).toBeUndefined();
  });

  it('rejects invalid UUID or multi-role dev sessions', () => {
    expect(
      resolveSalesAuthSnapshot(
        {
          accessToken: '',
          user: {
            id: 'not-a-uuid',
            username: 'x',
            displayName: 'X',
            roles: ['CAR_SALES_STAFF'],
            permissions: [],
          },
        },
        true,
      ).mode,
    ).toBe('anonymous');

    expect(
      resolveSalesAuthSnapshot(
        {
          accessToken: '',
          user: {
            id: '11111111-1111-4111-8111-111111111104',
            username: 'x',
            displayName: 'X',
            roles: ['CAR_SALES_STAFF', 'SALES_MANAGER'],
            permissions: [],
          },
        },
        true,
      ).mode,
    ).toBe('anonymous');

    expect(normalizeRoleCode('ROLE_FINANCE_CASHIER')).toBe('FINANCE_CASHIER');
  });

  it('hides DevActorControl when VITE_SALES_DEV_AUTH_ENABLED is not true', () => {
    vi.stubEnv('VITE_SALES_DEV_AUTH_ENABLED', 'false');
    render(
      <AuthProvider>
        <DevActorControl />
      </AuthProvider>,
    );
    expect(screen.queryByTestId('dev-actor-control')).toBeNull();
  });

  it('blocks anonymous and disallowed roles from loading Customers, allows 4 read roles, and updates actorKey on switch', () => {
    vi.stubEnv('VITE_SALES_DEV_AUTH_ENABLED', 'true');
    const onFetch = vi.fn();

    render(
      <AuthProvider>
        <DevActorControl />
        <SalesCustomersGuard>
          <ProtectedProbe onFetch={onFetch} />
        </SalesCustomersGuard>
      </AuthProvider>,
    );

    // Anonymous: blocked, dev control visible (header + guard), Customers not loaded
    expect(screen.getByTestId('customers-auth-required')).toBeTruthy();
    expect(screen.queryByTestId('customers-protected-content')).toBeNull();
    expect(onFetch).not.toHaveBeenCalled();

    // Select disallowed SYSTEM_ADMIN -> 403, still does not load Customers
    const select = screen.getAllByLabelText('Chọn actor dev Sales')[0];
    const admin = SALES_DEV_ACTORS.find((a) => a.role === 'SYSTEM_ADMIN')!;
    fireEvent.change(select, { target: { value: `${admin.id}:${admin.role}` } });

    expect(screen.getByTestId('customers-forbidden')).toBeTruthy();
    expect(screen.queryByTestId('customers-protected-content')).toBeNull();
    expect(onFetch).not.toHaveBeenCalled();

    // Select CAR_SALES_STAFF -> allowed, loads with staff actorKey
    const staff = SALES_DEV_ACTORS.find((a) => a.role === 'CAR_SALES_STAFF')!;
    fireEvent.change(screen.getAllByLabelText('Chọn actor dev Sales')[0], {
      target: { value: `${staff.id}:${staff.role}` },
    });

    expect(screen.getByTestId('customers-protected-content').textContent).toContain(
      `dev:${staff.id}:CAR_SALES_STAFF`,
    );
    expect(onFetch).toHaveBeenCalledWith(`dev:${staff.id}:CAR_SALES_STAFF`);

    // Switch to FINANCE_CASHIER -> actorKey changes, forcing fresh cache key
    const finance = SALES_DEV_ACTORS.find((a) => a.role === 'FINANCE_CASHIER')!;
    fireEvent.change(screen.getAllByLabelText('Chọn actor dev Sales')[0], {
      target: { value: `${finance.id}:${finance.role}` },
    });
    expect(onFetch).toHaveBeenLastCalledWith(`dev:${finance.id}:FINANCE_CASHIER`);
  });

  it('allows all 4 customer read roles in JWT mode too', () => {
    for (const role of ['CAR_SALES_STAFF', 'SALES_MANAGER', 'GENERAL_MANAGER', 'FINANCE_CASHIER']) {
      const snap = resolveSalesAuthSnapshot(
        {
          accessToken: 'jwt-token',
          user: {
            id: '11111111-1111-4111-8111-111111111102',
            username: 'u',
            displayName: 'U',
            roles: [`ROLE_${role}`],
            permissions: [],
          },
        },
        false,
      );
      expect(canReadCustomers(snap, [`ROLE_${role}`])).toBe(true);
    }

    render(
      <AuthProvider>
        <SessionSetter
          accessToken="jwt-token"
          id="11111111-1111-4111-8111-111111111102"
          roles={['ROLE_GENERAL_MANAGER']}
        />
        <SalesCustomersGuard>
          <div data-testid="gm-allowed">OK</div>
        </SalesCustomersGuard>
      </AuthProvider>,
    );
    expect(screen.getByTestId('gm-allowed')).toBeTruthy();
  });

  it('scopes JWT actorKey by role and token fingerprint without exposing raw token', () => {
    const rawTokenA = 'eyJhbGciOiJSUzI1NiJ9.secretPayloadA.sigA';
    const rawTokenB = 'eyJhbGciOiJSUzI1NiJ9.secretPayloadB.sigB';
    const baseUser = {
      id: '11111111-1111-4111-8111-111111111103',
      username: 'sales.manager',
      displayName: 'Manager',
      permissions: [],
    };

    const snapA = resolveSalesAuthSnapshot(
      { accessToken: rawTokenA, user: { ...baseUser, roles: ['ROLE_SALES_MANAGER'] } },
      false,
    );
    const snapSameTokenRoleChanged = resolveSalesAuthSnapshot(
      { accessToken: rawTokenA, user: { ...baseUser, roles: ['ROLE_CAR_SALES_STAFF'] } },
      false,
    );
    const snapNewTokenSameRole = resolveSalesAuthSnapshot(
      { accessToken: rawTokenB, user: { ...baseUser, roles: ['ROLE_SALES_MANAGER'] } },
      false,
    );

    expect(snapA.actorKey).not.toBe(snapSameTokenRoleChanged.actorKey);
    expect(snapA.actorKey).not.toBe(snapNewTokenSameRole.actorKey);
    expect(snapA.actorKey).not.toContain(rawTokenA);
    expect(snapA.actorKey).not.toContain('secretPayloadA');
    expect(snapNewTokenSameRole.actorKey).not.toContain(rawTokenB);
  });

  it('clears only previous Sales actor cache on logout, forbidden role switch, and route-away switch without clearing Workshop/Parts', async () => {
    vi.stubEnv('VITE_SALES_DEV_AUTH_ENABLED', 'true');
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(['parts', 'catalog'], ['part-1']);
    queryClient.setQueryData(['workshop', 'jobs'], ['job-1']);

    function CustomersProbe() {
      const { snapshot } = useSalesAuth();
      const navigate = useNavigate();
      const { data } = useQuery({
        queryKey: ['sales', 'customers', snapshot.actorKey],
        queryFn: async () => `customers-for-${snapshot.actorKey}`,
      });
      return (
        <div>
          <span data-testid="customers-data">{data ?? 'loading'}</span>
          <button onClick={() => navigate('/staff/sales/dashboard')} type="button">
            Rời Customers
          </button>
        </div>
      );
    }

    function DashboardStub() {
      const navigate = useNavigate();
      return (
        <div>
          <span>Dashboard</span>
          <button onClick={() => navigate('/staff/sales/customers')} type="button">
            Vào Customers
          </button>
        </div>
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/staff/sales/customers']}>
            <Routes>
              <Route element={<SalesLayout />} path="/staff/sales">
                <Route
                  element={
                    <SalesCustomersGuard>
                      <CustomersProbe />
                    </SalesCustomersGuard>
                  }
                  path="customers"
                />
                <Route element={<DashboardStub />} path="dashboard" />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    const staff = SALES_DEV_ACTORS.find((a) => a.role === 'CAR_SALES_STAFF')!;
    const admin = SALES_DEV_ACTORS.find((a) => a.role === 'SYSTEM_ADMIN')!;
    const finance = SALES_DEV_ACTORS.find((a) => a.role === 'FINANCE_CASHIER')!;
    const staffKey = `dev:${staff.id}:${staff.role}`;
    const financeKey = `dev:${finance.id}:${finance.role}`;

    // 1) Login Staff 01 -> cache populated for staffKey
    fireEvent.change(screen.getAllByLabelText('Chọn actor dev Sales')[0], {
      target: { value: `${staff.id}:${staff.role}` },
    });
    await waitFor(() => {
      expect(screen.getByTestId('customers-data').textContent).toBe(`customers-for-${staffKey}`);
    });
    expect(queryClient.getQueryData(['sales', 'customers', staffKey])).toBe(
      `customers-for-${staffKey}`,
    );

    // 2) Logout while on Customers -> guard unmounts Customers, SalesLayout removes staffKey cache, keeps Parts/Workshop
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất dev' }));
    await waitFor(() => {
      expect(screen.getByTestId('customers-auth-required')).toBeTruthy();
      expect(queryClient.getQueryData(['sales', 'customers', staffKey])).toBeUndefined();
    });
    expect(queryClient.getQueryData(['parts', 'catalog'])).toEqual(['part-1']);
    expect(queryClient.getQueryData(['workshop', 'jobs'])).toEqual(['job-1']);

    // 3) Login Staff 01 again, then switch to forbidden SYSTEM_ADMIN -> guard unmounts, staffKey cache removed
    fireEvent.change(screen.getAllByLabelText('Chọn actor dev Sales')[0], {
      target: { value: `${staff.id}:${staff.role}` },
    });
    await waitFor(() => {
      expect(screen.getByTestId('customers-data').textContent).toBe(`customers-for-${staffKey}`);
    });
    fireEvent.change(screen.getAllByLabelText('Chọn actor dev Sales')[0], {
      target: { value: `${admin.id}:${admin.role}` },
    });
    await waitFor(() => {
      expect(screen.getByTestId('customers-forbidden')).toBeTruthy();
      expect(queryClient.getQueryData(['sales', 'customers', staffKey])).toBeUndefined();
    });

    // 4) Login Staff 01, navigate away to Dashboard, switch to Finance -> staffKey removed, Finance loads fresh
    fireEvent.change(screen.getAllByLabelText('Chọn actor dev Sales')[0], {
      target: { value: `${staff.id}:${staff.role}` },
    });
    await waitFor(() => {
      expect(screen.getByTestId('customers-data').textContent).toBe(`customers-for-${staffKey}`);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rời Customers' }));
    fireEvent.change(screen.getAllByLabelText('Chọn actor dev Sales')[0], {
      target: { value: `${finance.id}:${finance.role}` },
    });
    await waitFor(() => {
      expect(queryClient.getQueryData(['sales', 'customers', staffKey])).toBeUndefined();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Vào Customers' }));
    await waitFor(() => {
      expect(screen.getByTestId('customers-data').textContent).toBe(`customers-for-${financeKey}`);
    });
    expect(queryClient.getQueryData(['sales', 'customers', financeKey])).toBe(
      `customers-for-${financeKey}`,
    );
    expect(queryClient.getQueryData(['parts', 'catalog'])).toEqual(['part-1']);
    expect(queryClient.getQueryData(['workshop', 'jobs'])).toEqual(['job-1']);
  });
});
