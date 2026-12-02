import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  checkPartsHealth,
  fetchParts,
  fetchPartById,
  fetchPartByNumber,
  createPart,
  updatePart,
  discontinuePart,
  activatePart,
  fetchInventory,
  fetchLowStock,
  previewStockInbound,
  executeStockInbound,
  fetchJobCardParts,
  previewJobCardOutbound,
  reserveJobCardParts,
  releaseJobCardReservation,
  issueJobCardParts,
  releaseBackorderHold,
  createJobCardBackorder,
  fetchJobCardBackorders,
  fetchAllBackorders,
  fetchBackorderById,
  receiveBackorder,
  createPurchaseOrder,
  fetchPurchaseOrders,
  fetchPurchaseOrderById,
  receivePurchaseOrder,
  createPartSubstitute,
  fetchSubstitutesByPartId,
  fetchSubstitutesByPartNumber,
  updateSubstituteNotes,
  deleteSubstitute,
  previewCounterSale,
  createCounterSale,
  fetchCounterSaleById,
  fetchCounterSales,
  PartsApiError,
  API_BASE,
} from '../services/parts-api';

describe('Parts API Client Service Tests', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  // 1. Health
  it('checkPartsHealth should call /health and return status UP', async () => {
    const mockHealth = { status: 'UP', database: 'mekong_parts_db', tableCount: 15 };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockHealth }),
    });

    const res = await checkPartsHealth();
    expect(res).toEqual(mockHealth);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/health`,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  // 2. Catalog
  it('fetchParts should build correct query string and return page data', async () => {
    const mockPage = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockPage }),
    });

    const res = await fetchParts({ keyword: 'Brake', status: 'ACTIVE', page: 1, size: 10 });
    expect(res).toEqual(mockPage);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('keyword=Brake&status=ACTIVE&page=1&size=10'),
      expect.anything(),
    );
  });

  it('fetchPartById should query part by UUID', async () => {
    const mockDetail = { partId: 'uuid-1', partNumber: 'PT-01', partName: 'Lọc dầu' };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockDetail }),
    });

    const res = await fetchPartById('uuid-1');
    expect(res).toEqual(mockDetail);
    expect(globalThis.fetch).toHaveBeenCalledWith(`${API_BASE}/uuid-1`, expect.anything());
  });

  it('fetchPartByNumber should query part by SKU code', async () => {
    const mockDetail = { partId: 'uuid-1', partNumber: 'PT-000001', partName: 'Bugi' };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockDetail }),
    });

    const res = await fetchPartByNumber('PT-000001');
    expect(res).toEqual(mockDetail);
    expect(globalThis.fetch).toHaveBeenCalledWith(`${API_BASE}/code/PT-000001`, expect.anything());
  });

  it('createPart should send POST request with body', async () => {
    const payload = {
      partNumber: 'PT-02',
      partName: 'Lọc nhớt',
      unit: 'Cái',
      unitCost: 100000,
      retailPrice: 150000,
    };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: { ...payload, partId: 'new-id' } }),
    });

    const res = await createPart(payload);
    expect(res.partId).toBe('new-id');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      API_BASE,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    );
  });

  it('updatePart should send PUT request with payload', async () => {
    const payload = { partName: 'Lọc nhớt cao cấp', retailPrice: 180000 };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: { partId: 'uuid-1', ...payload } }),
    });

    const res = await updatePart('uuid-1', payload);
    expect(res.partName).toBe('Lọc nhớt cao cấp');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/uuid-1`,
      expect.objectContaining({ method: 'PUT' }),
    );
  });

  it('discontinuePart should send DELETE request', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: { partId: 'uuid-1', status: 'DISCONTINUED' } }),
    });

    const res = await discontinuePart('uuid-1');
    expect(res.status).toBe('DISCONTINUED');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/uuid-1`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('activatePart should send PATCH request with ACTIVE status', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: { partId: 'uuid-1', status: 'ACTIVE' } }),
    });

    const res = await activatePart('uuid-1');
    expect(res.status).toBe('ACTIVE');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/uuid-1/status`,
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ status: 'ACTIVE' }),
      }),
    );
  });

  // 3. Inventory
  it('fetchInventory and fetchLowStock should send GET requests with query params', async () => {
    const mockInv = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockInv }),
    });

    await fetchInventory({ location: 'Kệ A1', status: 'LOW_STOCK' });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/inventory?location=K%E1%BB%87+A1&status=LOW_STOCK'),
      expect.anything(),
    );

    await fetchLowStock({ location: 'Kệ A1' });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/inventory/low-stock?location=K%E1%BB%87+A1'),
      expect.anything(),
    );
  });

  // 4. Stock Inbound
  it('previewStockInbound and executeStockInbound should post inbound payload', async () => {
    const payload = { quantity: 50, unitCost: 120000, warehouseLocation: 'Kệ B2' };
    const mockRes = {
      partId: 'p-1',
      partNumber: 'PT-01',
      addedQuantity: 50,
      newQuantityOnHand: 150,
      newUnitCost: 110000,
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockRes }),
    });

    const preview = await previewStockInbound('p-1', payload);
    expect(preview.newUnitCost).toBe(110000);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/p-1/stock-in/preview`,
      expect.objectContaining({ method: 'POST' }),
    );

    const execute = await executeStockInbound('p-1', payload);
    expect(execute.newQuantityOnHand).toBe(150);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/p-1/stock-in`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  // 5. Stock Outbound & Reservation
  it('fetchJobCardParts and previewJobCardOutbound should query job cards', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: [] }),
    });

    await fetchJobCardParts('jc-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(`${API_BASE}/job-cards/jc-1`, expect.anything());

    await previewJobCardOutbound('jc-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/job-cards/jc-1/preview`,
      expect.anything(),
    );
  });

  it('reserveJobCardParts should execute reservation', async () => {
    const mockRes = { reservationId: 'r-1', jobCardId: 'jc-1', status: 'ACTIVE' };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockRes }),
    });

    const res = await reserveJobCardParts('jc-1', {
      quotationId: 'q-1',
      quotationVersion: 1,
      items: [{ partNumber: 'PT-01', quantity: 2 }],
    });
    expect(res.status).toBe('ACTIVE');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/job-cards/jc-1/reserve`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('releaseJobCardReservation should release reservation', async () => {
    const mockRes = { reservationId: 'r-1', status: 'RELEASED' };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockRes }),
    });

    const res = await releaseJobCardReservation('jc-1', { quotationId: 'q-1' });
    expect(res.status).toBe('RELEASED');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/job-cards/jc-1/release`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('issueJobCardParts should issue physical parts', async () => {
    const mockRes = { issueId: 'issue-1', totalQuantityIssued: 2 };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockRes }),
    });

    const res = await issueJobCardParts('jc-1', {
      quotationId: 'q-1',
      quotationVersion: 1,
      requestId: 'req-1',
      items: [{ partNumber: 'PT-01', quantity: 2 }],
    });
    expect(res.totalQuantityIssued).toBe(2);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/job-cards/jc-1/issue`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('releaseBackorderHold should release hold', async () => {
    const mockRes = { jobCardId: 'jc-1', status: 'RELEASED', totalQuantityReleased: 3 };
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: mockRes }),
    });

    const res = await releaseBackorderHold('jc-1', { requestId: 'req-1' });
    expect(res.totalQuantityReleased).toBe(3);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/job-cards/jc-1/backorder-holds/release`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  // 6. Backorders
  it('createJobCardBackorder and receiveBackorder should operate properly', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: { poId: 'po-1', orderStatus: 'ORDERED_FACTORY' } }),
    });

    const bo = await createJobCardBackorder('jc-1', {
      items: [{ partNumber: 'PT-01', quantity: 5 }],
    });
    expect(bo.poId).toBe('po-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/job-cards/jc-1/backorders`,
      expect.objectContaining({ method: 'POST' }),
    );

    const rec = await receiveBackorder('po-1', {
      items: [{ partNumber: 'PT-01', quantity: 5, unitCost: 100000 }],
    });
    expect(rec.poId).toBe('po-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/backorders/po-1/receive`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('fetchJobCardBackorders, fetchAllBackorders, fetchBackorderById should query correctly', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: [] }),
    });

    await fetchJobCardBackorders('jc-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/job-cards/jc-1/backorders`,
      expect.anything(),
    );

    await fetchAllBackorders('ORDERED_FACTORY');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/backorders?status=ORDERED_FACTORY`,
      expect.anything(),
    );

    await fetchBackorderById('po-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(`${API_BASE}/backorders/po-1`, expect.anything());
  });

  // 7. OEM Purchase Orders
  it('createPurchaseOrder, fetchPurchaseOrders, receivePurchaseOrder should operate correctly', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: { poId: 'oem-1', totalItems: 1 } }),
    });

    const po = await createPurchaseOrder({ items: [{ partNumber: 'PT-01', quantity: 100 }] });
    expect(po.poId).toBe('oem-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/purchase-orders`,
      expect.objectContaining({ method: 'POST' }),
    );

    await fetchPurchaseOrders({ status: 'DRAFT', page: 0, size: 10 });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/purchase-orders?status=DRAFT&page=0&size=10'),
      expect.anything(),
    );

    await fetchPurchaseOrderById('oem-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/purchase-orders/oem-1`,
      expect.anything(),
    );

    await receivePurchaseOrder('oem-1', {
      items: [{ partNumber: 'PT-01', quantity: 100, unitCost: 90000 }],
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/purchase-orders/oem-1/receive`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  // 8. Part Substitutes
  it('createPartSubstitute, fetchSubstitutes, update, delete should handle substitute endpoints', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: [] }),
    });

    await createPartSubstitute('p-1', { substitutePartId: 'sub-1', bidirectional: true });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/p-1/substitutes`,
      expect.objectContaining({ method: 'POST' }),
    );

    await fetchSubstitutesByPartId('p-1', true);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/p-1/substitutes?inStockOnly=true`,
      expect.anything(),
    );

    await fetchSubstitutesByPartNumber('PT-000001', true);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/code/PT-000001/substitutes?inStockOnly=true`,
      expect.anything(),
    );

    await updateSubstituteNotes('p-1', 'sub-1', { notes: 'Thay thế tương đương OEM' });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/p-1/substitutes/sub-1`,
      expect.objectContaining({ method: 'PUT' }),
    );

    await deleteSubstitute('p-1', 'sub-1', true);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/p-1/substitutes/sub-1?bidirectional=true`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  // 9. POS Counter Sales
  it('previewCounterSale, createCounterSale, getSaleById, getSales should operate correctly', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, data: { saleId: 'sale-1', totalAmount: 500000 } }),
    });

    const preview = await previewCounterSale({ items: [{ partId: 'p-1', quantity: 2 }] });
    expect(preview.totalAmount).toBe(500000);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/counter-sales/preview`,
      expect.objectContaining({ method: 'POST' }),
    );

    const sale = await createCounterSale({
      warehouseStaffId: 'staff-1',
      items: [{ partId: 'p-1', quantity: 2 }],
    });
    expect(sale.saleId).toBe('sale-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/counter-sales`,
      expect.objectContaining({ method: 'POST' }),
    );

    await fetchCounterSaleById('sale-1');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      `${API_BASE}/counter-sales/sale-1`,
      expect.anything(),
    );

    await fetchCounterSales({ page: 0, size: 10 });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/counter-sales?page=0&size=10'),
      expect.anything(),
    );
  });

  // 10. Error Handling
  it('should throw PartsApiError with status and details when server returns 409 Conflict', async () => {
    const errorBody = {
      success: false,
      message: 'Không đủ số lượng tồn kho khả dụng để thực hiện giữ chỗ (All-or-Nothing)',
      data: {
        conflictType: 'INSUFFICIENT_STOCK',
        shortages: [{ partNumber: 'PT-01', shortageQuantity: 5 }],
      },
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      statusText: 'Conflict',
      headers: { get: () => 'application/json' },
      json: async () => errorBody,
    });

    try {
      await reserveJobCardParts('jc-1', {
        quotationId: 'q-1',
        quotationVersion: 1,
        items: [{ partNumber: 'PT-01', quantity: 10 }],
      });
      expect.unreachable('Should have thrown PartsApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(PartsApiError);
      const apiErr = err as PartsApiError;
      expect(apiErr.status).toBe(409);
      expect(apiErr.message).toContain('Không đủ số lượng tồn kho');
      expect(apiErr.data).toEqual(errorBody.data);
    }
  });

  it('should throw PartsApiError 503 on network connection failure', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Failed to fetch'));

    try {
      await fetchPartById('p-1');
      expect.unreachable('Should have thrown PartsApiError');
    } catch (err) {
      expect(err).toBeInstanceOf(PartsApiError);
      const apiErr = err as PartsApiError;
      expect(apiErr.status).toBe(503);
      expect(apiErr.message).toContain('Không thể kết nối đến máy chủ phụ tùng');
    }
  });
});
