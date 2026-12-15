import { apiEndpoints } from '@mekong/api-client';
import type { ApiEnvelope } from '../types';

export class SalesApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'SalesApiError';
  }
}

export async function getSalesApi<T>(
  path: string,
  accessToken: string,
  params?: URLSearchParams,
  signal?: AbortSignal,
): Promise<ApiEnvelope<T>> {
  return requestSalesApi<T>(path, accessToken, params, signal ? { signal } : undefined);
}

export async function getSalesApiBlob(path: string, accessToken: string): Promise<Blob> {
  if (accessToken.startsWith('demo.')) {
    throw new SalesApiError('Phiên Staff Portal hiện tại là phiên demo, chưa có token đăng nhập Sales API hợp lệ.');
  }

  const baseUrl = apiEndpoints.sales
    .replace(/\/+$/, '')
    .replace(/\/api\/v1\/sales$/, '');
  const url = new URL(
    `${baseUrl}/api/v1/sales/${path.replace(/^\/+/, '')}`,
    window.location.origin,
  );
  const response = await fetch(url, {
    headers: {
      Accept: 'image/jpeg,image/png',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    let message = `Sales API trả về lỗi HTTP ${response.status}.`;
    let code: string | undefined;
    if (body) {
      try {
        const payload: unknown = JSON.parse(body);
        if (payload && typeof payload === 'object') {
          if ('message' in payload && typeof payload.message === 'string') message = payload.message;
          if ('code' in payload && typeof payload.code === 'string') code = payload.code;
        }
      } catch {
        message = body;
      }
    }
    throw new SalesApiError(message, response.status, code);
  }

  const contentType = response.headers.get('Content-Type')?.split(';')[0].trim();
  if (contentType !== 'image/jpeg' && contentType !== 'image/png') {
    throw new SalesApiError('Sales API trả về ảnh giấy phép lái xe không đúng định dạng.');
  }
  return response.blob();
}

export async function getSalesApiBlob(path: string, accessToken: string): Promise<Blob> {
  if (accessToken.startsWith('demo.')) {
    throw new SalesApiError('Phiên Staff Portal hiện tại là phiên demo, chưa có token đăng nhập Sales API hợp lệ.');
  }

  const baseUrl = apiEndpoints.sales
    .replace(/\/+$/, '')
    .replace(/\/api\/v1\/sales$/, '');
  const url = new URL(
    `${baseUrl}/api/v1/sales/${path.replace(/^\/+/, '')}`,
    window.location.origin,
  );
  const response = await fetch(url, {
    headers: {
      Accept: 'image/jpeg,image/png',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    let message = `Sales API trả về lỗi HTTP ${response.status}.`;
    let code: string | undefined;
    if (body) {
      try {
        const payload: unknown = JSON.parse(body);
        if (payload && typeof payload === 'object') {
          if ('message' in payload && typeof payload.message === 'string') message = payload.message;
          if ('code' in payload && typeof payload.code === 'string') code = payload.code;
        }
      } catch {
        message = body;
      }
    }
    throw new SalesApiError(message, response.status, code);
  }

  const contentType = response.headers.get('Content-Type')?.split(';')[0].trim();
  if (contentType !== 'image/jpeg' && contentType !== 'image/png') {
    throw new SalesApiError('Sales API trả về ảnh giấy phép lái xe không đúng định dạng.');
  }
  return response.blob();
}

export async function postSalesApi<T>(
  path: string,
  accessToken: string,
  body: unknown,
): Promise<ApiEnvelope<T>> {
  return requestSalesApi<T>(path, accessToken, undefined, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function postMultipartSalesApi<T>(
  path: string,
  accessToken: string,
  params: URLSearchParams,
  body: FormData,
): Promise<ApiEnvelope<T>> {
  return requestSalesApi<T>(path, accessToken, params, {
    method: 'POST',
    body,
  });
}

export async function patchSalesApi<T>(
  path: string,
  accessToken: string,
  body: unknown,
): Promise<ApiEnvelope<T>> {
  return requestSalesApi<T>(path, accessToken, undefined, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function requestSalesApi<T>(
  path: string,
  accessToken: string,
  params?: URLSearchParams,
  init?: RequestInit,
): Promise<ApiEnvelope<T>> {
  if (accessToken.startsWith('demo.')) {
    throw new SalesApiError('Phiên Staff Portal hiện tại là phiên demo, chưa có token đăng nhập Sales API hợp lệ.');
  }

  const baseUrl = apiEndpoints.sales
    .replace(/\/+$/, '')
    .replace(/\/api\/v1\/sales$/, '');
  const url = new URL(
    `${baseUrl}/api/v1/sales/${path.replace(/^\/+/, '')}`,
    window.location.origin,
  );
  params?.forEach((value, key) => url.searchParams.set(key, value));

  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(url, { ...init, headers });
  const body = await response.text();
  let payload: unknown = null;
  if (body) {
    try {
      payload = JSON.parse(body) as unknown;
    } catch {
      if (response.ok) throw new SalesApiError('Sales API trả về nội dung không phải JSON hợp lệ.');
    }
  }

  if (!response.ok) {
    const errorPayload =
      payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
        ? payload.message
        : `Sales API trả về lỗi HTTP ${response.status}.`;
    const errorCode =
      payload && typeof payload === 'object' && 'code' in payload && typeof payload.code === 'string'
        ? payload.code
        : undefined;
    throw new SalesApiError(errorPayload, response.status, errorCode);
  }

  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new SalesApiError('Sales API trả về response không đúng cấu trúc mong đợi.');
  }

  const envelope = payload as Record<string, unknown>;
  const meta =
    envelope.meta && typeof envelope.meta === 'object' && !Array.isArray(envelope.meta)
      ? (envelope.meta as ApiEnvelope<T>['meta'])
      : null;

  return {
    data: envelope.data as T,
    message: typeof envelope.message === 'string' ? envelope.message : null,
    meta,
  };
}
