import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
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

function hasValidSalesSession(
  isInitializing: boolean,
  isAuthenticated: boolean,
  userId?: string,
  token?: string,
): token is string {
  return Boolean(
    !isInitializing && isAuthenticated && userId && token && !token.startsWith('demo.'),
  );
}

export function useVehicleHandovers(params: HandoverListParams = {}, enabled = true) {
  const { isInitializing, isAuthenticated, user, session } = useAuth();
  const token = session?.accessToken;
  const sessionReady = hasValidSalesSession(isInitializing, isAuthenticated, user?.id, token);

  return useQuery({
    queryKey: vehicleHandoversListKey(user?.id, params),
    enabled: enabled && sessionReady,
    queryFn: ({ signal }) => {
      if (!sessionReady) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để tải danh sách bàn giao.');
      }
      return listVehicleHandovers(token, params, signal);
    },
    retry: false,
  });
}

export function useVehicleHandover(handoverId: string | undefined, enabled = true) {
  const { isInitializing, isAuthenticated, user, session } = useAuth();
  const token = session?.accessToken;
  const sessionReady = hasValidSalesSession(isInitializing, isAuthenticated, user?.id, token);

  return useQuery({
    queryKey: vehicleHandoverDetailKey(user?.id, handoverId),
    enabled: enabled && Boolean(handoverId) && sessionReady,
    queryFn: ({ signal }) => {
      if (!sessionReady || !handoverId) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để tải chi tiết bàn giao.');
      }
      return getVehicleHandover(handoverId, token, signal);
    },
    retry: false,
  });
}

export function useVehicleHandoverByContract(contractId: string | undefined, enabled = true) {
  const { isInitializing, isAuthenticated, user, session } = useAuth();
  const token = session?.accessToken;
  const sessionReady = hasValidSalesSession(isInitializing, isAuthenticated, user?.id, token);

  return useQuery({
    queryKey: vehicleHandoverByContractKey(user?.id, contractId),
    enabled: enabled && Boolean(contractId) && sessionReady,
    queryFn: ({ signal }) => {
      if (!sessionReady || !contractId) {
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
  handoverId?: string,
) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: vehicleHandoversRootKey(userId) }),
    queryClient.invalidateQueries({ queryKey: vehicleHandoverByContractKey(userId, contractId) }),
    ...(handoverId
      ? [queryClient.invalidateQueries({ queryKey: vehicleHandoverDetailKey(userId, handoverId) })]
      : []),
    queryClient.invalidateQueries({ queryKey: ['sales', 'customer-handovers', userId] }),
    queryClient.invalidateQueries({ queryKey: ['sales', 'customer-contracts', userId] }),
    queryClient.invalidateQueries({ queryKey: ['sales', 'contracts'] }),
    queryClient.invalidateQueries({ queryKey: ['sales', 'contract', contractId] }),
  ]);
}

export function useCreateVehicleHandover() {
  const { isInitializing, isAuthenticated, user, session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: ({ contractId, input }: { contractId: string; input: CreateHandoverRequest }) => {
      const token = session?.accessToken;
      if (!hasValidSalesSession(isInitializing, isAuthenticated, user?.id, token)) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để tạo biên bản bàn giao.');
      }
      return createVehicleHandover(contractId, input, token);
    },
    onSuccess: async (created, variables) => {
      await invalidateHandoverRelatedQueries(
        queryClient,
        user?.id,
        variables.contractId,
        created.id,
      );
    },
  });
}

export function useUpdateVehicleHandover() {
  const { isInitializing, isAuthenticated, user, session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: ({
      handoverId,
      contractId: _contractId,
      input,
    }: {
      handoverId: string;
      contractId: string;
      input: UpdateHandoverRequest;
    }) => {
      const token = session?.accessToken;
      if (!hasValidSalesSession(isInitializing, isAuthenticated, user?.id, token)) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để cập nhật biên bản bàn giao.');
      }
      return updateVehicleHandover(handoverId, input, token);
    },
    onSuccess: async (updated, variables) => {
      await invalidateHandoverRelatedQueries(
        queryClient,
        user?.id,
        variables.contractId,
        updated.id,
      );
    },
  });
}

export function useCompleteVehicleHandover() {
  const { isInitializing, isAuthenticated, user, session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: ({ handoverId }: { handoverId: string; contractId: string }) => {
      const token = session?.accessToken;
      if (!hasValidSalesSession(isInitializing, isAuthenticated, user?.id, token)) {
        throw new Error('Cần phiên đăng nhập Sales API hợp lệ để hoàn tất bàn giao xe.');
      }
      return completeVehicleHandover(handoverId, token);
    },
    onSuccess: async (completed, variables) => {
      await invalidateHandoverRelatedQueries(
        queryClient,
        user?.id,
        variables.contractId,
        completed.id,
      );
    },
  });
}
