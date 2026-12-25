import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { createLeadActivity, listLeadActivities } from '../services/lead-activities';
import type { CreateLeadActivityRequest } from '../types';

export function useLeadActivities(leadId: string | null, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead-activities', user?.id, leadId],
    enabled: Boolean(
      enabled && leadId && session?.accessToken && !session.accessToken.startsWith('demo.'),
    ),
    queryFn: () => {
      if (!session?.accessToken || !leadId) {
        throw new Error('Cần chọn khách tiềm năng và đăng nhập để tải hoạt động.');
      }
      return listLeadActivities(leadId, session.accessToken);
    },
  });
}

export function useCreateLeadActivity(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (activity: CreateLeadActivityRequest) => {
      if (!session?.accessToken || !leadId) {
        throw new Error('Cần chọn khách tiềm năng và đăng nhập để ghi nhận hoạt động.');
      }
      return createLeadActivity(leadId, activity, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['sales', 'lead-activities', user?.id, leadId],
        }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'leads', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-metrics', user?.id] }),
        queryClient.invalidateQueries({
          queryKey: ['sales', 'customer-linked-leads', user?.id],
        }),
      ]);
    },
  });
}
