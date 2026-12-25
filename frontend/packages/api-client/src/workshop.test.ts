import { afterEach, describe, expect, it, vi } from 'vitest';
import { workshopHttp } from './http-client';
import { getCustomerVehicleLifecycle } from './workshop';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('workshop customer API — VIN 360° lifecycle', () => {
  it('gọi GET /vehicles/{VIN}/lifecycle với VIN chuẩn hóa chữ hoa và params ngày', async () => {
    const sample = {
      generatedAt: '2026-12-25T10:00:00+07:00',
      sortOrder: 'DESC',
      totalEvents: 0,
      vehicle: { vin: 'RL4BZ3CDX00000001' },
      events: [],
    };
    const spy = vi.spyOn(workshopHttp, 'get').mockResolvedValue({ data: sample } as never);

    const result = await getCustomerVehicleLifecycle(' rl4bz3cdx00000001 ', {
      fromDate: '2026-01-01',
      toDate: '2026-12-25',
    });

    expect(spy).toHaveBeenCalledWith('/vehicles/RL4BZ3CDX00000001/lifecycle', {
      params: { fromDate: '2026-01-01', toDate: '2026-12-25' },
    });
    expect(result).toEqual(sample);
  });
});
