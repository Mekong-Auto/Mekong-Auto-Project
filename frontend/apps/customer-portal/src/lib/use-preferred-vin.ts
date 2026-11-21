import { useQuery } from '@tanstack/react-query';
import { listMyVehicles } from '../services/bookings';
import { DEFAULT_WORKSHOP_VIN, preferredWorkshopVin } from './workshop-vin';

/** VIN ưu tiên: query string → localStorage → xe đầu tiên của tài khoản → VIN seed. */
export function usePreferredVin(queryVin?: string | null): string {
  const directVin = preferredWorkshopVin(queryVin);
  const { data } = useQuery({
    queryKey: ['my-vehicles'],
    queryFn: listMyVehicles,
    enabled: !directVin,
    retry: false,
    staleTime: 60_000,
  });

  return directVin ?? data?.[0]?.vin ?? DEFAULT_WORKSHOP_VIN;
}
