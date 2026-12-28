import { ApiError, apiEndpoints } from '@mekong/api-client';
import type { InventoryVehicle, PdiInspection, RecordPdiInput, VehiclePdiHistory, VehicleVinDetail } from '../types';

async function requestVehicle<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const base = apiEndpoints.vehicle.replace(/\/+$/, '').replace(/\/api\/v1\/vehicles$/, '');
  const url = new URL(`${base}/api/v1/vehicles/${path}`, window.location.origin);
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new ApiError(0, 'Không kết nối được API kho xe.');
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(response.status, `Vehicle API trả HTTP ${response.status}.`, body);
  }
  if (body?.data == null) {
    throw new ApiError(response.status, 'Phản hồi từ API kho xe thiếu dữ liệu.');
  }
  return body.data as T;
}

const pdiPath = (vin: string) => `${encodeURIComponent(vin)}/pdi-inspections`;

export async function listVehicleInventory(token: string, signal?: AbortSignal) {
  const rows = await requestVehicle<InventoryVehicle[]>('inventory', token, { signal });
  if (!Array.isArray(rows) || rows.some((row) => typeof row?.vin !== 'string')) {
    throw new ApiError(200, 'Phản hồi danh sách VIN không đúng cấu trúc.');
  }
  return rows;
}

export async function getVehicleVinDetail(vin: string, token: string, signal?: AbortSignal) {
  return requestVehicle<VehicleVinDetail>(encodeURIComponent(vin), token, { signal });
}

export async function getVehiclePdiHistory(vin: string, token: string, signal?: AbortSignal) {
  const result = await requestVehicle<VehiclePdiHistory>(pdiPath(vin), token, { signal });
  if (result.vin !== vin || !Array.isArray(result.history)) {
    throw new ApiError(200, 'Phản hồi lịch sử PDI không khớp với VIN đã chọn.');
  }
  return result;
}

export async function recordVehiclePdi(vin: string, input: RecordPdiInput, token: string) {
  const saved = await requestVehicle<PdiInspection>(pdiPath(vin), token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, pdiType: 'PRE_DELIVERY_PDI' }),
  });
  if (saved.vin !== vin || typeof saved.pdiId !== 'string') {
    throw new ApiError(201, 'Phản hồi ghi PDI không khớp với VIN đã chọn.');
  }
  return saved;
}

export function describeVehicleError(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback;
  const code = error.details && typeof error.details === 'object' && 'code' in error.details
    ? error.details.code : undefined;
  if (code === 'VEHICLE_ALREADY_DELIVERED') return 'Xe đã bàn giao nên không thể ghi thêm PDI.';
  if (code === 'VEHICLE_NOT_FOUND' || error.status === 404) return 'Không tìm thấy VIN trên hệ thống kho xe.';
  if (error.status === 403) return 'Tài khoản hiện tại không có quyền thực hiện thao tác này.';
  if (error.status === 401) return 'Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.';
  if (error.status === 400) return 'API từ chối dữ liệu. Vui lòng kiểm tra lại các trường đã nhập.';
  if (error.status === 0 || (error.status >= 200 && error.status < 300)) return error.message;
  return `${fallback} (HTTP ${error.status})`;
}
