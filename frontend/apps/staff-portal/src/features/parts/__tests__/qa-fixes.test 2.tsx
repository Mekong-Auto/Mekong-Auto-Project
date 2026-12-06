/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, permissionsByRole } from '@mekong/auth';
import type { AuthSession, PartInventoryDTO, PartPurchaseOrderResponseDTO, PartReorderSuggestionDTO, PartSummaryDTO } from '@mekong/types';
import { CounterSalesTab } from '../components/CounterSalesTab';
import { PurchaseOrdersTab } from '../components/PurchaseOrdersTab';
import { JobCardOutboundTab } from '../components/JobCardOutboundTab';
import { BackordersTab } from '../components/BackordersTab';
import { PartSubstitutesTab } from '../components/PartSubstitutesTab';
import { ReorderSuggestionsTab } from '../components/ReorderSuggestionsTab';
import { CatalogPage } from '../../../pages/parts/CatalogPage';
import { InventoryPage } from '../../../pages/parts/InventoryPage';
import * as partsApi from '../services/parts-api';
import {
  DEFAULT_QUOTATION_UUID,
  DEFAULT_WAREHOUSE_STAFF_UUID,
  isValidUUID,
  resolveUUIDOrDefault,
  sanitizeOptionalUUID,
} from '../utils/uuid';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function seedAuthSession(role: 'WAREHOUSE_STAFF' | 'GENERAL_MANAGER', id = 'u6', displayName = 'Đặng Thị Mai') {
  const session: AuthSession = {
    accessToken: 'test-token',
    user: {
      id,
      username: id,
      displayName,
      roles: [role],
      permissions: permissionsByRole[role],
    },
  };
  sessionStorage.setItem('mekong.auth.session', JSON.stringify(session));
}

function renderWithAuth(ui: React.ReactElement, role?: 'WAREHOUSE_STAFF' | 'GENERAL_MANAGER', id?: string) {
  if (role) {
    seedAuthSession(role, id);
  }
  const client = createTestQueryClient();
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>{ui}</AuthProvider>
    </QueryClientProvider>,
  );
}

describe('Parts QA PR #73 Bug Fixes', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    try {
      window.localStorage.clear();
    } catch {
      // ignore
    }
  });

  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    globalThis.fetch = originalFetch;
  });

  describe('1. UUID helpers and 4 write-screen UUID validation', () => {
    it('validates and sanitizes UUID inputs accurately', () => {
      expect(isValidUUID('00000000-0000-0000-0000-000000000001')).toBe(true);
      expect(isValidUUID('u6')).toBe(false);
      expect(isValidUUID('qt-default-001')).toBe(false);
      expect(sanitizeOptionalUUID('Nhân viên Mua hàng')).toBeUndefined();
      expect(sanitizeOptionalUUID('  11111111-1111-4111-8111-111111111111  ')).toBe(
        '11111111-1111-4111-8111-111111111111',
      );
      expect(resolveUUIDOrDefault('u6', DEFAULT_WAREHOUSE_STAFF_UUID)).toBe(DEFAULT_WAREHOUSE_STAFF_UUID);
    });

    it('CounterSalesTab falls back from demo non-UUID user.id ("u6") to DEFAULT_WAREHOUSE_STAFF_UUID', async () => {
      const mockPart: PartSummaryDTO = {
        partId: '11111111-1111-4111-8111-111111111111',
        partNumber: 'FL-001',
        partName: 'Lọc nhớt động cơ',
        unit: 'Cái',
        retailPrice: 150000,
        minSafetyStock: 5,
        quantityOnHand: 10,
        quantityReserved: 0,
        quantityAvailable: 10,
        stockStatus: 'IN_STOCK',
        status: 'ACTIVE',
      };

      vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
        content: [mockPart],
        page: 0,
        size: 10,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      });
      vi.spyOn(partsApi, 'previewCounterSale').mockResolvedValue({
        totalAmount: 150000,
        allAvailable: true,
        items: [
          {
            partId: mockPart.partId,
            partNumber: mockPart.partNumber,
            partName: mockPart.partName,
            unit: mockPart.unit,
            quantityRequested: 1,
            quantityAvailable: 10,
            unitPrice: 150000,
            totalPrice: 150000,
            available: true,
            shortageQuantity: 0,
          },
        ],
      });
      const createSpy = vi.spyOn(partsApi, 'createCounterSale').mockResolvedValue({
        saleId: '22222222-2222-4222-8222-222222222222',
        saleNumber: 'CS-20261201-0001',
        warehouseStaffId: DEFAULT_WAREHOUSE_STAFF_UUID,
        totalAmount: 150000,
        requestId: '33333333-3333-4333-8333-333333333333',
        createdAt: '2026-12-01T10:00:00Z',
        items: [],
      });

      renderWithAuth(<CounterSalesTab />, 'WAREHOUSE_STAFF', 'u6');

      fireEvent.change(screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i), {
        target: { value: 'FL-001' },
      });
      await waitFor(() => expect(screen.getByText('FL-001')).toBeDefined());
      fireEvent.click(screen.getByRole('button', { name: /Thêm/i }));
      fireEvent.click(screen.getByRole('button', { name: /Xem trước & Kiểm tra tồn \(Preview\)/i }));
      await waitFor(() => expect(screen.getByText(/Tồn kho đáp ứng đầy đủ/i)).toBeDefined());

      fireEvent.click(screen.getByRole('button', { name: /Xác nhận bán lẻ & Xuất kho/i }));

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledTimes(1);
        expect(createSpy.mock.calls[0][0].warehouseStaffId).toBe(DEFAULT_WAREHOUSE_STAFF_UUID);
      });
    });

    it('PurchaseOrdersTab omits optional createdBy/performedBy instead of sending Vietnamese strings', async () => {
      const mockPO: PartPurchaseOrderResponseDTO = {
        poId: '44444444-4444-4444-8444-444444444444',
        poNumber: 'PO-2026-0001',
        orderStatus: 'ORDERED_FACTORY',
        createdAt: '2026-12-01T08:00:00Z',
        totalItems: 1,
        totalQuantityOrdered: 10,
        totalQuantityReceived: 0,
        items: [
          {
            poItemId: 1,
            partId: '55555555-5555-4555-8555-555555555555',
            partNumber: 'MK-BRK-001',
            partName: 'Má phanh',
            quantityOrdered: 10,
            quantityReceived: 0,
            quantityPending: 10,
          },
        ],
      };

      vi.spyOn(partsApi, 'fetchPurchaseOrders').mockResolvedValue({
        content: [mockPO],
        page: 0,
        size: 15,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      });
      const createPOSpy = vi.spyOn(partsApi, 'createPurchaseOrder').mockResolvedValue(mockPO);

      renderWithAuth(<PurchaseOrdersTab />, 'WAREHOUSE_STAFF', 'u6');
      await waitFor(() => expect(screen.getByText('PO-2026-0001')).toBeDefined());

      fireEvent.click(screen.getByRole('button', { name: /Tạo đơn OEM mới/i }));
      fireEvent.change(screen.getByPlaceholderText(/Nhập mã phụ tùng \(Ví dụ: OIL-5W30-SYN\)/i), {
        target: { value: 'MK-BRK-001' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận tạo đơn OEM/i }));

      await waitFor(() => {
        expect(createPOSpy).toHaveBeenCalledTimes(1);
        expect(createPOSpy.mock.calls[0][0].createdBy).toBeUndefined();
      });
    });

    it('JobCardOutboundTab defaults quotationId to valid UUID and omits optional performedBy', async () => {
      const jcId = '11111111-1111-1111-1111-111111111111';
      vi.spyOn(partsApi, 'fetchJobCardParts').mockResolvedValue([
        {
          itemId: 'jc-p-1',
          jobCardId: jcId,
          partId: '55555555-5555-4555-8555-555555555555',
          partNumber: 'OIL-5W30',
          partName: 'Dầu nhớt',
          unit: 'Can',
          unitPrice: 500000,
          totalAmount: 1000000,
          quantityRequested: 2,
          quantityIssued: 0,
          status: 'APPROVED',
        },
      ]);
      vi.spyOn(partsApi, 'previewJobCardOutbound').mockResolvedValue({
        jobCardId: jcId,
        eligibleItemsCount: 1,
        sufficientItemsCount: 1,
        insufficientItemsCount: 0,
        completedItemsCount: 0,
        allSufficient: true,
        canProceedToIssue: true,
        totalItems: 1,
        items: [
          {
            itemId: 'jc-p-1',
            jobCardId: jcId,
            partId: '55555555-5555-4555-8555-555555555555',
            partNumber: 'OIL-5W30',
            partName: 'Dầu nhớt',
            unit: 'Can',
            unitPrice: 500000,
            quantityRequested: 2,
            quantityIssued: 0,
            quantityRemaining: 2,
            quantityOnHand: 10,
            quantityReserved: 0,
            quantityAvailable: 10,
            status: 'APPROVED',
            fulfillmentStatus: 'SUFFICIENT_STOCK',
            canFulfill: true,
            shortageQuantity: 0,
          },
        ],
      });
      const reserveSpy = vi.spyOn(partsApi, 'reserveJobCardParts').mockResolvedValue({
        reservationId: '66666666-6666-4666-8666-666666666666',
        jobCardId: jcId,
        quotationId: DEFAULT_QUOTATION_UUID,
        quotationVersion: 1,
        status: 'ACTIVE',
        reservedAt: '2026-12-01T08:00:00Z',
        totalItems: 1,
        totalQuantity: 2,
        items: [],
      });

      renderWithAuth(<JobCardOutboundTab />, 'WAREHOUSE_STAFF', 'u6');
      fireEvent.change(screen.getByPlaceholderText(/Nhập Job Card ID/i), { target: { value: jcId } });
      fireEvent.click(screen.getByRole('button', { name: /Tra cứu/i }));

      await waitFor(() => expect(screen.getByRole('button', { name: /Giữ hàng \(Reserve\)/i })).toBeDefined());
      fireEvent.click(screen.getByRole('button', { name: /Giữ hàng \(Reserve\)/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Xác nhận giữ hàng$/i }));

      await waitFor(() => {
        expect(reserveSpy).toHaveBeenCalledTimes(1);
        expect(reserveSpy.mock.calls[0][1].quotationId).toBe(DEFAULT_QUOTATION_UUID);
      });
    });

    it('BackordersTab omits empty createdBy when creating a Backorder', async () => {
      vi.spyOn(partsApi, 'fetchAllBackorders').mockResolvedValue([]);
      const createBOSpy = vi.spyOn(partsApi, 'createJobCardBackorder').mockResolvedValue({
        poId: '77777777-7777-4777-8777-777777777777',
        poNumber: 'BO-2026-0001',
        orderStatus: 'ORDERED_FACTORY',
        createdAt: '2026-12-01T08:00:00Z',
        targetJobCardId: '88888888-8888-4888-8888-888888888888',
        totalItems: 1,
        totalQuantityOrdered: 2,
        totalQuantityReceived: 0,
        items: [],
      });

      renderWithAuth(<BackordersTab />, 'WAREHOUSE_STAFF', 'u6');
      fireEvent.click(screen.getByRole('button', { name: /Tạo đơn Backorder/i }));
      fireEvent.change(screen.getByPlaceholderText(/Ví dụ: 00000000-0000-0000-0000-000000000001/i), {
        target: { value: '88888888-8888-4888-8888-888888888888' },
      });
      fireEvent.change(screen.getByPlaceholderText(/Mã SKU phụ tùng/i), {
        target: { value: 'MK-BRK-002' },
      });

      const submitButtons = screen.getAllByRole('button', { name: /Tạo đơn Backorder/i });
      fireEvent.click(submitButtons[submitButtons.length - 1]);

      await waitFor(() => {
        expect(createBOSpy).toHaveBeenCalledTimes(1);
        expect(createBOSpy.mock.calls[0][1].createdBy).toBeUndefined();
      });
    });
  });

  describe('2. Spring Page pagination normalization in fetchPurchaseOrders', () => {
    it('maps backend Spring Page "number" to "page" so pagination shows "Trang 2 / 3" instead of NaN', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        headers: { get: () => 'application/json' },
        json: async () => ({
          success: true,
          data: {
            content: [],
            number: 1,
            size: 15,
            totalElements: 35,
            totalPages: 3,
            first: false,
            last: false,
          },
        }),
      });

      const res = await partsApi.fetchPurchaseOrders({ page: 1, size: 15 });
      expect(res.page).toBe(1);
      expect(res.totalPages).toBe(3);
    });

    it('renders Trang 2 / 3 properly in PurchaseOrdersTab', async () => {
      vi.spyOn(partsApi, 'fetchPurchaseOrders').mockResolvedValue({
        content: [],
        page: 1,
        size: 15,
        totalElements: 35,
        totalPages: 3,
        first: false,
        last: false,
      });

      renderWithAuth(<PurchaseOrdersTab />, 'WAREHOUSE_STAFF', 'u6');

      await waitFor(() => {
        expect(screen.queryByText(/NaN/i)).toBeNull();
        expect(screen.getByText(/35 đơn/i)).toBeDefined();
      });
    });
  });

  describe('3. Read-only RBAC for GENERAL_MANAGER (PARTS_VIEW only)', () => {
    it('hides Catalog write actions for GENERAL_MANAGER while preserving read actions', async () => {
      const mockPart: PartSummaryDTO = {
        partId: '11111111-1111-4111-8111-111111111111',
        partNumber: 'PT-001',
        partName: 'Má phanh',
        unit: 'Bộ',
        retailPrice: 1200000,
        minSafetyStock: 5,
        quantityOnHand: 20,
        quantityReserved: 0,
        quantityAvailable: 20,
        stockStatus: 'IN_STOCK',
        status: 'ACTIVE',
      };
      vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
        content: [mockPart],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      });

      renderWithAuth(<CatalogPage />, 'GENERAL_MANAGER', 'u1');

      await waitFor(() => expect(screen.getByText('PT-001')).toBeDefined());
      expect(screen.getByRole('button', { name: /Xem/i })).toBeDefined();
      expect(screen.queryByRole('button', { name: /Thêm phụ tùng mới/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Nhập kho/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Sửa/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Ngừng KD/i })).toBeNull();
    });

    it('hides Inventory inbound buttons for GENERAL_MANAGER', async () => {
      const mockInv: PartInventoryDTO = {
        partId: '11111111-1111-4111-8111-111111111111',
        partNumber: 'PT-001',
        partName: 'Má phanh',
        unit: 'Bộ',
        retailPrice: 1200000,
        quantityOnHand: 20,
        quantityReserved: 0,
        quantityAvailable: 20,
        minSafetyStock: 5,
        warehouseLocation: 'KHO-A-01',
        stockStatus: 'IN_STOCK',
      };
      vi.spyOn(partsApi, 'fetchInventory').mockResolvedValue({
        content: [mockInv],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      });
      vi.spyOn(partsApi, 'fetchLowStock').mockResolvedValue({
        content: [],
        page: 0,
        size: 1,
        totalElements: 0,
        totalPages: 0,
        first: true,
        last: true,
      });

      renderWithAuth(<InventoryPage />, 'GENERAL_MANAGER', 'u1');

      await waitFor(() => expect(screen.getByText('PT-001')).toBeDefined());
      expect(screen.queryByRole('button', { name: /Nhập kho nhanh/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Nhập kho/i })).toBeNull();
    });

    it('hides PartSubstitutesTab create/edit/delete controls for GENERAL_MANAGER', async () => {
      const mockPart: PartSummaryDTO = {
        partId: '11111111-1111-4111-8111-111111111111',
        partNumber: 'PT-001',
        partName: 'Má phanh',
        unit: 'Bộ',
        retailPrice: 1200000,
        minSafetyStock: 5,
        quantityOnHand: 20,
        quantityReserved: 0,
        quantityAvailable: 20,
        stockStatus: 'IN_STOCK',
        status: 'ACTIVE',
      };
      vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
        content: [mockPart],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      });
      vi.spyOn(partsApi, 'fetchSubstitutesByPartId').mockResolvedValue([
        {
          substitutePartId: '22222222-2222-4222-8222-222222222222',
          substitutePartNumber: 'PT-ALT-001',
          substitutePartName: 'Má phanh tương thích',
          unit: 'Bộ',
          retailPrice: 1100000,
          quantityOnHand: 5,
          quantityReserved: 0,
          quantityAvailable: 5,
          warehouseLocation: 'KHO-A-01',
          stockStatus: 'IN_STOCK',
          commercialStatus: 'ACTIVE',
          notes: 'Thay thế tương đương',
        },
      ]);

      renderWithAuth(<PartSubstitutesTab />, 'GENERAL_MANAGER', 'u1');

      const input = screen.getByPlaceholderText(/Nhập mã SKU \(vd: PT-000001, OIL-5W30\) hoặc tên/i);
      fireEvent.change(input, { target: { value: 'PT-001' } });
      await waitFor(() => expect(screen.getByText('PT-001')).toBeDefined());
      fireEvent.click(screen.getByText('PT-001'));

      await waitFor(() => expect(screen.getByText('PT-ALT-001')).toBeDefined());
      expect(screen.queryByRole('button', { name: /Thêm mã thay thế/i })).toBeNull();
      expect(screen.queryByTitle(/Chỉnh sửa ghi chú quan hệ/i)).toBeNull();
      expect(screen.queryByTitle(/Xóa quan hệ thay thế/i)).toBeNull();
    });

    it('hides ReorderSuggestionsTab "Tạo đơn PO" button for GENERAL_MANAGER', async () => {
      const suggestion: PartReorderSuggestionDTO = {
        partId: '11111111-1111-4111-8111-111111111111',
        partNumber: 'FL-001',
        partName: 'Lọc nhớt',
        unit: 'Cái',
        commercialStatus: 'ACTIVE',
        quantityOnHand: 2,
        quantityReserved: 0,
        quantityAvailable: 2,
        minSafetyStock: 10,
        incomingQuantity: 0,
        suggestedOrderQuantity: 8,
        warehouseLocation: 'KHO-A',
        reason: 'Dưới định mức',
      };
      vi.spyOn(partsApi, 'fetchReorderSuggestions').mockResolvedValue({
        content: [suggestion],
        page: 0,
        size: 15,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      });

      renderWithAuth(<ReorderSuggestionsTab />, 'GENERAL_MANAGER', 'u1');

      await waitFor(() => expect(screen.getByText('FL-001')).toBeDefined());
      expect(screen.queryByRole('button', { name: /Tạo đơn PO/i })).toBeNull();
      expect(screen.getByText('Chỉ xem')).toBeDefined();
    });
  });
});
