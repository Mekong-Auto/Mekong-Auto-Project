import type { PartDetailDTO, PartsPageResponse, PartSummaryDTO, PartQueryParams } from '@mekong/types';
import { env } from '@mekong/config';

const rawPartsApiUrl = (env.partsApiUrl || 'http://localhost:8085')
  .replace(/\/+$/, '')
  .replace(/\/api\/v1\/parts$/, '');
const API_BASE = `${rawPartsApiUrl}/api/v1/parts`;

/**
 * Lấy danh mục phụ tùng phân trang & tìm kiếm trực tiếp từ Backend API (parts-service)
 * Không sử dụng mock fallback để đảm bảo môi trường kiểm thử QA phản ánh chính xác dữ liệu máy chủ.
 */
export async function getParts(params: PartQueryParams = {}): Promise<PartsPageResponse<PartSummaryDTO>> {
  const { keyword = '', status = 'ACTIVE', page = 0, size = 12, sort = 'partNumber,asc' } = params;

  const query = new URLSearchParams();
  if (keyword.trim()) query.set('keyword', keyword.trim());
  if (status && status !== 'ALL') query.set('status', status);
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
          `Không thể kết nối đến máy chủ phụ tùng (${API_BASE}). Vui lòng đảm bảo backend parts-service (cổng 8085) đang hoạt động.`,
        );
      }
      throw err;
    }
    throw new Error('Lỗi không xác định khi kết nối máy chủ phụ tùng.');
  } finally {
    clearTimeout(timeout);
  }
}

/** Lấy chi tiết phụ tùng theo UUID từ Backend API (parts-service) */
export async function getPartDetailById(id: string): Promise<PartDetailDTO | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${API_BASE}/${id}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (res.status === 404) {
      return null;
    }

    if (!res.ok) {
      throw new Error(`Máy chủ trả về mã lỗi: ${res.status}`);
    }

    const json = await res.json();
    if (json && json.data) {
      return json.data as PartDetailDTO;
    }
    return null;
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

/** Tra cứu chi tiết theo mã phụ tùng (SKU) từ Backend API (parts-service) */
export async function getPartDetailByNumber(partNumber: string): Promise<PartDetailDTO | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(`${API_BASE}/code/${encodeURIComponent(partNumber)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (res.status === 404) {
      return null;
    }

    if (!res.ok) {
      throw new Error(`Máy chủ trả về mã lỗi: ${res.status}`);
    }

    const json = await res.json();
    if (json && json.data) {
      return json.data as PartDetailDTO;
    }
    return null;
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

/**
 * Trả về ảnh minh hoạ vector chất lượng cao theo chủng loại của linh kiện Toyota
 */
export function getPartImageUrl(partName?: string): string {
  if (!partName) return '/images/parts/toyota-box.svg';
  const lower = partName.toLowerCase();

  if (lower.includes('phanh') || lower.includes('guốc')) {
    return '/images/parts/brake-pads.svg';
  }
  if (lower.includes('lọc nhớt') || lower.includes('lọc dầu')) {
    return '/images/parts/oil-filter.svg';
  }
  if (lower.includes('lọc gió') || lower.includes('lọc cabin') || lower.includes('lọc điều hòa')) {
    return '/images/parts/air-filter.svg';
  }
  if (lower.includes('bugi')) {
    return '/images/parts/spark-plug.svg';
  }
  if (lower.includes('giảm xóc') || lower.includes('phuộc')) {
    return '/images/parts/shock-absorber.svg';
  }
  if (lower.includes('bơm nước') || lower.includes('bơm')) {
    return '/images/parts/water-pump.svg';
  }
  if (lower.includes('ắc quy') || lower.includes('ac quy')) {
    return '/images/parts/battery.svg';
  }
  if (lower.includes('gạt mưa')) {
    return '/images/parts/wiper.svg';
  }
  if (lower.includes('bóng đèn') || lower.includes('đèn')) {
    return '/images/parts/headlight.svg';
  }
  if (lower.includes('curoa') || lower.includes('dây đai')) {
    return '/images/parts/belt.svg';
  }
  if (lower.includes('dầu') || lower.includes('nước làm mát') || lower.includes('coolant')) {
    return '/images/parts/fluids.svg';
  }

  return '/images/parts/toyota-box.svg';
}

export type CustomerPartOrderType = 'SERVICE' | 'PICKUP';
export type CustomerPartOrderStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export interface CustomerPartOrderDTO {
  orderId: string;
  orderNumber: string;
  customerId: string;
  partId: string;
  partNumber: string;
  partName: string;
  unitPrice: number;
  quantity: number;
  totalAmount: number;
  orderType: CustomerPartOrderType;
  contactName: string;
  contactPhone: string;
  vehicleInfo: string;
  appointmentDate?: string | null;
  notes?: string | null;
  status: CustomerPartOrderStatus;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCustomerPartOrderPayload {
  customerId?: string;
  partId: string;
  quantity: number;
  orderType: CustomerPartOrderType;
  contactName: string;
  contactPhone: string;
  vehicleInfo: string;
  appointmentDate?: string;
  notes?: string;
}

export interface UpdateCustomerPartOrderPayload {
  quantity: number;
  orderType: CustomerPartOrderType;
  contactName: string;
  contactPhone: string;
  vehicleInfo: string;
  appointmentDate?: string;
  notes?: string;
}

const CUSTOMER_ORDERS_BASE = `${API_BASE}/customer-orders`;

async function requestCustomerOrders<T>(
  url: string,
  options: RequestInit,
  accessToken?: string,
  customerId?: string,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(customerId ? { 'X-Customer-Id': customerId } : {}),
  };

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers,
    });

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const serverMessage =
        json && typeof json.message === 'string' && json.message.trim()
          ? json.message
          : `Máy chủ phụ tùng trả về mã lỗi ${res.status}`;
      throw new Error(serverMessage);
    }

    if (json && 'data' in json) {
      return json.data as T;
    }
    throw new Error('Định dạng phản hồi từ máy chủ phụ tùng không hợp lệ.');
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Kết nối tới máy chủ phụ tùng quá thời gian chờ (Timeout).');
    }
    if (
      err instanceof Error &&
      (err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('Load failed'))
    ) {
      throw new Error(
        `Không thể kết nối đến máy chủ phụ tùng (${CUSTOMER_ORDERS_BASE}). Vui lòng kiểm tra backend parts-service (cổng 8085).`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function createCustomerPartOrder(
  accessToken: string,
  payload: CreateCustomerPartOrderPayload,
): Promise<CustomerPartOrderDTO> {
  return requestCustomerOrders<CustomerPartOrderDTO>(
    CUSTOMER_ORDERS_BASE,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    accessToken,
    payload.customerId,
  );
}

export async function listMyCustomerPartOrders(
  accessToken: string,
  customerId?: string,
): Promise<CustomerPartOrderDTO[]> {
  const query = customerId ? `?customerId=${encodeURIComponent(customerId)}` : '';
  return requestCustomerOrders<CustomerPartOrderDTO[]>(
    `${CUSTOMER_ORDERS_BASE}/mine${query}`,
    { method: 'GET' },
    accessToken,
    customerId,
  );
}

export async function updateCustomerPartOrder(
  accessToken: string,
  orderId: string,
  payload: UpdateCustomerPartOrderPayload,
  customerId?: string,
): Promise<CustomerPartOrderDTO> {
  return requestCustomerOrders<CustomerPartOrderDTO>(
    `${CUSTOMER_ORDERS_BASE}/${encodeURIComponent(orderId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
    accessToken,
    customerId,
  );
}

export async function cancelCustomerPartOrder(
  accessToken: string,
  orderId: string,
  cancelReason?: string,
  customerId?: string,
): Promise<CustomerPartOrderDTO> {
  return requestCustomerOrders<CustomerPartOrderDTO>(
    `${CUSTOMER_ORDERS_BASE}/${encodeURIComponent(orderId)}/cancel`,
    {
      method: 'PATCH',
      body: JSON.stringify(cancelReason?.trim() ? { cancelReason: cancelReason.trim() } : {}),
    },
    accessToken,
    customerId,
  );
}
