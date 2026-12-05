import type { PartDetailDTO, PartsPageResponse, PartSummaryDTO, PartQueryParams } from '@mekong/types';
import rawPartsData from '../../../data/parts-6000.json';

const API_BASE = 'http://localhost:8085/api/v1/parts';

const FALLBACK_PARTS: PartDetailDTO[] = rawPartsData as PartDetailDTO[];

export async function fetchParts(params: PartQueryParams = {}): Promise<PartsPageResponse<PartSummaryDTO>> {
  const { keyword = '', page = 0, size = 20, sort = 'partNumber,asc' } = params;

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
      return json.data;
    }
  } catch {
    // Fallback sang kho 6.000 sản phẩm
  }

  let filtered = [...FALLBACK_PARTS];
  if (keyword.trim()) {
    const tokens = keyword.toLowerCase().split(/\s+/).filter(Boolean);
    filtered = filtered.filter((p) => {
      const target = `${p.partNumber} ${p.partName}`.toLowerCase();
      return tokens.every((token) => target.includes(token));
    });
  }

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

export async function fetchPartById(id: string): Promise<PartDetailDTO> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${API_BASE}/${id}`, { signal: controller.signal });
    clearTimeout(timeout);

    if (res.ok) {
      const json = await res.json();
      return json.data;
    }
  } catch {
    // Fallback
  }

  const found = FALLBACK_PARTS.find((p) => p.partId === id);
  if (!found) {
    throw new Error(`Không tìm thấy phụ tùng: ${id}`);
  }
  return found;
}

export async function fetchPartByNumber(partNumber: string): Promise<PartDetailDTO> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${API_BASE}/code/${encodeURIComponent(partNumber)}`, { signal: controller.signal });
    clearTimeout(timeout);

    if (res.ok) {
      const json = await res.json();
      return json.data;
    }
  } catch {
    // Fallback
  }

  const found = FALLBACK_PARTS.find((p) => p.partNumber.toLowerCase() === partNumber.toLowerCase());
  if (!found) {
    throw new Error(`Không tìm thấy phụ tùng theo mã: ${partNumber}`);
  }
  return found;
}
