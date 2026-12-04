import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { salesUrl } = vi.hoisted(() => ({
  salesUrl: { current: 'http://localhost:8082' },
}));

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: {
    get sales() {
      return salesUrl.current;
    },
  },
}));

import { getSalesApi, SalesApiError } from './sales-api';
import { convertLeadToCustomer } from './leads';

function makeResponse(status: number, payload: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(payload),
  };
}

describe('Sales API client', () => {
  beforeEach(() => {
    salesUrl.current = 'http://localhost:8082';
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5174' } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('parses a paginated response with metadata', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        makeResponse(200, {
          data: [{ id: 'lead-1' }],
          meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
        }),
      ),
    );

    await expect(getSalesApi('leads', 'token')).resolves.toEqual({
      data: [{ id: 'lead-1' }],
      message: null,
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
  });

  it('parses a single-object response without metadata', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(200, { data: { id: 'lead-1' } })),
    );

    await expect(getSalesApi('leads/lead-1', 'token')).resolves.toEqual({
      data: { id: 'lead-1' },
      message: null,
      meta: null,
    });
  });

  it('uses the conversion endpoint and returns the existing linked Customer result', async () => {
    const convertedLead = {
      id: 'lead-1',
      customerId: 'customer-1',
      customerConvertedAt: '2026-12-04T10:00:00Z',
      customerConvertedBy: 'staff-1',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse(200, { data: convertedLead })));

    await expect(convertLeadToCustomer('lead-1', { createNew: true }, 'token')).resolves.toEqual(
      convertedLead,
    );

    const [requestedUrl, requestInit] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestedUrl)).toBe(
      'http://localhost:8082/api/v1/sales/leads/lead-1/convert-to-customer',
    );
    expect(requestInit?.method).toBe('POST');
    expect(JSON.parse(String(requestInit?.body))).toEqual({ createNew: true });
  });

  it.each([
    'http://localhost:8082',
    'http://localhost:8082/',
    'http://localhost:8082/api/v1/sales',
    'http://localhost:8082/api/v1/sales/',
  ])('normalizes API base URL %s without duplicating the Sales path', async (baseUrl) => {
    salesUrl.current = baseUrl;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse(200, { data: [] })));

    await getSalesApi('leads', 'token');

    const [requestedUrl] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestedUrl)).toBe('http://localhost:8082/api/v1/sales/leads');
    expect(String(requestedUrl)).not.toContain('/api/v1/sales/api/v1/sales');
  });

  it.each([
    [400, 'INVALID_REQUEST', 'Dữ liệu không hợp lệ.'],
    [503, 'SERVICE_UNAVAILABLE', 'Dịch vụ tạm thời không khả dụng.'],
  ])('exposes HTTP %i status, code, and message', async (status, code, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse(status, { code, message })));

    await expect(getSalesApi('leads', 'token')).rejects.toMatchObject({
      name: 'SalesApiError',
      status,
      code,
      message,
    } satisfies Partial<SalesApiError>);
  });
});
