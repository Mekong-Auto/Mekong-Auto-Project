import { useQuery } from '@tanstack/react-query';
import { listMyVehicles } from '../services/bookings';
import { preferredWorkshopVin } from './workshop-vin';

export interface PreferredVinState {
  vin: string | null;
  isPending: boolean;
  isError: boolean;
}

/**
 * VIN ưu tiên: query string → localStorage → xe đầu tiên của tài khoản.
 * VIN trong localStorage/query chỉ được dùng nếu thuộc danh sách xe của tài khoản;
 * tài khoản chưa có xe trả `vin = null` để trang hiển thị empty state.
 */
export function usePreferredVin(queryVin?: string | null): PreferredVinState {
  const directVin = preferredWorkshopVin(queryVin);
  const { data, isPending, isError } = useQuery({
    queryKey: ['my-vehicles'],
    queryFn: listMyVehicles,
    retry: false,
  });

  if (isPending) return { vin: null, isPending: true, isError: false };
  if (isError) {
    // Có VIN trực tiếp (link chia sẻ) thì vẫn thử xem; trang sẽ báo lỗi nếu không sở hữu.
    return { vin: directVin, isPending: false, isError: directVin === null };
  }

  const owned = data ?? [];
  const vin =
    directVin && owned.some((vehicle) => vehicle.vin === directVin)
      ? directVin
      : (owned[0]?.vin ?? null);

  return { vin, isPending: false, isError: false };
}
