import { findModel, vehicleModels, type VehicleModelDetail } from '../data/catalog';

/** Giả lập độ trễ mạng để thấy được skeleton loading như khi gọi API thật. */
const wait = (ms = 280) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * TODO(api): thay bằng `httpClient.get<ApiResponse<VehicleModelDetail[]>>('/api/v1/vehicles/models')`
 * khi `vehicle-service` sẵn sàng. Chữ ký hàm giữ nguyên để page không phải sửa.
 */
export async function getModels(): Promise<VehicleModelDetail[]> {
  await wait();
  return vehicleModels;
}

export async function getModel(modelCode: string): Promise<VehicleModelDetail | null> {
  await wait(220);
  return findModel(modelCode) ?? null;
}
