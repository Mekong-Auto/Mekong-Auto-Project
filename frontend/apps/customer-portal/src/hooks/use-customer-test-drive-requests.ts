import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  cancelCustomerTestDriveRequest,
  createCustomerTestDriveRequest,
  getCustomerTestDriveRequest,
  listCustomerTestDriveRequests,
  type CreateCustomerTestDriveRequestPayload,
  type ListCustomerTestDriveRequestsParams,
} from '../services/sales-test-drive-requests';

export const customerTestDriveRequestsRootKey = (userId?: string) =>
  ['sales', 'customer-test-drive-requests', userId ?? null] as const;

export const customerTestDriveRequestDetailKey = (userId?: string, id?: string) =>
  ['sales', 'customer-test-drive-request', userId ?? null, id ?? null] as const;

export function useCustomerTestDriveRequests(
  params: ListCustomerTestDriveRequestsParams = {},
  enabled = true,
) {
  const { session, user, isAuthenticated, isInitializing } = useAuth();
  const token = session?.accessToken;
  const isCustomer = Boolean(
    !isInitializing &&
      isAuthenticated &&
      user?.id &&
      token &&
      !token.startsWith('demo.') &&
      user.roles.includes('CUSTOMER'),
  );

  return useQuery({
    queryKey: [
      ...customerTestDriveRequestsRootKey(user?.id),
      { page: params.page ?? 1, pageSize: params.pageSize ?? 20, status: params.status ?? null },
    ],
    enabled: enabled && isCustomer,
    queryFn: () => {
      if (!token) throw new Error('Cần đăng nhập tài khoản khách hàng để xem yêu cầu lái thử.');
      return listCustomerTestDriveRequests(token, params);
    },
    retry: false,
  });
}

export function useCustomerTestDriveRequest(id: string | null, enabled = true) {
  const { session, user, isAuthenticated, isInitializing } = useAuth();
  const token = session?.accessToken;
  const isCustomer = Boolean(
    !isInitializing &&
      isAuthenticated &&
      user?.id &&
      token &&
      !token.startsWith('demo.') &&
      user.roles.includes('CUSTOMER'),
  );

  return useQuery({
    queryKey: customerTestDriveRequestDetailKey(user?.id, id ?? undefined),
    enabled: enabled && Boolean(id) && isCustomer,
    queryFn: () => {
      if (!token || !id) throw new Error('Cần đăng nhập tài khoản khách hàng.');
      return getCustomerTestDriveRequest(id, token);
    },
    retry: false,
  });
}

export function useCreateCustomerTestDriveRequest() {
  const { session, user, isAuthenticated, isInitializing } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: CreateCustomerTestDriveRequestPayload;
      idempotencyKey: string;
      userId?: string;
    }) => {
      const token = session?.accessToken;
      if (
        isInitializing ||
        !isAuthenticated ||
        !token ||
        token.startsWith('demo.') ||
        !user?.roles.includes('CUSTOMER')
      ) {
        throw new Error('Vui lòng đăng nhập tài khoản khách hàng trước khi gửi yêu cầu lái thử.');
      }
      return createCustomerTestDriveRequest(payload, idempotencyKey, token);
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({
        queryKey: customerTestDriveRequestsRootKey(variables.userId ?? user?.id),
      });
    },
  });
}

export function useCancelCustomerTestDriveRequest() {
  const { session, user, isAuthenticated, isInitializing } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => {
      const token = session?.accessToken;
      if (
        isInitializing ||
        !isAuthenticated ||
        !token ||
        token.startsWith('demo.') ||
        !user?.roles.includes('CUSTOMER')
      ) {
        throw new Error('Vui lòng đăng nhập tài khoản khách hàng trước khi hủy yêu cầu.');
      }
      return cancelCustomerTestDriveRequest(id, reason, token);
    },
    onSuccess: async (updated) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: customerTestDriveRequestsRootKey(user?.id),
        }),
        queryClient.invalidateQueries({
          queryKey: customerTestDriveRequestDetailKey(user?.id, updated.id),
        }),
      ]);
    },
  });
}
