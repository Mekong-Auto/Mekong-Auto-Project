import type { PartsPageResponse } from '@mekong/types';

export const CAR_MODELS = [
  'Tất cả dòng xe',
  'Vios',
  'Corolla Cross',
  'Fortuner',
  'Hilux',
  'Camry',
  'Innova Cross',
  'Veloz Cross',
  'Corolla Altis',
] as const;

export interface PartCategoryOption {
  label: string;
  terms: readonly string[];
}

export const PART_CATEGORIES: readonly PartCategoryOption[] = [
  { label: 'Tất cả dòng sản phẩm', terms: [] },
  { label: 'Dầu nhớt & Nước làm mát', terms: ['Dầu', 'Nước làm mát'] },
  { label: 'Má phanh & An toàn', terms: ['phanh'] },
  { label: 'Lọc gió & Lọc nhớt', terms: ['Lọc'] },
  { label: 'Bugi đánh lửa', terms: ['Bugi'] },
  { label: 'Giảm xóc & Phuộc', terms: ['Giảm xóc', 'Phuộc'] },
  { label: 'Bơm nước làm mát', terms: ['Bơm'] },
  { label: 'Gạt mưa silicon', terms: ['Gạt mưa'] },
  { label: 'Bóng đèn pha LED', terms: ['Bóng đèn'] },
  { label: 'Dây curoa', terms: ['curoa'] },
  { label: 'Ắc quy khô', terms: ['Ắc quy'] },
];

export const DEFAULT_CAR_MODEL = 'Tất cả dòng xe';
export const DEFAULT_PART_CATEGORY = 'Tất cả dòng sản phẩm';

export interface FilterablePart {
  partId: string;
  partNumber: string;
  partName: string;
}

export function getCategoryTerms(categoryLabel: string): readonly string[] {
  return PART_CATEGORIES.find((c) => c.label === categoryLabel)?.terms ?? [];
}

export function matchesPartFilters(
  item: Pick<FilterablePart, 'partName' | 'partNumber'>,
  model: string,
  categoryLabel: string,
  keyword: string,
): boolean {
  const lowerName = item.partName.toLowerCase();
  const lowerCode = item.partNumber.toLowerCase();

  if (model && model !== DEFAULT_CAR_MODEL) {
    const lowerModel = model.toLowerCase();
    if (!lowerName.includes(`[${lowerModel}]`) && !lowerName.includes(lowerModel)) {
      return false;
    }
  }

  const terms = getCategoryTerms(categoryLabel);
  if (terms.length > 0) {
    const hasCategoryMatch = terms.some((term) => lowerName.includes(term.toLowerCase()));
    if (!hasCategoryMatch) {
      return false;
    }
  }

  const trimmedKeyword = keyword.trim().toLowerCase();
  if (trimmedKeyword) {
    if (!lowerName.includes(trimmedKeyword) && !lowerCode.includes(trimmedKeyword)) {
      return false;
    }
  }

  return true;
}

async function fetchAllPagesForKeyword<T>(
  fetchPage: (backendKeyword: string, page: number, size: number) => Promise<PartsPageResponse<T>>,
  backendKeyword: string,
): Promise<T[]> {
  const firstPage = await fetchPage(backendKeyword, 0, 100);
  const allItems = [...firstPage.content];
  if (firstPage.totalPages <= 1) {
    return allItems;
  }

  const maxPages = Math.min(firstPage.totalPages, 20);
  const remainingIndices = Array.from({ length: maxPages - 1 }, (_, i) => i + 1);
  const restPages = await Promise.all(
    remainingIndices.map((pageIndex) => fetchPage(backendKeyword, pageIndex, 100)),
  );

  for (const res of restPages) {
    allItems.push(...res.content);
  }
  return allItems;
}

/**
 * Truy vấn phân trang thông minh kết hợp Bộ lọc Dòng xe + Dòng sản phẩm + Từ khóa tìm kiếm.
 * - Khi chỉ có 0 hoặc 1 bộ lọc đơn (keyword / model / category 1 từ khóa): gọi thẳng Backend phân trang gốc.
 * - Khi kết hợp nhiều điều kiện (VD: Vios + Má phanh + từ khóa SKU): nạp tập con thu hẹp theo Backend,
 *   lọc chéo chính xác và phân trang chuẩn theo kích thước yêu cầu.
 */
export async function fetchWithModelAndCategory<T extends FilterablePart>(
  fetchPage: (backendKeyword: string, page: number, size: number) => Promise<PartsPageResponse<T>>,
  params: {
    model: string;
    category: string;
    keyword: string;
    page: number;
    size: number;
  },
): Promise<PartsPageResponse<T>> {
  const { model, category, keyword, page, size } = params;
  const hasModel = Boolean(model && model !== DEFAULT_CAR_MODEL);
  const terms = getCategoryTerms(category);
  const hasCategory = terms.length > 0;
  const trimmedKeyword = keyword.trim();
  const hasKeyword = trimmedKeyword.length > 0;

  // Fast path: 0 hoặc 1 bộ lọc đơn giản -> phân trang trực tiếp trên Backend
  if (!hasModel && !hasCategory) {
    return fetchPage(trimmedKeyword, page, size);
  }
  if (hasModel && !hasCategory && !hasKeyword) {
    return fetchPage(`[${model}]`, page, size);
  }
  if (!hasModel && hasCategory && terms.length === 1 && !hasKeyword) {
    return fetchPage(terms[0], page, size);
  }

  // Combined / multi-term path
  let rawItems: T[] = [];
  if (hasModel) {
    rawItems = await fetchAllPagesForKeyword(fetchPage, `[${model}]`);
  } else if (hasCategory) {
    const perTermLists = await Promise.all(
      terms.map((term) => fetchAllPagesForKeyword(fetchPage, term)),
    );
    const seenIds = new Set<string>();
    for (const list of perTermLists) {
      for (const item of list) {
        if (!seenIds.has(item.partId)) {
          seenIds.add(item.partId);
          rawItems.push(item);
        }
      }
    }
  } else {
    rawItems = await fetchAllPagesForKeyword(fetchPage, trimmedKeyword);
  }

  const filtered = rawItems.filter((item) => matchesPartFilters(item, model, category, trimmedKeyword));
  const totalElements = filtered.length;
  const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
  const safePage = totalPages === 0 ? 0 : Math.min(page, totalPages - 1);
  const start = safePage * size;
  const content = filtered.slice(start, start + size);

  return {
    content,
    page: safePage,
    size,
    totalElements,
    totalPages,
    first: safePage === 0,
    last: totalPages === 0 || safePage >= totalPages - 1,
  };
}
