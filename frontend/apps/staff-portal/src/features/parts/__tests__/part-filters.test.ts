import { describe, it, expect, vi } from 'vitest';
import type { PartSummaryDTO, PartsPageResponse } from '@mekong/types';
import {
  DEFAULT_CAR_MODEL,
  DEFAULT_PART_CATEGORY,
  fetchWithModelAndCategory,
  matchesPartFilters,
} from '../utils/part-filters';

const sampleParts: PartSummaryDTO[] = [
  {
    partId: '1',
    partNumber: 'PT-000001',
    partName: '[Corolla Cross] Bộ má phanh trước chính hãng - Akebono',
    unit: 'Bộ',
    retailPrice: 1850000,
    minSafetyStock: 10,
    quantityOnHand: 28,
    quantityReserved: 1,
    quantityAvailable: 27,
    stockStatus: 'IN_STOCK',
    status: 'ACTIVE',
  },
  {
    partId: '2',
    partNumber: 'PT-000040',
    partName: '[Vios] Dầu phanh cao cấp DOT 4 - Aisin',
    unit: 'Can 4L',
    retailPrice: 630000,
    minSafetyStock: 10,
    quantityOnHand: 31,
    quantityReserved: 4,
    quantityAvailable: 27,
    stockStatus: 'IN_STOCK',
    status: 'ACTIVE',
  },
  {
    partId: '3',
    partNumber: 'PT-000050',
    partName: '[Vios] Nước làm mát Super Long Life Coolant - Toyota',
    unit: 'Can 4L',
    retailPrice: 420000,
    minSafetyStock: 10,
    quantityOnHand: 18,
    quantityReserved: 0,
    quantityAvailable: 18,
    stockStatus: 'IN_STOCK',
    status: 'ACTIVE',
  },
  {
    partId: '4',
    partNumber: 'PT-000060',
    partName: '[Vios] Gạt mưa trước xương mềm silicon - Denso',
    unit: 'Cặp',
    retailPrice: 350000,
    minSafetyStock: 10,
    quantityOnHand: 15,
    quantityReserved: 2,
    quantityAvailable: 13,
    stockStatus: 'IN_STOCK',
    status: 'ACTIVE',
  },
];

describe('part-filters (Vehicle Model & Product Category)', () => {
  it('matches car model and product category accurately (including multi-term categories)', () => {
    expect(matchesPartFilters(sampleParts[0], 'Corolla Cross', 'Má phanh & An toàn', '')).toBe(true);
    expect(matchesPartFilters(sampleParts[0], 'Vios', 'Má phanh & An toàn', '')).toBe(false);
    // Multi-term category "Dầu nhớt & Nước làm mát" matches both "Dầu" and "Nước làm mát"
    expect(matchesPartFilters(sampleParts[1], 'Vios', 'Dầu nhớt & Nước làm mát', '')).toBe(true);
    expect(matchesPartFilters(sampleParts[2], 'Vios', 'Dầu nhớt & Nước làm mát', '')).toBe(true);
    expect(matchesPartFilters(sampleParts[3], 'Vios', 'Dầu nhớt & Nước làm mát', '')).toBe(false);
    // Keyword works alongside model + category
    expect(matchesPartFilters(sampleParts[3], 'Vios', 'Gạt mưa silicon', 'Denso')).toBe(true);
    expect(matchesPartFilters(sampleParts[3], 'Vios', 'Gạt mưa silicon', 'Bosch')).toBe(false);
  });

  it('uses fast direct backend query when only model is selected', async () => {
    const mockFetch = vi.fn(
      async (backendKw: string, page: number, size: number): Promise<PartsPageResponse<PartSummaryDTO>> => ({
        content: sampleParts.filter((p) => p.partName.includes(backendKw)),
        page,
        size,
        totalElements: 3,
        totalPages: 1,
        first: true,
        last: true,
      }),
    );

    const res = await fetchWithModelAndCategory(mockFetch, {
      model: 'Vios',
      category: DEFAULT_PART_CATEGORY,
      keyword: '',
      page: 0,
      size: 20,
    });

    expect(mockFetch).toHaveBeenCalledWith('[Vios]', 0, 20);
    expect(res.content).toHaveLength(3);
  });

  it('cross-filters accurately when both car model and product category are combined', async () => {
    const mockFetch = vi.fn(
      async (backendKw: string, page: number, size: number): Promise<PartsPageResponse<PartSummaryDTO>> => {
        const rows = sampleParts.filter((p) => p.partName.includes(backendKw));
        return {
          content: rows,
          page,
          size,
          totalElements: rows.length,
          totalPages: 1,
          first: true,
          last: true,
        };
      },
    );

    const res = await fetchWithModelAndCategory(mockFetch, {
      model: 'Vios',
      category: 'Gạt mưa silicon',
      keyword: 'Denso',
      page: 0,
      size: 20,
    });

    expect(mockFetch).toHaveBeenCalledWith('[Vios]', 0, 100);
    expect(res.content).toHaveLength(1);
    expect(res.content[0].partNumber).toBe('PT-000060');
  });

  it('passes empty keyword cleanly when no filters are active', async () => {
    const mockFetch = vi.fn(
      async (_kw: string, page: number, size: number): Promise<PartsPageResponse<PartSummaryDTO>> => ({
        content: sampleParts,
        page,
        size,
        totalElements: 4,
        totalPages: 1,
        first: true,
        last: true,
      }),
    );

    await fetchWithModelAndCategory(mockFetch, {
      model: DEFAULT_CAR_MODEL,
      category: DEFAULT_PART_CATEGORY,
      keyword: '',
      page: 0,
      size: 20,
    });

    expect(mockFetch).toHaveBeenCalledWith('', 0, 20);
  });
});
