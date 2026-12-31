import { env } from '@mekong/config';
import type { PartQueryParams, PartSummaryDTO, PartsPageResponse } from '@mekong/types';

const partsOrigin = (env.partsApiUrl || 'http://localhost:8085')
  .replace(/\/+$/, '')
  .replace(/\/api\/v1\/parts$/, '');
export const PARTS_API_BASE = `${partsOrigin}/api/v1/parts`;

export class PartsApiError extends Error {
  status: number;
  data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'PartsApiError';
    this.status = status;
    this.data = data;
  }
}

/**
 * Hàm gọi API chung với chuẩn xử lý Timeout, NetworkError và định dạng lỗi ApiResponse từ Backend
 */
export async function requestParts<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 8000,
): Promise<T> {
  const url = `${PARTS_API_BASE}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });

    const isJson = response.headers.get('content-type')?.includes('application/json');
    const json = isJson ? await response.json() : null;

    if (!response.ok) {
      const errorMessage =
        json?.message ||
        `Máy chủ trả về mã lỗi: ${response.status} (${response.statusText || 'Lỗi dịch vụ'})`;
      throw new PartsApiError(errorMessage, response.status, json?.data ?? json);
    }

    if (json && Object.prototype.hasOwnProperty.call(json, 'data')) {
      return json.data as T;
    }

    return json as T;
  } catch (err: unknown) {
    if (err instanceof PartsApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new PartsApiError(
        'Kết nối tới máy chủ phụ tùng (parts-service) quá thời gian chờ (Timeout).',
        408,
      );
    }
    if (err instanceof Error) {
      if (
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('Load failed')
      ) {
        throw new PartsApiError(
          `Không thể kết nối đến máy chủ phụ tùng (${PARTS_API_BASE}). Vui lòng đảm bảo backend parts-service (cổng 8085) đang hoạt động.`,
          503,
        );
      }
      throw new PartsApiError(err.message, 500);
    }
    throw new PartsApiError('Lỗi không xác định khi kết nối máy chủ phụ tùng.', 500);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 1. Lấy danh sách phụ tùng phân trang & tìm kiếm (Parts Catalog)
 * GET /api/v1/parts
 */
export async function fetchParts(
  params: PartQueryParams = {},
): Promise<PartsPageResponse<PartSummaryDTO>> {
  const { keyword = '', status, page = 0, size = 20, sort = 'partNumber,asc' } = params;

  const query = new URLSearchParams();
  if (keyword.trim()) query.set('keyword', keyword.trim());
  if (status && status !== 'ALL') query.set('status', status);
  query.set('page', String(page));
  query.set('size', String(size));
  if (sort) query.set('sort', sort);

  return requestParts<PartsPageResponse<PartSummaryDTO>>(`?${query.toString()}`, { method: 'GET' });
}
