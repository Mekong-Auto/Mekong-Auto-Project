// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import {
  completeVehicleHandover,
  createVehicleHandover,
  describeHandoverError,
  getVehicleHandover,
  getVehicleHandoverByContract,
  listVehicleHandovers,
  updateVehicleHandover,
  type CreateHandoverRequest,
  type HandoverResponse,
} from './vehicle-handovers';
import { SalesApiError } from './sales-api';
import {
  useCompleteVehicleHandover,
  useCreateVehicleHandover,
  useVehicleHandoverByContract,
  vehicleHandoverByContractKey,
} from '../hooks/use-vehicle-handovers';

const authState: {
  isInitializing: boolean;
  isAuthenticated: boolean;
  user: { id: string; roles: string[] } | null;
  session: { accessToken: string } | null;
} = {
  isInitializing: false,
  isAuthenticated: true,
  user: { id: 'staff-1', roles: ['CAR_SALES_STAFF'] },
  session: { accessToken: 'real-staff-jwt' },
};

vi.mock('@mekong/auth', () => ({
  useAuth: () => authState,
}));

const sampleHandover: HandoverResponse = {
  id: 'ho-1',
  contractId: 'ct-1',
  vin: 'RL4BY9F38T0001001',
  salesStaffId: 'staff-1',
  status: 'DRAFT',
  handoverDate: '2026-12-25T03:00:00Z',
  odometerReading: 12,
  checklistResult: { exterior: 'OK', interior: 'OK' },
  customerSignatureUrl: 'https://cdn.mekong.test/signatures/ho-1.png',
  createdAt: '2026-12-25T03:00:00Z',
  updatedAt: '2026-12-25T03:00:00Z',
};

const sampleCreate: CreateHandoverRequest = {
  handoverDate: '2026-12-25T10:00:00+07:00',
  odometerReading: 12,
  checklistResult: { exterior: 'OK', interior: 'OK' },
  customerSignatureUrl: 'https://cdn.mekong.test/signatures/ho-1.png',
};

beforeEach(() => {
  authState.isInitializing = false;
  authState.isAuthenticated = true;
  authState.user = { id: 'staff-1', roles: ['CAR_SALES_STAFF'] };
  authState.session = { accessToken: 'real-staff-jwt' };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('vehicle-handovers service', () => {
  it('creates draft handover (201), strips extra fields, and omits Idempotency-Key', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ data: sampleHandover }, { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const dirtyInput = {
      ...sampleCreate,
      extraField: 'should-not-be-sent',
    } as CreateHandoverRequest;

    const result = await createVehicleHandover('ct-1', dirtyInput, 'real-staff-jwt');
    expect(result.id).toBe('ho-1');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/api/v1/sales/contracts/ct-1/vehicle-handover');
    expect(init?.method).toBe('POST');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer real-staff-jwt');
    expect(headers.get('Idempotency-Key')).toBeNull();
    expect(JSON.parse(String(init?.body))).toEqual(sampleCreate);
  });

  it('supports idempotent re-create (200) and rejects mismatched re-create (409)', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: sampleHandover }, { status: 200 }))
      .mockResolvedValueOnce(
        Response.json(
          { code: 'HANDOVER_ALREADY_EXISTS', message: 'Handover exists' },
          { status: 409 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const first = await createVehicleHandover('ct-1', sampleCreate, 'real-staff-jwt');
    expect(first.status).toBe('DRAFT');

    try {
      await createVehicleHandover('ct-1', { ...sampleCreate, odometerReading: 99 }, 'real-staff-jwt');
      expect.unreachable('Expected 409 error');
    } catch (err) {
      expect(err).toBeInstanceOf(SalesApiError);
      expect((err as SalesApiError).status).toBe(409);
      expect((err as SalesApiError).code).toBe('HANDOVER_ALREADY_EXISTS');
      expect(describeHandoverError(err)).toContain('nội dung khác');
    }
  });

  it('patches draft with exact fields and completes without body or Idempotency-Key', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ data: { ...sampleHandover, odometerReading: 25 } }, { status: 200 }),
      )
      .mockResolvedValueOnce(
        Response.json({ data: { ...sampleHandover, status: 'COMPLETED' } }, { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const patched = await updateVehicleHandover(
      'ho-1',
      { odometerReading: 25, extra: 'ignored' } as unknown as CreateHandoverRequest,
      'real-staff-jwt',
    );
    expect(patched.odometerReading).toBe(25);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/sales/vehicle-handovers/ho-1');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ odometerReading: 25 });

    const completed = await completeVehicleHandover('ho-1', 'real-staff-jwt');
    expect(completed.status).toBe('COMPLETED');
    const [completeUrl, completeInit] = fetchMock.mock.calls[1];
    expect(String(completeUrl)).toContain('/api/v1/sales/vehicle-handovers/ho-1/complete');
    expect(completeInit?.method).toBe('POST');
    expect(completeInit?.body).toBeUndefined();
    expect(new Headers(completeInit?.headers).get('Idempotency-Key')).toBeNull();
  });

  it('passes list query params and reads single handover detail & by-contract', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          data: [sampleHandover],
          meta: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
        }),
      )
      .mockResolvedValueOnce(Response.json({ data: sampleHandover }))
      .mockResolvedValueOnce(
        Response.json({
          data: [sampleHandover],
          meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const list = await listVehicleHandovers('real-staff-jwt', {
      page: 2,
      pageSize: 10,
      contractId: 'ct-1',
      vin: 'RL4BY9F38T0001001',
      status: 'DRAFT',
    });
    expect(list.items).toHaveLength(1);
    const listUrl = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost');
    expect(listUrl.searchParams.get('page')).toBe('2');
    expect(listUrl.searchParams.get('pageSize')).toBe('10');
    expect(listUrl.searchParams.get('contractId')).toBe('ct-1');
    expect(listUrl.searchParams.get('vin')).toBe('RL4BY9F38T0001001');
    expect(listUrl.searchParams.get('status')).toBe('DRAFT');

    const detail = await getVehicleHandover('ho-1', 'real-staff-jwt');
    expect(detail.id).toBe('ho-1');

    const byContract = await getVehicleHandoverByContract('ct-1', 'real-staff-jwt');
    expect(byContract?.id).toBe('ho-1');
  });

  it('maps 403, 404, 422 business codes, and 503 to Vietnamese messages', async () => {
    const cases: Array<{ status: number; code: string; expectedText: string }> = [
      { status: 403, code: 'FORBIDDEN', expectedText: 'không có quyền' },
      { status: 404, code: 'HANDOVER_NOT_FOUND', expectedText: 'Không tìm thấy biên bản' },
      { status: 422, code: 'HANDOVER_NOT_EDITABLE', expectedText: 'không thể chỉnh sửa' },
      { status: 422, code: 'HANDOVER_CONTRACT_NOT_FULLY_PAID', expectedText: 'chưa thanh toán đủ' },
      { status: 422, code: 'HANDOVER_ACCESSORIES_NOT_READY', expectedText: 'chưa hoàn tất xác nhận' },
      {
        status: 422,
        code: 'HANDOVER_ACCESSORY_OBLIGATION_UNFULFILLED',
        expectedText: 'nghĩa vụ phụ kiện bắt buộc',
      },
      { status: 422, code: 'HANDOVER_PDI_DATA_MISSING', expectedText: 'chưa có kết quả kiểm tra PDI' },
      { status: 422, code: 'HANDOVER_PDI_NOT_PASSED', expectedText: 'chưa đạt kết quả kiểm tra PDI' },
      { status: 422, code: 'HANDOVER_RESERVATION_EXPIRED', expectedText: 'hết hạn' },
      { status: 422, code: 'HANDOVER_VIN_MISMATCH', expectedText: 'không khớp với hợp đồng' },
      { status: 503, code: 'VEHICLE_SERVICE_UNAVAILABLE', expectedText: 'PDI xe đang tạm gián đoạn' },
      { status: 503, code: 'SERVICE_UNAVAILABLE', expectedText: 'Dịch vụ tạm thời chưa khả dụng' },
    ];

    for (const c of cases) {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockResolvedValueOnce(
          Response.json({ code: c.code, message: c.code }, { status: c.status }),
        ),
      );
      await expect(completeVehicleHandover('ho-1', 'real-staff-jwt')).rejects.toSatisfy((err) => {
        expect(err).toBeInstanceOf(SalesApiError);
        expect((err as SalesApiError).status).toBe(c.status);
        expect(describeHandoverError(err)).toContain(c.expectedText);
        return true;
      });
    }
    expect(
      describeHandoverError(new SalesApiError('Service Unavailable', 503)),
    ).toBe('Dịch vụ tạm thời chưa khả dụng. Vui lòng thử lại sau.');
    expect(
      describeHandoverError(new SalesApiError('Service Unavailable', 503)),
    ).not.toContain('PDI');
  });

  it('aborts AbortSignal and throws 408 on timeout before headers without retrying POST/PATCH', async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation((_input, init) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise((_resolve, reject) => {
        capturedSignal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const pending = completeVehicleHandover('ho-1', 'real-staff-jwt', 50);
    const assertion = expect(pending).rejects.toSatisfy((err) => {
      expect(err).toBeInstanceOf(SalesApiError);
      expect((err as SalesApiError).status).toBe(408);
      expect((err as SalesApiError).code).toBe('REQUEST_TIMEOUT');
      return true;
    });
    await vi.advanceTimersByTimeAsync(60);
    await assertion;
    expect(capturedSignal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('aborts AbortSignal and throws 408 when reading body hangs on PATCH without retrying', async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) => {
      capturedSignal = init?.signal ?? undefined;
      return {
        ok: true,
        status: 200,
        text: () =>
          new Promise<string>((_resolve, reject) => {
            capturedSignal?.addEventListener('abort', () => {
              reject(new DOMException('Body read aborted.', 'AbortError'));
            });
          }),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    const pending = updateVehicleHandover('ho-1', { odometerReading: 50 }, 'real-staff-jwt', 50);
    const assertion = expect(pending).rejects.toSatisfy((err) => {
      expect(err).toBeInstanceOf(SalesApiError);
      expect((err as SalesApiError).status).toBe(408);
      expect((err as SalesApiError).code).toBe('REQUEST_TIMEOUT');
      return true;
    });
    await vi.advanceTimersByTimeAsync(60);
    await assertion;
    expect(capturedSignal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps network failure to NETWORK_ERROR (status 0) without auto-retrying POST', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(createVehicleHandover('ct-1', sampleCreate, 'real-staff-jwt')).rejects.toSatisfy(
      (err) => {
        expect(err).toBeInstanceOf(SalesApiError);
        expect((err as SalesApiError).status).toBe(0);
        expect((err as SalesApiError).code).toBe('NETWORK_ERROR');
        expect(describeHandoverError(err)).toContain('Không thể kết nối');
        return true;
      },
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('use-vehicle-handovers hooks', () => {
  it('scopes query keys by userId and contractId, disables retry, and invalidates on mutation', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    expect(vehicleHandoverByContractKey('staff-1', 'ct-1')).not.toEqual(
      vehicleHandoverByContractKey('staff-2', 'ct-1'),
    );

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/complete') && init?.method === 'POST') {
        return Response.json({ data: { ...sampleHandover, status: 'COMPLETED' } }, { status: 200 });
      }
      if (url.endsWith('/vehicle-handover') && init?.method === 'POST') {
        return Response.json({ data: sampleHandover }, { status: 201 });
      }
      return Response.json({
        data: [sampleHandover],
        meta: { page: 1, pageSize: 1, total: 1, totalPages: 1 },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result: byContractHook } = renderHook(
      () => useVehicleHandoverByContract('ct-1'),
      { wrapper },
    );
    await waitFor(() => expect(byContractHook.current.data?.id).toBe('ho-1'));

    const { result: createHook } = renderHook(() => useCreateVehicleHandover(), { wrapper });
    await createHook.current.mutateAsync({ contractId: 'ct-1', input: sampleCreate });

    const { result: completeHook } = renderHook(() => useCompleteVehicleHandover(), { wrapper });
    await completeHook.current.mutateAsync({ handoverId: 'ho-1', contractId: 'ct-1' });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['sales', 'vehicle-handovers', 'staff-1'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['sales', 'contract', 'ct-1'],
    });
  });
});
