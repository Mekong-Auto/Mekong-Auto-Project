import { afterEach, describe, expect, it } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import {
  publicWorkshopHttp,
  setWorkshopAccessToken,
  staffWorkshopHttp,
  workshopHttp,
} from './http-client';

function runRequestInterceptors(
  client: typeof workshopHttp,
  headers: Record<string, string> = {},
): InternalAxiosRequestConfig {
  const config = { headers: { ...headers } } as unknown as InternalAxiosRequestConfig;
  const handlers = (
    client.interceptors.request as unknown as {
      handlers?: Array<{ fulfilled?: (c: InternalAxiosRequestConfig) => InternalAxiosRequestConfig }>;
    }
  ).handlers;
  return (handlers ?? []).reduce(
    (acc, h) => (h?.fulfilled ? h.fulfilled(acc) : acc),
    config,
  );
}

describe('workshop HTTP Bearer interceptors', () => {
  afterEach(() => {
    setWorkshopAccessToken(undefined);
  });

  it('attaches Bearer token to both workshopHttp and staffWorkshopHttp', () => {
    setWorkshopAccessToken('real.jwt.token');

    const cust = runRequestInterceptors(workshopHttp);
    const staff = runRequestInterceptors(staffWorkshopHttp);
    const pub = runRequestInterceptors(publicWorkshopHttp);

    expect(cust.headers.Authorization).toBe('Bearer real.jwt.token');
    expect(staff.headers.Authorization).toBe('Bearer real.jwt.token');
    expect(pub.headers.Authorization).toBeUndefined();
  });

  it('preserves explicit Authorization header and ignores demo tokens', () => {
    setWorkshopAccessToken('real.jwt.token');
    const explicit = runRequestInterceptors(staffWorkshopHttp, {
      Authorization: 'Bearer custom-token',
    });
    expect(explicit.headers.Authorization).toBe('Bearer custom-token');

    setWorkshopAccessToken('demo-token-local');
    const demo = runRequestInterceptors(staffWorkshopHttp);
    expect(demo.headers.Authorization).toBeUndefined();
  });
});
