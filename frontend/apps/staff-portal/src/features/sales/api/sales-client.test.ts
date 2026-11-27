import { describe, expect, it } from 'vitest';
import { AxiosHeaders } from 'axios';
import {
  SalesApiError,
  createSalesHttpClient,
  resolveSalesBaseUrl,
} from './sales-client';
import type { SalesAuthSnapshot } from '../auth/sales-auth-contract';

describe('sales-client', () => {
  it('resolves default /api/v1/sales and full override without duplicating path', () => {
    expect(resolveSalesBaseUrl()).toBe('/api/v1/sales');
    expect(resolveSalesBaseUrl('  ')).toBe('/api/v1/sales');
    expect(resolveSalesBaseUrl('http://127.0.0.1:8082/api/v1/sales/')).toBe(
      'http://127.0.0.1:8082/api/v1/sales',
    );
  });

  it('attaches isolated auth headers for dev, jwt and anonymous modes', async () => {
    const snapshots: SalesAuthSnapshot[] = [
      {
        mode: 'dev',
        userId: '11111111-1111-4111-8111-111111111104',
        role: 'CAR_SALES_STAFF',
        actorKey: 'dev:11111111-1111-4111-8111-111111111104:CAR_SALES_STAFF',
      },
      {
        mode: 'jwt',
        accessToken: 'jwt-token-sample',
        actorId: 'user-1',
        actorKey: 'jwt:user-1',
      },
      { mode: 'anonymous', actorKey: 'anonymous' },
    ];

    const capturedHeaders: Record<string, unknown>[] = [];
    for (const snapshot of snapshots) {
      const client = createSalesHttpClient({ getAuthSnapshot: () => snapshot });
      client.defaults.adapter = async (config) => {
        capturedHeaders.push(AxiosHeaders.from(config.headers).toJSON());
        return {
          data: { data: [] },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      };
      await client.get('/customers');
    }

    expect(capturedHeaders[0]['X-Dev-User-Id']).toBe('11111111-1111-4111-8111-111111111104');
    expect(capturedHeaders[0]['X-Dev-Role']).toBe('CAR_SALES_STAFF');
    expect(capturedHeaders[0]['Authorization']).toBeUndefined();

    expect(capturedHeaders[1]['Authorization']).toBe('Bearer jwt-token-sample');
    expect(capturedHeaders[1]['X-Dev-User-Id']).toBeUndefined();
    expect(capturedHeaders[1]['X-Dev-Role']).toBeUndefined();

    expect(capturedHeaders[2]['Authorization']).toBeUndefined();
    expect(capturedHeaders[2]['X-Dev-User-Id']).toBeUndefined();
  });

  it('strips pre-existing Authorization and X-Dev-* headers case-insensitively before applying snapshot', async () => {
    const snapshots: SalesAuthSnapshot[] = [
      { mode: 'anonymous', actorKey: 'anonymous' },
      {
        mode: 'dev',
        userId: '11111111-1111-4111-8111-111111111104',
        role: 'CAR_SALES_STAFF',
        actorKey: 'dev:11111111-1111-4111-8111-111111111104:CAR_SALES_STAFF',
      },
      {
        mode: 'jwt',
        accessToken: 'fresh-jwt',
        actorId: 'u2',
        actorKey: 'jwt:u2',
      },
    ];

    const captured: Record<string, unknown>[] = [];
    for (const snapshot of snapshots) {
      const client = createSalesHttpClient({ getAuthSnapshot: () => snapshot });
      client.defaults.headers.common['authorization'] = 'Bearer stale-default';
      client.defaults.headers.common['X-DEV-EXTRA'] = 'stale-extra';
      client.defaults.adapter = async (config) => {
        captured.push(AxiosHeaders.from(config.headers).toJSON());
        return { data: { data: [] }, status: 200, statusText: 'OK', headers: {}, config };
      };
      await client.get('/customers', {
        headers: {
          Authorization: 'Bearer stale-call',
          'x-dev-user-id': 'stale-user',
          'x-dev-role': 'SYSTEM_ADMIN',
        },
      });
    }

    expect(Object.keys(captured[0]).some((k) => k.toLowerCase() === 'authorization')).toBe(false);
    expect(Object.keys(captured[0]).some((k) => k.toLowerCase().startsWith('x-dev-'))).toBe(false);

    expect(Object.keys(captured[1]).some((k) => k.toLowerCase() === 'authorization')).toBe(false);
    expect(captured[1]['X-Dev-User-Id']).toBe('11111111-1111-4111-8111-111111111104');
    expect(captured[1]['X-Dev-Role']).toBe('CAR_SALES_STAFF');
    expect(captured[1]['X-DEV-EXTRA']).toBeUndefined();

    expect(Object.keys(captured[2]).some((k) => k.toLowerCase().startsWith('x-dev-'))).toBe(false);
    expect(captured[2]['Authorization']).toBe('Bearer fresh-jwt');
  });

  it('rejects external URLs before attaching credentials', async () => {
    let adapterCalled = false;
    const client = createSalesHttpClient({
      getAuthSnapshot: () => ({
        mode: 'jwt',
        accessToken: 'secret-token',
        actorId: 'u1',
        actorKey: 'jwt:u1',
      }),
    });
    client.defaults.adapter = async (config) => {
      adapterCalled = true;
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
    };

    await expect(client.get('https://evil.example/steal')).rejects.toMatchObject({
      code: 'UNSAFE_REQUEST_URL',
    });
    await expect(client.get('//evil.example/steal')).rejects.toMatchObject({
      code: 'UNSAFE_REQUEST_URL',
    });
    expect(adapterCalled).toBe(false);
  });

  it('normalizes 6-field backend errors and network errors without mentioning workshop-service', async () => {
    const client = createSalesHttpClient();

    client.defaults.adapter = async (config) => {
      throw {
        isAxiosError: true,
        config,
        message: 'Request failed with status code 404',
        response: {
          status: 404,
          data: {
            status: 404,
            code: 'CUSTOMER_NOT_FOUND',
            message: 'Customer not found',
            details: {},
            timestamp: '2026-11-27T02:00:00Z',
            path: '/api/v1/sales/customers/bad-id',
          },
        },
      };
    };

    await expect(client.get('/customers/bad-id')).rejects.toMatchObject({
      name: 'SalesApiError',
      status: 404,
      code: 'CUSTOMER_NOT_FOUND',
      message: 'Customer not found',
      timestamp: '2026-11-27T02:00:00Z',
      path: '/api/v1/sales/customers/bad-id',
    });

    client.defaults.adapter = async (config) => {
      throw {
        isAxiosError: true,
        config,
        message: 'Network Error',
      };
    };

    await expect(client.get('/customers')).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(SalesApiError);
      const apiErr = err as SalesApiError;
      expect(apiErr.status).toBe(0);
      expect(apiErr.code).toBe('NETWORK_ERROR');
      expect(apiErr.message).toContain('sales-service');
      expect(apiErr.message).not.toContain('workshop-service');
      return true;
    });
  });
});
