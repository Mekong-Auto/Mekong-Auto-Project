/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReorderSuggestionsTab } from '../components/ReorderSuggestionsTab';
import { CounterSalesTab } from '../components/CounterSalesTab';
import * as partsApi from '../services/parts-api';
import type {
  PartReorderSuggestionDTO,
  PartsPageResponse,
  PartSummaryDTO,
  CounterSalePreviewResponseDTO,
  CounterSaleResponseDTO,
  CounterSaleSummaryResponseDTO,
} from '@mekong/types';

const storageMap: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (k: string) => storageMap[k] ?? null,
  setItem: (k: string, v: string) => {
    storageMap[k] = String(v);
  },
  removeItem: (k: string) => {
    delete storageMap[k];
  },
  clear: () => {
    for (const key of Object.keys(storageMap)) {
      delete storageMap[key];
    }
  },
};

if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'localStorage', {
    value: mockLocalStorage,
    writable: true,
  });
}
if (typeof globalThis !== 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockLocalStorage,
    writable: true,
  });
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

function renderWithClient(ui: React.ReactElement) {
  const testQueryClient = createTestQueryClient();
  return render(<QueryClientProvider client={testQueryClient}>{ui}</QueryClientProvider>);
}

describe('FE-07 Phase 6: Reorder Suggestions & POS Idempotency Fixes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockLocalStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    mockLocalStorage.clear();
    sessionStorage.clear();
  });

  // Mock Reorder Suggestions Data
  const mockSuggestions: PartReorderSuggestionDTO[] = [
    {
      partId: 'part-uuid-oil-filter',
      partNumber: 'FL-001',
      partName: 'Lọc nhớt động cơ Vios',
      unit: 'Cái',
      commercialStatus: 'ACTIVE',
      quantityOnHand: 15,
      quantityReserved: 12,
      quantityAvailable: 3,
      minSafetyStock: 10,
      incomingQuantity: 2,
      suggestedOrderQuantity: 5,
      warehouseLocation: 'KHO-A-01-K1',
      reason: 'Tồn khả dụng (3) thấp hơn định mức an toàn (10). Đã trừ 2 đơn hàng OEM đang về, cần đặt thêm 5 Cái.',
    },
    {
      partId: 'part-uuid-spark-plug',
      partNumber: 'SP-002',
      partName: 'Bugi Iridium Camry',
      unit: 'Cái',
      commercialStatus: 'ACTIVE',
      quantityOnHand: 25,
      quantityReserved: 5,
      quantityAvailable: 20,
      minSafetyStock: 15,
      incomingQuantity: 0,
      suggestedOrderQuantity: 0,
      warehouseLocation: 'KHO-B-02-K3',
      reason: 'Tồn khả dụng (20) đủ đáp ứng định mức an toàn (15).',
    },
    {
      partId: 'part-uuid-old-belt',
      partNumber: 'BT-999',
      partName: 'Dây curoa đời cũ (Ngừng kinh doanh)',
      unit: 'Sợi',
      commercialStatus: 'DISCONTINUED',
      quantityOnHand: 2,
      quantityReserved: 2,
      quantityAvailable: 0,
      minSafetyStock: 5,
      incomingQuantity: 0,
      suggestedOrderQuantity: 5,
      warehouseLocation: 'KHO-C-01-K2',
      reason: 'Phụ tùng đã ngừng kinh doanh thương mại.',
    },
  ];

  const mockSuggestionsPage: PartsPageResponse<PartReorderSuggestionDTO> = {
    content: mockSuggestions,
    page: 0,
    size: 20,
    totalElements: 3,
    totalPages: 1,
    first: true,
    last: true,
  };

  // Mock POS Catalog Data
  const mockPosPart: PartSummaryDTO = {
    partId: 'part-uuid-oil-filter',
    partNumber: 'FL-001',
    partName: 'Lọc nhớt động cơ Vios',
    unit: 'Cái',
    retailPrice: 150000,
    minSafetyStock: 5,
    quantityOnHand: 20,
    quantityReserved: 5,
    quantityAvailable: 15,
    stockStatus: 'IN_STOCK',
    status: 'ACTIVE',
  };

  const mockPartsCatalogPage: PartsPageResponse<PartSummaryDTO> = {
    content: [mockPosPart],
    page: 0,
    size: 50,
    totalElements: 1,
    totalPages: 1,
    first: true,
    last: true,
  };

  const mockPreviewResponse: CounterSalePreviewResponseDTO = {
    totalAmount: 300000,
    allAvailable: true,
    items: [
      {
        partId: 'part-uuid-oil-filter',
        partNumber: 'FL-001',
        partName: 'Lọc nhớt động cơ Vios',
        unit: 'Cái',
        unitPrice: 150000,
        quantityRequested: 2,
        totalPrice: 300000,
        quantityAvailable: 15,
        available: true,
        shortageQuantity: 0,
      },
    ],
  };

  const mockCounterSaleHistory: PartsPageResponse<CounterSaleSummaryResponseDTO> = {
    content: [],
    page: 0,
    size: 10,
    totalElements: 0,
    totalPages: 1,
    first: true,
    last: true,
  };

  describe('1. Reorder Suggestions Tab Component', () => {
    it('renders reorder suggestions table with incoming quantities and backend reasons', async () => {
      vi.spyOn(partsApi, 'fetchReorderSuggestions').mockResolvedValue(mockSuggestionsPage);

      renderWithClient(<ReorderSuggestionsTab />);

      await waitFor(() => {
        expect(screen.getByText('FL-001')).toBeDefined();
        expect(screen.getByText('SP-002')).toBeDefined();
        expect(screen.getByText('BT-999')).toBeDefined();
      });

      // Verify incoming OEM goods displayed
      expect(screen.getByText('+2')).toBeDefined();

      // Verify suggested quantity
      expect(screen.getByText('5 Cái')).toBeDefined();
      expect(screen.getByText('Đủ hàng')).toBeDefined();

      // Verify discontinued badge
      expect(screen.getByText('Ngừng KD')).toBeDefined();

      // Verify warehouse location
      expect(screen.getByText('KHO-A-01-K1')).toBeDefined();
      expect(screen.getByText('KHO-B-02-K3')).toBeDefined();
    });

    it('triggers search by keyword when user types into search input', async () => {
      const fetchSpy = vi.spyOn(partsApi, 'fetchReorderSuggestions').mockResolvedValue(mockSuggestionsPage);

      renderWithClient(<ReorderSuggestionsTab />);

      const searchInput = screen.getByPlaceholderText('Tìm theo mã SKU hoặc tên phụ tùng...');
      fireEvent.change(searchInput, { target: { value: 'FL-001' } });

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            keyword: 'FL-001',
          })
        );
      });
    });

    it('triggers filter by warehouse location', async () => {
      const fetchSpy = vi.spyOn(partsApi, 'fetchReorderSuggestions').mockResolvedValue(mockSuggestionsPage);

      renderWithClient(<ReorderSuggestionsTab />);

      const selects = screen.getAllByRole('combobox');
      const locationSelect = selects[0]; // first select is location
      fireEvent.click(locationSelect);
      fireEvent.click(screen.getByRole('option', { name: 'Khu A (KHO-A)' }));

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            location: 'KHO-A',
          })
        );
      });
    });

    it('toggles onlySuggested checkbox to filter items needing reorder', async () => {
      const fetchSpy = vi.spyOn(partsApi, 'fetchReorderSuggestions').mockResolvedValue(mockSuggestionsPage);

      renderWithClient(<ReorderSuggestionsTab />);

      const checkbox = screen.getByLabelText(/Chỉ xem phụ tùng cần đặt/i);
      fireEvent.click(checkbox);

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            onlySuggested: true,
          })
        );
      });
    });

    it('opens confirmation modal on "Tạo đơn PO" and navigates with prefill without auto-saving', async () => {
      vi.spyOn(partsApi, 'fetchReorderSuggestions').mockResolvedValue(mockSuggestionsPage);
      const onNavigateMock = vi.fn();

      renderWithClient(<ReorderSuggestionsTab onNavigateToCreatePO={onNavigateMock} />);

      await waitFor(() => {
        expect(screen.getByText('FL-001')).toBeDefined();
      });

      // Find the "Tạo đơn PO" button for FL-001
      const createPoButtons = screen.getAllByRole('button', { name: /Tạo đơn PO/i });
      fireEvent.click(createPoButtons[0]);

      // Check confirmation modal opens
      await waitFor(() => {
        expect(screen.getByText('Xác nhận Lập đơn đặt hàng OEM')).toBeDefined();
      });

      expect(screen.getByText(/Đơn hàng sẽ KHÔNG tự động gửi nếu bạn chưa xác nhận lưu/i)).toBeDefined();

      // Click confirm navigate button
      const confirmButton = screen.getByRole('button', { name: /Chuyển sang Đơn OEM/i });
      fireEvent.click(confirmButton);

      expect(onNavigateMock).toHaveBeenCalledWith({
        partNumber: 'FL-001',
        quantity: 5,
      });
    });
  });

  describe('2. POS Counter Sales Idempotency & Conflict Fixes', () => {
    it('persists unverified transaction in localStorage on timeout and locks cart', async () => {
      vi.spyOn(partsApi, 'fetchParts').mockResolvedValue(mockPartsCatalogPage);
      vi.spyOn(partsApi, 'previewCounterSale').mockResolvedValue(mockPreviewResponse);
      // Simulate network timeout on checkout
      vi.spyOn(partsApi, 'createCounterSale').mockRejectedValue(new Error('Gateway Timeout (504)'));
      vi.spyOn(partsApi, 'fetchCounterSales').mockResolvedValue(mockCounterSaleHistory);

      renderWithClient(<CounterSalesTab />);

      // Search part first to populate active parts
      fireEvent.change(screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i), {
        target: { value: 'FL-001' },
      });

      await waitFor(() => {
        expect(screen.getByText('FL-001')).toBeDefined();
      });

      // Add part to cart
      const addButtons = screen.getAllByRole('button', { name: /Thêm/i });
      fireEvent.click(addButtons[0]);

      await waitFor(() => {
        expect(screen.getAllByText(/150\.000/i).length).toBeGreaterThan(0);
      });

      // Set quantity to 2
      const qtyInput = screen.getByDisplayValue('1');
      fireEvent.change(qtyInput, { target: { value: '2' } });

      await waitFor(() => {
        const previewMatches = screen.getAllByText('300.000 ₫');
        expect(previewMatches.length).toBeGreaterThan(0);
      });

      // Preview Cart before Checkout
      fireEvent.click(screen.getByRole('button', { name: /Xem trước & Kiểm tra tồn \(Preview\)/i }));
      await waitFor(() => expect(screen.getByText(/Tồn kho đáp ứng đầy đủ/i)).toBeDefined());

      // Click Confirm Checkout
      const checkoutBtn = screen.getByRole('button', { name: /Xác nhận bán lẻ & Xuất kho/i });
      fireEvent.click(checkoutBtn);

      // Wait for error state and verify pending transaction is preserved
      await waitFor(() => {
        expect(screen.getByText(/Giao dịch chưa thể xác minh/i)).toBeDefined();
      });

      // Verify transaction is stored in storage
      const savedPending =
        mockLocalStorage.getItem('mekong_pos_pending_transaction') ||
        sessionStorage.getItem('mekong_pos_pending_transaction');
      expect(savedPending).not.toBeNull();
      const parsed = JSON.parse(savedPending!);
      expect(parsed.requestId).toBeDefined();
      expect(parsed.payload.items[0].partId).toBe('part-uuid-oil-filter');

      // Verify cart modifications are locked
      expect((screen.getByRole('button', { name: /Xác nhận bán lẻ & Xuất kho/i }) as HTMLButtonElement).disabled).toBe(true);
      expect(screen.getByTitle('Xóa khỏi giỏ').hasAttribute('disabled')).toBe(true);
      expect(screen.getByRole('button', { name: /Thử lại/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /Đối soát lịch sử/i })).toBeDefined();
    });

    it('differentiates HTTP 409 Conflict payload mismatch and handles retry gracefully', async () => {
      vi.spyOn(partsApi, 'fetchParts').mockResolvedValue(mockPartsCatalogPage);
      vi.spyOn(partsApi, 'previewCounterSale').mockResolvedValue(mockPreviewResponse);
      // Simulate 409 Conflict with payload mismatch
      const conflictError = Object.assign(new Error('Conflict: Request ID exists with different payload'), {
        status: 409,
        response: {
          status: 409,
          data: {
            code: 'IDEMPOTENCY_PAYLOAD_MISMATCH',
            message: 'Mã Request ID đã được gửi trước đó với giỏ hàng khác.',
          },
        },
      });
      vi.spyOn(partsApi, 'createCounterSale').mockRejectedValue(conflictError);
      vi.spyOn(partsApi, 'fetchCounterSales').mockResolvedValue(mockCounterSaleHistory);

      renderWithClient(<CounterSalesTab />);

      // Search part first to populate active parts
      fireEvent.change(screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i), {
        target: { value: 'FL-001' },
      });

      await waitFor(() => {
        expect(screen.getByText('FL-001')).toBeDefined();
      });

      // Add to cart and checkout
      const addButtons = screen.getAllByRole('button', { name: /Thêm/i });
      fireEvent.click(addButtons[0]);

      await waitFor(() => {
        expect(screen.getAllByText(/150\.000/i).length).toBeGreaterThan(0);
      });

      // Preview Cart before Checkout
      fireEvent.click(screen.getByRole('button', { name: /Xem trước & Kiểm tra tồn \(Preview\)/i }));
      await waitFor(() => expect(screen.getByText(/Tồn kho đáp ứng đầy đủ/i)).toBeDefined());

      const checkoutBtn = screen.getByRole('button', { name: /Xác nhận bán lẻ & Xuất kho/i });
      fireEvent.click(checkoutBtn);

      await waitFor(() => {
        expect(screen.getByText(/Trùng lặp Request ID nhưng khác nội dung giao dịch/i)).toBeDefined();
      });
    });

    it('reconciles pending transaction when found in backend history and displays receipt', async () => {
      const fixedRequestId = 'req-test-uuid-reconcile-123';
      const existingSaleRecord: CounterSaleResponseDTO = {
        saleId: 'sale-uuid-rec-001',
        saleNumber: 'POS-20261125-0001',
        warehouseStaffId: 'staff-01',
        customerId: 'Khách lẻ (Walk-in)',
        totalAmount: 300000,
        requestId: fixedRequestId,
        createdAt: '2026-11-25T10:00:00Z',
        items: [
          {
            itemId: 'item-01',
            partId: 'part-uuid-oil-filter',
            partNumber: 'FL-001',
            partName: 'Lọc nhớt động cơ Vios',
            unit: 'Cái',
            quantity: 2,
            unitPrice: 150000,
            totalPrice: 300000,
          },
        ],
      };

      // Set initial pending transaction in storage
      const initialPendingData = JSON.stringify({
        requestId: fixedRequestId,
        payload: {
          requestId: fixedRequestId,
          warehouseStaffId: 'staff-01',
          customerId: null,
          items: [{ partId: 'part-uuid-oil-filter', quantity: 2, unitPrice: 150000 }],
        },
        timestamp: Date.now(),
        status: 'FAILED',
      });
      mockLocalStorage.setItem('mekong_pos_pending_transaction', initialPendingData);
      sessionStorage.setItem('mekong_pos_pending_transaction', initialPendingData);

      vi.spyOn(partsApi, 'fetchParts').mockResolvedValue(mockPartsCatalogPage);
      vi.spyOn(partsApi, 'fetchCounterSales').mockResolvedValue({
        content: [
          {
            saleId: fixedRequestId,
            saleNumber: 'POS-20261125-0001',
            warehouseStaffId: 'staff-01',
            customerId: 'Khách lẻ (Walk-in)',
            totalAmount: 300000,
            totalItemCount: 1,
            createdAt: '2026-11-25T10:00:00Z',
          },
        ],
        page: 0,
        size: 10,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      });
      vi.spyOn(partsApi, 'fetchCounterSaleById').mockResolvedValue(existingSaleRecord);

      renderWithClient(<CounterSalesTab />);

      await waitFor(() => {
        expect(screen.getByText(/chưa được xác nhận hoàn tất trên máy chủ/i)).toBeDefined();
      });

      // Click "Đối soát lịch sử"
      const reconcileBtn = screen.getByRole('button', { name: /Đối soát lịch sử/i });
      fireEvent.click(reconcileBtn);

      // Verify that reconciliation resolves the sale and displays receipt modal
      await waitFor(() => {
        expect(screen.getByText('Phiếu Bán Lẻ & Xuất Kho Thành Công')).toBeDefined();
        expect(screen.getByText('POS-20261125-0001')).toBeDefined();
        expect(screen.getByText('In phiếu bán phụ tùng')).toBeDefined();
      });

      // Verify localStorage was cleared after successful reconciliation
      expect(localStorage.getItem('mekong_pos_pending_transaction')).toBeNull();
    });
  });
});
