import { reviews, type JobCard, type ServiceHistoryItem } from '../data/account';
import { isValidVin, normalizeVin } from '../lib/workshop-vin';
import { loadJobCard, loadLookup, loadWarranty } from './workshop';

export type { VehicleLookupResult } from '../data/account';

/** Tra cứu công khai theo VIN: chỉ trả thông tin triệu hồi. */
export async function lookupVehicle(query: string) {
  const normalized = normalizeVin(query);
  if (!isValidVin(normalized)) {
    return { found: false, query, recalls: [], source: 'api' as const };
  }
  return loadLookup(normalized);
}

/** Lấy job card mới nhất của xe mà tài khoản hiện tại sở hữu. */
export async function getJobCard(vin: string): Promise<JobCard | null> {
  const normalized = normalizeVin(vin);
  if (!isValidVin(normalized)) return null;
  return (await loadJobCard(normalized)).jobCard;
}

/** Sổ bảo hành: hồ sơ xe, lịch sử dịch vụ và chiến dịch triệu hồi công khai. */
export async function getWarranty(vin: string) {
  const normalized = normalizeVin(vin);
  if (!isValidVin(normalized)) return null;
  return loadWarranty(normalized);
}

/** TODO(api): GET /api/v1/finance/customer-reviews */
export async function getReviews() {
  return reviews;
}
