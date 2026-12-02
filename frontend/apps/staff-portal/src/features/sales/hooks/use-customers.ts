import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { getCustomer, listCustomers } from '../services/customers';
import type { CustomerListFilters } from '../types';

export function useCustomers(filters: CustomerListFilters, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'customers', user?.id, filters],
    enabled,
    queryFn: () => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listCustomers(filters, session.accessToken);
    },
  });
}

export function useCustomer(customerId: string, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'customer', user?.id, customerId],
    enabled: enabled && Boolean(customerId),
    queryFn: () => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return getCustomer(customerId, session.accessToken);
    },
  });
}
