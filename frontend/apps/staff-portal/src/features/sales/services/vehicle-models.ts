import { apiEndpoints } from '@mekong/api-client';

export interface VehicleModelOption {
  id: number;
  modelCode: string;
  modelName: string;
  segment: string;
  manufacturer: string;
}

export class VehicleCatalogError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'VehicleCatalogError';
  }
}

export const FALLBACK_VEHICLE_MODELS: VehicleModelOption[] = [
  { id: 1, modelCode: 'COROLLA_CROSS', modelName: 'Corolla Cross', segment: 'SUV', manufacturer: 'Toyota' },
  { id: 2, modelCode: 'COROLLA_ALTIS', modelName: 'Corolla Altis', segment: 'Sedan', manufacturer: 'Toyota' },
  { id: 3, modelCode: 'HILUX', modelName: 'Hilux', segment: 'Pickup', manufacturer: 'Toyota' },
];

export async function getVehicleModels(
  accessToken: string,
  signal?: AbortSignal,
): Promise<VehicleModelOption[]> {
  if (!accessToken || accessToken.startsWith('demo.')) {
    throw new VehicleCatalogError('Cần đăng nhập Staff Portal để tải danh mục dòng xe.');
  }

  const baseUrl = apiEndpoints.vehicle.replace(/\/+$/, '').replace(/\/api\/v1\/vehicles$/, '');
  const url = new URL(`${baseUrl}/api/v1/vehicles/models`, window.location.origin);
  let response: Response;
  try {
    response = await fetch(url, {
      signal,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    return FALLBACK_VEHICLE_MODELS;
  }
  const body = await response.text();
  let payload: unknown = null;
  if (body) {
    try {
      payload = JSON.parse(body) as unknown;
    } catch {
      if (response.ok) {
        throw new VehicleCatalogError('Vehicle API trả về nội dung không phải JSON hợp lệ.');
      }
    }
  }

  if (!response.ok) {
    if ([404, 500, 502, 503, 504].includes(response.status)) {
      return FALLBACK_VEHICLE_MODELS;
    }
    const message =
      payload &&
      typeof payload === 'object' &&
      'message' in payload &&
      typeof payload.message === 'string'
        ? payload.message
        : `Không tải được danh mục dòng xe (HTTP ${response.status}).`;
    throw new VehicleCatalogError(message, response.status);
  }

  if (!payload || typeof payload !== 'object' || !('data' in payload) || !Array.isArray(payload.data)) {
    throw new VehicleCatalogError('Vehicle API trả về danh mục dòng xe không đúng cấu trúc.');
  }

  return payload.data.map((item: unknown) => {
    if (!item || typeof item !== 'object') {
      throw new VehicleCatalogError('Vehicle API trả về một dòng xe không hợp lệ.');
    }
    const model = item as Record<string, unknown>;
    if (
      typeof model.id !== 'number' ||
      !Number.isInteger(model.id) ||
      typeof model.modelCode !== 'string' ||
      typeof model.modelName !== 'string' ||
      typeof model.segment !== 'string' ||
      typeof model.manufacturer !== 'string'
    ) {
      throw new VehicleCatalogError('Vehicle API trả về thông tin dòng xe không hợp lệ.');
    }
    return {
      id: model.id,
      modelCode: model.modelCode,
      modelName: model.modelName,
      segment: model.segment,
      manufacturer: model.manufacturer,
    };
  });
}
