import type { PartDetailDTO, PartsPageResponse, PartSummaryDTO, PartQueryParams } from '@mekong/types';
import { env } from '@mekong/config';

const API_BASE = `${env.partsApiUrl || 'http://localhost:8085'}/api/v1/parts`;

/**
 * Lấy danh sách phụ tùng phân trang & tìm kiếm từ Backend API (parts-service)
 * Báo lỗi kết nối nếu backend không phản hồi để phục vụ QA kiểm thử chính xác.
 */
export async function fetchParts(params: PartQueryParams = {}): Promise<PartsPageResponse<PartSummaryDTO>> {
  const { keyword = '', page = 0, size = 20, sort = 'partNumber,asc' } = params;

  const query = new URLSearchParams();
  if (keyword.trim()) query.set('keyword', keyword.trim());
  query.set('page', String(page));
  query.set('size', String(size));
  if (sort) query.set('sort', sort);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${API_BASE}?${query.toString()}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`Máy chủ trả về mã lỗi: ${res.status} (${res.statusText || 'Lỗi dịch vụ'})`);
    }

    const json = await res.json();
    if (json && json.data) {
      return json.data as PartsPageResponse<PartSummaryDTO>;
    }

    throw new Error('Định dạng dữ liệu từ máy chủ phụ tùng không hợp lệ');
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Kết nối tới máy chủ phụ tùng (parts-service) quá thời gian chờ (Timeout).');
    }
    if (err instanceof Error) {
      if (
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('Load failed')
      ) {
        throw new Error(
          `Không thể kết nối đến máy chủ phụ tùng (${API_BASE}). Vui lòng kiểm tra backend parts-service (cổng 8085).`,
        );
      }
      throw err;
    }
    throw new Error('Lỗi không xác định khi kết nối máy chủ phụ tùng.');
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchPartById(id: string): Promise<PartDetailDTO> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${API_BASE}/${id}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`Máy chủ trả về mã lỗi: ${res.status}`);
    }

    const json = await res.json();
    if (json && json.data) {
      return json.data as PartDetailDTO;
    }
    throw new Error('Không tìm thấy dữ liệu phụ tùng');
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Kết nối tới máy chủ phụ tùng quá thời gian chờ.');
    }
    if (
      err instanceof Error &&
      (err.message.includes('Failed to fetch') || err.message.includes('NetworkError'))
    ) {
      throw new Error(`Không thể kết nối đến máy chủ phụ tùng (${API_BASE}).`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchPartByNumber(partNumber: string): Promise<PartDetailDTO> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${API_BASE}/code/${encodeURIComponent(partNumber)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      throw new Error(`Máy chủ trả về mã lỗi: ${res.status}`);
    }

    const json = await res.json();
    if (json && json.data) {
      return json.data as PartDetailDTO;
    }
    throw new Error('Không tìm thấy dữ liệu phụ tùng theo mã');
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Kết nối tới máy chủ phụ tùng quá thời gian chờ.');
    }
    if (
      err instanceof Error &&
      (err.message.includes('Failed to fetch') || err.message.includes('NetworkError'))
    ) {
      throw new Error(`Không thể kết nối đến máy chủ phụ tùng (${API_BASE}).`);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
