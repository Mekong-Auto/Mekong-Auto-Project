/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: { sales: 'http://localhost:8082' },
}));

import { listLeadQuotations, listQuotations, submitQuotation } from './quotations';

function response(data: unknown, meta: unknown = { page: 1, pageSize: 100, total: 1, totalPages: 1 }) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ data, meta }),
  };
}

function quotation(id: string, quotationCode: string) {
  return {
    id,
    quotationCode,
    leadId: 'lead-1',
    salesStaffId: 'staff-1',
    variantId: 7,
    basePrice: 725_000_000,
    discountAmount: 0,
    accessoriesAmount: 0,
    registrationFeeEstimated: 0,
    insuranceEstimated: 0,
    totalAmount: 725_000_000,
    requiresManagerApproval: false,
    approvalStatus: 'DRAFT',
    createdAt: '2026-12-10T03:00:00Z',
    versionNo: 1,
    validUntil: null,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('quotation Sales API', () => {
  it('loads all quotation pages for the list screen', async () => {
    const first = quotation('quote-1', 'BG-2026-0001');
    const second = quotation('quote-2', 'BG-2026-0002');
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        response([first], { page: 1, pageSize: 100, total: 2, totalPages: 2 }),
      )
      .mockResolvedValueOnce(
        response([second], { page: 2, pageSize: 100, total: 2, totalPages: 2 }),
      );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5174' } });

    await expect(listQuotations('access-token')).resolves.toMatchObject({
      items: [first, second],
      meta: { total: 2, totalPages: 2 },
    });

    const urls = fetchMock.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.map((url) => url.searchParams.get('page'))).toEqual(['1', '2']);
    expect(urls[0].searchParams.has('leadId')).toBe(false);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe(
      'Bearer access-token',
    );
  });

  it('keeps Lead-specific quotation listing scoped to the requested Lead', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response([quotation('quote-1', 'BG-2026-0001')]));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5174' } });

    await listLeadQuotations('lead-1', 'access-token');

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.pathname).toBe('/api/v1/sales/quotations');
    expect(url.searchParams.get('leadId')).toBe('lead-1');
  });

  it('submits a quotation to the approval workflow', async () => {
    const quotation = { id: 'quote-1', approvalStatus: 'PENDING' };
    const fetchMock = vi.fn().mockResolvedValue(response(quotation));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5174' } });

    await expect(submitQuotation('quote-1', 'access-token')).resolves.toEqual(quotation);

    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://localhost:8082/api/v1/sales/quotations/quote-1/submit',
    );
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
  });
});