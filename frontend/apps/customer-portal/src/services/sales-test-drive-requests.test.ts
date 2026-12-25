import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cancelCustomerTestDriveRequest,
  createCustomerTestDriveRequest,
  describeSalesTestDriveError,
  getCustomerTestDriveRequest,
  listCustomerTestDriveRequests,
  SalesCustomerRequestError,
} from './sales-test-drive-requests';

vi.mock('@mekong/api-client', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public readonly status: number,
      message: string,
      public readonly details?: unknown,
    ) {
      super(message);
    }
  },
  apiEndpoints: { sales: 'http://sales.test' },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sales-test-drive-requests service', () => {
  it('posts to /api/v1/sales/me/test-drive-requests with Bearer JWT, Idempotency-Key, and string trimId', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          data: {
            id: 'req-1',
            requestCode: 'TDR-2026-0001',
            status: 'PENDING',
            modelCode: 'CAMRY',
            trimId: 'camry-2-0q',
            trimName: 'Camry 2.0Q 2026',
            preferredStartAt: '2030-05-10T02:00:00Z',
            preferredEndAt: '2030-05-10T02:30:00Z',
            location: 'Showroom Mekong Auto — Biên Hòa',
          },
        },
        { status: 201 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const created = await createCustomerTestDriveRequest(
      {
        fullName: 'Nguyen Van A',
        phone: '0901234567',
        email: 'a@example.com',
        modelCode: 'CAMRY',
        trimId: 'camry-2-0q',
        trimName: 'Camry 2.0Q 2026',
        date: '2030-05-10',
        timeSlot: '09:00 – 09:30',
        location: 'Showroom Mekong Auto — Biên Hòa',
        note: 'Thử xe',
      },
      'idem-uuid-1',
      'customer-jwt',
    );

    expect(created.requestCode).toBe('TDR-2026-0001');
    expect(created.status).toBe('PENDING');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://sales.test/api/v1/sales/me/test-drive-requests');
    expect(init?.method).toBe('POST');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer customer-jwt');
    expect(headers.get('Idempotency-Key')).toBe('idem-uuid-1');
    const body = JSON.parse(String(init?.body));
    expect(body.trimId).toBe('camry-2-0q');
    expect(body.customerId).toBeUndefined();
    expect(body.userId).toBeUndefined();
    expect(body.salesStaffId).toBeUndefined();
    expect(body.vin).toBeUndefined();
  });

  it('maps 401, 403, 409, 422, and 503 backend error codes clearly', async () => {
    for (const [status, code, expected] of [
      [401, 'UNAUTHORIZED', 'Phiên đăng nhập'],
      [403, 'FORBIDDEN', 'CUSTOMER'],
      [409, 'IDEMPOTENCY_KEY_CONFLICT', 'Mã giao dịch'],
      [422, 'PREFERRED_TIME_IN_PAST', 'tương lai'],
      [422, 'INVALID_PREFERRED_TIME_RANGE', 'không hợp lệ'],
      [404, 'CUSTOMER_TEST_DRIVE_REQUEST_NOT_FOUND', 'Không tìm thấy'],
      [503, 'FEATURE_REALIGNING_IN_PROGRESS', 'bảo trì'],
    ] as const) {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(Response.json({ code, message: 'err' }, { status })),
      );
      try {
        await createCustomerTestDriveRequest(
          {
            fullName: 'A',
            phone: '0901234567',
            modelCode: 'CAMRY',
            date: '2030-05-10',
            timeSlot: '09:00 – 09:30',
            location: 'Showroom',
          },
          'k-1',
          'jwt',
        );
        throw new Error('should fail');
      } catch (err) {
        expect(err).toBeInstanceOf(SalesCustomerRequestError);
        expect((err as SalesCustomerRequestError).status).toBe(status);
        expect(describeSalesTestDriveError(err, 'fallback')).toContain(expected);
      }
    }
  });

  it('supports list, detail, and cancel endpoints with page/pageSize/status', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: [{ id: 'req-1', requestCode: 'TDR-2026-0001', status: 'PENDING' }],
          meta: { page: 2, pageSize: 50, total: 51, totalPages: 2 },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ data: { id: 'req-1', requestCode: 'TDR-2026-0001', status: 'PENDING' } }),
      )
      .mockResolvedValueOnce(
        Response.json({ data: { id: 'req-1', requestCode: 'TDR-2026-0001', status: 'CANCELLED' } }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const page = await listCustomerTestDriveRequests('jwt', {
      page: 2,
      pageSize: 50,
      status: 'PENDING',
    });
    expect(page.items).toHaveLength(1);
    expect(page.meta.totalPages).toBe(2);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'http://sales.test/api/v1/sales/me/test-drive-requests?page=2&pageSize=50&status=PENDING',
    );

    const detail = await getCustomerTestDriveRequest('req-1', 'jwt');
    expect(detail.id).toBe('req-1');
    expect(fetchMock.mock.calls[1][0]).toBe(
      'http://sales.test/api/v1/sales/me/test-drive-requests/req-1',
    );

    const cancelled = await cancelCustomerTestDriveRequest('req-1', 'Đổi lịch', 'jwt');
    expect(cancelled.status).toBe('CANCELLED');
    expect(fetchMock.mock.calls[2][0]).toBe(
      'http://sales.test/api/v1/sales/me/test-drive-requests/req-1/cancel',
    );
  });
});
