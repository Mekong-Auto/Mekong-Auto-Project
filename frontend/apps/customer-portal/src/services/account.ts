import {
  demoJobCard,
  demoVehicle,
  recalls,
  reviews,
  serviceHistory,
  type CustomerVehicle,
  type JobCard,
  type RecallItem,
  type ReviewItem,
  type ServiceHistoryItem,
} from '../data/account';

const wait = (ms = 550) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const normalize = (value: string) => value.trim().toUpperCase().replace(/[\s.-]/g, '');

export interface VehicleLookupResult {
  found: boolean;
  query: string;
  vehicle?: CustomerVehicle;
  recalls: RecallItem[];
  history: ServiceHistoryItem[];
  activeJobCard?: JobCard;
}

/** TODO(api): GET /api/v1/vehicles/{vin} + /api/v1/services/warranty-claims?vin= */
export async function lookupVehicle(query: string): Promise<VehicleLookupResult> {
  await wait(650);
  const normalized = normalize(query);
  if (normalized.length < 5) {
    return { found: false, query, recalls: [], history: [] };
  }

  const vin = normalized.length >= 10 ? normalized : demoVehicle.vin;
  return {
    found: true,
    query,
    vehicle: { ...demoVehicle, vin },
    recalls,
    history: serviceHistory,
    activeJobCard: demoJobCard,
  };
}

/** TODO(api): GET /api/v1/services/job-cards?vin= */
export async function getJobCard(vin: string): Promise<JobCard | null> {
  await wait(600);
  const normalized = normalize(vin);
  if (normalized.length < 5) return null;
  return demoJobCard;
}

/** TODO(api): GET /api/v1/services/warranty-records?vin= */
export async function getWarranty(vin: string): Promise<{
  vehicle: CustomerVehicle;
  history: ServiceHistoryItem[];
  recalls: RecallItem[];
} | null> {
  await wait(600);
  const normalized = normalize(vin);
  if (normalized.length < 5) return null;
  return {
    vehicle: { ...demoVehicle, vin: normalized.length >= 10 ? normalized : demoVehicle.vin },
    history: serviceHistory,
    recalls,
  };
}

/** TODO(api): GET /api/v1/finance/customer-reviews */
export async function getReviews(): Promise<ReviewItem[]> {
  await wait(300);
  return reviews;
}
