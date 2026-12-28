import { getSalesApi, postSalesApi, SalesApiError } from './sales-api';
import type { PaginationMeta } from '../types';

export type VinReservationStatus =
  | 'PENDING_DEPOSIT'
  | 'LOCKED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'CONVERTED_CONTRACT';
export type VinHoldType = 'STOCK_HOLD' | 'PRE_ORDER_INCOMING';

export interface VinReservationResponse {
  id: string;
  vin: string;
  leadId: string;
  quotationId: string | null;
  salesStaffId: string;
  approvedByManagerId: string | null;
  depositId: string | null;
  holdType: VinHoldType;
  status: VinReservationStatus;
  expiresAt: string;
  releaseReason: string | null;
  createdAt: string;
  updatedAt: string;
  note?: string | null;
}

export interface VinInventoryItem {
  vin: string;
  modelId: number;
  modelName: string;
  variantId: number;
  variantName: string;
  color: string;
  status: string;
  pdiStatus: string;
  location: string;
  hasActiveReservation: boolean;
  hasContract: boolean;
  canReserveStockHold: boolean;
  canReservePreOrder: boolean;
}

interface VinReservationListResult {
  items: VinReservationResponse[];
  meta: PaginationMeta;
}

function isVinReservation(value: unknown): value is VinReservationResponse {
  if (!value || typeof value !== 'object') return false;
  const reservation = value as Record<string, unknown>;
  return (
    typeof reservation.id === 'string' &&
    typeof reservation.vin === 'string' &&
    typeof reservation.leadId === 'string' &&
    (typeof reservation.quotationId === 'string' || reservation.quotationId === null) &&
    typeof reservation.salesStaffId === 'string' &&
    ['STOCK_HOLD', 'PRE_ORDER_INCOMING'].includes(String(reservation.holdType)) &&
    ['PENDING_DEPOSIT', 'LOCKED', 'EXPIRED', 'CANCELLED', 'CONVERTED_CONTRACT'].includes(
      String(reservation.status),
    ) &&
    typeof reservation.expiresAt === 'string' &&
    typeof reservation.createdAt === 'string' &&
    typeof reservation.updatedAt === 'string'
  );
}

function isInventoryItem(value: unknown): value is VinInventoryItem {
  if (!value || typeof value !== 'object') return false;
  const vehicle = value as Record<string, unknown>;
  return (
    typeof vehicle.vin === 'string' &&
    typeof vehicle.modelId === 'number' &&
    typeof vehicle.modelName === 'string' &&
    typeof vehicle.variantId === 'number' &&
    typeof vehicle.variantName === 'string' &&
    typeof vehicle.color === 'string' &&
    typeof vehicle.status === 'string' &&
    typeof vehicle.pdiStatus === 'string' &&
    typeof vehicle.location === 'string' &&
    typeof vehicle.hasActiveReservation === 'boolean' &&
    typeof vehicle.hasContract === 'boolean' &&
    typeof vehicle.canReserveStockHold === 'boolean' &&
    typeof vehicle.canReservePreOrder === 'boolean'
  );
}

async function listReservationPage(
  accessToken: string,
  page: number,
  salesStaffId?: string,
  signal?: AbortSignal,
): Promise<VinReservationListResult> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: '100',
    sort: 'createdAt,desc',
  });
  if (salesStaffId) params.set('salesStaffId', salesStaffId);
  const payload = await getSalesApi<unknown[]>(
    'vin-reservations',
    accessToken,
    params,
    signal,
  );
  const items = Array.isArray(payload.data) ? payload.data.filter(isVinReservation) : [];
  if (
    !Array.isArray(payload.data) ||
    items.length !== payload.data.length ||
    !payload.meta ||
    typeof payload.meta !== 'object'
  ) {
    throw new SalesApiError('Sales API trả về danh sách giữ VIN không đúng cấu trúc mong đợi.');
  }
  return { items, meta: payload.meta };
}

export async function listVinReservations(
  accessToken: string,
  salesStaffId?: string,
  signal?: AbortSignal,
): Promise<VinReservationListResult> {
  const firstPage = await listReservationPage(accessToken, 1, salesStaffId, signal);
  if (firstPage.meta.totalPages <= 1) return firstPage;
  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listReservationPage(accessToken, index + 2, salesStaffId, signal),
    ),
  );
  return {
    items: [...firstPage.items, ...otherPages.flatMap((page) => page.items)],
    meta: firstPage.meta,
  };
}

export async function listVinInventory(
  accessToken: string,
  signal?: AbortSignal,
): Promise<VinInventoryItem[]> {
  const payload = await getSalesApi<unknown[]>(
    'vin-reservations/inventory',
    accessToken,
    undefined,
    signal,
  );
  const vehicles = Array.isArray(payload.data) ? payload.data.filter(isInventoryItem) : [];
  if (!Array.isArray(payload.data) || vehicles.length !== payload.data.length) {
    throw new SalesApiError('Sales API trả về danh sách xe/VIN không đúng cấu trúc mong đợi.');
  }
  return vehicles;
}

export async function createVinReservation(
  request: {
    vin: string;
    leadId: string;
    quotationId: string;
    holdType: VinHoldType;
    note?: string;
  },
  accessToken: string,
): Promise<VinReservationResponse> {
  const payload = await postSalesApi<unknown>('vin-reservations', accessToken, request);
  if (!isVinReservation(payload.data)) {
    throw new SalesApiError('Sales API trả về thông tin giữ VIN không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function cancelVinReservation(
  id: string,
  accessToken: string,
  reason?: string,
): Promise<VinReservationResponse> {
  const payload = await postSalesApi<unknown>(
    `vin-reservations/${encodeURIComponent(id)}/cancel`,
    accessToken,
    reason ? { reason } : {},
  );
  if (!isVinReservation(payload.data)) {
    throw new SalesApiError('Sales API trả về thông tin giải phóng VIN không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function extendVinReservation(
  id: string,
  minutes: number,
  accessToken: string,
): Promise<VinReservationResponse> {
  const payload = await postSalesApi<unknown>(
    `vin-reservations/${encodeURIComponent(id)}/extend`,
    accessToken,
    { minutes },
  );
  if (!isVinReservation(payload.data)) {
    throw new SalesApiError('Sales API trả về thông tin gia hạn VIN không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}
