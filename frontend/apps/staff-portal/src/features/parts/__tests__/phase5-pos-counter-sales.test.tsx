/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CounterSalesTab } from '../components/CounterSalesTab';
import * as partsApi from '../services/parts-api';
import type {
  PartSummaryDTO,
  CounterSalePreviewResponseDTO,
  CounterSaleResponseDTO,
  CounterSaleSummaryResponseDTO,
  PartsPageResponse,
} from '@mekong/types';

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

function clearAllStorage() {
  try {
    sessionStorage.clear();
  } catch {
    // ignore
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  } catch {
    // ignore
  }
}

describe('FE-06 Phase 5: POS Counter Sales Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearAllStorage();
  });

  afterEach(() => {
    cleanup();
    clearAllStorage();
  });

  const mockPart1: PartSummaryDTO = {
    partId: 'part-uuid-oil-filter',
    partNumber: 'FL-001',
    partName: 'Lọc nhớt Toyota Vios/Yaris',
    unit: 'Cái',
    retailPrice: 150000,
    minSafetyStock: 5,
    quantityOnHand: 20,
    quantityReserved: 5,
    quantityAvailable: 15,
    stockStatus: 'IN_STOCK',
    status: 'ACTIVE',
  };

  const mockPart2: PartSummaryDTO = {
    partId: 'part-uuid-brake-pad',
    partNumber: 'BP-002',
    partName: 'Bố thắng trước Innova',
    unit: 'Bộ',
    retailPrice: 850000,
    minSafetyStock: 2,
    quantityOnHand: 1,
    quantityReserved: 0,
    quantityAvailable: 1,
    stockStatus: 'LOW_STOCK',
    status: 'ACTIVE',
  };

  const mockPreviewResponse: CounterSalePreviewResponseDTO = {
    totalAmount: 300000,
    allAvailable: true,
    items: [
      {
        partId: 'part-uuid-oil-filter',
        partNumber: 'FL-001',
        partName: 'Lọc nhớt Toyota Vios/Yaris',
        unit: 'Cái',
        quantityRequested: 2,
        quantityAvailable: 15,
        unitPrice: 150000,
        totalPrice: 300000,
        available: true,
        shortageQuantity: 0,
      },
    ],
  };

  const mockSaleResponse: CounterSaleResponseDTO = {
    saleId: 'sale-uuid-001',
    saleNumber: 'CS-20261125-0001',
    requestId: 'req-uuid-12345',
    customerId: undefined,
    warehouseStaffId: '00000000-0000-0000-0000-000000000001',
    totalAmount: 300000,
    createdAt: new Date().toISOString(),
    items: [
      {
        itemId: 'item-uuid-01',
        partId: 'part-uuid-oil-filter',
        partNumber: 'FL-001',
        partName: 'Lọc nhớt Toyota Vios/Yaris',
        unit: 'Cái',
        quantity: 2,
        unitPrice: 150000,
        totalPrice: 300000,
      },
    ],
  };

  const mockHistoryPage: PartsPageResponse<CounterSaleSummaryResponseDTO> = {
    content: [
      {
        saleId: 'sale-uuid-001',
        saleNumber: 'CS-20261125-0001',
        customerId: undefined,
        warehouseStaffId: '00000000-0000-0000-0000-000000000001',
        totalAmount: 300000,
        totalItemCount: 1,
        createdAt: new Date().toISOString(),
      },
    ],
    page: 0,
    size: 10,
    totalElements: 1,
    totalPages: 1,
    first: true,
    last: true,
  };

  it('1. Renders POS view correctly with empty cart and controls', () => {
    renderWithClient(<CounterSalesTab />);

    expect(screen.getByText(/Bán Phụ Tùng Tại Quầy \(POS Counter Sales\)/i)).toBeDefined();
    expect(screen.getByText(/Lập phiếu bán lẻ \(POS\)/i)).toBeDefined();
    expect(screen.getByText(/Lịch sử bán lẻ & Phiếu xuất/i)).toBeDefined();
    expect(screen.getByText(/Giỏ hàng đang trống/i)).toBeDefined();
    expect(screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i)).toBeDefined();
  });

  it('2. Searches active parts and adds an item into the POS cart', async () => {
    vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
      content: [mockPart1],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });

    renderWithClient(<CounterSalesTab />);

    const searchInput = screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i);
    fireEvent.change(searchInput, { target: { value: 'FL-001' } });

    await waitFor(() => {
      expect(screen.getByText('FL-001')).toBeDefined();
    });

    const addBtn = screen.getByRole('button', { name: /Thêm/i });
    fireEvent.click(addBtn);

    // Cart should now display the added item
    expect(screen.getByText(/Giỏ hàng xuất bán \(1 món\)/i)).toBeDefined();
    expect(screen.getByText('Lọc nhớt Toyota Vios/Yaris')).toBeDefined();
    expect(screen.getAllByText(/150.000\s*₫/i).length).toBeGreaterThan(0);
  });

  it('3. Modifies item quantity in cart and updates totals', async () => {
    vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
      content: [mockPart1],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });

    renderWithClient(<CounterSalesTab />);

    const searchInput = screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i);
    fireEvent.change(searchInput, { target: { value: 'FL-001' } });

    await waitFor(() => {
      expect(screen.getByText('FL-001')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /Thêm/i }));

    // Increment quantity via spinbutton
    const qtyInputs = screen.getAllByRole('spinbutton');
    expect((qtyInputs[0] as HTMLInputElement).value).toBe('1');

    // Direct change quantity to 2
    fireEvent.change(qtyInputs[0], { target: { value: '2' } });
    expect((qtyInputs[0] as HTMLInputElement).value).toBe('2');
    expect(screen.getAllByText(/300.000\s*₫/i).length).toBeGreaterThan(0);
  });

  it('4. Executes Preview cart via API and updates backend calculated prices', async () => {
    vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
      content: [mockPart1],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });
    const previewSpy = vi.spyOn(partsApi, 'previewCounterSale').mockResolvedValue(mockPreviewResponse);

    renderWithClient(<CounterSalesTab />);

    const searchInput = screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i);
    fireEvent.change(searchInput, { target: { value: 'FL-001' } });

    await waitFor(() => {
      expect(screen.getByText('FL-001')).toBeDefined();
    });
    fireEvent.click(screen.getByRole('button', { name: /Thêm/i }));
    await waitFor(() => expect(screen.getByText(/Giỏ hàng xuất bán \(1 món\)/i)).toBeDefined());

    const previewBtn = screen.getByRole('button', { name: /Xem trước & Kiểm tra tồn \(Preview\)/i });
    fireEvent.click(previewBtn);

    await waitFor(() => {
      expect(previewSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Tồn kho đáp ứng đầy đủ \(1 món\)/i)).toBeDefined();
    });
  });

  it('5. Blocks checkout when cart items exceed available stock (allAvailable = false)', async () => {
    vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
      content: [mockPart2],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });
    vi.spyOn(partsApi, 'previewCounterSale').mockResolvedValue({
      totalAmount: 1700000,
      allAvailable: false,
      items: [
        {
          partId: 'part-uuid-brake-pad',
          partNumber: 'BP-002',
          partName: 'Bố thắng trước Innova',
          unit: 'Bộ',
          quantityRequested: 2,
          quantityAvailable: 1,
          unitPrice: 850000,
          totalPrice: 1700000,
          available: false,
          shortageQuantity: 1,
        },
      ],
    });

    renderWithClient(<CounterSalesTab />);

    const searchInput = screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i);
    fireEvent.change(searchInput, { target: { value: 'BP-002' } });

    await waitFor(() => {
      expect(screen.getByText('BP-002')).toBeDefined();
    });
    fireEvent.click(screen.getByRole('button', { name: /Thêm/i }));
    await waitFor(() => expect(screen.getByText(/Giỏ hàng xuất bán \(1 món\)/i)).toBeDefined());

    // Preview
    fireEvent.click(screen.getByRole('button', { name: /Xem trước & Kiểm tra tồn \(Preview\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/Một số món thiếu hàng trong kho/i)).toBeDefined();
    });

    // Checkout button should be disabled
    const checkoutBtn = screen.getByRole('button', { name: /Xác nhận bán lẻ & Xuất kho/i }) as HTMLButtonElement;
    expect(checkoutBtn.disabled).toBe(true);
  });

  it('6. Successfully confirms sale via createCounterSale and displays receipt modal', async () => {
    vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
      content: [mockPart1],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });
    vi.spyOn(partsApi, 'previewCounterSale').mockResolvedValue(mockPreviewResponse);
    const createSpy = vi.spyOn(partsApi, 'createCounterSale').mockResolvedValue(mockSaleResponse);

    renderWithClient(<CounterSalesTab />);

    // Add item & preview
    fireEvent.change(screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i), {
      target: { value: 'FL-001' },
    });
    await waitFor(() => expect(screen.getByText('FL-001')).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Thêm/i }));
    await waitFor(() => expect(screen.getByText(/Giỏ hàng xuất bán \(1 món\)/i)).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Xem trước & Kiểm tra tồn \(Preview\)/i }));

    await waitFor(() => expect(screen.getByText(/Tồn kho đáp ứng đầy đủ/i)).toBeDefined());

    // Click checkout
    const checkoutBtn = screen.getByRole('button', { name: /Xác nhận bán lẻ & Xuất kho/i }) as HTMLButtonElement;
    expect(checkoutBtn.disabled).toBe(false);
    fireEvent.click(checkoutBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
      const payload = createSpy.mock.calls[0][0];
      expect(payload.requestId).toBeTruthy();
      expect(payload.warehouseStaffId).toBe('00000000-0000-0000-0000-000000000001');
      expect(payload.items.length).toBe(1);
    });

    // Receipt modal rendered
    await waitFor(() => {
      expect(screen.getByText(/Phiếu Bán Lẻ & Xuất Kho Thành Công/i)).toBeDefined();
      expect(screen.getByText('CS-20261125-0001')).toBeDefined();
    });
  });

  it('7. Handles timeout/network error by preserving requestId in sessionStorage and enabling Idempotent Retry', async () => {
    vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
      content: [mockPart1],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });
    vi.spyOn(partsApi, 'previewCounterSale').mockResolvedValue(mockPreviewResponse);
    vi.spyOn(partsApi, 'createCounterSale').mockRejectedValue(new Error('Gateway Timeout (504)'));

    renderWithClient(<CounterSalesTab />);

    fireEvent.change(screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i), {
      target: { value: 'FL-001' },
    });
    await waitFor(() => expect(screen.getByText('FL-001')).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Thêm/i }));
    await waitFor(() => expect(screen.getByText(/Giỏ hàng xuất bán \(1 món\)/i)).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Xem trước & Kiểm tra tồn \(Preview\)/i }));

    await waitFor(() => expect(screen.getByText(/Tồn kho đáp ứng đầy đủ/i)).toBeDefined());

    // Submit and fail
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận bán lẻ & Xuất kho/i }));

    await waitFor(() => {
      expect(screen.getByText(/Giao dịch bị gián đoạn \/ Chưa rõ kết quả/i)).toBeDefined();
      expect(screen.getByText(/Giao dịch Idempotency đang chờ đối soát/i)).toBeDefined();
    });

    // Check sessionStorage contains pending transaction
    const saved = sessionStorage.getItem('mekong_pos_pending_transaction');
    expect(saved).toBeTruthy();
    const parsed = JSON.parse(saved!);
    expect(parsed.status).toBe('FAILED');
    expect(parsed.requestId).toBeTruthy();

    // Verify Idempotent Retry button is visible
    expect(screen.getByRole('button', { name: /Thử lại \(Idempotent Retry\)/i })).toBeDefined();
  });

  it('8. Handles HTTP 409 Conflict appropriately and notifies user', async () => {
    vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
      content: [mockPart1],
      page: 0,
      size: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });
    vi.spyOn(partsApi, 'previewCounterSale').mockResolvedValue(mockPreviewResponse);
    vi.spyOn(partsApi, 'createCounterSale').mockRejectedValue(
      new Error('HTTP 409 Conflict: RequestId already used for a different counter sale payload'),
    );

    renderWithClient(<CounterSalesTab />);

    fireEvent.change(screen.getByPlaceholderText(/Nhập mã phụ tùng \(SKU\) hoặc tên chi tiết/i), {
      target: { value: 'FL-001' },
    });
    await waitFor(() => expect(screen.getByText('FL-001')).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Thêm/i }));
    await waitFor(() => expect(screen.getByText(/Giỏ hàng xuất bán \(1 món\)/i)).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Xem trước & Kiểm tra tồn \(Preview\)/i }));

    await waitFor(() => expect(screen.getByText(/Tồn kho đáp ứng đầy đủ/i)).toBeDefined());

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận bán lẻ & Xuất kho/i }));

    await waitFor(() => {
      expect(screen.getByText(/Xung đột giao dịch \(HTTP 409 Conflict\)/i)).toBeDefined();
    });
  });

  it('9. Switches to Sales History view and views sale details', async () => {
    vi.spyOn(partsApi, 'fetchCounterSales').mockResolvedValue(mockHistoryPage);
    vi.spyOn(partsApi, 'fetchCounterSaleById').mockResolvedValue(mockSaleResponse);

    renderWithClient(<CounterSalesTab />);

    // Switch to history view
    const historyTabBtn = screen.getByRole('button', { name: /Lịch sử bán lẻ & Phiếu xuất/i });
    fireEvent.click(historyTabBtn);

    await waitFor(() => {
      expect(screen.getByText('CS-20261125-0001')).toBeDefined();
    });

    // Click "Chi tiết"
    const detailBtn = screen.getByRole('button', { name: /Chi tiết/i });
    fireEvent.click(detailBtn);

    await waitFor(() => {
      expect(screen.getByText(/Chi Tiết Phiếu Bán Lẻ/i)).toBeDefined();
      expect(screen.getByText('req-uuid-12345')).toBeDefined();
    });
  });
});
