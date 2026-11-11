import type { PartDetailDTO, PartsPageResponse, PartSummaryDTO, PartQueryParams } from '@mekong/types';
import rawPartsData from '../data/parts-6000.json';

const API_BASE = 'http://localhost:8085/api/v1/parts';

// 6.000 sản phẩm phụ tùng Toyota đồng bộ trực tiếp từ file mekong_parts_6000sp.sql
const FALLBACK_PARTS: PartDetailDTO[] = rawPartsData as PartDetailDTO[];

/** Lấy danh mục phụ tùng phân trang & tìm kiếm từ Backend API hoặc dữ liệu 6.000 sản phẩm đồng bộ */
export async function getParts(params: PartQueryParams = {}): Promise<PartsPageResponse<PartSummaryDTO>> {
  const { keyword = '', page = 0, size = 12, sort = 'partNumber,asc' } = params;

  try {
    const query = new URLSearchParams();
    if (keyword.trim()) query.set('keyword', keyword.trim());
    query.set('page', String(page));
    query.set('size', String(size));
    if (sort) query.set('sort', sort);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${API_BASE}?${query.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);

    if (res.ok) {
      const json = await res.json();
      if (json && json.data) {
        return json.data as PartsPageResponse<PartSummaryDTO>;
      }
    }
  } catch {
    // Backend offline -> Sử dụng kho 6.000 sản phẩm đồng bộ
  }

  // Xử lý tìm kiếm thông minh từ khóa trên toàn bộ 6.000 sản phẩm
  let filtered = [...FALLBACK_PARTS];
  if (keyword.trim()) {
    const tokens = keyword.toLowerCase().split(/\s+/).filter(Boolean);
    filtered = filtered.filter((p) => {
      const target = `${p.partNumber} ${p.partName}`.toLowerCase();
      return tokens.every((token) => target.includes(token));
    });
  }

  // Sắp xếp
  if (sort.startsWith('retailPrice')) {
    const isDesc = sort.endsWith('desc');
    filtered.sort((a, b) => (isDesc ? b.retailPrice - a.retailPrice : a.retailPrice - b.retailPrice));
  } else if (sort.startsWith('partName')) {
    filtered.sort((a, b) => a.partName.localeCompare(b.partName));
  } else {
    filtered.sort((a, b) => a.partNumber.localeCompare(b.partNumber));
  }

  const totalElements = filtered.length;
  const totalPages = Math.ceil(totalElements / size) || 1;
  const start = page * size;
  const content = filtered.slice(start, start + size);

  return {
    content,
    page,
    size,
    totalElements,
    totalPages,
    first: page === 0,
    last: page >= totalPages - 1,
  };
}

/** Lấy chi tiết phụ tùng theo UUID từ 6.000 sản phẩm */
export async function getPartDetailById(id: string): Promise<PartDetailDTO | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${API_BASE}/${id}`, { signal: controller.signal });
    clearTimeout(timeout);

    if (res.ok) {
      const json = await res.json();
      if (json && json.data) {
        return json.data as PartDetailDTO;
      }
    }
  } catch {
    // Fallback
  }

  const found = FALLBACK_PARTS.find((p) => p.partId === id);
  return found ?? null;
}

/** Tra cứu chi tiết theo mã phụ tùng (SKU) từ 6.000 sản phẩm */
export async function getPartDetailByNumber(partNumber: string): Promise<PartDetailDTO | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${API_BASE}/code/${encodeURIComponent(partNumber)}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const json = await res.json();
      if (json && json.data) {
        return json.data as PartDetailDTO;
      }
    }
  } catch {
    // Fallback
  }

  const found = FALLBACK_PARTS.find((p) => p.partNumber.toLowerCase() === partNumber.toLowerCase());
  return found ?? null;
}
