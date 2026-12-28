import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { createCustomer, getCustomer, listCustomers, patchCustomer } from '../services/customers';
import type { CreateCustomerRequest, CustomerListFilters, PatchCustomerRequest } from '../types';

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

export function useCreateCustomer() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    mutationFn: (request: CreateCustomerRequest) => {
      const token = session?.accessToken;
      if (!token || token.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales để tạo khách hàng.');
      }
      return createCustomer(request, token);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sales', 'customers', user?.id] }),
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
