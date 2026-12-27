// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VehiclesPage } from './VehiclesPage';

const auth = vi.hoisted(() => ({ roles: ['VEHICLE_WAREHOUSE'] }));
vi.mock('@mekong/auth', () => ({ useAuth: () => ({
  user: { id: 'tester', permissions: ['VIN_VIEW', 'PDI_UPDATE'], roles: auth.roles },
  session: { accessToken: 'local-test' },
}) }));
vi.mock('@mekong/api-client', () => ({ apiEndpoints: { vehicle: 'http://vehicle.test' } }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function showPage(role: string) {
  auth.roles = [role];
  const vin = 'RL4BY9F38T0001001';
  const inventory = { vin, status: 'HOLD', pdiStatus: 'PENDING', modelName: 'Corolla', variantName: 'HEV' };
  const request = vi.fn<typeof fetch>(async (url, init) => {
    if (String(url).endsWith('/inventory')) return Response.json({ data: [inventory] });
    if (init?.method === 'POST') return Response.json({ code: 'VEHICLE_ALREADY_DELIVERED' }, { status: 422 });
    return Response.json({ data: { vin, history: [], currentPdiStatus: 'PENDING', inventoryStatus: 'HOLD' } });
  });
  vi.stubGlobal('fetch', request);
  render(<QueryClientProvider client={new QueryClient()}><VehiclesPage /></QueryClientProvider>);
  return request;
}

it('reads inventory and restricts non-warehouse actors to PDI history', async () => {
  const request = showPage('CAR_SALES_STAFF');
  fireEvent.click(await screen.findByText('Xem PDI'));
  await screen.findByText(/PDI hiện tại/);
  expect(screen.queryByText('Ghi phiếu PDI')).toBeNull();
  expect(request.mock.calls.map(x => String(x[0]))).toEqual([
    'http://vehicle.test/api/v1/vehicles/inventory',
    'http://vehicle.test/api/v1/vehicles/RL4BY9F38T0001001/pdi-inspections',
  ]);
});

it('sends the actual failed check and refreshes inventory after a conflict', async () => {
  const request = showPage('VEHICLE_WAREHOUSE');
  fireEvent.click(await screen.findByText('Xem PDI'));
  const save = await screen.findByText('Ghi phiếu PDI');
  for (const name of ['tirePressureOk', 'exteriorInteriorOk', 'fluidLevelsOk', 'result']) {
    const input = document.querySelector('select[name="' + name + '"]')!;
    fireEvent.change(input, { target: { value: name === 'result' ? 'FAILED' : name === 'fluidLevelsOk' ? 'no' : 'yes' } });
  }
  fireEvent.click(save);
  await screen.findByRole('alert');
  const posts = request.mock.calls.filter(x => x[1]?.method === 'POST');
  expect(posts.length).toBe(1);
  expect(JSON.parse(String(posts[0][1]?.body))).toMatchObject({ pdiType: 'PRE_DELIVERY_PDI', result: 'FAILED', fluidLevelsOk: false });
  await waitFor(() => expect(request.mock.calls.filter(x => String(x[0]).endsWith('/inventory')).length).toBe(2));
});

it('supports search, status filter, pagination, empty state, and DELIVERED read-only lock', async () => {
  auth.roles = ['VEHICLE_WAREHOUSE'];
  const items = Array.from({ length: 12 }, (_, idx) => ({
    vin: `RL4BY9F38T00010${String(idx + 1).padStart(2, '0')}`,
    status: idx === 11 ? 'DELIVERED' : 'IN_WAREHOUSE',
    pdiStatus: idx === 11 ? 'PASSED' : 'PENDING',
    modelName: 'Camry',
    variantName: '2.0Q',
    color: 'Đen',
    location: 'Bãi A',
  }));
  const request = vi.fn<typeof fetch>(async (url) => {
    if (String(url).endsWith('/inventory')) return Response.json({ data: items });
    if (String(url).endsWith('/pdi-inspections')) {
      return Response.json({ data: { vin: 'RL4BY9F38T0001012', history: [], currentPdiStatus: 'PASSED', inventoryStatus: 'DELIVERED' } });
    }
    return Response.json({ data: { ...items[11], engineNumber: '2AR123456' } });
  });
  vi.stubGlobal('fetch', request);
  render(<QueryClientProvider client={new QueryClient()}><VehiclesPage /></QueryClientProvider>);

  await screen.findByText('RL4BY9F38T0001001');
  expect(screen.queryByText('RL4BY9F38T0001011')).toBeNull();
  fireEvent.click(screen.getByText('Sau'));
  await screen.findByText('RL4BY9F38T0001012');

  fireEvent.change(screen.getByLabelText('Trạng thái kho'), { target: { value: 'DELIVERED' } });
  expect(screen.queryByText('RL4BY9F38T0001011')).toBeNull();
  fireEvent.click(screen.getByText('Xem PDI'));
  await screen.findByText(/PDI hiện tại/);
  expect(screen.queryByText('Ghi phiếu PDI')).toBeNull();

  fireEvent.click(screen.getByText('Chi tiết VIN'));
  await screen.findByText(/2AR123456/);
  fireEvent.click(screen.getByText('Đóng'));

  fireEvent.change(screen.getByLabelText('Tìm VIN'), { target: { value: 'NO_SUCH_VIN' } });
  await screen.findByText('Không có VIN phù hợp bộ lọc.');
});

it('handles 409 conflict on PDI write and retries inventory error', async () => {
  auth.roles = ['VEHICLE_WAREHOUSE'];
  let failInventory = true;
  const vin = 'RL4BY9F38T0001001';
  const request = vi.fn<typeof fetch>(async (url, init) => {
    if (String(url).endsWith('/inventory')) {
      if (failInventory) return Response.json({ message: 'Network down' }, { status: 503 });
      return Response.json({ data: [{ vin, status: 'IN_WAREHOUSE', pdiStatus: 'PENDING', modelName: 'Corolla', variantName: 'HEV', color: 'Trắng', location: 'Bãi B' }] });
    }
    if (init?.method === 'POST') {
      return Response.json({ code: 'PDI_CONFLICT', message: 'Xung đột phiên bản PDI (409).' }, { status: 409 });
    }
    return Response.json({ data: { vin, history: [], currentPdiStatus: 'PENDING', inventoryStatus: 'IN_WAREHOUSE' } });
  });
  vi.stubGlobal('fetch', request);
  render(<QueryClientProvider client={new QueryClient()}><VehiclesPage /></QueryClientProvider>);

  await screen.findByRole('alert');
  failInventory = false;
  fireEvent.click(screen.getByText('Thử lại'));
  fireEvent.click(await screen.findByText('Xem PDI'));
  const save = await screen.findByText('Ghi phiếu PDI');
  for (const name of ['tirePressureOk', 'exteriorInteriorOk', 'fluidLevelsOk', 'result']) {
    const input = document.querySelector('select[name="' + name + '"]')!;
    fireEvent.change(input, { target: { value: name === 'result' ? 'PASSED' : 'yes' } });
  }
  fireEvent.click(save);
  await screen.findByText(/Xung đột phiên bản PDI \(409\)/);
});
