import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { listContractReviewQueue } from '../services/contracts';
import { pendingQuotationCount } from '../services/quotations';

export function contractReviewQueueKey(userId?: string) {
  return ['sales', 'review-queue', userId] as const;
}

export function useSalesApprovalCount(enabled: boolean) {
  const { user, session } = useAuth();
  const accessToken = session?.accessToken ?? '';
  const canRead = enabled && Boolean(user?.id && accessToken && !accessToken.startsWith('demo.')
    && user.roles.some((role) => role.replace(/^ROLE_/, '') === 'SALES_MANAGER'));
  const quotations = useQuery({
    queryKey: ['sales', 'quotations', user?.id, 'pending-count'],
    queryFn: ({ signal }) => pendingQuotationCount(accessToken, signal),
    enabled: canRead,
    refetchInterval: 30_000,
  });
  const contracts = useQuery({
    queryKey: contractReviewQueueKey(user?.id),
    queryFn: ({ signal }) => listContractReviewQueue(accessToken, signal),
    enabled: canRead,
    refetchInterval: 30_000,
  });
  return canRead && quotations.isSuccess && contracts.isSuccess ? quotations.data + contracts.data.length : undefined;
}
