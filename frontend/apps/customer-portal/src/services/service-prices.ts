import { workshopHttp } from '@mekong/api-client';
import { getVehicleModelCode } from './workshop';

export interface ServicePriceOperation {
  id: string;
  operationCode: string;
  name: string;
  category: string;
  standardLaborHours: number;
  defaultHourlyRate: number;
  model?: string | null;
  active: boolean;
  createdAt: string;
}

export interface ServicePricePackage {
  id: string;
  code: string;
  name: string;
  mileageMilestone: number;
  description?: string | null;
  estimatedCost: number;
  recommendedItems: string;
  active: boolean;
  createdAt: string;
  operations?: ServicePriceOperation[];
}

/** Danh mục thao tác có giá công theo model xe (BE trả thao tác chung + thao tác riêng của model). */
export async function listServicePriceOperations(model: string): Promise<ServicePriceOperation[]> {
  const { data } = await workshopHttp.get<ServicePriceOperation[]>('/service-operations', {
    params: { model },
  });
  return data;
}

/** Gói bảo dưỡng định kỳ; `estimatedCost` là giá BE đã tính theo model (công + phụ tùng của gói). */
export async function listServicePricePackages(model: string): Promise<ServicePricePackage[]> {
  const { data } = await workshopHttp.get<ServicePricePackage[]>('/maintenance-packages', {
    params: { model },
  });
  return data;
}

/** Chi tiết gói theo VIN: lấy model xe để BE trả thêm thao tác riêng của dòng xe. */
export async function listServicePricePackagesForVin(vin: string): Promise<ServicePricePackage[]> {
  let modelCode: string | null = null;
  try {
    modelCode = await getVehicleModelCode(vin);
  } catch {
    // Không đọc được hồ sơ xe thì vẫn hiện được thao tác chung của gói.
  }
  return listServicePricePackages(modelCode ?? '');
}
