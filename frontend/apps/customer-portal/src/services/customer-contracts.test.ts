import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CustomerContractsApiError,
  describeCustomerContractError,
  getMyContractProgress,
  listMyContracts,
} from './customer-contracts';

describe('customer-contracts service', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('gửi đúng tham số phân trang, lọc trạng thái, sắp xếp và Bearer token khi gọi listMyContracts', async () => {
    let calledUrl = '';
    let authHeader = '';
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      calledUrl = String(input);
      authHeader = new Headers(init?.headers).get('Authorization') ?? '';
      return Response.json({
        data: [],
        meta: { page: 2, pageSize: 100, total: 0, totalPages: 0 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await listMyContracts(
      { page: 2, pageSize: 150, contractStatus: 'DEPOSITED', sort: 'totalPrice,asc' },
      'jwt.customer.token',
    );

    expect(authHeader).toBe('Bearer jwt.customer.token');
    expect(calledUrl).toContain('/api/v1/sales/me/contracts');
    expect(calledUrl).toContain('page=2');
    expect(calledUrl).toContain('pageSize=100');
    expect(calledUrl).toContain('contractStatus=DEPOSITED');
    expect(calledUrl).toContain('sort=totalPrice%2Casc');
    expect(calledUrl).not.toContain('customerId');
    expect(res.meta.pageSize).toBe(100);
  });

  it('gọi đúng endpoint progress theo contract.id và từ chối demo token', async () => {
    await expect(getMyContractProgress('c1', 'demo.token')).rejects.toMatchObject({
      status: 401,
    });

    let calledUrl = '';
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockImplementation(async (input) => {
        calledUrl = String(input);
        return Response.json({ data: { contract: { id: 'c1' } } });
      }),
    );

    await getMyContractProgress('11111111-1111-4111-8111-111111111111', 'jwt.customer.token');
    expect(calledUrl).toContain('/api/v1/sales/me/contracts/11111111-1111-4111-8111-111111111111/progress');
  });

  it('phân loại chính xác lỗi 401, 403, 404, 503', () => {
    expect(describeCustomerContractError(new CustomerContractsApiError('Unauth', 401)).requiresLogin).toBe(true);
    expect(describeCustomerContractError(new CustomerContractsApiError('Forbidden', 403)).status).toBe(403);
    expect(describeCustomerContractError(new CustomerContractsApiError('Not found', 404)).status).toBe(404);
    expect(describeCustomerContractError(new CustomerContractsApiError('Unavailable', 503)).status).toBe(503);
  });
});
