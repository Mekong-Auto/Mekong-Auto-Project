import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ApiResponse } from '@mekong/types';
import type { SalesAuthSnapshot } from '../auth/sales-auth-contract';
import { SalesApiError, createSalesHttpClient } from '../api/sales-client';

export type PreferredContactMethod = 'PHONE' | 'EMAIL' | 'SMS' | 'OTHER';
export type CustomerSort = 'createdAt,desc' | 'createdAt,asc' | 'fullName,asc' | 'fullName,desc';

export interface SalesCustomer {
  id: string;
  userId: string | null;
  identityNumber: string | null;
  fullName: string;
  phone: string;
  email: string | null;
  address: string | null;
  preferredContactMethod: PreferredContactMethod;
  consentMarketing: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerListParams {
  page: number;
  pageSize: number;
  q: string;
  sort: CustomerSort;
}

export const salesCustomerKeys = {
  root: ['sales'] as const,
  all: (actorKey: string) => ['sales', actorKey, 'customers'] as const,
  list: (actorKey: string, params: CustomerListParams) =>
    ['sales', actorKey, 'customers', 'list', params] as const,
  detail: (actorKey: string, customerId: string) =>
    ['sales', actorKey, 'customers', 'detail', customerId] as const,
};

export async function listCustomers(
  params: CustomerListParams,
  snapshot: SalesAuthSnapshot,
  signal?: AbortSignal,
): Promise<ApiResponse<SalesCustomer[]>> {
  const client = createSalesHttpClient({ getAuthSnapshot: () => snapshot });
  const query: Record<string, string | number> = {
    page: params.page,
    pageSize: params.pageSize,
    sort: params.sort,
  };
  const trimmedQ = params.q.trim();
  if (trimmedQ.length > 0) {
    query.q = trimmedQ;
  }
  const { data } = await client.get<ApiResponse<SalesCustomer[]>>('/customers', {
    params: query,
    signal,
  });
  return data;
}

export async function getCustomer(
  customerId: string,
  snapshot: SalesAuthSnapshot,
  signal?: AbortSignal,
): Promise<SalesCustomer> {
  const client = createSalesHttpClient({ getAuthSnapshot: () => snapshot });
  const { data } = await client.get<ApiResponse<SalesCustomer>>(
    `/customers/${encodeURIComponent(customerId)}`,
    { signal },
  );
  return data.data;
}

function shouldRetrySalesQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof SalesApiError) {
    if (error.status === 400 || error.status === 401 || error.status === 403 || error.status === 404) {
      return false;
    }
  }
  return failureCount < 1;
}

export function useCustomersQuery(
  params: CustomerListParams,
  snapshot: SalesAuthSnapshot,
  enabled = true,
) {
  const queryKey = useMemo(
    () => salesCustomerKeys.list(snapshot.actorKey, params),
    [snapshot.actorKey, params],
  );
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => listCustomers(params, snapshot, signal),
    enabled,
    retry: shouldRetrySalesQuery,
  });
}

export function useCustomerDetailQuery(
  customerId: string | null,
  snapshot: SalesAuthSnapshot,
  enabled = true,
) {
  const queryKey = useMemo(
    () => salesCustomerKeys.detail(snapshot.actorKey, customerId ?? ''),
    [snapshot.actorKey, customerId],
  );
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => getCustomer(customerId!, snapshot, signal),
    enabled: enabled && Boolean(customerId),
    retry: shouldRetrySalesQuery,
  });
}
