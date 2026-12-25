/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StockInboundModal } from '../components/StockInboundModal';
import { JobCardOutboundTab } from '../components/JobCardOutboundTab';
import * as partsApi from '../services/parts-api';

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

describe('FE-03 Phase 2: Stock Inbound & Stock Outbound Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('StockInboundModal', () => {
    const mockPart = {
      partId: 'part-uuid-001',
      partNumber: 'OIL-5W30-SYN',
      partName: 'Dầu nhớt tổng hợp 5W-30',
      category: 'Dầu nhờn & Hóa chất',
      unit: 'Can 4L',
      retailPrice: 850000,
      quantityOnHand: 25,
      quantityReserved: 5,
      quantityAvailable: 20,
      minSafetyStock: 15,
      stockStatus: 'IN_STOCK' as const,
      warehouseLocation: 'KHO-A-01-K1',
      status: 'ACTIVE' as const,
    };

    beforeEach(() => {
      vi.spyOn(partsApi, 'fetchPartById').mockResolvedValue({
        ...mockPart,
        unitCost: 550000,
        warrantyMonths: 12,
      });
    });

    it('renders modal with pre-filled part info when open', async () => {
      renderWithClient(
        <StockInboundModal
          isOpen={true}
          onClose={vi.fn()}
          initialPart={mockPart}
        />,
      );

      expect(screen.getByText(/Phiếu Nhập Kho Phụ Tùng/i)).toBeDefined();
      expect(screen.getByText('Dầu nhớt tổng hợp 5W-30')).toBeDefined();
      expect(await screen.findByDisplayValue('550000')).toBeDefined();
      expect(screen.getByText('OIL-5W30-SYN')).toBeDefined();
    });

    it('does not render when isOpen is false', () => {
      const { container } = renderWithClient(
        <StockInboundModal
          isOpen={false}
          onClose={vi.fn()}
          initialPart={mockPart}
        />,
      );

      expect(container.firstChild).toBeNull();
    });

    it('calculates preview WAC when clicking Xem trước WAC', async () => {
      const previewResponse = {
        transactionId: 'tx-preview-001',
        partId: 'part-uuid-001',
        partNumber: 'OIL-5W30-SYN',
        previousQuantity: 25,
        addedQuantity: 20,
        newQuantityOnHand: 45,
        quantityAvailable: 40,
        previousUnitCost: 550000,
        newUnitCost: 572222,
        performedBy: 'Thủ kho A',
        referenceNumber: 'NK-2026-TEST',
        warehouseLocation: 'KHO-A-01-K1',
      };

      vi.spyOn(partsApi, 'previewStockInbound').mockResolvedValue(previewResponse);

      renderWithClient(
        <StockInboundModal
          isOpen={true}
          onClose={vi.fn()}
          initialPart={mockPart}
        />,
      );

      await screen.findByDisplayValue('550000');
      const previewBtn = screen.getByRole('button', { name: /Xem trước WAC/i });
      fireEvent.click(previewBtn);

      await waitFor(() => {
        expect(partsApi.previewStockInbound).toHaveBeenCalledWith(mockPart.partId, expect.objectContaining({ unitCost: 550000 }));
        expect(screen.getByText(/Kết quả Xem trước Giá vốn WAC/i)).toBeDefined();
      });
    });

    it('submits inbound transaction when clicking Xác nhận nhập kho', async () => {
      const executeResponse = {
        transactionId: 'tx-real-001',
        partId: 'part-uuid-001',
        partNumber: 'OIL-5W30-SYN',
        previousQuantity: 25,
        addedQuantity: 15,
        newQuantityOnHand: 40,
        quantityAvailable: 35,
        previousUnitCost: 550000,
        newUnitCost: 568750,
        performedBy: 'Thủ kho A',
        referenceNumber: 'NK-2026-001',
        warehouseLocation: 'KHO-A-01-K1',
      };

      vi.spyOn(partsApi, 'executeStockInbound').mockResolvedValue(executeResponse);
      const onSuccessMock = vi.fn();

      renderWithClient(
        <StockInboundModal
          isOpen={true}
          onClose={vi.fn()}
          initialPart={mockPart}
          onSuccess={onSuccessMock}
        />,
      );

      const cost = await screen.findByDisplayValue('550000');
      fireEvent.change(cost, { target: { value: '600000' } });
      const confirmBtn = screen.getByRole('button', { name: /Xác nhận nhập kho/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(partsApi.executeStockInbound).toHaveBeenCalledWith(mockPart.partId, expect.objectContaining({ unitCost: 600000 }));
        expect(screen.getByText(/Nhập kho phụ tùng thành công/i)).toBeDefined();
      });
    });
  });

  describe('JobCardOutboundTab', () => {
    const mockJobCardParts = [
      {
        itemId: 'item-001',
        jobCardId: '11111111-1111-1111-1111-111111111111',
        partId: 'part-001',
        partNumber: 'OIL-5W30-SYN',
        partName: 'Dầu nhớt 5W-30',
        unit: 'Can 4L',
        quantityRequested: 2,
        quantityIssued: 0,
        unitPrice: 850000,
        totalAmount: 1700000,
        status: 'APPROVED' as const,
      },
    ];

    const mockPreviewData = {
      jobCardId: '11111111-1111-1111-1111-111111111111',
      totalItems: 1,
      eligibleItemsCount: 1,
      sufficientItemsCount: 1,
      insufficientItemsCount: 0,
      completedItemsCount: 0,
      allSufficient: true,
      canProceedToIssue: true,
      items: [
        {
          itemId: 'item-001',
          jobCardId: '11111111-1111-1111-1111-111111111111',
          partId: 'part-001',
          partNumber: 'OIL-5W30-SYN',
          partName: 'Dầu nhớt 5W-30',
          unit: 'Can 4L',
          unitPrice: 850000,
          quantityRequested: 2,
          quantityIssued: 0,
          quantityRemaining: 2,
          quantityOnHand: 40,
          quantityReserved: 5,
          quantityAvailable: 35,
          status: 'APPROVED' as const,
          fulfillmentStatus: 'SUFFICIENT_STOCK',
          shortageQuantity: 0,
          canFulfill: true,
        },
      ],
    };

    it('renders empty prompt when no job card is selected', () => {
      renderWithClient(<JobCardOutboundTab />);

      expect(screen.getByText('Tra cứu Xuất kho theo Lệnh sửa chữa (Workshop Job Card)')).toBeDefined();
      expect(screen.getByText('Chưa chọn Lệnh sửa chữa để xuất kho')).toBeDefined();
    });

    it('loads job card data when searching valid Job Card ID', async () => {
      vi.spyOn(partsApi, 'fetchJobCardParts').mockResolvedValue(mockJobCardParts);
      vi.spyOn(partsApi, 'previewJobCardOutbound').mockResolvedValue(mockPreviewData);

      renderWithClient(<JobCardOutboundTab />);

      const searchInput = screen.getByPlaceholderText(/Nhập Job Card ID/i);
      fireEvent.change(searchInput, { target: { value: '11111111-1111-1111-1111-111111111111' } });
      const searchBtn = screen.getByRole('button', { name: /Tra cứu/i });
      fireEvent.click(searchBtn);

      await waitFor(() => {
        expect(partsApi.fetchJobCardParts).toHaveBeenCalledWith('11111111-1111-1111-1111-111111111111');
        expect(partsApi.previewJobCardOutbound).toHaveBeenCalledWith('11111111-1111-1111-1111-111111111111');
        expect(screen.getByText(/Bảng đối soát nhu cầu/i)).toBeDefined();
        expect(screen.getByText('Dầu nhớt 5W-30')).toBeDefined();
        expect(screen.getByText('Đủ hàng')).toBeDefined();
      });
    });

    it('opens reserve modal and handles successful reservation', async () => {
      vi.spyOn(partsApi, 'fetchJobCardParts').mockResolvedValue(mockJobCardParts);
      vi.spyOn(partsApi, 'previewJobCardOutbound').mockResolvedValue(mockPreviewData);
      vi.spyOn(partsApi, 'reserveJobCardParts').mockResolvedValue({
        reservationId: 'res-001',
        jobCardId: '11111111-1111-1111-1111-111111111111',
        quotationId: 'qt-default-001',
        quotationVersion: 1,
        status: 'ACTIVE' as const,
        reservedAt: '2026-11-25T10:10:00Z',
        totalItems: 1,
        totalQuantity: 2,
        items: [],
      });

      renderWithClient(<JobCardOutboundTab />);

      const searchInput = screen.getByPlaceholderText(/Nhập Job Card ID/i);
      fireEvent.change(searchInput, { target: { value: '11111111-1111-1111-1111-111111111111' } });
      const searchBtn = screen.getByRole('button', { name: /Tra cứu/i });
      fireEvent.click(searchBtn);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Giữ hàng \(Reserve\)/i })).toBeDefined();
      });

      const reserveBtn = screen.getByRole('button', { name: /Giữ hàng \(Reserve\)/i });
      fireEvent.click(reserveBtn);

      expect(screen.getByRole('heading', { name: /Xác nhận giữ hàng/i })).toBeDefined();

      const confirmReserveBtn = screen.getByRole('button', { name: /^Xác nhận giữ hàng$/i });
      fireEvent.click(confirmReserveBtn);

      await waitFor(() => {
        expect(partsApi.reserveJobCardParts).toHaveBeenCalled();
        expect(screen.getByText('Giữ hàng thành công')).toBeDefined();
      });
    });

    it('opens issue modal and executes physical issue', async () => {
      vi.spyOn(partsApi, 'fetchJobCardParts').mockResolvedValue(mockJobCardParts);
      vi.spyOn(partsApi, 'previewJobCardOutbound').mockResolvedValue(mockPreviewData);
      vi.spyOn(partsApi, 'issueJobCardParts').mockResolvedValue({
        issueId: 'iss-001',
        requestId: 'req-001',
        jobCardId: '11111111-1111-1111-1111-111111111111',
        quotationId: 'qt-default-001',
        quotationVersion: 1,
        reservationId: 'res-001',
        reservationStatus: 'ACTIVE' as const,
        totalItems: 1,
        totalQuantityIssued: 2,
        issuedAt: '2026-11-25T10:15:00Z',
        items: [],
      });

      renderWithClient(<JobCardOutboundTab />);

      const searchInput = screen.getByPlaceholderText(/Nhập Job Card ID/i);
      fireEvent.change(searchInput, { target: { value: '11111111-1111-1111-1111-111111111111' } });
      const searchBtn = screen.getByRole('button', { name: /Tra cứu/i });
      fireEvent.click(searchBtn);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Xuất kho thực tế \(Issue\)/i })).toBeDefined();
      });

      const issueBtn = screen.getByRole('button', { name: /Xuất kho thực tế \(Issue\)/i });
      fireEvent.click(issueBtn);

      expect(screen.getByRole('heading', { name: /Xuất kho vật lý theo Lệnh sửa chữa/i })).toBeDefined();

      const confirmIssueBtn = screen.getByRole('button', { name: /Xác nhận xuất kho vật lý/i });
      fireEvent.click(confirmIssueBtn);

      await waitFor(() => {
        expect(partsApi.issueJobCardParts).toHaveBeenCalled();
        expect(screen.getByText('Xuất kho vật lý thành công')).toBeDefined();
      });
    });
  });
});
