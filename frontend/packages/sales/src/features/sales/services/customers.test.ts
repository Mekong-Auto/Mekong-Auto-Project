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

import { findOrCreateCustomerForLead } from './customers';

describe('findOrCreateCustomerForLead', () => {
  beforeEach(() => {
    salesApi.get.mockReset();
    salesApi.post.mockReset();
  });

  it('reuses an existing customer with the same normalized phone number', async () => {
    salesApi.get.mockResolvedValue({ data: { customerId: 'customer-1' } });

    await expect(
      findOrCreateCustomerForLead({ fullName: 'Test Customer', phone: '0900 123 456' }, 'token'),
    ).resolves.toEqual({ id: 'customer-1' });
    expect(salesApi.get).toHaveBeenCalledWith(
      'customers/resolve',
      'token',
      new URLSearchParams({ phone: '0900123456' }),
    );
    expect(salesApi.post).not.toHaveBeenCalled();
  });

  it('creates a customer when the phone number is not found', async () => {
    const created = { id: 'customer-2', phone: '0900123456' };
    salesApi.get.mockResolvedValue({ data: { customerId: null } });
    salesApi.post.mockResolvedValue({ data: created });

    await expect(
      findOrCreateCustomerForLead({ fullName: 'Test Customer', phone: '0900 123 456' }, 'token'),
    ).resolves.toEqual(created);
    expect(salesApi.post).toHaveBeenCalledWith('customers', 'token', {
      fullName: 'Test Customer',
      phone: '0900123456',
    });
  });
});
