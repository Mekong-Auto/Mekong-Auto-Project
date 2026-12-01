/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PartSubstitutesTab } from '../components/PartSubstitutesTab';
import * as partsApi from '../services/parts-api';
import type {
  PartDetailDTO,
  PartSubstituteItemResponseDTO,
  PartSubstituteResponseDTO,
  PartSummaryDTO,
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

describe('FE-05 Phase 4: Part Substitutes Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const mockTargetPart: PartDetailDTO = {
    partId: 'part-uuid-corolla-cross',
    partNumber: 'PT-000001',
    partName: 'Má phanh Corolla Cross',
    unit: 'Bộ',
    unitCost: 1000000,
    retailPrice: 1500000,
    warrantyMonths: 12,
    minSafetyStock: 5,
    quantityOnHand: 0,
    quantityReserved: 0,
    quantityAvailable: 0,
    warehouseLocation: 'KHO-A-01-K1',
    stockStatus: 'OUT_OF_STOCK',
    status: 'ACTIVE',
  };

  const mockSubstituteCandidate: PartSummaryDTO = {
    partId: 'part-uuid-akebono',
    partNumber: 'PT-000002',
    partName: 'Má phanh Akebono OEM',
    unit: 'Bộ',
    retailPrice: 1600000,
    quantityOnHand: 15,
    quantityReserved: 5,
    quantityAvailable: 10,
    minSafetyStock: 3,
    stockStatus: 'IN_STOCK',
    status: 'ACTIVE',
  };

  const mockSubstituteItem: PartSubstituteItemResponseDTO = {
    substitutePartId: 'part-uuid-akebono',
    substitutePartNumber: 'PT-000002',
    substitutePartName: 'Má phanh Akebono OEM',
    unit: 'Bộ',
    retailPrice: 1600000,
    warrantyMonths: 12,
    warehouseLocation: 'KHO-B-02-K3',
    quantityOnHand: 15,
    quantityReserved: 5,
    quantityAvailable: 10,
    stockStatus: 'IN_STOCK',
    commercialStatus: 'ACTIVE',
    notes: 'Chuẩn Akebono tương thích',
  };

  const setupPartsMock = () => {
    vi.spyOn(partsApi, 'fetchParts').mockImplementation(async (params) => {
      const kw = params?.keyword || '';
      if (kw.includes('002') || kw.includes('akebono') || kw.includes('Akebono')) {
        return {
          content: [mockSubstituteCandidate],
          totalElements: 1,
          totalPages: 1,
          size: 8,
          page: 0,
          first: true,
          last: true,
        };
      }
      return {
        content: [mockTargetPart as unknown as PartSummaryDTO],
        totalElements: 1,
        totalPages: 1,
        size: 8,
        page: 0,
        first: true,
        last: true,
      };
    });
    vi.spyOn(partsApi, 'fetchPartById').mockResolvedValue(mockTargetPart);
  };

  it('renders initial empty guidance when no target part is selected', () => {
    renderWithClient(<PartSubstitutesTab />);

    expect(screen.getByText(/Quy tắc Phụ tùng Thay thế Tương đương/i)).toBeDefined();
    expect(screen.getByText(/Vui lòng tìm và chọn phụ tùng gốc ở ô trên/i)).toBeDefined();
  });

  it('searches and selects target part, then displays its substitute parts', async () => {
    setupPartsMock();
    vi.spyOn(partsApi, 'fetchSubstitutesByPartId').mockResolvedValue([mockSubstituteItem]);

    renderWithClient(<PartSubstitutesTab />);

    // Search target part
    const searchInput = screen.getByPlaceholderText(/Nhập mã SKU/i);
    fireEvent.change(searchInput, { target: { value: 'PT-000001' } });

    await waitFor(() => {
      expect(screen.getByText('Má phanh Corolla Cross')).toBeDefined();
    });

    // Click select part
    const selectBtn = screen.getByText('Má phanh Corolla Cross');
    fireEvent.click(selectBtn);

    await waitFor(() => {
      expect(partsApi.fetchSubstitutesByPartId).toHaveBeenCalledWith(
        'part-uuid-corolla-cross',
        false,
      );
      expect(screen.getByText('PT-000002')).toBeDefined();
      expect(screen.getByText('Má phanh Akebono OEM')).toBeDefined();
      expect(screen.getByText('10')).toBeDefined(); // quantityAvailable
    });
  });

  it('filters substitutes with inStockOnly flag when checkbox is clicked', async () => {
    setupPartsMock();
    vi.spyOn(partsApi, 'fetchSubstitutesByPartId').mockResolvedValue([mockSubstituteItem]);

    renderWithClient(<PartSubstitutesTab />);

    const searchInput = screen.getByPlaceholderText(/Nhập mã SKU/i);
    fireEvent.change(searchInput, { target: { value: 'PT-000001' } });

    await waitFor(() => {
      expect(screen.getByText('Má phanh Corolla Cross')).toBeDefined();
    });
    fireEvent.click(screen.getByText('Má phanh Corolla Cross'));

    await waitFor(() => {
      expect(screen.getByText('PT-000002')).toBeDefined();
    });

    // Click checkbox "Chỉ hiện mã còn hàng (inStockOnly)"
    const filterCheckbox = screen.getByLabelText(/Chỉ hiện mã còn hàng \(inStockOnly\)/i);
    fireEvent.click(filterCheckbox);

    await waitFor(() => {
      expect(partsApi.fetchSubstitutesByPartId).toHaveBeenCalledWith(
        'part-uuid-corolla-cross',
        true,
      );
    });
  });

  it('creates bidirectional substitute relationship successfully', async () => {
    setupPartsMock();
    vi.spyOn(partsApi, 'fetchSubstitutesByPartId').mockResolvedValue([]);
    const createSpy = vi.spyOn(partsApi, 'createPartSubstitute').mockResolvedValue({
      partId: 'part-uuid-corolla-cross',
      partNumber: 'PT-000001',
      substitutePartId: 'part-uuid-akebono',
      substitutePartNumber: 'PT-000002',
      notes: 'Tương đương 2 chiều',
      bidirectional: true,
    } as PartSubstituteResponseDTO);

    renderWithClient(<PartSubstitutesTab />);

    // Select target part
    const searchInput = screen.getByPlaceholderText(/Nhập mã SKU/i);
    fireEvent.change(searchInput, { target: { value: 'PT-000001' } });
    await waitFor(() => expect(screen.getByText('Má phanh Corolla Cross')).toBeDefined());
    fireEvent.click(screen.getByText('Má phanh Corolla Cross'));

    // Click button "Thêm mã thay thế"
    await waitFor(() => expect(screen.getByRole('button', { name: /Thêm mã thay thế/i })).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Thêm mã thay thế/i }));

    expect(screen.getByText(/Thiết lập Mã thay thế cho PT-000001/i)).toBeDefined();

    // Search candidate
    const candidateInput = screen.getByPlaceholderText(/Tìm theo SKU hoặc tên phụ tùng/i);
    fireEvent.change(candidateInput, { target: { value: 'PT-000002' } });

    await waitFor(() => {
      expect(screen.getByText('PT-000002')).toBeDefined();
    });
    fireEvent.click(screen.getByText('PT-000002'));

    // Enter note
    const notesInput = screen.getByPlaceholderText(/Chuẩn Akebono OEM/i);
    fireEvent.change(notesInput, { target: { value: 'Tương đương 2 chiều' } });

    // Submit
    const confirmBtn = screen.getByRole('button', { name: /Xác nhận thiết lập/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith('part-uuid-corolla-cross', {
        substitutePartId: 'part-uuid-akebono',
        notes: 'Tương đương 2 chiều',
        bidirectional: true,
      });
    });
  });

  it('prevents self-substitution on candidate selection', async () => {
    vi.spyOn(partsApi, 'fetchParts').mockResolvedValue({
      content: [mockTargetPart as unknown as PartSummaryDTO],
      totalElements: 1,
      totalPages: 1,
      size: 8,
      page: 0,
      first: true,
      last: true,
    });
    vi.spyOn(partsApi, 'fetchPartById').mockResolvedValue(mockTargetPart);
    vi.spyOn(partsApi, 'fetchSubstitutesByPartId').mockResolvedValue([]);

    renderWithClient(<PartSubstitutesTab />);

    // Select target part
    const searchInput = screen.getByPlaceholderText(/Nhập mã SKU/i);
    fireEvent.change(searchInput, { target: { value: 'PT-000001' } });
    await waitFor(() => expect(screen.getByText('Má phanh Corolla Cross')).toBeDefined());
    fireEvent.click(screen.getByText('Má phanh Corolla Cross'));

    await waitFor(() => expect(screen.getByRole('button', { name: /Thêm mã thay thế/i })).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Thêm mã thay thế/i }));

    // Search same part in modal
    const candidateInput = screen.getByPlaceholderText(/Tìm theo SKU hoặc tên phụ tùng/i);
    fireEvent.change(candidateInput, { target: { value: 'PT-000001' } });

    await waitFor(() => {
      expect(screen.getByText(/\(Phụ tùng gốc - không chọn\)/i)).toBeDefined();
    });
  });

  it('handles 409 Conflict error when relationship already exists', async () => {
    setupPartsMock();
    vi.spyOn(partsApi, 'fetchSubstitutesByPartId').mockResolvedValue([]);
    vi.spyOn(partsApi, 'createPartSubstitute').mockRejectedValue(
      new partsApi.PartsApiError('Quan hệ thay thế đã tồn tại', 409),
    );

    renderWithClient(<PartSubstitutesTab />);

    // Select target
    const searchInput = screen.getByPlaceholderText(/Nhập mã SKU/i);
    fireEvent.change(searchInput, { target: { value: 'PT-000001' } });
    await waitFor(() => expect(screen.getByText('Má phanh Corolla Cross')).toBeDefined());
    fireEvent.click(screen.getByText('Má phanh Corolla Cross'));

    await waitFor(() => expect(screen.getByRole('button', { name: /Thêm mã thay thế/i })).toBeDefined());
    fireEvent.click(screen.getByRole('button', { name: /Thêm mã thay thế/i }));

    // Search and select candidate
    const candidateInput = screen.getByPlaceholderText(/Tìm theo SKU hoặc tên phụ tùng/i);
    fireEvent.change(candidateInput, { target: { value: 'PT-000002' } });
    await waitFor(() => expect(screen.getByText('PT-000002')).toBeDefined());
    fireEvent.click(screen.getByText('PT-000002'));

    // Submit
    const confirmBtn = screen.getByRole('button', { name: /Xác nhận thiết lập/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText(/Lỗi 409 Conflict/i)).toBeDefined();
    });
  });

  it('updates substitute notes successfully', async () => {
    setupPartsMock();
    const updateSpy = vi.spyOn(partsApi, 'updateSubstituteNotes').mockResolvedValue({
      partId: 'part-uuid-corolla-cross',
      partNumber: 'PT-000001',
      substitutePartId: 'part-uuid-akebono',
      substitutePartNumber: 'PT-000002',
      notes: 'Ghi chú đã cập nhật',
      bidirectional: false,
    } as PartSubstituteResponseDTO);

    vi.spyOn(partsApi, 'fetchSubstitutesByPartId').mockResolvedValue([mockSubstituteItem]);

    renderWithClient(<PartSubstitutesTab />);

    const searchInput = screen.getByPlaceholderText(/Nhập mã SKU/i);
    fireEvent.change(searchInput, { target: { value: 'PT-000001' } });
    await waitFor(() => expect(screen.getByText('Má phanh Corolla Cross')).toBeDefined());
    fireEvent.click(screen.getByText('Má phanh Corolla Cross'));

    await waitFor(() => expect(screen.getByText('PT-000002')).toBeDefined());

    // Click edit note icon
    const editBtn = screen.getByTitle(/Chỉnh sửa ghi chú quan hệ/i);
    fireEvent.click(editBtn);

    expect(screen.getByText(/Chỉnh sửa ghi chú: PT-000002/i)).toBeDefined();

    const noteTextarea = screen.getByPlaceholderText(/Nhập ghi chú quan hệ thay thế/i);
    fireEvent.change(noteTextarea, { target: { value: 'Ghi chú đã cập nhật' } });

    const saveBtn = screen.getByRole('button', { name: /Lưu ghi chú/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'part-uuid-corolla-cross',
        'part-uuid-akebono',
        { notes: 'Ghi chú đã cập nhật' },
      );
    });
  });

  it('deletes substitute relationship with bidirectional option', async () => {
    setupPartsMock();
    const deleteSpy = vi.spyOn(partsApi, 'deleteSubstitute').mockResolvedValue(undefined);
    vi.spyOn(partsApi, 'fetchSubstitutesByPartId').mockResolvedValue([mockSubstituteItem]);

    renderWithClient(<PartSubstitutesTab />);

    const searchInput = screen.getByPlaceholderText(/Nhập mã SKU/i);
    fireEvent.change(searchInput, { target: { value: 'PT-000001' } });
    await waitFor(() => expect(screen.getByText('Má phanh Corolla Cross')).toBeDefined());
    fireEvent.click(screen.getByText('Má phanh Corolla Cross'));

    await waitFor(() => expect(screen.getByText('PT-000002')).toBeDefined());

    // Click delete icon
    const deleteBtn = screen.getByTitle(/Xóa quan hệ thay thế/i);
    fireEvent.click(deleteBtn);

    expect(screen.getByText(/Xác nhận xóa quan hệ thay thế/i)).toBeDefined();

    // Check bidirectional delete
    const biDeleteCheckbox = screen.getByLabelText(/Xóa cả chiều ngược lại/i);
    fireEvent.click(biDeleteCheckbox);

    // Confirm delete
    const confirmDeleteBtn = screen.getByRole('button', { name: /Xác nhận xóa/i });
    fireEvent.click(confirmDeleteBtn);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(
        'part-uuid-corolla-cross',
        'part-uuid-akebono',
        true,
      );
    });
  });
});
