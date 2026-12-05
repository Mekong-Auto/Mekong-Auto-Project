import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  createLead,
  convertLeadToCustomer,
  getLeadCustomerMatches,
  getLead,
  listAllLeads,
  listLeadAssignees,
  listLeadAssignments,
  listLeads,
  patchLead,
  updateLeadStatus,
} from '../services/leads';
import type {
  CreateLeadRequest,
  LeadListFilters,
  LeadStatusUpdateRequest,
  LeadCustomerConversionRequest,
  PatchLeadRequest,
} from '../types';

export interface LeadAssignee {
  id: string;
  name: string;
}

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

export function useLeadAssignees(enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead-assignees', user?.id],
    enabled: Boolean(enabled && session?.accessToken),
    queryFn: () => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listLeadAssignees(session.accessToken);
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
        queryClient.invalidateQueries({
          queryKey: ['sales', 'customer-linked-leads', user?.id],
        }),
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
        queryClient.invalidateQueries({
          queryKey: ['sales', 'customer-linked-leads', user?.id],
        }),
      ]);
    },
  });
}
export function useConvertLeadToCustomer(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: LeadCustomerConversionRequest) => {
      if (!session?.accessToken || !leadId) {
        throw new Error('Cần chọn Lead và đăng nhập để chuyển đổi thành Customer.');
      }
      return convertLeadToCustomer(leadId, request, session.accessToken);
    },
    onSuccess: async (lead) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'leads', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-metrics', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead', user?.id, leadId] }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'customer-linked-leads', user?.id],
        }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'customers', user?.id] }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'lead-customer-matches', user?.id, leadId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'customer', user?.id, lead.customerId],
        }),
      ]);
    },
  });
}

export function useLeadCustomerMatches(leadId: string | null, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead-customer-matches', user?.id, leadId],
    enabled: Boolean(enabled && session?.accessToken && leadId),
    queryFn: () => {
      if (!session?.accessToken || !leadId) {
        throw new Error('Cần chọn Lead và đăng nhập để kiểm tra Customer trùng lặp.');
      }
      return getLeadCustomerMatches(leadId, session.accessToken);
    },
  });
}

export function useLeadAssignments(leadId: string | null, page = 1, enabled = true) {
  const { session, user } = useAuth();
  return useQuery({
    queryKey: ['sales', 'lead-assignments', user?.id, leadId, page],
    enabled: Boolean(
      enabled && leadId && session?.accessToken && !session.accessToken.startsWith('demo.'),
    ),
    queryFn: () => listLeadAssignments(leadId!, session!.accessToken, page),
  });
}
