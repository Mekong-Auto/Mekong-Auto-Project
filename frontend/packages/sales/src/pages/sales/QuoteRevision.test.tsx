/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fetchParts } from '@mekong/api-client';
import type { QuotationResponse } from '../../features/sales/types';
import { readQuotationAccessories } from '../../features/sales/lib/quotation-accessories';
import { CreateQuotePage } from './CreateQuotePage';

vi.mock('@mekong/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/auth')>()),
  useAuth: () => ({ user: { id: 'staff-1', roles: ['CAR_SALES_STAFF'] }, session: { accessToken: 'token' } }),
}));
vi.mock('@mekong/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mekong/api-client')>()),
  fetchParts: vi.fn(),
}));

const original: QuotationResponse = {
  id: 'quote-1', quotationCode: 'BG-001', leadId: 'lead-1', salesStaffId: 'staff-1', variantId: 7,
  basePrice: '725000000.00', discountAmount: '5000000.00', accessoriesAmount: '2450000.00',
  registrationFeeEstimated: '12000000.00', insuranceEstimated: '3000000.00', totalAmount: '737450000.00',
  approvalStatus: 'DRAFT', requiresManagerApproval: true, createdAt: '2026-12-26T00:00:00Z',
  updatedAt: '2026-12-26T00:00:00Z', versionNo: 1, approvedByManagerId: null, approvedAt: null,
  validUntil: '2099-01-01T00:00:00Z', rejectionReason: null,
};
const lead = { id: 'lead-1', leadCode: 'LEAD-001', status: 'CONTACTED', assignedSalesStaffId: 'staff-1', contactFullName: 'Khách hàng báo giá' };
const promotion = { id: 'promo-1', promotionCode: 'KM-01', promotionName: 'Ưu đãi Corolla', discountType: 'AMOUNT',
  discountValue: 2_000_000, terms: { applicable_variants: [7] } };
const emptyPartsPage = { content: [], page: 0, size: 12, totalElements: 0, totalPages: 0, first: true, last: true };
const fetchApi = vi.fn<typeof fetch>();
let quote: QuotationResponse;
let submitFails: boolean;
let promotionFails: boolean;
let created: QuotationResponse;

beforeEach(() => {
  vi.mocked(fetchParts).mockResolvedValue(emptyPartsPage);
  quote = original;
  submitFails = false;
  promotionFails = false;
  created = { ...original, id: 'new-quote', quotationCode: 'BG-NEW' };
  fetchApi.mockReset().mockImplementation(async (input, init) => {
    const path = new URL(String(input)).pathname;
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/sales/promotions')) {
      expect(new URL(String(input)).searchParams.get('activeOnly')).toBe('true');
      return Response.json({ data: [promotion, { ...promotion, id: 'different', promotionName: 'Xe khác', terms: { applicable_variants: [999] } }],
        meta: { page: 1, pageSize: 100, total: 2, totalPages: 1 } });
    }
    if (path.endsWith('/quotations/new-quote/apply-promotion')) {
      return promotionFails ? Response.json({ code: 'PROMOTION_NOT_ACTIVE', message: 'Expired' }, { status: 422 })
        : Response.json({ data: { ...created, promotionId: promotion.id, promotionCodeSnapshot: promotion.promotionCode,
          promotionDiscountAmount: promotion.discountValue, discountAmount: promotion.discountValue } });
    }
    if (path.endsWith('/quotations/new-quote') && init?.method === 'PATCH') {
      return Response.json({ data: { ...created, ...body } });
    }
    if (path.endsWith('/quotations/quote-1/remove-promotion')) {
      quote = { ...quote, promotionId: null, promotionCodeSnapshot: null, promotionDiscountAmount: 0, discountAmount: 0 };
      return Response.json({ data: quote });
    }
    if (path.endsWith('/quotations/quote-1') && init?.method === 'PATCH') return Response.json({ data: { ...quote, ...body } });
    if (path.endsWith('/quotations/quote-1/submit')) return submitFails
      ? Response.json({ code: 'QUOTATION_EXPIRED', message: 'Expired' }, { status: 422 })
      : Response.json({ data: { ...quote, approvalStatus: 'PENDING' } });
    if (path.endsWith('/quotations/quote-1')) return Response.json({ data: quote });
    if (path.endsWith('/quotations') && init?.method === 'POST') {
      created = { ...created, ...body };
      return Response.json({ data: created });
    }
    if (path.endsWith('/leads/lead-1')) return Response.json({ data: lead });
    if (path.endsWith('/leads')) return Response.json({ data: [lead], meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 } });
    if (path.endsWith('/vehicle-catalog/models')) {
      return Response.json({ data: [{ id: 2, modelName: 'Corolla', modelCode: 'CL', manufacturer: 'Toyota', segment: 'SEDAN' }] });
    }
    if (path.endsWith('/models/2/variants')) return Response.json({ data: [{ id: 7, modelId: 2, name: 'Corolla 1.8G', price: 730_000_000 }] });
    return Response.json({ message: 'Unexpected request' }, { status: 404 });
  });
  vi.stubGlobal('fetch', fetchApi);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function renderQuote(params: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[`/staff/sales/quotes/new?${params}`]}><CreateQuotePage /></MemoryRouter>
  </QueryClientProvider>);
}

const writes = () => fetchApi.mock.calls.filter(([, init]) => init?.method === 'PATCH' || init?.method === 'POST');

it('lưu các phụ kiện đã chọn theo mã báo giá và khôi phục khi sửa nháp mà không cộng tiền hai lần', async () => {
  vi.mocked(fetchParts).mockResolvedValue({
    ...emptyPartsPage,
    totalElements: 1,
    totalPages: 1,
    content: [{
      partId: 'cam', partNumber: 'PK-CAM-01', partName: 'Camera hành trình', retailPrice: 500000, unit: 'Bộ',
      quantityAvailable: 5, quantityOnHand: 5, quantityReserved: 0, minSafetyStock: 0, stockStatus: 'IN_STOCK',
    }],
  });
  renderQuote('quotationId=quote-1');
  fireEvent.click(await screen.findByRole('button', { name: /Camera hành trình.*PK-CAM-01/ }));
  fireEvent.change(screen.getByLabelText('Số lượng Camera hành trình'), { target: { value: '2' } });
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Lưu thay đổi' }).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  await waitFor(() => expect(readQuotationAccessories('quote-1', 3450000)).toEqual([
    expect.objectContaining({ partNumber: 'PK-CAM-01', itemName: 'Camera hành trình', quantity: 2 }),
  ]));

  cleanup();
  quote = { ...original, accessoriesAmount: 3450000 };
  renderQuote('quotationId=quote-1');
  expect(await screen.findByLabelText('Số lượng Camera hành trình')).toHaveProperty('value', '2');
  expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: /Tiền phụ kiện từ báo giá trước/ }).valueAsNumber).toBe(2450000);
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Lưu thay đổi' }).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  await waitFor(() => expect(writes()).toHaveLength(2));
  expect(JSON.parse(String(writes()[1][1]?.body)).accessoriesAmount).toBe(3450000);
});

it('cập nhật bản nháp bằng PATCH trước khi gửi duyệt và chỉ gửi lại bước duyệt sau lỗi', async () => {
  submitFails = true;
  renderQuote('quotationId=quote-1');
  await screen.findAllByText('Khách hàng báo giá');
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Trình duyệt báo giá' });
  expect(screen.queryByRole('button', { name: /Đổi Lead/ })).toBeNull();
  fireEvent.change(screen.getByRole('spinbutton', { name: /Chiết khấu/ }), { target: { value: '6800000' } });
  fireEvent.click(submit);
  expect(await screen.findByText(/đã được lưu nháp, nhưng chưa trình duyệt được/)).toBeTruthy();
  expect(writes().map(([url, init]) => [new URL(String(url)).pathname, init?.method])).toEqual([
    ['/api/v1/sales/quotations/quote-1', 'PATCH'], ['/api/v1/sales/quotations/quote-1/submit', 'POST'],
  ]);
  expect(JSON.parse(String(writes()[0][1]?.body))).toEqual({
    variantId: 7, basePrice: 725_000_000, discountAmount: 6_800_000, accessoriesAmount: 2_450_000,
    insuranceEstimated: 3_000_000, registrationFeeEstimated: 12_000_000, validUntil: original.validUntil,
  });
  submitFails = false;
  fireEvent.click(screen.getByRole('button', { name: 'Gửi duyệt bản nháp' }));
  expect(await screen.findByText(/Trạng thái: PENDING/)).toBeTruthy();
  expect(writes().map(([, init]) => init?.method)).toEqual(['PATCH', 'POST', 'POST']);
});

it('sao chép các khoản tiền và phiên bản sang báo giá mới dù giá danh mục đã đổi', async () => {
  quote = { ...original, approvalStatus: 'REJECTED', rejectionReason: 'Chiết khấu cần xem lại', validUntil: '2000-01-01T00:00:00Z' };
  renderQuote('copyFrom=quote-1');
  expect(await screen.findByText(/Lý do từ chối: Chiết khấu cần xem lại/)).toBeTruthy();
  await screen.findAllByText('Khách hàng báo giá');
  await screen.findByRole('option', { name: /Corolla 1\.8G/ });
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: /Mẫu xe/ }).value).toBe('7');
  expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: /Tiền phụ kiện từ báo giá trước/ }).valueAsNumber).toBe(2_450_000);
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  expect(await screen.findByText(/Báo giá BG-NEW/)).toBeTruthy();
  expect(writes()).toHaveLength(1);
  const [url, init] = writes()[0];
  expect(new URL(String(url)).pathname).toBe('/api/v1/sales/quotations');
  expect(init?.method).toBe('POST');
  const body = JSON.parse(String(init?.body));
  expect(body).toMatchObject({
    leadId: 'lead-1', variantId: 7, basePrice: 725_000_000, discountAmount: 5_000_000,
    accessoriesAmount: 2_450_000, insuranceEstimated: 3_000_000, registrationFeeEstimated: 12_000_000,
  });
  expect(Date.parse(body.validUntil)).toBeGreaterThan(Date.now());
});

it('chặn vào form sửa khi báo giá đã đổi trạng thái', async () => {
  quote = { ...original, approvalStatus: 'PENDING' };
  renderQuote('quotationId=quote-1');
  expect((await screen.findByRole('alert')).textContent).toContain('Báo giá không còn ở trạng thái phù hợp');
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Lưu thay đổi' })).toBeNull());
  expect(writes()).toHaveLength(0);
});

it('chỉ chọn chương trình phù hợp và thử lại khuyến mãi trên cùng bản nháp khi API lỗi', async () => {
  promotionFails = true;
  quote = { ...original, approvalStatus: 'REJECTED', discountAmount: 0 };
  renderQuote('copyFrom=quote-1');
  const option = await screen.findByRole('option', { name: /Ưu đãi Corolla/ });
  expect(screen.queryByRole('option', { name: /Xe khác/ })).toBeNull();
  fireEvent.change(screen.getByRole('combobox', { name: 'Khuyến mãi' }), { target: { value: (option as HTMLOptionElement).value } });
  expect(screen.getByText(/Mức giảm dự kiến/).textContent).toContain('2.000.000');
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  expect(await screen.findByText(/BG-NEW vẫn ở trạng thái nháp/)).toBeTruthy();
  promotionFails = false;
  fireEvent.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
  expect(await screen.findByText(/Báo giá BG-NEW đã được lưu nháp/)).toBeTruthy();
  expect(writes().map(([url, init]) => [new URL(String(url)).pathname, init?.method])).toEqual([
    ['/api/v1/sales/quotations', 'POST'], ['/api/v1/sales/quotations/new-quote/apply-promotion', 'POST'],
    ['/api/v1/sales/quotations/new-quote', 'PATCH'], ['/api/v1/sales/quotations/new-quote/apply-promotion', 'POST'],
  ]);
  expect(JSON.parse(String(writes()[0][1]?.body)).discountAmount).toBe(0);
  expect(writes().at(-1)?.[1]?.body).toBe(JSON.stringify({ promotionId: promotion.id }));
});

it('gỡ chương trình trước khi lưu chiết khấu nhập tay trên báo giá đang sửa', async () => {
  quote = { ...original, revisionNote: 'Xem lại mức giảm', promotionId: promotion.id, promotionCodeSnapshot: promotion.promotionCode,
    promotionDiscountAmount: promotion.discountValue, discountAmount: promotion.discountValue };
  renderQuote('quotationId=quote-1');
  expect(await screen.findByText(/Quản lý yêu cầu điều chỉnh: Xem lại mức giảm/)).toBeTruthy();
  const discount = screen.getByRole<HTMLInputElement>('spinbutton', { name: /Chiết khấu/ });
  expect(discount.valueAsNumber).toBe(0);
  expect(discount.readOnly).toBe(true);
  fireEvent.change(screen.getByRole('combobox', { name: 'Khuyến mãi' }), { target: { value: '' } });
  fireEvent.change(discount, { target: { value: '1000000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
  await screen.findByText(/Báo giá BG-001 đã được lưu nháp/);
  expect(writes().map(([url, init]) => [new URL(String(url)).pathname, init?.method])).toEqual([
    ['/api/v1/sales/quotations/quote-1/remove-promotion', 'POST'], ['/api/v1/sales/quotations/quote-1', 'PATCH'],
  ]);
  expect(JSON.parse(String(writes()[1][1]?.body)).discountAmount).toBe(1_000_000);
});
