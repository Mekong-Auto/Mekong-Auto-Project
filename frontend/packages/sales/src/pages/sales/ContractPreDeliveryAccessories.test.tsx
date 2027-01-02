/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ContractPreDeliveryAccessories } from './ContractPreDeliveryAccessories';
import { saveQuotationAccessories } from '../../features/sales/lib/quotation-accessories';
import type { PreDeliveryAccessoryResponse } from '../../features/sales/services/pre-delivery-accessories';

const CONTRACT_ID = '11111111-1111-4111-8111-111111111111';
const REQUEST_ID = '22222222-2222-4222-8222-222222222222';

function makeRecord(overrides: Partial<PreDeliveryAccessoryResponse> = {}): PreDeliveryAccessoryResponse {
  return {
    id: REQUEST_ID,
    contractId: CONTRACT_ID,
    salesCustomerId: '33333333-3333-4333-8333-333333333333',
    ownerSalesStaffId: '44444444-4444-4444-8444-444444444444',
    vin: 'RL4BY9F38T0001001',
    vehicleModelId: 1,
    vehicleVariantId: 1,
    requestVersion: 1,
    revision: 0,
    workItemsHash: 'hash-1',
    controlState: 'DRAFT',
    submitOperationId: null,
    cancelOperationId: null,
    desiredCompletionAt: null,
    agreementReference: 'HD-2026-0001-PK',
    agreementMetadata: null,
    notes: 'Lắp trước khi giao xe',
    lastEventSequence: 0,
    workshopConfirmation: null,
    sourcedPricing: null,
    workshopExecutionStatus: null,
    mandatoryItemsCompleted: null,
    qcStatus: null,
    jobCardId: null,
    qcInspectionId: null,
    verifiedVersion: null,
    verifiedWorkItemsHash: null,
    workshopCompletedAt: null,
    qcInspectedAt: null,
    workshopCancellation: null,
    handoverGateSatisfied: false,
    createdAt: '2026-12-24T10:00:00Z',
    updatedAt: '2026-12-24T10:00:00Z',
    items: [
      {
        salesItemId: '55555555-5555-4555-8555-555555555555',
        partNumber: 'PK-CAM-01',
        itemName: 'Camera hành trình',
        quantityRequested: 1,
        mandatoryBeforeHandover: true,
      },
    ],
    ...overrides,
  };
}

function renderComponent(canWrite = true, quotationId?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ContractPreDeliveryAccessories
        contractId={CONTRACT_ID}
        contractNumber="HD-2026-0001"
        quotationId={quotationId}
        accessToken="valid.jwt.token"
        canWrite={canWrite}
        contractCancelled={false}
      />
    </QueryClientProvider>,
  );
}

describe('ContractPreDeliveryAccessories', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('điền phụ kiện từ đúng báo giá và gửi số lượng đã chỉnh khi lưu nháp', async () => {
    saveQuotationAccessories('quote-linked', 2500000, [
      { partId: 'cam', partNumber: 'PK-CAM-01', itemName: 'Camera hành trình', unitPrice: 1250000, unit: 'Bộ', quantity: 2 },
    ]);
    saveQuotationAccessories('quote-other', 500000, [
      { partId: 'other', partNumber: 'PK-KHAC', itemName: 'Phụ kiện của báo giá khác', unitPrice: 500000, unit: 'Bộ', quantity: 1 },
    ]);
    const create = vi.fn();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      if (init?.method === 'POST') {
        create(JSON.parse(String(init.body)));
        return Response.json({ data: makeRecord() }, { status: 201 });
      }
      return Response.json({ data: String(input).includes('/api/v1/parts') ? { content: [] } : [] });
    }));
    renderComponent(true, 'quote-linked');

    fireEvent.click(await screen.findByRole('button', { name: 'Tạo yêu cầu phụ kiện' }));
    expect(screen.getByLabelText('Mã SKU dòng 1')).toHaveProperty('value', 'PK-CAM-01');
    expect(screen.getByLabelText('Tên phụ kiện dòng 1')).toHaveProperty('value', 'Camera hành trình');
    const quantity = screen.getByLabelText('Số lượng dòng 1');
    expect(quantity).toHaveProperty('value', '2');
    expect(screen.queryByLabelText('Mã SKU dòng 2')).toBeNull();
    fireEvent.change(quantity, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({
      items: [expect.objectContaining({ partNumber: 'PK-CAM-01', itemName: 'Camera hành trình', quantityRequested: 3 })],
    })));
  });

  it('chỉ tải danh mục khi mở form, tìm theo tên hoặc SKU và lưu đúng phụ kiện của từng dòng', async () => {
    const camera = { partId: 'camera', partNumber: 'PK-CAM-01', partName: 'Camera hành trình', quantityAvailable: 0 };
    const film = { partId: 'film', partNumber: 'PK-FILM-02', partName: 'Phim cách nhiệt', quantityAvailable: 2 };
    const keywords: string[] = [];
    let savedItems: unknown;

    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/v1/parts') {
        expect(url.searchParams.get('status')).toBe('ACTIVE');
        const keyword = url.searchParams.get('keyword') ?? '';
        keywords.push(keyword);
        const content = [camera, film].filter((part) =>
          part.partName.includes(keyword) || part.partNumber.includes(keyword),
        );
        return Response.json({ data: { content } });
      }
      if (init?.method === 'POST') {
        savedItems = JSON.parse(String(init.body)).items;
        return Response.json({ data: makeRecord() }, { status: 201 });
      }
      return Response.json({ data: [] });
    }));

    renderComponent();
    const createButton = await screen.findByRole('button', { name: /Tạo yêu cầu phụ kiện/i });
    expect(keywords).toEqual([]);
    fireEvent.click(createButton);
    await screen.findByRole('option', { name: 'Camera hành trình · PK-CAM-01' });
    expect(keywords).toEqual(['']);

    const firstSearch = screen.getByRole('searchbox', { name: /SKU dòng 1/ });
    const firstPicker = screen.getByRole('combobox', { name: /danh mục dòng 1/ });
    fireEvent.change(firstSearch, { target: { value: 'Camera' } });
    fireEvent.keyDown(firstSearch, { key: 'Enter' });
    await waitFor(() => expect(keywords).toContain('Camera'));
    await waitFor(() => expect(within(firstPicker).queryByRole('option', { name: /Phim cách nhiệt/ })).toBeNull());
    await within(firstPicker).findByRole('option', { name: 'Camera hành trình · PK-CAM-01' });
    fireEvent.change(firstPicker, { target: { value: camera.partId } });
    expect(screen.getByLabelText('Mã SKU dòng 1')).toHaveProperty('value', camera.partNumber);
    expect(screen.getByLabelText('Tên phụ kiện dòng 1')).toHaveProperty('value', camera.partName);
    expect(savedItems).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm dòng' }));
    const secondSearch = screen.getByRole('searchbox', { name: /SKU dòng 2/ });
    const secondPicker = screen.getByRole('combobox', { name: /danh mục dòng 2/ });
    fireEvent.change(secondSearch, { target: { value: 'PK-KHONG-CO' } });
    await screen.findByText('Không tìm thấy phụ kiện phù hợp trong danh mục.');
    fireEvent.change(secondSearch, { target: { value: 'PK-FILM' } });
    await waitFor(() => expect(keywords).toContain('PK-FILM'));
    await within(secondPicker).findByRole('option', { name: 'Phim cách nhiệt · PK-FILM-02' });
    fireEvent.change(secondPicker, { target: { value: film.partId } });
    fireEvent.change(screen.getByLabelText('Số lượng dòng 2'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));

    await screen.findByText('Đã tạo nháp yêu cầu lắp phụ kiện.');
    expect(savedItems).toEqual([
      { partNumber: camera.partNumber, itemName: camera.partName, quantityRequested: 1, mandatoryBeforeHandover: true },
      { partNumber: film.partNumber, itemName: film.partName, quantityRequested: 2, mandatoryBeforeHandover: true },
    ]);
  });

  it('báo lỗi danh mục trong form sửa, thử tải lại và giữ được mã nhập tay khi lưu', async () => {
    let catalogCalls = 0;
    let savedItems: unknown;
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/v1/parts') {
        catalogCalls += 1;
        if (catalogCalls === 1) return Response.json({ message: 'Unavailable' }, { status: 503 });
        return Response.json({ data: { content: [] } });
      }
      if (init?.method === 'PATCH') {
        savedItems = JSON.parse(String(init.body)).items;
        return Response.json({ data: makeRecord({ revision: 1 }) });
      }
      return Response.json({ data: [makeRecord()] });
    }));

    renderComponent();
    const editButton = await screen.findByRole('button', { name: 'Sửa nháp' });
    expect(catalogCalls).toBe(0);
    fireEvent.click(editButton);
    expect((await screen.findByRole('alert')).textContent).toContain('Không tải được danh mục phụ kiện.');
    expect(screen.getByLabelText('Mã SKU dòng 1')).toHaveProperty('value', 'PK-CAM-01');
    fireEvent.change(screen.getByLabelText('Mã SKU dòng 1'), { target: { value: 'PK-DAC-BIET' } });
    fireEvent.change(screen.getByLabelText('Tên phụ kiện dòng 1'), { target: { value: 'Phụ kiện đặt riêng' } });
    fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại danh mục' }));
    await screen.findByText('Không tìm thấy phụ kiện phù hợp trong danh mục.');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));

    await screen.findByText('Đã cập nhật nháp yêu cầu phụ kiện.');
    expect(catalogCalls).toBe(2);
    expect(savedItems).toEqual([
      { partNumber: 'PK-DAC-BIET', itemName: 'Phụ kiện đặt riêng', quantityRequested: 1, mandatoryBeforeHandover: true },
    ]);
  });

  it('tạo nháp giữ nguyên dữ liệu khi API lỗi, cho thử lại và sửa nháp kèm expectedRevision', async () => {
    let createCalls = 0;
    let patchUrl = '';
    const created = makeRecord({ revision: 0 });
    const patched = makeRecord({ revision: 1, notes: 'Đã cập nhật ghi chú' });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes(`/contracts/${CONTRACT_ID}/accessory-installations`) && (!init?.method || init.method === 'GET')) {
        return Response.json({ data: [] });
      }
      if (url.includes(`/contracts/${CONTRACT_ID}/accessory-installations`) && init?.method === 'POST') {
        createCalls += 1;
        if (createCalls === 1) {
          return Response.json({ code: 'INTERNAL_ERROR', message: 'Lỗi tạm thời khi lưu nháp' }, { status: 500 });
        }
        return Response.json({ data: created }, { status: 201 });
      }
      if (url.includes(`/accessory-installations/${REQUEST_ID}`) && init?.method === 'PATCH') {
        patchUrl = url;
        return Response.json({ data: patched });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderComponent();

    fireEvent.click(await screen.findByRole('button', { name: /Tạo yêu cầu phụ kiện/i }));
    const skuInput = screen.getByLabelText('Mã SKU dòng 1') as HTMLInputElement;
    const nameInput = screen.getByLabelText('Tên phụ kiện dòng 1') as HTMLInputElement;
    fireEvent.change(skuInput, { target: { value: 'PK-CAM-01' } });
    fireEvent.change(nameInput, { target: { value: 'Camera hành trình' } });

    // Lần 1 lỗi -> giữ nguyên input
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    expect(await screen.findByText('Lỗi tạm thời khi lưu nháp')).toBeDefined();
    expect((screen.getByLabelText('Mã SKU dòng 1') as HTMLInputElement).value).toBe('PK-CAM-01');
    expect((screen.getByLabelText('Tên phụ kiện dòng 1') as HTMLInputElement).value).toBe('Camera hành trình');

    // Thử lại thành công
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    expect(await screen.findByText('Đã tạo nháp yêu cầu lắp phụ kiện.')).toBeDefined();
    expect(screen.getByText('Chưa đủ điều kiện bàn giao')).toBeDefined();

    // Sửa nháp gửi đúng expectedRevision=0
    fireEvent.click(screen.getByRole('button', { name: 'Sửa nháp' }));
    fireEvent.change(screen.getByLabelText('Ghi chú'), { target: { value: 'Đã cập nhật ghi chú' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    expect(await screen.findByText('Đã cập nhật nháp yêu cầu phụ kiện.')).toBeDefined();
    expect(patchUrl).toContain('expectedRevision=0');
    fireEvent.click(screen.getByRole('button', { name: 'Sửa nháp' }));
    expect((screen.getByLabelText('Ghi chú') as HTMLInputElement).value).toBe('Đã cập nhật ghi chú');
  });

  it('giữ revision lúc mở nháp khi danh sách thay đổi trong lúc sửa', async () => {
    let revision = 0;
    let patchUrl = '';
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      if (init?.method === 'PATCH') {
        patchUrl = String(input);
        return Response.json({ code: 'PRE_DELIVERY_ACCESSORY_REVISION_CONFLICT' }, { status: 409 });
      }
      return Response.json({ data: [makeRecord({ revision, agreementReference: `PL-${revision}` })] });
    }));
    renderComponent();
    fireEvent.click(await screen.findByRole('button', { name: 'Sửa nháp' }));
    fireEvent.change(screen.getByLabelText('Ghi chú'), { target: { value: 'Ghi chú đang sửa' } });
    revision = 1;
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới trạng thái' }));
    await screen.findByText('PL-1');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await screen.findByText(/đã được cập nhật ở nơi khác/);
    expect(new URL(patchUrl, 'http://localhost').searchParams.get('expectedRevision')).toBe('0');
    expect((screen.getByLabelText('Ghi chú') as HTMLInputElement).value).toBe('Ghi chú đang sửa');
  });

  it('giữ cùng Idempotency-Key khi gửi lỗi rồi thử lại, hiển thị Đã gửi nhưng vẫn Chưa đủ điều kiện bàn giao theo BE', async () => {
    const idempotencyKeys: string[] = [];
    let submitCalls = 0;

    const draft = makeRecord({ controlState: 'DRAFT', handoverGateSatisfied: false });
    const submitted = makeRecord({
      controlState: 'SUBMITTED',
      submitOperationId: '66666666-6666-4666-8666-666666666666',
      handoverGateSatisfied: false,
    });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes(`/contracts/${CONTRACT_ID}/accessory-installations`)) {
        const current = submitCalls > 0 ? { ...draft, controlState: 'SUBMIT_PENDING', revision: 1 } : draft;
        return Response.json({ data: [current] });
      }
      if (url.includes(`/accessory-installations/${REQUEST_ID}/submit`) && init?.method === 'POST') {
        submitCalls += 1;
        const headers = new Headers(init.headers);
        idempotencyKeys.push(headers.get('Idempotency-Key') ?? '');
        if (submitCalls === 1) {
          return Response.json({ code: 'WORKSHOP_SERVICE_UNAVAILABLE', message: 'Unavailable' }, { status: 503 });
        }
        return Response.json({ data: submitted });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    const view = renderComponent();

    fireEvent.click(await screen.findByRole('button', { name: 'Gửi Workshop' }));
    expect(await screen.findByText(/Gửi Workshop thất bại/i)).toBeDefined();

    expect(screen.getByRole('button', { name: 'Thử gửi lại' })).toBeDefined();
    view.unmount();
    renderComponent();
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi Workshop' }));
    expect(await screen.findByText('Đã gửi')).toBeDefined();
    expect(screen.getByText('Chưa đủ điều kiện bàn giao')).toBeDefined();
    expect(idempotencyKeys).toHaveLength(2);
    expect(idempotencyKeys[0]).toBeTruthy();
    expect(idempotencyKeys[1]).toBe(idempotencyKeys[0]);
  });

  it('hiển thị Chưa đồng bộ được khi sync lỗi 503, hiển thị lý do thiếu hàng và chuyển Đủ điều kiện bàn giao khi BE xác nhận', async () => {
    let syncCalls = 0;
    const submitted = makeRecord({
      controlState: 'SUBMITTED',
      handoverGateSatisfied: false,
    });
    const waitingParts = makeRecord({
      controlState: 'SUBMITTED',
      handoverGateSatisfied: false,
      workshopConfirmation: {
        status: 'CONFIRMED',
        scheduleChangeReason: 'Thiếu camera hành trình',
        partsEta: '2026-12-28T09:00:00Z',
        shortageItems: [{ partNumber: 'PK-CAM-01', missingQuantity: 1 }],
      },
      workshopExecutionStatus: 'WAITING_PARTS',
      mandatoryItemsCompleted: false,
      qcStatus: 'PENDING',
    });
    const gatePassed = makeRecord({
      controlState: 'SUBMITTED',
      handoverGateSatisfied: true,
      workshopConfirmation: { status: 'CONFIRMED' },
      workshopExecutionStatus: 'COMPLETED',
      mandatoryItemsCompleted: true,
      qcStatus: 'PASSED',
      jobCardId: '77777777-7777-4777-8777-777777777777',
      qcInspectionId: '88888888-8888-4888-8888-888888888888',
      verifiedVersion: 1,
      verifiedWorkItemsHash: 'hash-1',
    });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes(`/contracts/${CONTRACT_ID}/accessory-installations`)) {
        return Response.json({ data: [submitted] });
      }
      if (url.includes(`/accessory-installations/${REQUEST_ID}/sync`) && init?.method === 'POST') {
        syncCalls += 1;
        if (syncCalls === 1) {
          return Response.json({ code: 'WORKSHOP_SERVICE_UNAVAILABLE', message: 'Unavailable' }, { status: 503 });
        }
        if (syncCalls === 2) {
          return Response.json({ data: waitingParts });
        }
        return Response.json({ data: gatePassed });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderComponent();

    fireEvent.click(await screen.findByRole('button', { name: 'Làm mới trạng thái' }));
    expect(await screen.findByText('Chưa đồng bộ được')).toBeDefined();

    // Thử đồng bộ lại -> WAITING_PARTS + lý do
    fireEvent.click(screen.getByRole('button', { name: 'Thử đồng bộ lại' }));
    expect(await screen.findByText(/Thiếu phụ tùng: PK-CAM-01 \(thiếu 1\)\./)).toBeDefined();
    expect(screen.getByText(/Lý do dời lịch: Thiếu camera hành trình\./)).toBeDefined();
    expect(screen.getByText('Chưa đủ điều kiện bàn giao')).toBeDefined();

    // Đồng bộ lần 3 -> Đủ điều kiện bàn giao theo BE
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới trạng thái' }));
    expect(await screen.findByText('Đủ điều kiện bàn giao')).toBeDefined();
  });

  it('hiển thị nhiều SKU thiếu, ETA chung vs ETA riêng từng SKU, lịch dời theo Asia/Ho_Chi_Minh, xóa danh sách thiếu khi sync hết thiếu hàng và QC FAILED/PASSED', async () => {
    let syncCalls = 0;
    const waitingMultiSku = makeRecord({
      controlState: 'SUBMITTED',
      handoverGateSatisfied: false,
      workshopConfirmation: {
        status: 'CONFIRMED',
        estimatedStartAt: '2026-12-27T01:30:00Z', // 08:30 27/12/2026 +07
        estimatedCompletionAt: null,
        scheduleChangeReason: 'Dời lịch chờ 2 phụ tùng chính hãng',
        partsEta: '2026-12-28T03:00:00Z', // 10:00 28/12/2026 +07
        shortageItems: [
          {
            partNumber: 'PK-CAM-01',
            partName: 'Camera hành trình',
            missingQuantity: 1,
            eta: '2026-12-28T02:00:00Z', // 09:00 28/12/2026 +07
          },
          {
            partNumber: 'PK-FILM-02',
            partName: 'Phim cách nhiệt',
            missingQuantity: 2,
            eta: null,
          },
        ],
      },
      workshopExecutionStatus: 'WAITING_PARTS',
      qcStatus: 'FAILED',
    });

    const clearedAfterSync = makeRecord({
      controlState: 'SUBMITTED',
      handoverGateSatisfied: true,
      workshopConfirmation: {
        status: 'CONFIRMED',
        estimatedStartAt: '2026-12-27T01:30:00Z',
        estimatedCompletionAt: '2026-12-27T04:00:00Z', // 11:00 27/12/2026 +07
        partsEta: null,
        shortageItems: [],
      },
      workshopExecutionStatus: 'COMPLETED',
      mandatoryItemsCompleted: true,
      qcStatus: 'PASSED',
      jobCardId: '77777777-7777-4777-8777-777777777777',
      qcInspectionId: '88888888-8888-4888-8888-888888888888',
      verifiedVersion: 1,
      verifiedWorkItemsHash: 'hash-1',
    });

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes(`/contracts/${CONTRACT_ID}/accessory-installations`)) {
        return Response.json({ data: [waitingMultiSku] });
      }
      if (url.includes(`/accessory-installations/${REQUEST_ID}/sync`) && init?.method === 'POST') {
        syncCalls += 1;
        return Response.json({ data: clearedAfterSync });
      }
      return Response.json({ data: [] });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderComponent();

    expect(await screen.findByText('WAITING_PARTS · Đang chờ phụ tùng')).toBeDefined();
    expect(screen.getByText('Workshop đã xác nhận')).toBeDefined();
    expect(screen.getByText('Danh sách phụ kiện thiếu từ Workshop (2 SKU)')).toBeDefined();
    expect(screen.getByText('PK-FILM-02')).toBeDefined();
    expect(screen.getByText('Phim cách nhiệt')).toBeDefined();
    expect(screen.getByText('Chưa có ETA riêng')).toBeDefined();
    expect(screen.getByText('Không đạt QC')).toBeDefined();
    expect(screen.getByText(/08:30.*27\/12\/2026/)).toBeDefined();
    expect(screen.getByText(/10:00.*28\/12\/2026/)).toBeDefined();
    expect(screen.getByText(/09:00.*28\/12\/2026/)).toBeDefined();
    expect(screen.getByText('Chưa ghi nhận')).toBeDefined();
    expect(screen.getByText('Dời lịch chờ 2 phụ tùng chính hãng')).toBeDefined();
    expect(screen.getByText('Chưa đủ điều kiện bàn giao')).toBeDefined();

    // Sync sau khi hàng về & QC đạt -> xóa danh sách thiếu cũ, hiển thị Đạt QC & Đủ điều kiện bàn giao
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới trạng thái' }));
    expect(await screen.findByText('Đủ điều kiện bàn giao')).toBeDefined();
    expect(syncCalls).toBe(1);
    expect(screen.queryByText('Danh sách phụ kiện thiếu từ Workshop (2 SKU)')).toBeNull();
    expect(screen.getByText('Đạt QC')).toBeDefined();
    expect(screen.getByText('Đã hoàn tất lắp đặt')).toBeDefined();
    expect(screen.getByText(/11:00.*27\/12\/2026/)).toBeDefined();
  });

  it('GENERAL_MANAGER chỉ đọc: ẩn nút tạo/sửa/gửi, chỉ gọi GET khi làm mới và không giữ dữ liệu hợp đồng cũ khi đổi contractId', async () => {
    let postSyncCalls = 0;
    const OTHER_CONTRACT_ID = '99999999-9999-4999-8999-999999999999';

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes(`/accessory-installations/${REQUEST_ID}/sync`) && init?.method === 'POST') {
        postSyncCalls += 1;
        return Response.json({ data: makeRecord() });
      }
      if (url.includes(`/contracts/${OTHER_CONTRACT_ID}/accessory-installations`)) {
        return Response.json({
          data: [
            makeRecord({
              id: 'aaaaaaaa-0000-4000-8000-000000000002',
              contractId: OTHER_CONTRACT_ID,
              agreementReference: 'HD-KHAC-0002',
              controlState: 'DRAFT',
            }),
          ],
        });
      }
      return Response.json({
        data: [
          makeRecord({
            controlState: 'SUBMITTED',
            agreementReference: 'HD-CU-0001',
            workshopExecutionStatus: 'UNKNOWN_STATUS_CODE',
          }),
        ],
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <ContractPreDeliveryAccessories
          contractId={CONTRACT_ID}
          contractNumber="HD-2026-0001"
          accessToken="valid.jwt.token"
          canWrite={false}
          contractCancelled={false}
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('HD-CU-0001')).toBeDefined();
    expect(screen.getByText('Trạng thái khác (chưa xác định)')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Tạo yêu cầu phụ kiện/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sửa nháp' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Gửi Workshop' })).toBeNull();

    // GM bấm Làm mới trạng thái chỉ refetch GET, không POST /sync
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới trạng thái' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(postSyncCalls).toBe(0);

    // Đổi contractId -> không hiển thị dữ liệu của hợp đồng cũ
    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractPreDeliveryAccessories
          contractId={OTHER_CONTRACT_ID}
          contractNumber="HD-KHAC-0002"
          accessToken="valid.jwt.token"
          canWrite={false}
          contractCancelled={false}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('HD-KHAC-0002')).toBeDefined();
    expect(screen.queryByText('HD-CU-0001')).toBeNull();
  });

  it('hiển thị PENDING_REVIEW thành Chờ Workshop xác nhận và không để mutation trả muộn ghi đè sang hợp đồng mới', async () => {
    const OTHER_CONTRACT_ID = '99999999-9999-4999-8999-999999999999';
    let resolveLateSync!: (value: Response) => void;

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes(`/accessory-installations/${REQUEST_ID}/sync`) && init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolveLateSync = resolve;
        });
      }
      if (url.includes(`/contracts/${OTHER_CONTRACT_ID}/accessory-installations`)) {
        return Response.json({
          data: [
            makeRecord({
              id: 'aaaaaaaa-0000-4000-8000-000000000002',
              contractId: OTHER_CONTRACT_ID,
              agreementReference: 'HD-MOI-0002',
              controlState: 'SUBMITTED',
              workshopConfirmation: { status: 'PENDING_REVIEW' },
            }),
          ],
        });
      }
      return Response.json({
        data: [
          makeRecord({
            contractId: CONTRACT_ID,
            controlState: 'SUBMITTED',
            agreementReference: 'HD-CU-0001',
            workshopConfirmation: { status: 'PENDING_REVIEW' },
          }),
        ],
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <ContractPreDeliveryAccessories
          contractId={CONTRACT_ID}
          contractNumber="HD-2026-0001"
          accessToken="valid.jwt.token"
          canWrite={true}
          contractCancelled={false}
        />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('HD-CU-0001')).toBeDefined();
    expect(screen.getByText('Chờ Workshop xác nhận')).toBeDefined();

    // Bắt đầu sync ở hợp đồng cũ (treo chưa trả về)
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới trạng thái' }));

    // Đổi sang hợp đồng mới trước khi sync cũ trả về
    rerender(
      <QueryClientProvider client={queryClient}>
        <ContractPreDeliveryAccessories
          contractId={OTHER_CONTRACT_ID}
          contractNumber="HD-MOI-0002"
          accessToken="valid.jwt.token"
          canWrite={true}
          contractCancelled={false}
        />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('HD-MOI-0002')).toBeDefined();

    // Sync cũ trả về muộn -> không hiện thông báo sync thành công hay dữ liệu hợp đồng cũ trên hợp đồng mới
    resolveLateSync(
      Response.json({
        data: makeRecord({
          contractId: CONTRACT_ID,
          controlState: 'SUBMITTED',
          agreementReference: 'HD-CU-0001',
          handoverGateSatisfied: true,
        }),
      }),
    );

    await waitFor(() => {
      expect(screen.queryByText('Đã làm mới và đồng bộ trạng thái phụ kiện từ BE.')).toBeNull();
      expect(screen.queryByText('HD-CU-0001')).toBeNull();
      expect(screen.getByText('HD-MOI-0002')).toBeDefined();
      expect(screen.getByText('Chưa đủ điều kiện bàn giao')).toBeDefined();
    });
  });

  it('ưu tiên chọn yêu cầu phụ kiện đang hiệu lực thay vì phần tử đầu tiên đã CANCELLED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          data: [
            makeRecord({
              id: 'acc-cancelled-1',
              requestVersion: 1,
              controlState: 'CANCELLED',
              agreementReference: 'HD-DA-HUY-V1',
              updatedAt: '2026-12-25T07:00:00Z',
            }),
            makeRecord({
              id: 'acc-active-2',
              requestVersion: 2,
              controlState: 'SUBMITTED',
              agreementReference: 'HD-HIEU-LUC-V2',
              handoverGateSatisfied: true,
              workshopConfirmation: { status: 'CONFIRMED' },
              workshopExecutionStatus: 'COMPLETED',
              qcStatus: 'PASSED',
              updatedAt: '2026-12-25T09:00:00Z',
            }),
          ],
        }),
      ),
    );

    renderComponent();

    expect(await screen.findByText('HD-HIEU-LUC-V2')).toBeDefined();
    expect(screen.getByText('Đủ điều kiện bàn giao')).toBeDefined();
    expect(screen.queryByText('HD-DA-HUY-V1')).toBeNull();
  });

  it('hiển thị đầy đủ tiền phụ kiện, công lắp đặt, tổng chi phí ước tính và hạn báo giá khi có sourcedPricing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json({
          data: [
            makeRecord({
              controlState: 'SUBMITTED',
              sourcedPricing: {
                pricingReference: 'WS-QUOTE-2026-01',
                partsTotalAmount: 2500000,
                laborTotalAmount: 500000,
                estimatedTotalAmount: 3000000,
                validUntil: '2026-12-31T17:00:00Z',
                note: 'Đã bao gồm VAT',
              },
            }),
          ],
        }),
      ),
    );

    renderComponent();

    expect(await screen.findByText('Báo giá tham chiếu từ Workshop (WS-QUOTE-2026-01)')).toBeDefined();
    expect(screen.getByText('Tiền phụ kiện')).toBeDefined();
    expect(screen.getByText('2.500.000 ₫')).toBeDefined();
    expect(screen.getByText('Công lắp đặt')).toBeDefined();
    expect(screen.getByText('500.000 ₫')).toBeDefined();
    expect(screen.getByText('Tổng chi phí ước tính')).toBeDefined();
    expect(screen.getByText('3.000.000 ₫')).toBeDefined();
    expect(screen.getByText(/Hạn báo giá:/)).toBeDefined();
    expect(screen.getByText('Đã bao gồm VAT')).toBeDefined();
  });
});
