import { getSalesApi } from './sales-api';

export interface VehicleModelOption {
  id: number;
  modelCode: string;
  modelName: string;
  segment: string;
  manufacturer: string;
}

export interface VehicleVariantOption {
  id: number;
  modelId: number;
  name: string;
  price: number;
}

export class VehicleCatalogError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'VehicleCatalogError';
  }
}

export async function getVehicleModels(
  accessToken: string,
  signal?: AbortSignal,
): Promise<VehicleModelOption[]> {
  if (!accessToken || accessToken.startsWith('demo.')) {
    throw new VehicleCatalogError('Cần đăng nhập Staff Portal để tải danh mục dòng xe.');
  }

  const { data } = await getSalesApi<unknown[]>('vehicle-catalog/models', accessToken, undefined, signal);
  if (!Array.isArray(data)) {
    throw new VehicleCatalogError('Vehicle API trả về danh mục dòng xe không đúng cấu trúc.');
  }

  return data.map((item: unknown) => {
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

export async function getVehicleVariants(
  accessToken: string,
  modelId: number,
  signal?: AbortSignal,
): Promise<VehicleVariantOption[]> {
  if (!accessToken || accessToken.startsWith('demo.')) {
    throw new VehicleCatalogError('Cần đăng nhập Staff Portal để tải danh mục mẫu xe.');
  }
  if (!Number.isInteger(modelId) || modelId < 1) {
    throw new VehicleCatalogError('Dòng xe được chọn không hợp lệ.');
  }

  const { data } = await getSalesApi<unknown[]>(
    `vehicle-catalog/models/${modelId}/variants`,
    accessToken,
    undefined,
    signal,
  );
  if (!Array.isArray(data)) {
    throw new VehicleCatalogError('Vehicle API trả về danh mục mẫu xe không đúng cấu trúc.');
  }

  return data.map((item: unknown) => {
    if (!item || typeof item !== 'object') {
      throw new VehicleCatalogError('Vehicle API trả về một mẫu xe không hợp lệ.');
    }
    const variant = item as Record<string, unknown>;
    if (
      typeof variant.id !== 'number' ||
      !Number.isInteger(variant.id) ||
      typeof variant.modelId !== 'number' ||
      variant.modelId !== modelId ||
      typeof variant.name !== 'string' ||
      typeof variant.price !== 'number' ||
      !Number.isFinite(variant.price) ||
      variant.price <= 0
    ) {
      throw new VehicleCatalogError('Vehicle API trả về thông tin mẫu xe không hợp lệ.');
    }
    return {
      id: variant.id,
      modelId: variant.modelId,
      name: variant.name,
      price: variant.price,
    };
  });
}
