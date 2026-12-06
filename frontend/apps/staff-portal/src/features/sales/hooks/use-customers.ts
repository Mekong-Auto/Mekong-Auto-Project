import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { getCustomer, listCustomers, patchCustomer } from '../services/customers';
import type { CustomerListFilters, PatchCustomerRequest } from '../types';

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

export function usePatchCustomer(customerId: string) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: PatchCustomerRequest) => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return patchCustomer(customerId, request, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'customer', user?.id, customerId] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'customers', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'leads', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-metrics', user?.id] }),
      ]);
    },
  });
}
