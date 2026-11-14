import { reviews, type CustomerVehicle, type JobCard, type ServiceHistoryItem } from '../data/account';
import { loadJobCard, loadLookup, loadWarranty } from './workshop';

export type { VehicleLookupResult } from '../data/account';

const normalize = (value: string) => value.trim().toUpperCase().replace(/[\s.-]/g, '');

/**
 * Tra cứu xe theo VIN qua workshop-service.
 * Khi BE chưa chạy hoặc chưa mở quyền, service tự rơi về dữ liệu demo (xem `source`).
 */
export async function lookupVehicle(
  query: string,
  options: { authenticated?: boolean } = {},
) {
  const normalized = normalize(query);
  if (normalized.length < 5) {
    return { found: false, query, recalls: [], history: [], mode: 'public' as const, source: 'demo' as const };
  }
  const result = await loadLookup(normalized, options.authenticated ?? false);
  return { ...result, query };
}

/** Lấy job card đang xử lý của xe (API thật nếu có, ngược lại demo). */
export async function getJobCard(vin: string): Promise<JobCard | null> {
  const normalized = normalize(vin);
  if (normalized.length < 5) return null;
  const { jobCard } = await loadJobCard(normalized);
  return jobCard;
}

/** Sổ bảo hành: lịch sử job card đã đóng + chiến dịch triệu hồi từ OEM. */
export async function getWarranty(
  vin: string,
): Promise<{ vehicle: CustomerVehicle; history: ServiceHistoryItem[]; recalls: Awaited<ReturnType<typeof loadWarranty>>['recalls']; source?: 'api' | 'demo' } | null> {
  const normalized = normalize(vin);
  if (normalized.length < 5) return null;
  const result = await loadWarranty(normalized);
  return { vehicle: result.vehicle, history: result.history, recalls: result.recalls, source: result.source };
}

/** TODO(api): GET /api/v1/finance/customer-reviews */
export async function getReviews() {
  return reviews;
}
