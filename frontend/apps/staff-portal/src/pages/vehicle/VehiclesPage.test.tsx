/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VehiclesPage } from './VehiclesPage';
import type { InventoryVehicle, PdiInspection, VehiclePdiHistory } from '../../features/vehicle/types';

const auth = vi.hoisted(() => ({ role: 'ROLE_VEHICLE_WAREHOUSE' }));

vi.mock('@mekong/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/auth')>(),
  useAuth: () => ({
    user: { id: 'user-1', roles: [auth.role], permissions: auth.role === 'ROLE_VEHICLE_WAREHOUSE' ? ['PDI_UPDATE'] : [] },
    session: { accessToken: 'warehouse-session' },
  }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/api-client')>(),
  apiEndpoints: { vehicle: 'http://gateway.test/api/v1/vehicles' },
}));

const vin = 'MR2KUAAG2N0057258';
const inventoryPath = '/api/v1/vehicles/inventory';
const pdiPath = `/api/v1/vehicles/${vin}/pdi-inspections`;
const vehicle: InventoryVehicle = {
  vin, modelId: 5, modelName: 'Toyota Vios', variantId: 18, variantName: '1.5 G',
  status: 'HOLD', pdiStatus: 'PENDING', color: 'Bạc', location: 'Bãi A',
};
const incoming: InventoryVehicle = {
  ...vehicle, vin: 'JTNBR3HE0P3012345', modelName: 'Toyota Corolla Altis',
  variantName: '1.8 HEV', status: 'INCOMING', location: null,
};
const recorded: PdiInspection = {
  pdiId: 'pdi-1', vin, inspectedBy: 'user-1', inspectedAt: '2026-12-27T03:00:00Z',
  batteryVoltage: 12.6, tirePressureOk: true, exteriorInteriorOk: true, fluidLevelsOk: true,
  checklistDetails: { pdiType: 'PRE_DELIVERY_PDI' }, result: 'PASSED',
  notes: 'Đã kiểm tra', appliedToInventory: true, currentPdiStatus: 'PASSED',
  currentPdiCheckedAt: '2026-12-27T03:00:00Z',
};

function history(records: PdiInspection[] = []): VehiclePdiHistory {
  return {
    vin, inventoryStatus: 'HOLD', currentPdiStatus: records[0]?.result ?? 'PENDING',
    pdiCheckedBy: records[0]?.inspectedBy ?? null,
    pdiCheckedAt: records[0]?.inspectedAt ?? null, history: records,
  };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><VehiclesPage /></QueryClientProvider>);
}

function mockVehicleApi({
  initialRows = [vehicle, incoming],
  saveError,
  historyError,
}: {
  initialRows?: InventoryVehicle[];
  saveError?: Response;
  historyError?: Response;
} = {}) {
  let rows = initialRows;
  let records: PdiInspection[] = [];
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    const path = new URL(String(input)).pathname;
    if (path === inventoryPath) return Response.json({ data: rows });
    if (path === pdiPath && init?.method === 'POST') {
      if (saveError) return saveError;
      records = [recorded];
      rows = rows.map((item) => item.vin === vin ? { ...item, pdiStatus: 'PASSED' } : item);
      return Response.json({ data: recorded }, { status: 201 });
    }
    if (path === pdiPath) return historyError ?? Response.json({ data: history(records) });
    if (path === '/api/v1/vehicles/' + vin) {
      return Response.json({ data: { ...vehicle, engineNumber: '2AR123456' } });
    }
    throw new Error(`Unexpected URL: ${path}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function openPdi() {
  fireEvent.click(await screen.findByRole('button', { name: `Kiểm tra PDI ${vin}` }));
  const dialog = screen.getByRole('dialog');
  await within(dialog).findByText('Chưa có lần kiểm tra PDI.');
  return within(dialog);
}

type DialogQueries = ReturnType<typeof within>;

function fillPdi(dialog: DialogQueries) {
  fireEvent.change(dialog.getByLabelText('Ngoại thất và nội thất'), { target: { value: 'PASS' } });
  fireEvent.change(dialog.getByLabelText('Áp suất lốp'), { target: { value: 'PASS' } });
  fireEvent.change(dialog.getByLabelText('Mức dung dịch'), { target: { value: 'PASS' } });
  fireEvent.change(dialog.getByLabelText('Kết quả chung'), { target: { value: 'PASSED' } });
  fireEvent.change(dialog.getByLabelText('Điện áp ắc quy (V)'), { target: { value: '12.6' } });
  fireEvent.change(dialog.getByLabelText('Ghi chú PDI'), { target: { value: 'Đã kiểm tra' } });
}

beforeEach(() => { auth.role = 'ROLE_VEHICLE_WAREHOUSE'; });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('VehiclesPage', () => {
  it('đọc danh sách qua API và lọc theo trạng thái, VIN và PDI từ dữ liệu trả về', async () => {
    const fetchMock = mockVehicleApi();
    renderPage();
    expect(screen.getByText('Đang tải danh sách VIN…')).toBeDefined();
    expect(await screen.findByText('Toyota Vios · 1.5 G')).toBeDefined();
    expect(screen.getByText(incoming.vin)).toBeDefined();

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('http://gateway.test/api/v1/vehicles/inventory');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer warehouse-session');
    fireEvent.change(screen.getByLabelText('Trạng thái tồn kho'), { target: { value: 'HOLD' } });
    expect(screen.getByText(vin)).toBeDefined();
    expect(screen.queryByText(incoming.vin)).toBeNull();

    fireEvent.change(screen.getByLabelText('Tìm theo VIN'), { target: { value: '  mr2kua  ' } });
    expect(screen.getByText(vin)).toBeDefined();
    fireEvent.change(screen.getByLabelText('Trạng thái PDI', { selector: 'select' }), { target: { value: 'PASSED' } });
    expect(screen.getByText('Không có VIN khớp bộ lọc')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('phân trang từ dữ liệu API và quay về trang đầu khi tìm VIN', async () => {
    const rows = Array.from({ length: 21 }, (_, index) => ({
      ...vehicle, vin: `MR2KUAAG2N0057${String(index).padStart(3, '0')}`,
    }));
    mockVehicleApi({ initialRows: rows });
    renderPage();
    await screen.findByText(rows[0].vin);
    expect(screen.queryByText(rows[20].vin)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sau' }));
    expect(screen.getByText(rows[20].vin)).toBeDefined();
    fireEvent.change(screen.getByLabelText('Tìm theo VIN'), { target: { value: rows[0].vin } });
    expect(await screen.findByText(rows[0].vin)).toBeDefined();
    expect(screen.getByText('Trang 1/1')).toBeDefined();
  });

  it('hiển thị lỗi tải kho, cho thử lại và hiện trạng thái rỗng theo response', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ code: 'UNAVAILABLE' }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ data: [] }));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    expect((await screen.findByRole('alert')).textContent).toContain('Không tải được danh sách VIN. (HTTP 503)');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Kho xe chưa có VIN')).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gửi POST PDI theo VIN và tải lại lịch sử cùng kho; trạng thái giữ VIN lấy từ server', async () => {
    const fetchMock = mockVehicleApi();
    renderPage();
    const dialog = await openPdi();
    fillPdi(dialog);
    const save = dialog.getByRole('button', { name: 'Lưu kết quả PDI' });
    fireEvent.click(save);
    fireEvent.click(save);

    expect(await dialog.findByText('Đã ghi nhận kết quả PDI.')).toBeDefined();
    expect(dialog.getByText('Đã kiểm tra')).toBeDefined();
    const calls = fetchMock.mock.calls.map(([url, config]) => ({
      path: new URL(String(url)).pathname, method: config?.method ?? 'GET', config,
    }));
    expect(calls.filter((call) => call.path === inventoryPath)).toHaveLength(2);
    expect(calls.filter((call) => call.path === pdiPath && call.method === 'GET')).toHaveLength(2);
    const writes = calls.filter((call) => call.method === 'POST');
    expect(writes).toHaveLength(1);
    expect(writes[0].path).toBe(pdiPath);
    expect(JSON.parse(String(writes[0].config?.body))).toEqual({
      pdiType: 'PRE_DELIVERY_PDI', result: 'PASSED', tirePressureOk: true,
      exteriorInteriorOk: true, fluidLevelsOk: true, batteryVoltage: 12.6, notes: 'Đã kiểm tra',
    });
    const row = within(screen.getByText(vin, { selector: 'td span' }).closest('tr')!);
    expect(row.getByText('Đang giữ')).toBeDefined();
    expect(row.getByText('Đạt PDI')).toBeDefined();
  });

  it('giữ dữ liệu form và hiện mã lỗi nghiệp vụ qua thông báo khi POST thất bại', async () => {
    const fetchMock = mockVehicleApi({
      saveError: Response.json({ code: 'VEHICLE_ALREADY_DELIVERED' }, { status: 422 }),
    });
    renderPage();
    const dialog = await openPdi();
    fillPdi(dialog);
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu kết quả PDI' }));

    expect(await dialog.findByText('Xe đã bàn giao nên không thể ghi thêm PDI.')).toBeDefined();
    expect((dialog.getByLabelText('Ghi chú PDI') as HTMLTextAreaElement).value).toBe('Đã kiểm tra');
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    expect(dialog.queryByText('Đã ghi nhận kết quả PDI.')).toBeNull();
  });

  it('báo lỗi truy vấn lịch sử và cho thử lại khi API từ chối quyền truy cập', async () => {
    const fetchMock = mockVehicleApi({
      historyError: Response.json({ code: 'FORBIDDEN' }, { status: 403 }),
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: `Kiểm tra PDI ${vin}` }));
    const dialog = within(screen.getByRole('dialog'));
    expect((await dialog.findByRole('alert')).textContent).toContain('không có quyền');
    expect(dialog.queryByRole('button', { name: 'Lưu kết quả PDI' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith(pdiPath))).toHaveLength(2));
  });

  it('chỉ cho Sales Staff xem lịch sử PDI', async () => {
    auth.role = 'CAR_SALES_STAFF';
    mockVehicleApi();
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: `Lịch sử PDI ${vin}` }));
    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByText('Chưa có lần kiểm tra PDI.')).toBeDefined();
    expect(dialog.queryByRole('button', { name: 'Lưu kết quả PDI' })).toBeNull();
    expect(dialog.queryByRole('button', { name: 'Ghi PDI mới' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Chi tiết VIN' }));
    expect(await dialog.findByText('2AR123456')).toBeDefined();
  });

  it('cho Finance Cashier xem kho mà không mở lịch sử PDI', async () => {
    auth.role = 'FINANCE_CASHIER';
    mockVehicleApi();
    renderPage();
    expect(await screen.findByText(vin)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Lịch sử PDI|Kiểm tra PDI/ })).toBeNull();
  });
});
