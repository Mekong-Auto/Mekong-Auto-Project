import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  createLead,
  convertLeadToCustomer,
  getLead,
  listAllLeads,
  listLeads,
  patchLead,
  updateLeadStatus,
} from '../services/leads';
import type {
  CreateLeadRequest,
  LeadListFilters,
  LeadStatusUpdateRequest,
  PatchLeadRequest,
} from '../types';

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

export function usePatchLead(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: PatchLeadRequest) => {
      if (!session?.accessToken || !leadId)
        throw new Error('Cần chọn khách tiềm năng và đăng nhập.');
      return patchLead(leadId, request, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'leads', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-metrics', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead', user?.id, leadId] }),
      ]);
    },
  });
}

export function useLeadMetrics(filters: LeadListFilters, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead-metrics', user?.id, { ...filters, page: 1, pageSize: 100 }],
    enabled,
    queryFn: () => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listAllLeads(filters, session.accessToken);
    },
  });
}

export function useLead(leadId: string | null, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead', user?.id, leadId],
    enabled: Boolean(
      enabled && leadId && session?.accessToken && !session.accessToken.startsWith('demo.'),
    ),
    queryFn: () => {
      if (!session?.accessToken || !leadId)
        throw new Error('Cần chọn khách tiềm năng và đăng nhập.');
      return getLead(leadId, session.accessToken);
    },
  });
}

export function useCreateLead() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateLeadRequest) => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return createLead(request, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'leads', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-metrics', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'customers', user?.id] }),
      ]);
    },
  });
}

export function useUpdateLeadStatus(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: LeadStatusUpdateRequest) => {
      if (!session?.accessToken || !leadId)
        throw new Error('Cần chọn khách tiềm năng và đăng nhập.');
      return updateLeadStatus(leadId, request, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'leads', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-metrics', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead', user?.id, leadId] }),
      ]);
    },
  });
}

export function useConvertLeadToCustomer(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => {
<<<<<<< Updated upstream
      if (!session?.accessToken || !leadId)
        throw new Error('Cần chọn khách tiềm năng và đăng nhập.');
      return convertLeadToCustomer(leadId, session.accessToken);
    },
    onSuccess: async (lead) => {
=======
      if (!session?.accessToken || !leadId) {
        throw new Error('Cần chọn Lead và đăng nhập để chuyển đổi thành Customer.');
      }
      return convertLeadToCustomer(leadId, session.accessToken);
    },
    onSuccess: async () => {
>>>>>>> Stashed changes
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'leads', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-metrics', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead', user?.id, leadId] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'customers', user?.id] }),
<<<<<<< Updated upstream
        queryClient.invalidateQueries({
          queryKey: ['sales', 'customer', user?.id, lead.customerId],
        }),
=======
>>>>>>> Stashed changes
      ]);
    },
  });
}
