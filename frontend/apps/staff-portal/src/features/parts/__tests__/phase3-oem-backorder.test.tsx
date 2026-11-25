/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PurchaseOrdersTab } from '../components/PurchaseOrdersTab';
import { BackordersTab } from '../components/BackordersTab';
import * as partsApi from '../services/parts-api';
import type {
  PartPurchaseOrderResponseDTO,
  PartBackorderResponseDTO,
  PartsPageResponse,
  PartPurchaseOrderReceiveResponseDTO,
  PartBackorderReceiveResponseDTO,
  PartBackorderHoldReleaseResponseDTO,
} from '@mekong/types';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderWithClient(ui: React.ReactElement) {
  const testQueryClient = createTestQueryClient();
  return render(<QueryClientProvider client={testQueryClient}>{ui}</QueryClientProvider>);
}

describe('FE-04 Phase 3: OEM Purchase Orders & Backorders with Auto-Hold', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // ==========================================================================
  // 1. PurchaseOrdersTab Tests (Checklist 25 - 29)
  // ==========================================================================
  describe('PurchaseOrdersTab Component', () => {
    const mockPO: PartPurchaseOrderResponseDTO = {
      poId: 'po-uuid-001',
      poNumber: 'PO-2026-0001',
      orderStatus: 'ORDERED_FACTORY',
      createdAt: '2026-11-25T08:00:00Z',
      expectedDeliveryDate: '2026-12-05T00:00:00Z',
      createdBy: 'Nhân viên Mua hàng',
      totalItems: 2,
      totalQuantityOrdered: 30,
      totalQuantityReceived: 10,
      items: [
        {
          poItemId: 1,
          partId: 'part-uuid-1',
          partNumber: 'MK-BRK-001',
          partName: 'Má phanh trước chính hãng',
          quantityOrdered: 20,
          quantityReceived: 10,
          quantityPending: 10,
        },
        {
          poItemId: 2,
          partId: 'part-uuid-2',
          partNumber: 'MK-OIL-002',
          partName: 'Lọc nhớt động cơ',
          quantityOrdered: 10,
          quantityReceived: 0,
          quantityPending: 10,
        },
      ],
    };

    const mockPOPage: PartsPageResponse<PartPurchaseOrderResponseDTO> = {
      content: [mockPO],
      totalElements: 1,
      totalPages: 1,
      size: 15,
      page: 0,
      first: true,
      last: true,
    };

    it('renders PO list with PO number, status badge, and item counts', async () => {
      vi.spyOn(partsApi, 'fetchPurchaseOrders').mockResolvedValue(mockPOPage);

      renderWithClient(<PurchaseOrdersTab />);

      expect(screen.getByText(/Quản lý Đơn đặt hàng Phụ tùng Hãng OEM/i)).toBeDefined();

      await waitFor(() => {
        expect(screen.getByText('PO-2026-0001')).toBeDefined();
        expect(screen.getByText(/Đã gửi hãng OEM/i)).toBeDefined();
        expect(screen.getByText('20')).toBeDefined(); // quantityOrdered
      });
    });

    it('opens Create PO modal and submits new OEM order', async () => {
      vi.spyOn(partsApi, 'fetchPurchaseOrders').mockResolvedValue(mockPOPage);
      const createSpy = vi.spyOn(partsApi, 'createPurchaseOrder').mockResolvedValue({
        ...mockPO,
        poId: 'po-uuid-new',
        poNumber: 'PO-2026-0002',
      });

      renderWithClient(<PurchaseOrdersTab />);

      // Click button Tạo đơn OEM mới
      const createBtn = screen.getByRole('button', { name: /Tạo đơn OEM mới/i });
      fireEvent.click(createBtn);

      expect(screen.getByText(/Lập đơn đặt hàng phụ tùng nhà máy OEM/i)).toBeDefined();

      // Enter SKU
      const skuInput = screen.getByPlaceholderText(/Nhập mã phụ tùng/i);
      fireEvent.change(skuInput, { target: { value: 'MK-FLT-003' } });

      // Submit
      const submitBtn = screen.getByRole('button', { name: /Xác nhận tạo đơn OEM/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            items: expect.arrayContaining([
              expect.objectContaining({ partNumber: 'MK-FLT-003', quantity: 10 }),
            ]),
          }),
        );
      });
    });

    it('opens PO Detail modal when clicking Chi tiết', async () => {
      vi.spyOn(partsApi, 'fetchPurchaseOrders').mockResolvedValue(mockPOPage);

      renderWithClient(<PurchaseOrdersTab />);

      await waitFor(() => {
        expect(screen.getByText('PO-2026-0001')).toBeDefined();
      });

      const detailBtn = screen.getByRole('button', { name: /Chi tiết/i });
      fireEvent.click(detailBtn);

      expect(screen.getByText(/Chi tiết Đơn OEM/i)).toBeDefined();
      expect(screen.getByText('Má phanh trước chính hãng')).toBeDefined();
      expect(screen.getByText('Lọc nhớt động cơ')).toBeDefined();
    });

    it('opens Receive PO modal and handles receiving', async () => {
      vi.spyOn(partsApi, 'fetchPurchaseOrders').mockResolvedValue(mockPOPage);
      const receiveSpy = vi.spyOn(partsApi, 'receivePurchaseOrder').mockResolvedValue({
        poId: 'po-uuid-001',
        poNumber: 'PO-2026-0001',
        orderStatus: 'IN_TRANSIT',
        receivedAt: '2026-11-25T09:00:00Z',
        totalQuantityReceivedThisTime: 5,
        fullyReceived: false,
        items: [],
      } as unknown as PartPurchaseOrderReceiveResponseDTO);

      renderWithClient(<PurchaseOrdersTab />);

      await waitFor(() => {
        expect(screen.getByText('PO-2026-0001')).toBeDefined();
      });

      const receiveBtn = screen.getByRole('button', { name: /Nhận hàng/i });
      fireEvent.click(receiveBtn);

      expect(screen.getByText(/Nhận hàng từ nhà máy OEM về kho/i)).toBeDefined();

      const confirmBtn = screen.getByRole('button', { name: /Xác nhận nhận hàng về kho/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(receiveSpy).toHaveBeenCalledWith(
          'po-uuid-001',
          expect.objectContaining({
            items: expect.arrayContaining([
              expect.objectContaining({ partNumber: 'MK-BRK-001', quantity: 10 }),
            ]),
          }),
        );
      });
    });
  });

  // ==========================================================================
  // 2. BackordersTab Tests (Checklist 30 - 35)
  // ==========================================================================
  describe('BackordersTab Component', () => {
    const mockBackorder: PartBackorderResponseDTO = {
      poId: 'bo-uuid-001',
      poNumber: 'BO-2026-0001',
      orderStatus: 'ORDERED_FACTORY',
      createdAt: '2026-11-25T08:30:00Z',
      expectedDeliveryDate: '2026-12-01T00:00:00Z',
      targetJobCardId: '00000000-0000-0000-0000-000000000099',
      createdBy: 'Cố vấn dịch vụ Trần Văn B',
      totalItems: 1,
      totalQuantityOrdered: 2,
      totalQuantityReceived: 0,
      items: [
        {
          poItemId: 101,
          partId: 'part-uuid-spark',
          partNumber: 'MK-SPK-009',
          partName: 'Bugi bạch kim Iridium',
          quantityOrdered: 2,
          quantityReceived: 0,
          quantityPending: 2,
          targetJobCardId: '00000000-0000-0000-0000-000000000099',
        },
      ],
    };

    it('renders Backorders list, KPI summary cards, and Auto-Hold banner', async () => {
      vi.spyOn(partsApi, 'fetchAllBackorders').mockResolvedValue([mockBackorder]);

      renderWithClient(<BackordersTab />);

      expect(screen.getByText(/Cơ chế Auto-Hold tự động/i)).toBeDefined();
      expect(screen.getByText(/Quản lý Đơn đặt hàng bù Backorder & Auto-Hold/i)).toBeDefined();

      await waitFor(() => {
        expect(screen.getByText('BO-2026-0001')).toBeDefined();
        expect(screen.getByText(/00000000-0000-0000/i)).toBeDefined();
        expect(screen.getByText(/Đã gửi hãng OEM/i)).toBeDefined();
      });
    });

    it('opens Create Backorder modal and submits order linked to Job Card', async () => {
      vi.spyOn(partsApi, 'fetchAllBackorders').mockResolvedValue([mockBackorder]);
      const createSpy = vi.spyOn(partsApi, 'createJobCardBackorder').mockResolvedValue({
        ...mockBackorder,
        poId: 'bo-uuid-002',
        poNumber: 'BO-2026-0002',
        targetJobCardId: '00000000-0000-0000-0000-000000000088',
      });

      renderWithClient(<BackordersTab />);

      const createBtn = screen.getByRole('button', { name: /Tạo đơn Backorder/i });
      fireEvent.click(createBtn);

      expect(
        screen.getByText(/Tạo đơn đặt hàng bù Backorder gắn Lệnh sửa chữa \(Job Card\)/i),
      ).toBeDefined();

      // Enter Job Card ID
      const jcInput = screen.getByPlaceholderText(/Ví dụ: 00000000-0000-0000-0000-000000000001/i);
      fireEvent.change(jcInput, { target: { value: '00000000-0000-0000-0000-000000000088' } });

      // Enter SKU
      const skuInput = screen.getByPlaceholderText(/Mã SKU phụ tùng \(vd: MK-BRK-001\)/i);
      fireEvent.change(skuInput, { target: { value: 'MK-BRK-002' } });

      // Click submit (the one in the modal)
      const submitButtons = screen.getAllByRole('button', { name: /Tạo đơn Backorder/i });
      const submitBtn = submitButtons[submitButtons.length - 1];
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(createSpy).toHaveBeenCalledWith(
          '00000000-0000-0000-0000-000000000088',
          expect.objectContaining({
            items: expect.arrayContaining([
              expect.objectContaining({ partNumber: 'MK-BRK-002', quantity: 2 }),
            ]),
          }),
        );
      });
    });

    it('opens Receive Backorder modal and calls receiveBackorder triggering Auto-Hold', async () => {
      vi.spyOn(partsApi, 'fetchAllBackorders').mockResolvedValue([mockBackorder]);
      const receiveSpy = vi.spyOn(partsApi, 'receiveBackorder').mockResolvedValue({
        poId: 'bo-uuid-001',
        poNumber: 'BO-2026-0001',
        orderStatus: 'RECEIVED',
        targetJobCardId: '00000000-0000-0000-0000-000000000099',
        receivedAt: '2026-11-25T10:00:00Z',
        totalQuantityReceivedThisTime: 2,
        fullyReceived: true,
        items: [],
      } as unknown as PartBackorderReceiveResponseDTO);

      renderWithClient(<BackordersTab />);

      await waitFor(() => {
        expect(screen.getByText('BO-2026-0001')).toBeDefined();
      });

      const receiveBtn = screen.getByRole('button', { name: /Nhận hàng/i });
      fireEvent.click(receiveBtn);

      expect(screen.getByText(/Nhận hàng Backorder & Auto-Hold vào kho/i)).toBeDefined();

      const confirmBtn = screen.getByRole('button', {
        name: /Xác nhận Nhập kho & Kích hoạt Auto-Hold/i,
      });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(receiveSpy).toHaveBeenCalledWith(
          'bo-uuid-001',
          expect.objectContaining({
            items: expect.arrayContaining([
              expect.objectContaining({ partNumber: 'MK-SPK-009', quantity: 2 }),
            ]),
          }),
        );
      });
    });

    it('opens Release Auto-Hold modal and submits release request', async () => {
      vi.spyOn(partsApi, 'fetchAllBackorders').mockResolvedValue([mockBackorder]);
      const releaseSpy = vi.spyOn(partsApi, 'releaseBackorderHold').mockResolvedValue({
        jobCardId: '00000000-0000-0000-0000-000000000099',
        status: 'RELEASED',
        totalQuantityReleased: 2,
        releasedAt: '2026-11-25T10:30:00Z',
        items: [],
      } as unknown as PartBackorderHoldReleaseResponseDTO);

      renderWithClient(<BackordersTab />);

      await waitFor(() => {
        expect(screen.getByText('BO-2026-0001')).toBeDefined();
      });

      // Click "Hủy giữ" on table row
      const releaseBtn = screen.getByRole('button', { name: /Hủy giữ/i });
      fireEvent.click(releaseBtn);

      expect(screen.getByText(/Giải phóng hàng Auto-Hold \(Release Hold\)/i)).toBeDefined();

      const confirmReleaseBtn = screen.getByRole('button', {
        name: /Xác nhận Giải phóng Auto-Hold/i,
      });
      fireEvent.click(confirmReleaseBtn);

      await waitFor(() => {
        expect(releaseSpy).toHaveBeenCalledWith(
          '00000000-0000-0000-0000-000000000099',
          expect.objectContaining({
            quantity: 1,
            reason: expect.stringContaining('Khách hàng hủy dịch vụ'),
          }),
        );
      });
    });
  });
});
