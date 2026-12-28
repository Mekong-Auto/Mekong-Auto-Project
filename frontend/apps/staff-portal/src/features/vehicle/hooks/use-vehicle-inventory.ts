import { hasAnyRole, useAuth } from '@mekong/auth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pdiWriteRoles } from '../access';
import { getVehiclePdiHistory, getVehicleVinDetail, listVehicleInventory, recordVehiclePdi } from '../services/vehicle-inventory';
import type { RecordPdiInput } from '../types';

const inventoryKey = (userId?: string) => ['vehicle', 'inventory', userId] as const;
const pdiKey = (userId: string | undefined, vin: string) => ['vehicle', 'pdi-inspections', userId, vin] as const;

export function useVehicleSession() {
  const { user, session } = useAuth();
  const token = session?.accessToken;
  return { user, token: user?.id && token && !token.startsWith('demo.') ? token : undefined };
}

function requireToken(token?: string) {
  if (!token) throw new Error('Cần phiên đăng nhập hợp lệ để sử dụng API kho xe.');
  return token;
}

export function useVehicleInventory() {
  const { user, token } = useVehicleSession();
  return useQuery({
    queryKey: inventoryKey(user?.id),
    enabled: Boolean(token),
    retry: false,
    queryFn: ({ signal }) => listVehicleInventory(requireToken(token), signal),
  });
}

export function useVehicleVinDetail(vin: string, enabled: boolean) {
  const { user, token } = useVehicleSession();
  return useQuery({
    queryKey: ['vehicle', 'vin-detail', user?.id, vin],
    enabled: Boolean(token && vin && enabled),
    retry: false,
    queryFn: ({ signal }) => getVehicleVinDetail(vin, requireToken(token), signal),
  });
}

export function useVehiclePdiHistory(vin: string, enabled: boolean) {
  const { user, token } = useVehicleSession();
  return useQuery({
    queryKey: pdiKey(user?.id, vin),
    enabled: Boolean(token && vin && enabled),
    retry: false,
    queryFn: ({ signal }) => getVehiclePdiHistory(vin, requireToken(token), signal),
  });
}

export function useRecordVehiclePdi(vin: string) {
  const { user, token } = useVehicleSession();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordPdiInput) => {
      if (!user?.permissions.includes('PDI_UPDATE') || !hasAnyRole(user.roles, pdiWriteRoles)) {
        throw new Error('Cần quyền thủ kho xe để ghi PDI.');
      }
      return recordVehiclePdi(vin, input, requireToken(token));
    },
    retry: false,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: inventoryKey(user?.id) }),
        client.invalidateQueries({ queryKey: pdiKey(user?.id, vin) }),
      ]);
    },
  });
}
