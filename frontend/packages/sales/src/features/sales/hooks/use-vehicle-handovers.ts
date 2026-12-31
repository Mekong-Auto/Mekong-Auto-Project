import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { listContractAccessoryInstallations } from '../services/pre-delivery-accessories';
import {
  completeVehicleHandover,
  createVehicleHandover,
  getVehicleHandover,
  getVehicleHandoverByContract,
  listVehicleHandovers,
  updateVehicleHandover,
  type CreateHandoverRequest,
  type HandoverListParams,
  type UpdateHandoverRequest,
} from '../services/vehicle-handovers';

export const vehicleHandoversRootKey = (userId?: string) =>
  ['sales', 'vehicle-handovers', userId ?? null] as const;

export const vehicleHandoversListKey = (userId: string | undefined, params: HandoverListParams) =>
  [
    ...vehicleHandoversRootKey(userId),
    'list',
    {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
      contractId: params.contractId ?? null,
      vin: params.vin ?? null,
      status: params.status ?? null,
    },
  ] as const;

export const vehicleHandoverByContractKey = (userId: string | undefined, contractId?: string) =>
  [...vehicleHandoversRootKey(userId), 'by-contract', contractId ?? null] as const;

export const vehicleHandoverDetailKey = (userId: string | undefined, handoverId?: string) =>
  [...vehicleHandoversRootKey(userId), 'detail', handoverId ?? null] as const;

function useHandoverSession() {
  const { isInitializing, isAuthenticated, user, session } = useAuth();
  const accessToken = session?.accessToken;
  const userId = user?.id;
  const token = !isInitializing && isAuthenticated && userId && accessToken && !accessToken.startsWith('demo.')
    ? accessToken
    : undefined;
  return { userId, token };
}

export function useHandoverAccessories(contractId: string, accessToken?: string) {
  return useQuery({
    queryKey: ['sales', 'accessory-installations', contractId],
    queryFn: () => {
      if (!accessToken) throw new Error('Cần phiên đăng nhập Sales API hợp lệ để tải danh sách phụ kiện.');
      return listContractAccessoryInstallations(contractId, accessToken);
    },
    enabled: Boolean(contractId && accessToken),
    retry: false,
  });
}

export function useVehicleHandovers(params: HandoverListParams = {}, enabled = true) {
  const { userId, token } = useHandoverSession();

  return useQuery({
    queryKey: vehicleHandoversListKey(userId, params),
    enabled: enabled && Boolean(token),
    queryFn: ({ signal }) => {
      if (!token) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để tải danh sách bàn giao.');
      }
      return listVehicleHandovers(token, params, signal);
    },
    retry: false,
  });
}

export function useVehicleHandover(handoverId: string | undefined, enabled = true) {
  const { userId, token } = useHandoverSession();

  return useQuery({
    queryKey: vehicleHandoverDetailKey(userId, handoverId),
    enabled: enabled && Boolean(handoverId) && Boolean(token),
    queryFn: ({ signal }) => {
      if (!token || !handoverId) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để tải chi tiết bàn giao.');
      }
      return getVehicleHandover(handoverId, token, signal);
    },
    retry: false,
  });
}

export function useVehicleHandoverByContract(contractId: string | undefined, enabled = true) {
  const { userId, token } = useHandoverSession();

  return useQuery({
    queryKey: vehicleHandoverByContractKey(userId, contractId),
    enabled: enabled && Boolean(contractId) && Boolean(token),
    queryFn: ({ signal }) => {
      if (!token || !contractId) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để tải biên bản bàn giao.');
      }
      return getVehicleHandoverByContract(contractId, token, signal);
    },
    retry: false,
  });
}

async function invalidateHandoverRelatedQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  userId: string | undefined,
  contractId: string,
) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: vehicleHandoversRootKey(userId) }),
    queryClient.invalidateQueries({ queryKey: ['sales', 'customer-handovers', userId] }),
    queryClient.invalidateQueries({ queryKey: ['sales', 'customer-contracts', userId] }),
    queryClient.invalidateQueries({ queryKey: ['sales', 'contracts'] }),
    queryClient.invalidateQueries({ queryKey: ['sales', 'contract', contractId] }),
  ]);
}

export function useCreateVehicleHandover() {
  const { userId, token } = useHandoverSession();
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: ({ contractId, input }: { contractId: string; input: CreateHandoverRequest }) => {
      if (!token) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để tạo biên bản bàn giao.');
      }
      return createVehicleHandover(contractId, input, token);
    },
    onSuccess: (_handover, { contractId }) =>
      invalidateHandoverRelatedQueries(queryClient, userId, contractId),
  });
}

export function useUpdateVehicleHandover() {
  const { userId, token } = useHandoverSession();
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: ({
      handoverId,
      input,
    }: {
      handoverId: string;
      contractId: string;
      input: UpdateHandoverRequest;
    }) => {
      if (!token) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để cập nhật biên bản bàn giao.');
      }
      return updateVehicleHandover(handoverId, input, token);
    },
    onSuccess: (_handover, { contractId }) =>
      invalidateHandoverRelatedQueries(queryClient, userId, contractId),
  });
}

export function useCompleteVehicleHandover() {
  const { userId, token } = useHandoverSession();
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: ({ handoverId }: { handoverId: string; contractId: string }) => {
      if (!token) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để hoàn tất bàn giao xe.');
      }
      return completeVehicleHandover(handoverId, token);
    },
    onSuccess: (_handover, { contractId }) =>
      invalidateHandoverRelatedQueries(queryClient, userId, contractId),
  });
}
