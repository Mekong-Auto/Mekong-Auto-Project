import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  getMyContractProgress,
  listMyContracts,
  type CustomerContractsListParams,
} from '../services/customer-contracts';

export function customerContractsKey(userId: string | undefined, params: CustomerContractsListParams) {
  return [
    'customer-contracts',
    userId ?? 'anonymous',
    params.page ?? 1,
    params.pageSize ?? 20,
    params.contractStatus ?? '',
    params.sort ?? 'createdAt,desc',
  ] as const;
}

export function customerContractProgressKey(userId: string | undefined, contractId: string | undefined) {
  return ['customer-contract-progress', userId ?? 'anonymous', contractId ?? ''] as const;
}

export function useCustomerContracts(params: CustomerContractsListParams) {
  const { isAuthenticated, isInitializing, session, user } = useAuth();
  const userId = user?.id;
  const accessToken = session?.accessToken;
  const enabled = !isInitializing && isAuthenticated && Boolean(userId) && Boolean(accessToken);

  return useQuery({
    queryKey: customerContractsKey(userId, params),
    queryFn: ({ signal }) => listMyContracts(params, accessToken, signal),
    enabled,
    retry: false,
    staleTime: 30_000,
  });
}

export function useCustomerContractProgress(contractId: string | undefined) {
  const { isAuthenticated, isInitializing, session, user } = useAuth();
  const userId = user?.id;
  const accessToken = session?.accessToken;
  const enabled =
    !isInitializing && isAuthenticated && Boolean(userId) && Boolean(accessToken) && Boolean(contractId);

  return useQuery({
    queryKey: customerContractProgressKey(userId, contractId),
    queryFn: ({ signal }) => getMyContractProgress(contractId!, accessToken, signal),
    enabled,
    retry: false,
    staleTime: 30_000,
  });
}
