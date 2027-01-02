/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ContractHandoverSummary } from './ContractHandoverSummary';
import { ContractVehicleHandover } from './ContractVehicleHandover';
import { VehicleHandoverDetailPage } from './VehicleHandoverDetailPage';
import { VehicleHandoversPage } from './VehicleHandoversPage';
import type { SalesContract } from '../../features/sales/services/contracts';
import type { HandoverResponse } from '../../features/sales/services/vehicle-handovers';

const authState = vi.hoisted(() => ({
  isInitializing: false,
  isAuthenticated: true,
  user: {
    id: 'staff-owner-1',
    roles: ['CAR_SALES_STAFF'],
  },
  session: {
    accessToken: 'valid.jwt.token',
  },
}));

vi.mock('@mekong/auth', async (importOriginal) => ({
  ...await importOriginal<typeof import('@mekong/auth')>(),
  useAuth: () => authState,
}));

const CONTRACT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_CONTRACT_ID = '99999999-9999-4999-8999-999999999999';
const HANDOVER_ID = '22222222-2222-4222-8222-222222222222';
const SCAN = { id: 'scan-1', contentType: 'application/pdf', sizeBytes: 105, uploadedAt: '2026-12-25T07:00:00Z' };

function makeContract(overrides: Partial<SalesContract> = {}): SalesContract {
  return {
    id: CONTRACT_ID,
    contractNumber: 'HDMB-2026-0001',
    quotationId: '33333333-3333-4333-8333-333333333333',
    reservationId: '44444444-4444-4444-8444-444444444444',
    leadId: '55555555-5555-4555-8555-555555555555',
    customerId: '66666666-6666-4666-8666-666666666666',
    customer: { id: '66666666-6666-4666-8666-666666666666', fullName: 'Nguyễn Văn A', phone: '0909000111' },
    salesStaffId: 'staff-owner-1',
    vin: 'RL4BY9F38T0001001',
    totalPrice: 1000000000,
    paidAmount: 1000000000,
    contractStatus: 'FULLY_PAID',
    paymentMethodExpected: 'BANK_TRANSFER',
    signedAt: '2026-12-20T09:00:00Z',
    pdiPassedSnapshot: true,
    createdAt: '2026-12-20T08:00:00Z',
    updatedAt: '2026-12-20T09:00:00Z',
    ...overrides,
  };
}

function makeHandover(overrides: Partial<HandoverResponse> = {}): HandoverResponse {
  return {
    id: HANDOVER_ID,
    contractId: CONTRACT_ID,
    vin: 'RL4BY9F38T0001001',
    salesStaffId: 'staff-owner-1',
    status: 'DRAFT',
    handoverDate: '2026-12-25T07:30:00Z',
    odometerReading: 12,
    checklistResult: {
      customWorkshopNote: 'Giữ nguyên ghi chú cũ',
      ngoaiThat: true,
      noiThat: true,
      giayToXe: true,
      chiaKhoa: true,
      huongDanSuDung: false,
    },
    latestSignedDocument: SCAN,
    createdAt: '2026-12-25T07:00:00Z',
    updatedAt: '2026-12-25T07:00:00Z',
    ...overrides,
  };
}

function renderHandover(contract: SalesContract = makeContract()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover contract={contract} accessToken="valid.jwt.token" />
      </QueryClientProvider>,
    ),
  };
}

describe('ContractVehicleHandover', () => {
  beforeEach(() => {
    authState.isInitializing = false;
    authState.isAuthenticated = true;
    authState.user = { id: 'staff-owner-1', roles: ['CAR_SALES_STAFF'] };
    authState.session = { accessToken: 'valid.jwt.token' };
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('cho giám đốc đi từ danh sách vào biên bản chỉ đọc', async () => {
    authState.user = { id: 'director-1', roles: ['ROLE_GENERAL_MANAGER'] };
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const { pathname } = new URL(String(input));
      if (pathname.endsWith('/vehicle-handovers')) return Response.json({
        data: [makeHandover()], meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      });
      if (pathname.endsWith(`/vehicle-handovers/${HANDOVER_ID}`)) return Response.json({ data: makeHandover() });
      if (pathname.endsWith(`/contracts/${CONTRACT_ID}`)) return Response.json({ data: makeContract() });
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/staff/sales/vehicle-handovers']}>
          <Routes>
            <Route path="/staff/sales/vehicle-handovers" element={<VehicleHandoversPage />} />
            <Route path="/staff/sales/vehicle-handovers/:handoverId" element={<VehicleHandoverDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.queryByRole('link', { name: 'Tạo bàn giao xe' })).toBeNull();
    fireEvent.click(await screen.findByRole('link', { name: 'Mở biên bản' }));
    expect(await screen.findByRole('heading', { name: 'Thông tin xe và hợp đồng' })).toBeTruthy();
    expect(screen.getByText('Chế độ chỉ đọc đối với biên bản bàn giao.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Tạo biên bản bàn giao|Sửa nháp|Hoàn tất bàn giao|Tải lên bản scan/ })).toBeNull();
    expect(fetchMock.mock.calls.every(([, options]) => !options?.method || options.method === 'GET')).toBe(true);
  });

  it('chọn hợp đồng đủ điều kiện, lưu nháp và mở biên bản vừa lưu', async () => {
    const signed = makeContract();
    const completed = makeContract({ id: OTHER_CONTRACT_ID, contractNumber: 'HD-DA-BAN-GIAO' });
    const unsigned = makeContract({ id: 'unsigned', contractNumber: 'HD-CHUA-KY', signedAt: null });
    const unpaid = makeContract({ id: 'unpaid', contractNumber: 'HD-CHUA-DU-TIEN', paidAmount: 0 });
    const meta = { page: 1, pageSize: 100, total: 4, totalPages: 1 };
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/contracts')) return Response.json({ data: [signed, completed, unsigned, unpaid], meta });
      if (url.pathname.endsWith(`/contracts/${CONTRACT_ID}`)) return Response.json({ data: signed });
      if (url.pathname.endsWith('/workflow')) return Response.json({ data: { status: 'VERIFIED' } });
      if (url.pathname.endsWith('/vin-reservations/inventory')) {
        return Response.json({ data: [{
          vin: signed.vin, modelId: 1, modelName: 'Toyota Camry', variantId: 2, variantName: '2.5 HEV',
          color: 'Bạc', status: 'RESERVED', pdiStatus: 'PASSED', location: 'Biên Hòa',
          hasActiveReservation: false, hasContract: true, canReserveStockHold: false, canReservePreOrder: false,
        }] });
      }
      if (url.pathname.endsWith(`/contracts/${CONTRACT_ID}/vehicle-handover`) && init?.method === 'POST') {
        return Response.json({ data: makeHandover() }, { status: 201 });
      }
      if (url.pathname.endsWith(`/vehicle-handovers/${HANDOVER_ID}`)) return Response.json({ data: makeHandover() });
      if (url.pathname.endsWith('/vehicle-handovers') && url.searchParams.get('status') === 'COMPLETED') {
        return Response.json({ data: [makeHandover({ contractId: completed.id, status: 'COMPLETED' })], meta });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/staff/sales/vehicle-handovers/new']}>
          <Routes>
            <Route path="/staff/sales/vehicle-handovers/new" element={<VehicleHandoverDetailPage />} />
            <Route path="/staff/sales/vehicle-handovers/:handoverId" element={<VehicleHandoverDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const select = await screen.findByRole('combobox', { name: 'Chọn hợp đồng' });
    expect(within(select).getAllByRole('option').map((option) => option.getAttribute('value'))).toEqual(['', CONTRACT_ID]);
    fireEvent.change(select, { target: { value: CONTRACT_ID } });
    expect(await screen.findByRole('heading', { name: 'Thông tin xe và hợp đồng' })).toBeTruthy();
    expect(screen.getByText('Nguyễn Văn A')).toBeTruthy();
    expect(await screen.findByText('Toyota Camry')).toBeTruthy();
    expect(screen.getByText('2.5 HEV')).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    fireEvent.change(screen.getByLabelText('Ngày giờ bàn giao'), { target: { value: '2026-12-25T14:30' } });
    fireEvent.change(screen.getByLabelText('Địa điểm giao xe'), { target: { value: 'Showroom Biên Hòa' } });
    fireEvent.change(screen.getByLabelText('Nhóm hồ sơ xe'), { target: { value: 'UNREGISTERED' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hóa đơn mua xe · Bản chính' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Quà tặng khuyến mãi' }), { target: { value: 'Thảm sàn' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByRole('heading', { name: 'Biên bản bàn giao xe' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Sửa nháp' })).toBeTruthy();
    const headerActions = within(screen.getByRole('link', { name: 'Danh sách bàn giao' }).parentElement!);
    expect(headerActions.getByRole('button', { name: 'In biên bản bàn giao' })).toBeTruthy();
    expect(headerActions.getByRole('button', { name: 'Tải bản scan đã ký' })).toBeTruthy();
    expect(within(screen.getByRole('table', { name: 'Phụ kiện bàn giao' })).getByText('Không có phụ kiện bàn giao')).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    const body = JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]?.body));
    expect(body).not.toHaveProperty('customerSignatureUrl');
    expect(body).not.toHaveProperty('deliveryLocation');
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith(`/vehicle-handovers/${HANDOVER_ID}`))).toBe(true);
    vi.spyOn(window, 'print').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'In biên bản bàn giao' }));
    const sheet = within(document.getElementById('vehicle-handover-print-sheet')!);
    expect(sheet.getByText(/Showroom Biên Hòa/)).toBeTruthy();
    expect(sheet.getByText('Thảm sàn')).toBeTruthy();
    expect(sheet.getByText('Hóa đơn mua xe').closest('tr')?.textContent).toContain('✓');
    expect(sheet.getByText('Không có phụ kiện bàn giao')).toBeTruthy();
  });

  it('liệt kê phụ kiện theo yêu cầu Workshop, lưu xác nhận và đưa đúng dấu kiểm vào bản in', async () => {
    const previous = { key: 'ngoaiThat', passed: true, note: 'Giữ nguyên ghi chú' };
    let handover = makeHandover({ checklistResult: [previous] });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) {
        return Response.json({ data: [{
          id: 'workshop-request', contractId: CONTRACT_ID, requestVersion: 1, controlState: 'SUBMITTED',
          handoverGateSatisfied: true, items: [{
            salesItemId: 'camera-line', itemName: 'Camera hành trình', partNumber: 'PK-CAM', quantityRequested: 2,
          }],
        }] });
      }
      if (url.endsWith(`/vehicle-handovers/${HANDOVER_ID}`) && init?.method === 'PATCH') {
        handover = { ...handover, ...JSON.parse(String(init.body)) };
        return Response.json({ data: handover });
      }
      return Response.json({ data: url.includes('/vehicle-handovers') ? [handover] : [] });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderHandover();

    const accessoryTable = within(await screen.findByRole('table', { name: 'Phụ kiện bàn giao' }));
    expect(await accessoryTable.findByText('Camera hành trình')).toBeTruthy();
    expect(accessoryTable.getByText('PK-CAM')).toBeTruthy();
    expect(accessoryTable.getByText('2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sửa nháp' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Camera hành trình · PK-CAM' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Đã cập nhật bản nháp biên bản bàn giao.')).toBeTruthy();
    expect(handover.checklistResult).toEqual([
      previous, { key: 'accessory:camera-line:2', label: 'Camera hành trình', passed: true },
    ]);
    const savedTable = within(screen.getByRole('table', { name: 'Phụ kiện bàn giao' }));
    expect(savedTable.getByLabelText('Đã xác nhận').textContent).toBe('✓');
    expect(within(screen.getByRole('table', { name: 'Tình trạng xe' })).queryByText('Camera hành trình')).toBeNull();

    vi.spyOn(window, 'print').mockImplementation(() => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'In biên bản bàn giao' }));
    const sheet = within(document.getElementById('vehicle-handover-print-sheet')!);
    expect(sheet.getByText('Camera hành trình').closest('tr')?.textContent).toContain('✓');
  });

  it('đổi liên kết tóm tắt từ tạo biên bản sang mở đúng biên bản khi đã có nháp', async () => {
    let existing: HandoverResponse[] = [];
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ data: existing })));
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ContractHandoverSummary contract={makeContract()} workflowStatus="VERIFIED" canOpen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect((await screen.findByRole('link', { name: 'Tạo bàn giao xe' })).getAttribute('href'))
      .toBe(`/staff/sales/vehicle-handovers/new?contractId=${CONTRACT_ID}`);
    expect(screen.queryByLabelText('Ngày giờ bàn giao')).toBeNull();

    existing = [makeHandover()];
    await queryClient.invalidateQueries({ queryKey: ['sales', 'vehicle-handovers'] });
    expect((await screen.findByRole('link', { name: 'Mở biên bản bàn giao' })).getAttribute('href'))
      .toBe(`/staff/sales/vehicle-handovers/${HANDOVER_ID}`);
  });

  it('in A4 từ biên bản hoàn tất và khóa thao tác ghi', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const completed = makeHandover({
      status: 'COMPLETED',
      checklistResult: { ngoaiThat: true, qaMarker: 'QA-handover-signed-test' },
    });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockImplementation(async (input) =>
      Response.json({ data: String(input).includes('/vehicle-handovers') ? [completed] : [] }),
    ));
    renderHandover(makeContract({
      printSupplement: {
        sellerName: 'Mekong Auto', sellerRepresentative: 'Trần Văn B',
        companyName: 'Công ty An Phú', companyRepresentative: 'Lê Văn C', companyTaxCode: '1234567890',
      },
    }));

    const printButton = await screen.findByRole('button', { name: 'In biên bản bàn giao' });
    const checklist = screen.getByRole('table', { name: 'Tình trạng xe' });
    expect(within(checklist).getByText(/Ngoại thất, sơn xe/)).toBeTruthy();
    expect(within(checklist).getAllByLabelText('Ô đánh dấu xác nhận')).toHaveLength(1);
    expect(within(checklist).queryByText('✓')).toBeNull();
    expect(within(checklist).queryByText(/qaMarker|QA-handover-signed-test/)).toBeNull();
    fireEvent.click(printButton);
    expect(print).toHaveBeenCalledOnce();
    const sheet = document.getElementById('vehicle-handover-print-sheet')!;
    expect(within(sheet).getByText(/Ngoại thất, sơn xe/)).toBeTruthy();
    expect(within(within(sheet).getByRole('table', { name: 'Tình trạng xe', hidden: true })).getAllByLabelText('Ô đánh dấu xác nhận')).toHaveLength(1);
    expect(sheet.textContent).not.toMatch(/qaMarker|QA-handover-signed-test/);
    expect(within(sheet).getByText(makeContract().contractNumber)).toBeTruthy();
    expect(within(sheet).getByText('12 km')).toBeTruthy();
    expect(within(sheet).getAllByRole('heading', { level: 2, hidden: true })).toHaveLength(8);
    expect(within(sheet).getByText(/Công ty An Phú/)).toBeTruthy();
    expect(within(sheet).getByText(/Lê Văn C/)).toBeTruthy();
    expect(within(sheet).getByText(/Trần Văn B/)).toBeTruthy();
    expect(sheet.querySelector('style')?.textContent).toContain('size: A4');
    fireEvent(window, new Event('afterprint'));
    expect(document.getElementById('vehicle-handover-print-sheet')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sửa nháp' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hoàn tất bàn giao' })).toBeNull();
  });

  it('chặn hoàn tất trước khi nộp scan và tải lại bản đã ký sau khi hoàn tất', async () => {
    let row = makeHandover({ latestSignedDocument: null });
    const file = new File(['%PDF-1.7\n%%EOF'], 'bien-ban.pdf', { type: 'application/pdf' });
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/signed-document')) {
        if (init?.method === 'POST') {
          expect((init.body as FormData).get('file')).toMatchObject({ name: 'bien-ban.pdf', type: 'application/pdf' });
          expect(new Headers(init.headers).get('Authorization')).toBe('Bearer valid.jwt.token');
          row = { ...row, latestSignedDocument: SCAN };
          return Response.json({ data: SCAN }, { status: 201 });
        }
        return new Response('%PDF-1.7\n%%EOF', { headers: { 'Content-Type': 'application/pdf' } });
      }
      if (path.endsWith('/complete')) {
        row = { ...row, status: 'COMPLETED' };
        return Response.json({ data: row });
      }
      return Response.json({ data: path.endsWith('/vehicle-handovers') ? [row] : [] });
    });
    const createObjectURL = vi.fn().mockReturnValue('blob:http://localhost/scan');
    const revokeObjectURL = vi.fn();
    const NativeURL = URL;
    vi.stubGlobal('URL', class extends NativeURL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', fetchMock);
    renderHandover();

    const complete = await screen.findByRole<HTMLButtonElement>('button', { name: 'Hoàn tất bàn giao' });
    expect(complete.disabled).toBe(true);
    expect(screen.getByText('Cần nộp bản scan đã ký trước khi hoàn tất bàn giao.')).toBeTruthy();
    fireEvent.click(complete);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/complete'))).toBe(false);

    const picker = screen.getByLabelText(/Chọn bản scan đã ký/);
    expect(picker).toHaveProperty('multiple', true);
    fireEvent.change(picker, { target: { files: [new File(['file'], 'wrong.txt', { type: 'text/plain' })] } });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Tải lên bản scan' }).disabled).toBe(true);
    expect(screen.getByText('Chỉ nhận file PDF, JPG hoặc PNG.')).toBeTruthy();
    fireEvent.change(picker, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Tải lên bản scan' }));
    await waitFor(() => expect(complete.disabled).toBe(false), { timeout: 3000 });
    expect(screen.getByText(/Đã nộp bản scan/)).toBeTruthy();
    fireEvent.click(complete);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }));
    expect(await screen.findByText('Đã hoàn tất bàn giao')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tải lên bản scan' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xem bản scan' }));
    const preview = within(await screen.findByRole('dialog'));
    expect(preview.getByTitle('Bản scan PDF').getAttribute('src')).toBe('blob:http://localhost/scan');
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
    fireEvent.click(preview.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/scan');
    fireEvent.click(screen.getByRole('button', { name: 'Tải bản scan đã ký' }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(2), { timeout: 3000 });
    const request = fetchMock.mock.calls.find(([input, init]) => String(input).endsWith('/signed-document') && !init?.method);
    expect(new Headers(request?.[1]?.headers).get('Authorization')).toBe('Bearer valid.jwt.token');
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledTimes(2), { timeout: 3000 });
  });

  it('tạo nháp thành công khi không có nghĩa vụ phụ kiện và sửa nháp vẫn giữ nguyên checklist cũ', async () => {
    let createdPayload: Record<string, unknown> | null = null;
    let updatedPayload: Record<string, unknown> | null = null;
    let currentHandover: HandoverResponse | null = null;

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) {
        return Response.json({ data: [] });
      }
      if (url.includes(`/contracts/${CONTRACT_ID}/vehicle-handover`) && init?.method === 'POST') {
        createdPayload = JSON.parse(String(init.body)) as Record<string, unknown>;
        currentHandover = makeHandover({
          checklistResult: {
            customWorkshopNote: 'Giữ nguyên ghi chú cũ',
            ...(createdPayload.checklistResult as Record<string, unknown>),
          },
          odometerReading: Number(createdPayload.odometerReading),
        });
        return Response.json({ data: currentHandover }, { status: 201 });
      }
      if (url.includes(`/vehicle-handovers/${HANDOVER_ID}`) && init?.method === 'PATCH') {
        updatedPayload = JSON.parse(String(init.body)) as Record<string, unknown>;
        currentHandover = makeHandover({
          checklistResult: updatedPayload.checklistResult as Record<string, unknown>,
          odometerReading: Number(updatedPayload.odometerReading),
        });
        return Response.json({ data: currentHandover });
      }
      if (url.includes('/vehicle-handovers')) {
        return Response.json({
          data: currentHandover ? [currentHandover] : [],
          meta: { page: 1, pageSize: 1, total: currentHandover ? 1 : 0, totalPages: 1 },
        });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderHandover();

    expect(await screen.findByText('Không có yêu cầu phụ kiện')).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: /Tạo biên bản bàn giao/i }));

    // Checklist mặc định không tự đánh dấu đạt
    const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(checkboxes.every((c) => !c.checked)).toBe(true);

    fireEvent.change(screen.getByLabelText('Ngày giờ bàn giao'), {
      target: { value: '2026-12-25T14:30' },
    });
    fireEvent.change(screen.getByLabelText('Số km Odometer'), {
      target: { value: '15' },
    });
    fireEvent.click(checkboxes[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

    expect(await screen.findByText('Đã tạo bản nháp biên bản bàn giao.')).toBeDefined();
    expect(createdPayload).toMatchObject({
      handoverDate: '2026-12-25T14:30:00+07:00',
      odometerReading: 15,
    });

    // Sửa nháp giữ dữ liệu cũ (gắn thêm customWorkshopNote vào currentHandover để kiểm chứng bảo toàn)
    currentHandover = makeHandover({ odometerReading: 15 });
    fireEvent.click(screen.getByRole('button', { name: /Sửa nháp/i }));
    fireEvent.change(screen.getByLabelText('Số km Odometer'), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

    expect(await screen.findByText('Đã cập nhật bản nháp biên bản bàn giao.')).toBeDefined();
    expect(updatedPayload).toEqual({ odometerReading: 20 });
  });

  it('khóa hoàn tất khi đã thanh toán đủ nhưng chưa xác minh chữ ký và hiển thị đủ bốn điều kiện', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) return Response.json({ data: [] });
      return Response.json({ data: [makeHandover()], meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const unsigned = makeContract({ signedAt: null, pdiPassedSnapshot: false });
    const { rerender, queryClient } = renderHandover(unsigned);
    const table = within(screen.getByRole('table', { name: 'Điều kiện bàn giao' }));
    expect(table.getAllByRole('row')).toHaveLength(4);
    const signed = within(table.getByRole('row', { name: /Hợp đồng đã ký & xác minh/i }));
    const paid = within(table.getByRole('row', { name: /Thanh toán đủ 100%/i }));
    const accessories = within(table.getByRole('row', { name: /Phụ kiện trước bàn giao/i }));
    const pdi = within(table.getByRole('row', { name: /Kiểm tra PDI xe/i }));
    expect(signed.getByText('Chưa đạt')).toBeDefined();
    const reason = signed.getByText('Hợp đồng chưa được ký và xác minh bản scan (VERIFIED).');
    expect(paid.getByText('Đạt')).toBeDefined();
    expect(paid.getByText('Đã thanh toán đủ (FULLY_PAID)')).toBeDefined();
    expect(await accessories.findByText('Không có yêu cầu phụ kiện')).toBeDefined();
    expect(pdi.getByText('Kiểm tra đạt PDI từ Vehicle khi bấm hoàn tất')).toBeDefined();

    const complete = await screen.findByRole<HTMLButtonElement>('button', { name: 'Hoàn tất bàn giao' });
    expect(complete.disabled).toBe(true);
    expect(complete.getAttribute('aria-describedby')).toBe(reason.id);
    fireEvent.click(complete);
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover contract={makeContract({ pdiPassedSnapshot: false })} accessToken="valid.jwt.token" />
      </QueryClientProvider>,
    );
    expect(complete.disabled).toBe(false);
    fireEvent.click(complete);
    expect(screen.getByRole('dialog')).toBeDefined();

    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover contract={unsigned} accessToken="valid.jwt.token" />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(complete.disabled).toBe(true);
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/complete') && init?.method === 'POST')).toBe(false);
  });

  it('hiển thị cần kiểm tra khi hợp đồng có phụ kiện nhưng chưa có yêu cầu Workshop hiệu lực', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockImplementation(async (input) => {
      if (String(input).includes('/accessory-installations')) return Response.json({ data: [] });
      return Response.json({ data: [makeHandover()], meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 } });
    }));
    renderHandover(makeContract({ items: [{
      id: 'accessory-line', itemType: 'ACCESSORY', itemName: 'Phụ kiện theo hợp đồng',
      quantity: 1, unitPrice: 1000000, discountAmount: 0, lineTotal: 1000000, promotionId: null,
    }] }));

    const table = within(screen.getByRole('table', { name: 'Điều kiện bàn giao' }));
    const row = within(await table.findByRole('row', { name: /Phụ kiện trước bàn giao.*Cần kiểm tra/i }));
    expect(row.getByText('Hợp đồng có phụ kiện nhưng chưa có yêu cầu hiệu lực.')).toBeDefined();
    expect(row.queryByText('Không có yêu cầu phụ kiện')).toBeNull();
  });

  it('hoàn tất thành công kể cả khi pdiPassedSnapshot=false và chuyển sang COMPLETED chỉ đọc, chống double-click', async () => {
    let completeCalls = 0;
    let resolveComplete!: (value: Response) => void;
    let draft = makeHandover({ status: 'DRAFT' });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) return Response.json({ data: [] });
      if (url.includes(`/vehicle-handovers/${HANDOVER_ID}/complete`) && init?.method === 'POST') {
        completeCalls += 1;
        draft = makeHandover({ status: 'COMPLETED' });
        return new Promise<Response>((resolve) => {
          resolveComplete = resolve;
        });
      }
      if (url.includes('/vehicle-handovers')) {
        return Response.json({ data: [draft], meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 } });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderHandover(makeContract({ pdiPassedSnapshot: false }));

    expect(
      await screen.findByText('Kiểm tra đạt PDI từ Vehicle khi bấm hoàn tất'),
    ).toBeDefined();

    fireEvent.click(await screen.findByRole('button', { name: /Hoàn tất bàn giao/i }));
    expect(screen.getByText('Xác nhận hoàn tất bàn giao xe')).toBeDefined();
    expect(within(screen.getByRole('dialog')).getByText('HDMB-2026-0001')).toBeDefined();

    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận hoàn tất' }) as HTMLButtonElement;
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(completeCalls).toBe(1));
    expect(confirmBtn.disabled).toBe(true);

    resolveComplete(Response.json({ data: draft }));

    expect(await screen.findByText('Đã hoàn tất bàn giao xe thành công.')).toBeDefined();
    expect(await screen.findByText('Đã hoàn tất bàn giao')).toBeDefined();
    expect(screen.getByText('PDI đã được xác nhận khi hoàn tất biên bản.')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Sửa nháp/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Hoàn tất bàn giao/i })).toBeNull();
  });

  it('hiển thị rõ lỗi nghiệp vụ phụ kiện, PDI, chưa thanh toán đủ và hướng dẫn kiểm tra phụ kiện', async () => {
    let errorCode = 'HANDOVER_ACCESSORIES_NOT_READY';

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) return Response.json({ data: [] });
      if (url.includes(`/vehicle-handovers/${HANDOVER_ID}/complete`) && init?.method === 'POST') {
        return Response.json({ code: errorCode, message: 'Blocked' }, { status: 422 });
      }
      if (url.includes('/vehicle-handovers')) {
        return Response.json({
          data: [makeHandover({ status: 'DRAFT' })],
          meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 },
        });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderHandover();

    // 1. HANDOVER_ACCESSORIES_NOT_READY
    fireEvent.click(await screen.findByRole('button', { name: /Hoàn tất bàn giao/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }));
    expect(
      await screen.findByText(/Phụ kiện trước bàn giao chưa hoàn tất xác nhận/i),
    ).toBeDefined();
    expect(screen.getByText(/Vui lòng kiểm tra lại khối/i)).toBeDefined();

    // 2. HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED
    errorCode = 'HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED';
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất bàn giao/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }));
    expect(
      await screen.findByText(/Hợp đồng còn nghĩa vụ phụ kiện bắt buộc chưa được đáp ứng/i),
    ).toBeDefined();

    // 3. HANDOVER_PDI_NOT_PASSED
    errorCode = 'HANDOVER_PDI_NOT_PASSED';
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất bàn giao/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }));
    expect(await screen.findByText(/Xe chưa đạt kết quả kiểm tra PDI/i)).toBeDefined();

    // 4. Hợp đồng chưa thanh toán đủ -> khóa nút tạo/hoàn tất
    cleanup();
    renderHandover(makeContract({ contractStatus: 'DEPOSITED', paidAmount: 200000000 }));
    expect(
      await screen.findByText(/Chưa thanh toán đủ \(cần FULLY_PAID\)/i),
    ).toBeDefined();
    expect(
      ((await screen.findByRole('button', { name: /Hoàn tất bàn giao/i })) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it.each([
    ['GENERAL_MANAGER', true],
    ['FINANCE_CASHIER', false],
    ['CAR_SALES_STAFF', true],
  ])('%s không có quyền ghi chỉ có thể tải lại biên bản', async (role, hasDraft) => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      if (String(input).includes('/accessory-installations')) return Response.json({ data: [] });
      return Response.json({ data: hasDraft ? [makeHandover()] : [], meta: { page: 1, pageSize: 1, total: Number(hasDraft), totalPages: 1 } });
    });
    vi.stubGlobal('fetch', fetchMock);
    authState.user = { id: 'staff-not-owner', roles: [role] };
    renderHandover();
    expect(await screen.findByText(/Chế độ chỉ đọc/i)).toBeDefined();
    expect(await screen.findByText(hasDraft ? 'Bản nháp' : 'Chưa có biên bản bàn giao cho hợp đồng này.')).toBeDefined();
    const reload = screen.getByRole<HTMLButtonElement>('button', { name: 'Tải lại biên bản' });
    expect(screen.getAllByRole('button')).toEqual([reload]);

    fireEvent.click(reload);
    await waitFor(() => expect(fetchMock.mock.calls.filter(([url]) => String(url).includes('/vehicle-handovers'))).toHaveLength(2));
    expect(fetchMock.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('xử lý timeout khi hoàn tất bằng cách đọc lại trạng thái thực tế và không lẫn dữ liệu khi đổi hợp đồng', async () => {
    let getHandoverCalls = 0;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) return Response.json({ data: [] });
      if (url.includes(`/vehicle-handovers/${HANDOVER_ID}/complete`) && init?.method === 'POST') {
        const abortErr = new Error('Timeout');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      if (url.includes(`contractId=${OTHER_CONTRACT_ID}`)) {
        return Response.json({
          data: [
            makeHandover({
              id: '88888888-8888-4888-8888-888888888888',
              contractId: OTHER_CONTRACT_ID,
              vin: 'VIN-KHAC-0002',
              status: 'DRAFT',
            }),
          ],
          meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 },
        });
      }
      if (url.includes('/vehicle-handovers')) {
        getHandoverCalls += 1;
        return Response.json({
          data: [makeHandover({ status: getHandoverCalls >= 2 ? 'COMPLETED' : 'DRAFT' })],
          meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 },
        });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender, queryClient } = renderHandover();

    fireEvent.click(await screen.findByRole('button', { name: /Hoàn tất bàn giao/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hoàn tất' }));

    // Sau timeout -> tự GET lại và xác nhận đã COMPLETED trên server
    expect(
      await screen.findByText('Biên bản đã được xác nhận hoàn tất bàn giao trên hệ thống.'),
    ).toBeDefined();
    expect(await screen.findByText('Đã hoàn tất bàn giao')).toBeDefined();

    // Đổi sang hợp đồng khác -> không hiện trạng thái COMPLETED hay thông báo của hợp đồng trước
    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover
          contract={makeContract({
            id: OTHER_CONTRACT_ID,
            contractNumber: 'HDMB-2026-0002',
            vin: 'VIN-KHAC-0002',
          })}
          accessToken="valid.jwt.token"
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('VIN: VIN-KHAC-0002')).toBeDefined();
    expect(screen.queryByText('Đã hoàn tất bàn giao')).toBeNull();
    expect(
      screen.queryByText('Biên bản đã được xác nhận hoàn tất bàn giao trên hệ thống.'),
    ).toBeNull();
  });

  it('P0.1: sửa số km chỉ gửi odometerReading trong PATCH, không gửi khi không đổi và bảo toàn checklist dạng array kèm metadata', async () => {
    const patchPayloads: Array<Record<string, unknown>> = [];
    const arrayChecklist = [
      { key: 'ngoaiThat', label: 'Ngoại thất, sơn xe & kính đạt yêu cầu', passed: true, note: 'Đã kiểm tra' },
      { key: 'customItem', label: 'Hạng mục riêng', passed: true, inspector: 'KTV-01' },
    ];
    let current = makeHandover({
      odometerReading: 12,
      checklistResult: arrayChecklist,
    });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) return Response.json({ data: [] });
      if (url.includes(`/vehicle-handovers/${HANDOVER_ID}`) && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        patchPayloads.push(body);
        current = makeHandover({
          ...current,
          ...(body.odometerReading !== undefined ? { odometerReading: Number(body.odometerReading) } : {}),
          ...(body.checklistResult !== undefined
            ? { checklistResult: body.checklistResult as HandoverResponse['checklistResult'] }
            : {}),
        });
        return Response.json({ data: current });
      }
      return Response.json({ data: [current], meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 } });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderHandover();

    // Mở sửa nháp, không đổi gì -> không gửi PATCH
    fireEvent.click(await screen.findByRole('button', { name: /Sửa nháp/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Không có thay đổi nào để cập nhật.')).toBeDefined();
    expect(patchPayloads).toHaveLength(0);

    // Chỉ sửa số km -> PATCH chỉ chứa odometerReading
    fireEvent.change(screen.getByLabelText('Số km Odometer'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Đã cập nhật bản nháp biên bản bàn giao.')).toBeDefined();
    expect(patchPayloads).toHaveLength(1);
    expect(patchPayloads[0]).toEqual({ odometerReading: 25 });

    // Mở lại sửa nháp và tick thêm 1 mục trên checklist dạng array -> giữ nguyên metadata & các phần tử cũ
    fireEvent.click(await screen.findByRole('button', { name: /Sửa nháp/i }));
    const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(checkboxes[0]!.checked).toBe(true);
    fireEvent.click(checkboxes[4]!); // huongDanSuDung
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Đã cập nhật bản nháp biên bản bàn giao.')).toBeDefined();
    expect(patchPayloads).toHaveLength(2);
    const patchedChecklist = patchPayloads[1]!.checklistResult as Array<Record<string, unknown>>;
    expect(patchedChecklist[0]).toEqual(arrayChecklist[0]);
    expect(patchedChecklist[1]).toEqual(arrayChecklist[1]);
    expect(patchedChecklist[2]).toMatchObject({ key: 'huongDanSuDung', passed: true });
  });

  it('P0.2: xử lý CREATE timeout -> GET trả DRAFT, CREATE 409 -> đọc lại, PATCH timeout đối chiếu, và GET đối chiếu lỗi khóa gửi lặp', async () => {
    let phase: 'create_timeout' | 'create_409' | 'patch_timeout_ok' | 'reconcile_fail' = 'create_timeout';
    let currentHandover: HandoverResponse | null = null;
    let createCalls = 0;

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) return Response.json({ data: [] });
      if (url.includes(`/contracts/${CONTRACT_ID}/vehicle-handover`) && init?.method === 'POST') {
        createCalls += 1;
        if (phase === 'create_timeout') {
          currentHandover = makeHandover({ status: 'DRAFT' });
          const err = new Error('Timeout');
          err.name = 'AbortError';
          throw err;
        }
        if (phase === 'create_409') {
          currentHandover = makeHandover({ status: 'DRAFT' });
          return Response.json({ code: 'HANDOVER_ALREADY_EXISTS', message: 'Exists' }, { status: 409 });
        }
      }
      if (url.includes(`/vehicle-handovers/${HANDOVER_ID}`) && init?.method === 'PATCH') {
        currentHandover = makeHandover({ odometerReading: 88 });
        const err = new Error('Timeout');
        err.name = 'AbortError';
        throw err;
      }
      if (url.includes('/vehicle-handovers')) {
        if (phase === 'reconcile_fail') {
          return Response.json({ message: 'Server error' }, { status: 500 });
        }
        return Response.json({
          data: currentHandover ? [currentHandover] : [],
          meta: { page: 1, pageSize: 1, total: currentHandover ? 1 : 0, totalPages: 1 },
        });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. CREATE timeout -> GET trả DRAFT -> đóng form và hiển thị DRAFT
    const { rerender, queryClient } = renderHandover();
    fireEvent.click(await screen.findByRole('button', { name: /Tạo biên bản bàn giao/i }));
    fireEvent.change(screen.getByLabelText('Ngày giờ bàn giao'), { target: { value: '2026-12-25T14:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));

    expect(await screen.findByText('Hệ thống đã ghi nhận bản nháp biên bản bàn giao.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Lưu bản nháp' })).toBeNull();
    expect(createCalls).toBe(1);

    // 2. PATCH timeout -> đối chiếu dữ liệu server khớp -> xác nhận đã cập nhật
    phase = 'patch_timeout_ok';
    fireEvent.click(screen.getByRole('button', { name: /Sửa nháp/i }));
    fireEvent.change(screen.getByLabelText('Số km Odometer'), { target: { value: '88' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(
      await screen.findByText('Đã đối chiếu và xác nhận bản nháp đã được cập nhật trên hệ thống.'),
    ).toBeDefined();

    // 3. GET đối chiếu thất bại -> giữ trạng thái chưa xác định và khóa nút gửi lặp
    phase = 'reconcile_fail';
    fireEvent.click(screen.getByRole('button', { name: /Sửa nháp/i }));
    fireEvent.change(screen.getByLabelText('Số km Odometer'), { target: { value: '99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(
      await screen.findByText(/Không thể đối chiếu trạng thái biên bản sau lỗi mạng\/timeout/i),
    ).toBeDefined();
    expect(screen.getByRole('button', { name: 'Đối chiếu lại' })).toBeDefined();

    // 4. CREATE 409 HANDOVER_ALREADY_EXISTS -> đọc lại biên bản hiện có
    cleanup();
    phase = 'create_409';
    currentHandover = null;
    renderHandover();
    fireEvent.click(await screen.findByRole('button', { name: /Tạo biên bản bàn giao/i }));
    fireEvent.change(screen.getByLabelText('Ngày giờ bàn giao'), { target: { value: '2026-12-25T14:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Đã tải lại bản nháp biên bản bàn giao hiện có.')).toBeDefined();
    expect(rerender).toBeDefined();
    expect(queryClient).toBeDefined();
  });

  it('P1: khóa hoàn tất khi WAITING_PARTS / QC FAILED / API phụ kiện lỗi, ưu tiên yêu cầu hiệu lực thay vì đã hủy, và kiểm tra lại khi modal đang mở', async () => {
    let accMode: 'error' | 'cancelled_plus_active' | 'waiting_parts' = 'error';

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) {
        if (accMode === 'error') {
          return Response.json({ message: 'Acc unavailable' }, { status: 503 });
        }
        if (accMode === 'waiting_parts') {
          return Response.json({
            data: [
              {
                id: 'acc-1',
                contractId: CONTRACT_ID,
                requestVersion: 1,
                controlState: 'SUBMITTED',
                handoverGateSatisfied: false,
                workshopConfirmation: { status: 'CONFIRMED' },
                workshopExecutionStatus: 'WAITING_PARTS',
                qcStatus: 'FAILED',
                updatedAt: '2026-12-25T08:00:00Z',
              },
            ],
          });
        }
        // Yêu cầu đã hủy đứng trước yêu cầu đang hiệu lực đã đạt
        return Response.json({
          data: [
            {
              id: 'acc-cancelled',
              contractId: CONTRACT_ID,
              requestVersion: 1,
              controlState: 'CANCELLED',
              handoverGateSatisfied: false,
              updatedAt: '2026-12-25T07:00:00Z',
            },
            {
              id: 'acc-active',
              contractId: CONTRACT_ID,
              requestVersion: 2,
              controlState: 'SUBMITTED',
              handoverGateSatisfied: true,
              workshopConfirmation: { status: 'CONFIRMED' },
              workshopExecutionStatus: 'COMPLETED',
              qcStatus: 'PASSED',
              updatedAt: '2026-12-25T09:00:00Z',
            },
          ],
        });
      }
      return Response.json({
        data: [makeHandover({ status: 'DRAFT' })],
        meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender, queryClient } = renderHandover();

    // 1. API phụ kiện lỗi -> không hiển thị danh sách rỗng, có nút Thử tải lại phụ kiện và khóa Hoàn tất
    expect(await screen.findByText('Không tải được dữ liệu phụ kiện')).toBeDefined();
    expect(screen.queryByText('Không có yêu cầu phụ kiện')).toBeNull();
    expect(
      (screen.getByRole('button', { name: /Hoàn tất bàn giao/i }) as HTMLButtonElement).disabled,
    ).toBe(true);

    // 2. WAITING_PARTS / QC FAILED -> khóa Hoàn tất và hiển thị lý do
    accMode = 'waiting_parts';
    fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại phụ kiện' }));
    expect(await screen.findByText('Chưa đủ điều kiện phụ kiện / QC')).toBeDefined();
    expect(screen.getByText(/Chưa có kết quả QC đạt \(FAILED\)/i)).toBeDefined();
    expect(
      (screen.getByRole('button', { name: /Hoàn tất bàn giao/i }) as HTMLButtonElement).disabled,
    ).toBe(true);

    // 3. Yêu cầu đã hủy + yêu cầu đang hiệu lực đạt cùng tồn tại -> chọn yêu cầu đang hiệu lực, mở được modal
    accMode = 'cancelled_plus_active';
    fireEvent.click(screen.getByRole('button', { name: /Tải lại biên bản/i }));
    await queryClient.invalidateQueries({ queryKey: ['sales', 'accessory-installations', CONTRACT_ID] });
    expect(await screen.findByText('Đủ điều kiện phụ kiện & QC')).toBeDefined();
    const completeBtn = screen.getByRole('button', { name: /Hoàn tất bàn giao/i }) as HTMLButtonElement;
    expect(completeBtn.disabled).toBe(false);

    // Mở modal xác nhận rồi đổi trạng thái hợp đồng sang DEPOSITED khi modal đang mở -> nút Xác nhận hoàn tất bị khóa
    fireEvent.click(completeBtn);
    expect(screen.getByText('Xác nhận hoàn tất bàn giao xe')).toBeDefined();
    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover
          contract={makeContract({ contractStatus: 'DEPOSITED', paidAmount: 200000000 })}
          accessToken="valid.jwt.token"
        />
      </QueryClientProvider>,
    );
    expect(
      (screen.getByRole('button', { name: 'Xác nhận hoàn tất' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('regression: tick rồi bỏ tick không gửi PATCH, so sánh checklist object khác thứ tự key sau timeout, và chặn lưu khi mất quyền/mất FULLY_PAID/COMPLETED/GET lỗi', async () => {
    let patchCalls = 0;
    let getMode: 'draft' | 'completed' | 'error' = 'draft';
    let patchShouldTimeout = false;

    const initialChecklist = { ngoaiThat: true, noiThat: false, giayToXe: true, chiaKhoa: true, huongDanSuDung: false };
    // Server trả cùng giá trị nhưng khác thứ tự key (mô phỏng jsonb PostgreSQL)
    const reorderedChecklist = { huongDanSuDung: false, chiaKhoa: true, giayToXe: true, noiThat: true, ngoaiThat: true };

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/accessory-installations')) return Response.json({ data: [] });
      if (url.includes(`/vehicle-handovers/${HANDOVER_ID}`) && init?.method === 'PATCH') {
        patchCalls += 1;
        if (patchShouldTimeout) {
          const err = new Error('Timeout');
          err.name = 'AbortError';
          throw err;
        }
        return Response.json({ data: makeHandover({ checklistResult: initialChecklist }) });
      }
      if (url.includes('/vehicle-handovers')) {
        if (getMode === 'error') {
          return Response.json({ message: 'GET failed' }, { status: 500 });
        }
        if (getMode === 'completed') {
          return Response.json({
            data: [makeHandover({ status: 'COMPLETED', checklistResult: reorderedChecklist })],
            meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 },
          });
        }
        return Response.json({
          data: [makeHandover({ status: 'DRAFT', checklistResult: patchShouldTimeout ? reorderedChecklist : initialChecklist })],
          meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 },
        });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { rerender, queryClient } = renderHandover();

    // 1. Tick rồi bỏ tick quay về ban đầu -> không phát sinh PATCH
    fireEvent.click(await screen.findByRole('button', { name: /Sửa nháp/i }));
    const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    fireEvent.click(checkboxes[1]!); // noiThat: false -> true
    fireEvent.click(checkboxes[1]!); // noiThat: true -> false (về ban đầu)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Không có thay đổi nào để cập nhật.')).toBeDefined();
    expect(patchCalls).toBe(0);

    // 2. PATCH timeout, server trả checklist object cùng giá trị nhưng khác thứ tự key -> khớp và xác nhận thành công
    patchShouldTimeout = true;
    fireEvent.click(checkboxes[1]!); // noiThat: false -> true
    fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(
      await screen.findByText('Đã đối chiếu và xác nhận bản nháp đã được cập nhật trên hệ thống.'),
    ).toBeDefined();
    expect(patchCalls).toBe(1);

    // 3. Mất quyền khi form sửa đang mở -> chuyển sang chỉ đọc, không gửi PATCH
    patchShouldTimeout = false;
    fireEvent.click(screen.getByRole('button', { name: /Sửa nháp/i }));
    fireEvent.change(screen.getByLabelText('Số km Odometer'), { target: { value: '50' } });
    authState.user = { id: 'staff-owner-1', roles: ['GENERAL_MANAGER'] };
    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover contract={makeContract()} accessToken="valid.jwt.token" />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Lưu bản nháp' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sửa nháp' })).toBeNull();
    expect(patchCalls).toBe(1);

    // 4. Hợp đồng không còn FULLY_PAID khi form đang mở -> chặn lưu
    authState.user = { id: 'staff-owner-1', roles: ['CAR_SALES_STAFF'] };
    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover contract={makeContract()} accessToken="valid.jwt.token" />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sửa nháp' }));
    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover
          contract={makeContract({ contractStatus: 'DEPOSITED', paidAmount: 200000000 })}
          accessToken="valid.jwt.token"
        />
      </QueryClientProvider>,
    );
    const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Lưu bản nháp' });
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(screen.getByText(/Cần trạng thái hợp đồng Đã thanh toán đủ/i)).toBeDefined();
    expect(patchCalls).toBe(1);

    // 5. Biên bản chuyển COMPLETED trong lúc đang sửa -> đóng form & 0 PATCH thêm
    getMode = 'completed';
    await queryClient.invalidateQueries({ queryKey: ['sales', 'vehicle-handovers'] });
    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractVehicleHandover contract={makeContract()} accessToken="valid.jwt.token" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Đã hoàn tất bàn giao')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Lưu bản nháp' })).toBeNull();
    expect(patchCalls).toBe(1);

    // 6. GET biên bản lỗi khi cache vẫn còn DRAFT -> ẩn nút Sửa nháp & Hoàn tất bàn giao
    cleanup();
    getMode = 'draft';
    const second = renderHandover();
    expect(await screen.findByRole('button', { name: /Sửa nháp/i })).toBeDefined();
    getMode = 'error';
    fireEvent.click(screen.getByRole('button', { name: /Tải lại biên bản/i }));
    expect(await screen.findByText(/Không tải được biên bản bàn giao/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Sửa nháp/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Hoàn tất bàn giao/i })).toBeNull();
    expect(second.container).toBeDefined();
  });
});
