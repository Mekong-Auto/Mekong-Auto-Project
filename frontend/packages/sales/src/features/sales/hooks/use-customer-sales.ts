import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { listCustomerContracts, listCustomerHandovers } from '../services/customer-sales';

export function useCustomerContracts(customerId: string, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'customer-contracts', user?.id, customerId],
    enabled: Boolean(
      enabled && customerId && session?.accessToken && !session.accessToken.startsWith('demo.'),
    ),
    queryFn: () => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.') || !customerId) {
        throw new Error('Cần phiên đăng nhập Sales API để tải hợp đồng của khách hàng.');
      }
      return listCustomerContracts(customerId, session.accessToken);
    },
  });
}

export function useCustomerHandovers(contractIds: string[], enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'customer-handovers', user?.id, contractIds],
    enabled: Boolean(
      enabled &&
        contractIds.length > 0 &&
        session?.accessToken &&
        !session.accessToken.startsWith('demo.'),
    ),
    queryFn: () => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.') || contractIds.length === 0) {
        throw new Error('Cần hợp đồng và phiên đăng nhập Sales API để tải thông tin bàn giao.');
      }
      return listCustomerHandovers(contractIds, session.accessToken);
    },
  });
}
