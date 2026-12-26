import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  assignTestDriveRequest,
  confirmTestDriveRequest,
  listTestDriveRequests,
  rejectTestDriveRequest,
} from '../services/test-drive-requests';
import type {
  AssignCustomerTestDriveRequest,
  ConfirmCustomerTestDriveRequest,
  RejectCustomerTestDriveRequest,
  SalesTestDriveRequestListFilters,
} from '../types';

export const testDriveRequestListKey = (
  userId?: string,
  filters?: SalesTestDriveRequestListFilters,
) => ['sales', 'test-drive-requests', userId ?? null, filters ?? null] as const;

export function useTestDriveRequests(
  filters: SalesTestDriveRequestListFilters = {},
  enabled = true,
) {
  const { session, user } = useAuth();

  return useQuery({
    queryKey: testDriveRequestListKey(user?.id, filters),
    enabled: Boolean(
      enabled && session?.accessToken && !session.accessToken.startsWith('demo.'),
    ),
    refetchInterval: enabled ? 30_000 : false,
    queryFn: () => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để tải danh sách yêu cầu lái thử.');
      }
      return listTestDriveRequests(session.accessToken, filters);
    },
  });
}

export function useAssignTestDriveRequest() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      request,
    }: {
      id: string;
      request: AssignCustomerTestDriveRequest;
    }) => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để phân công yêu cầu lái thử.');
      }
      return assignTestDriveRequest(id, request, session.accessToken);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sales', 'test-drive-requests'] });
    },
  });
}

export function useConfirmTestDriveRequest() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      request,
    }: {
      id: string;
      request: ConfirmCustomerTestDriveRequest;
    }) => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để xác nhận yêu cầu lái thử.');
      }
      return confirmTestDriveRequest(id, request, session.accessToken);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'test-drive-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'test-drives'] }),
      ]);
    },
  });
}

export function useRejectTestDriveRequest() {
  const { session } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      request,
    }: {
      id: string;
      request: RejectCustomerTestDriveRequest;
    }) => {
      if (!session?.accessToken || session.accessToken.startsWith('demo.')) {
        throw new Error('Cần phiên đăng nhập Sales API để từ chối yêu cầu lái thử.');
      }
      return rejectTestDriveRequest(id, request, session.accessToken);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['sales', 'test-drive-requests'] });
    },
  });
}
