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

import { getSalesApi, getSalesApiBlob, SalesApiError } from './sales-api';
import {
  convertLeadToCustomer,
  createLead,
  listLeadAssignees,
  listLeadAssignments,
  getLeadCustomerMatches,
} from './leads';
import { getVehicleModels, getVehicleVariants, VehicleCatalogError } from './vehicle-models';
import { leadCreateRequest } from '../lead-create-request';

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

  it('loads active vehicle models and their variants from the Sales catalog API', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          makeResponse(200, {
            data: [
              {
                id: 2,
                modelCode: 'COROLLA-ALTIS',
                modelName: 'Toyota Corolla Altis',
                segment: 'SEDAN',
                manufacturer: 'Toyota',
              },
            ],
          }),
        )
        .mockResolvedValueOnce(
          makeResponse(200, {
            data: [
              {
                id: 7,
                modelId: 2,
                name: 'Corolla Altis 1.8G CVT',
                price: 725_000_000,
              },
            ],
          }),
        ),
    );

    await expect(getVehicleModels('token', controller.signal)).resolves.toMatchObject([
      { id: 2, modelCode: 'COROLLA-ALTIS', modelName: 'Toyota Corolla Altis' },
    ]);
    await expect(getVehicleVariants('token', 2, controller.signal)).resolves.toEqual([
      { id: 7, modelId: 2, name: 'Corolla Altis 1.8G CVT', price: 725_000_000 },
    ]);

    expect(String(vi.mocked(fetch).mock.calls[0][0])).toBe(
      'http://localhost:8082/api/v1/sales/vehicle-catalog/models',
    );
    expect(String(vi.mocked(fetch).mock.calls[1][0])).toBe(
      'http://localhost:8082/api/v1/sales/vehicle-catalog/models/2/variants',
    );
    for (const [, init] of vi.mocked(fetch).mock.calls) {
      expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer token');
      expect(init?.signal).toBe(controller.signal);
    }
  });

  it('rejects variant catalog data that does not belong to the requested model', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        makeResponse(200, {
          data: [{ id: 7, modelId: 4, name: 'Different model', price: 725_000_000 }],
        }),
      ),
    );

    await expect(getVehicleVariants('token', 2)).rejects.toBeInstanceOf(VehicleCatalogError);
  });

  it('fetches protected image content with the Sales bearer token', async () => {
    const image = new Blob(['image bytes'], { type: 'image/jpeg' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'Content-Type': 'image/jpeg' }),
        blob: async () => image,
      }),
    );

    await expect(getSalesApiBlob('test-drives/license-images/lead-1/image-1', 'token')).resolves.toBe(
      image,
    );
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe(
      'http://localhost:8082/api/v1/sales/test-drives/license-images/lead-1/image-1',
    );
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer token');
    expect(new Headers(init?.headers).get('Accept')).toBe('image/jpeg,image/png');
  });

  it('uses the conversion endpoint and returns the existing linked Customer result', async () => {
    const convertedLead = {
      id: 'lead-1',
      customerId: 'customer-1',
      customerConvertedAt: '2026-12-04T10:00:00Z',
      customerConvertedBy: 'staff-1',
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse(200, { data: convertedLead })));

    await expect(
      convertLeadToCustomer('lead-1', { customerId: 'customer-1' }, 'token'),
    ).resolves.toEqual(convertedLead);

    const [requestedUrl, requestInit] = vi.mocked(fetch).mock.calls[0];
    expect(String(requestedUrl)).toBe(
      'http://localhost:8082/api/v1/sales/leads/lead-1/convert-to-customer',
    );
    expect(requestInit?.method).toBe('POST');
    expect(JSON.parse(String(requestInit?.body))).toEqual({ customerId: 'customer-1' });
  });

  it('creates a standalone Lead with contact data in a single request and no Customer write', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(201, { data: { id: 'lead-1', customerId: null } })),
    );
    await createLead(
      leadCreateRequest({
        fullName: ' Test Lead ',
        phone: '0912 345 678',
        email: ' a@example.com ',
        address: ' Test address ',
        interestedModelId: 1,
        source: 'EVENT',
        priority: 'HIGH',
        budgetMin: 0,
        budgetMax: null,
        assignedSalesStaffId: '',
      }),
      'token',
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe('http://localhost:8082/api/v1/sales/leads');
    expect(JSON.parse(String(init?.body))).toEqual({
      contactFullName: 'Test Lead',
      contactPhone: '0912345678',
      contactEmail: 'a@example.com',
      contactAddress: 'Test address',
      interestedModelId: 1,
      source: 'EVENT',
      priority: 'HIGH',
      budgetMin: 0,
    });
  });

  it('sends the explicit create-new choice during conversion', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse(200, { data: { id: 'lead-1' } })),
    );
    await convertLeadToCustomer('lead-1', { createNew: true }, 'token');
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual({
      createNew: true,
    });
  });

  it('loads Identity-backed staff via the Sales directory endpoint with bearer authentication', async () => {
    const staff = [{ id: 'staff-with-zero-leads', name: 'Nhân viên mới' }];
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse(200, { data: staff })));
    await expect(listLeadAssignees('token')).resolves.toEqual(staff);
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain('/leads/assignees');
    expect(new Headers(vi.mocked(fetch).mock.calls[0][1]?.headers).get('Authorization')).toBe(
      'Bearer token',
    );
  });

  it('loads customer matches and persisted assignment history with 1-based pagination', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          makeResponse(200, { data: { matches: [], matchesRequireManager: true } }),
        )
        .mockResolvedValueOnce(
          makeResponse(200, {
            data: [{ id: 'assignment-1' }],
            meta: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
          }),
        ),
    );
    await expect(getLeadCustomerMatches('lead-1', 'token')).resolves.toEqual({
      matches: [],
      matchesRequireManager: true,
    });
    const result = await listLeadAssignments('lead-1', 'token', 2);
    expect(result.meta.page).toBe(2);
    const url = new URL(String(vi.mocked(fetch).mock.calls[1][0]));
    expect(url.pathname).toBe('/api/v1/sales/leads/lead-1/assignments');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('pageSize')).toBe('20');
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
