import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { createQuotation, listLeadQuotations } from '../services/quotations';
import { createTestDrive, listLeadTestDrives } from '../services/test-drives';
import type { CreateQuotationRequest, CreateTestDriveRequest } from '../types';

export function useLeadTestDrives(leadId: string | null, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead-test-drives', user?.id, leadId],
    enabled: Boolean(enabled && leadId && session?.accessToken && !session.accessToken.startsWith('demo.')),
    queryFn: () => {
      if (!session?.accessToken || !leadId) throw new Error('Cần chọn khách hàng và đăng nhập để tải lịch lái thử.');
      return listLeadTestDrives(leadId, session.accessToken);
    },
  });
}

export function useCreateLeadTestDrive(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateTestDriveRequest) => {
      if (!session?.accessToken || !leadId || request.leadId !== leadId) {
        throw new Error('Lead đang chọn không hợp lệ để đặt lịch lái thử.');
      }
      return createTestDrive(request, session.accessToken);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sales', 'lead-test-drives', user?.id, leadId] });
    },
  });
}

export function useLeadQuotations(leadId: string | null, enabled = true) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: ['sales', 'lead-quotations', user?.id, leadId],
    enabled: Boolean(enabled && leadId && session?.accessToken && !session.accessToken.startsWith('demo.')),
    queryFn: () => {
      if (!session?.accessToken || !leadId) throw new Error('Cần chọn khách hàng và đăng nhập để tải báo giá.');
      return listLeadQuotations(leadId, session.accessToken);
    },
  });
}

export function useCreateLeadQuotation(leadId: string | null) {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (request: CreateQuotationRequest) => {
      if (!session?.accessToken || !leadId || request.leadId !== leadId) {
        throw new Error('Lead đang chọn không hợp lệ để tạo báo giá.');
      }
      return createQuotation(request, session.accessToken);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sales', 'lead-quotations', user?.id, leadId] });
    },
  });
}
