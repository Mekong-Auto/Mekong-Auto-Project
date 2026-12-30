// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { permissionsForRoles } from '@mekong/auth';
import { vehicleRoutes } from './vehicle-routes';
import { StaffSidebar } from '../layouts/StaffSidebar';

const authState = vi.hoisted(() => ({ roles: ['VEHICLE_WAREHOUSE'] as string[] }));
const vin = 'RL4BY9F38T0001001';

vi.mock('@mekong/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/auth')>();
  return {
    ...actual,
    useAuth: () => ({
      user: {
        id: 'tester',
        displayName: 'Tester',
        roles: authState.roles,
        permissions: actual.permissionsForRoles(authState.roles),
      },
      session: { accessToken: 'local-test' },
      signOut: vi.fn(),
    }),
  };
});

vi.mock('@mekong/api-client', () => ({ apiEndpoints: { vehicle: 'http://vehicle.test' } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderVehicleRoute(roles: string[], initialPath = '/staff/vehicle/vins') {
  authState.roles = roles;
  const request = vi.fn<typeof fetch>(async (url) => {
    if (String(url).endsWith('/inventory')) {
      return Response.json({
        data: [{ vin, status: 'HOLD', pdiStatus: 'PENDING', modelName: 'Corolla', variantName: 'HEV' }],
      });
    }
    return Response.json({
      data: { vin, history: [], currentPdiStatus: 'PENDING', inventoryStatus: 'HOLD' },
    });
  });
  vi.stubGlobal('fetch', request);

  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[initialPath]}>
        <StaffSidebar />
        <Routes>
          <Route path="/staff">
            {vehicleRoutes.map((r) => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return request;
}

async function openPdiDialog(label: 'Lịch sử PDI' | 'Kiểm tra PDI') {
  fireEvent.click(await screen.findByRole('button', { name: `${label} ${vin}` }));
  const dialog = within(screen.getByRole('dialog'));
  await dialog.findByRole('heading', { name: 'Lịch sử PDI' });
  return dialog;
}

describe('vehicleRoutes + RequirePermission + RequireRole', () => {
  it.each(['WAREHOUSE_STAFF', 'WARRANTY_SPECIALIST', 'FINANCE_CASHIER'])(
    'blocks %s on direct URL and hides menu without calling inventory/PDI APIs',
    (role) => {
      expect(permissionsForRoles([role]).includes('VIN_VIEW')).toBe(role !== 'FINANCE_CASHIER');
      const request = renderVehicleRoute([role]);

      expect(screen.getByText('Bạn không có quyền truy cập')).toBeTruthy();
      expect(screen.queryByRole('link', { name: 'Kho xe & PDI' })).toBeNull();
      expect(request).not.toHaveBeenCalled();
    },
  );

  it('allows read-only roles (CAR_SALES_STAFF) in menu and route without PDI write form', async () => {
    const request = renderVehicleRoute(['CAR_SALES_STAFF']);

    expect(screen.getByRole('link', { name: 'Kho xe & PDI' })).toBeTruthy();
    const dialog = await openPdiDialog('Lịch sử PDI');
    expect(dialog.queryByRole('button', { name: 'Lưu kết quả PDI' })).toBeNull();
    expect(request.mock.calls.map((c) => String(c[0]))).toEqual([
      'http://vehicle.test/api/v1/vehicles/inventory',
      `http://vehicle.test/api/v1/vehicles/${vin}/pdi-inspections`,
    ]);
  });

  it('allows multi-role account with allowed read role and blocks PDI write form', async () => {
    const request = renderVehicleRoute(['WAREHOUSE_STAFF', 'CAR_SALES_STAFF']);

    expect(screen.getByRole('link', { name: 'Kho xe & PDI' })).toBeTruthy();
    const dialog = await openPdiDialog('Lịch sử PDI');
    expect(dialog.queryByRole('button', { name: 'Lưu kết quả PDI' })).toBeNull();
    expect(request).toHaveBeenCalled();
  });

  it('allows VEHICLE_WAREHOUSE and multi-role with VEHICLE_WAREHOUSE to see PDI write form', async () => {
    for (const roles of [['VEHICLE_WAREHOUSE'], ['FINANCE_CASHIER', 'VEHICLE_WAREHOUSE']]) {
      cleanup();
      renderVehicleRoute(roles);
      expect(screen.getByRole('link', { name: 'Kho xe & PDI' })).toBeTruthy();
      const dialog = await openPdiDialog('Kiểm tra PDI');
      expect(dialog.getByRole('button', { name: 'Lưu kết quả PDI' })).toBeTruthy();
    }
  });
});
