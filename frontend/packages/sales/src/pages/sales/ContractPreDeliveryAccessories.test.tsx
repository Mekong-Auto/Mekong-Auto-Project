/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ContractPreDeliveryAccessories } from './ContractPreDeliveryAccessories';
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

function renderComponent(canWrite = true) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ContractPreDeliveryAccessories
        contractId={CONTRACT_ID}
        contractNumber="HD-2026-0001"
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
    vi.unstubAllGlobals();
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
});
