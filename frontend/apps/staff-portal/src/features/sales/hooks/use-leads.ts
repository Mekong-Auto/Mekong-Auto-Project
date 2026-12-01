import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { listLeads } from '../services/leads';
import type { LeadListFilters } from '../types';

export function useLeads(filters: LeadListFilters, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'leads', user?.id, filters],
    enabled,
    queryFn: () => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listLeads(filters, session.accessToken);
    },
  });
}
