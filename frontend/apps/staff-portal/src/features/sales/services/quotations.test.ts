import { beforeEach, describe, expect, it, vi } from 'vitest';

const salesApi = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('./sales-api', () => ({
  getSalesApi: salesApi.get,
  postSalesApi: salesApi.post,
  SalesApiError: class SalesApiError extends Error {},
}));

import { createQuotation, submitQuotation } from './quotations';

describe('quotation API service', () => {
  beforeEach(() => {
    salesApi.get.mockReset();
    salesApi.post.mockReset();
  });

  it('creates a quote draft with the backend request shape', async () => {
    const request = {
      leadId: 'lead-1',
      variantId: 12,
      basePrice: 800_000_000,
      discountAmount: 20_000_000,
      accessoriesAmount: 15_000_000,
      registrationFeeEstimated: 80_000_000,
      insuranceEstimated: 10_000_000,
      validUntil: '2026-12-31T16:59:00.000Z',
    };
    const response = { id: 'quote-1', quotationCode: 'BG-2026-0123' };
    salesApi.post.mockResolvedValue({ data: response });

    await expect(createQuotation(request, 'token')).resolves.toEqual(response);
    expect(salesApi.post).toHaveBeenCalledWith('quotations', 'token', request);
  });

  it('submits the created quote through the backend approval workflow', async () => {
    const response = {
      id: 'quote-1',
      quotationCode: 'BG-2026-0123',
      requiresManagerApproval: true,
    };
    salesApi.post.mockResolvedValue({ data: response });

    await expect(submitQuotation('quote-1', 'token')).resolves.toEqual(response);
    expect(salesApi.post).toHaveBeenCalledWith('quotations/quote-1/submit', 'token', {});
  });
});
