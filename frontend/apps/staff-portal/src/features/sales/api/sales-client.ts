import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorResponse } from '@mekong/types';
import {
  SALES_BASE_PATH,
  buildSalesAuthHeaders,
  type SalesAuthSnapshot,
} from '../auth/sales-auth-contract';

export interface SalesApiErrorData extends ApiErrorResponse {
  timestamp?: string;
}

export class SalesApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
    public readonly timestamp?: string,
    public readonly path?: string,
  ) {
    super(message);
    this.name = 'SalesApiError';
  }
}

export function resolveSalesBaseUrl(override?: string): string {
  const trimmed = override?.trim();
  if (!trimmed) return SALES_BASE_PATH;
  return trimmed.replace(/\/+$/, '');
}

function assertRelativeApiPath(url: string | undefined): void {
  if (!url) return;
  const trimmed = url.trim();
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed) || trimmed.startsWith('//')) {
    throw new SalesApiError(0, 'UNSAFE_REQUEST_URL', 'Chỉ cho phép đường dẫn tương đối trên sales-service');
  }
}

function normalizeSalesError(error: unknown): SalesApiError {
  if (error instanceof SalesApiError) return error;
  const axiosError = error as AxiosError<Partial<SalesApiErrorData>>;
  const status = axiosError.response?.status ?? 0;
  const data = axiosError.response?.data;
  if (status === 0 || !axiosError.response) {
    return new SalesApiError(
      0,
      'NETWORK_ERROR',
      'Không kết nối được sales-service',
      undefined,
      undefined,
      axiosError.config?.url,
    );
  }
  const code = typeof data?.code === 'string' && data.code.trim() ? data.code : `HTTP_${status}`;
  const message =
    typeof data?.message === 'string' && data.message.trim()
      ? data.message
      : axiosError.message || 'Yêu cầu tới sales-service thất bại';
  return new SalesApiError(
    status,
    code,
    message,
    data?.details,
    typeof data?.timestamp === 'string' ? data.timestamp : undefined,
    typeof data?.path === 'string' ? data.path : axiosError.config?.url,
  );
}

export interface CreateSalesHttpOptions {
  baseURL?: string;
  getAuthSnapshot?: () => SalesAuthSnapshot;
  timeoutMs?: number;
}

export function createSalesHttpClient(options: CreateSalesHttpOptions = {}): AxiosInstance {
  const envBase = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
    ?.VITE_SALES_API_BASE_URL;
  const client = axios.create({
    baseURL: resolveSalesBaseUrl(options.baseURL ?? envBase),
    timeout: options.timeoutMs ?? 15000,
    headers: { Accept: 'application/json' },
  });

  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    assertRelativeApiPath(config.url);
    const currentHeaders = config.headers.toJSON ? config.headers.toJSON() : { ...config.headers };
    for (const key of Object.keys(currentHeaders)) {
      const lower = key.toLowerCase();
      if (lower === 'authorization' || lower.startsWith('x-dev-')) {
        config.headers.delete(key);
      }
    }
    const snapshot = options.getAuthSnapshot?.() ?? { mode: 'anonymous', actorKey: 'anonymous' };
    const authHeaders = buildSalesAuthHeaders(snapshot);
    for (const [key, value] of Object.entries(authHeaders)) {
      config.headers.set(key, value);
    }
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    (error: unknown) => {
      if (axios.isCancel(error)) {
        return Promise.reject(error);
      }
      return Promise.reject(normalizeSalesError(error));
    },
  );

  return client;
}
