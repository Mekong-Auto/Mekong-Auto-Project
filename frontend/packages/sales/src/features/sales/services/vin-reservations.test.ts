/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: { sales: 'http://localhost:8082' },
}));

import { extendVinReservation } from './vin-reservations';

const hold = {
  id: 'reservation-1',
  vin: 'VIN-0001',
  leadId: 'lead-1',
  quotationId: 'quote-1',
  salesStaffId: 'staff-1',
  approvedByManagerId: null,
  depositId: null,
  holdType: 'STOCK_HOLD',
  status: 'PENDING_DEPOSIT',
  expiresAt: '2026-12-16T12:00:00Z',
  releaseReason: null,
  createdAt: '2026-12-15T12:00:00Z',
  updatedAt: '2026-12-15T12:00:00Z',
};

function response(data: unknown) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ data }),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('VIN reservation Sales API', () => {
  it('extends a reservation with the requested duration and access token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(hold));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('window', { location: { origin: 'http://localhost:5174' } });

    await expect(extendVinReservation('reservation/1', 60, 'access-token')).resolves.toEqual(hold);

    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://localhost:8082/api/v1/sales/vin-reservations/reservation%2F1/extend',
    );
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ minutes: 60 });
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe(
      'Bearer access-token',
    );
  });
});
