/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SalesApiError } from './sales-api';
import {
  assignTestDriveRequest,
  confirmTestDriveRequest,
  listTestDriveRequests,
  rejectTestDriveRequest,
  testDriveRequestErrorMessage,
} from './test-drive-requests';

vi.mock('@mekong/api-client', () => ({
  apiEndpoints: {
    sales: 'http://gateway.test/api/v1/sales',
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

const SAMPLE_REQUEST = {
  id: 'req-1',
  requestCode: 'TDR-20261227-001',
  customerUserId: 'user-1',
  customerId: 'cust-1',
  contactFullName: 'Nguyễn Văn A',
  contactPhone: '0909123456',
  contactEmail: 'a@example.com',
  modelCode: 'CAMRY',
  trimId: '13',
  trimName: 'Camry HEV',
  preferredStartAt: '2026-12-28T02:00:00Z',
  preferredEndAt: '2026-12-28T03:00:00Z',
  location: 'Showroom Q1',
  note: null,
  status: 'PENDING' as const,
  assignedSalesStaffId: null,
  assignedBy: null,
  assignedAt: null,
  handledBy: null,
  handledAt: null,
  rejectionReason: null,
  cancellationReason: null,
  appointmentId: null,
  appointmentStatus: null,
  appointmentDate: null,
  appointmentVin: null,
  appointmentSalesStaffId: null,
  version: 0,
  createdAt: '2026-12-27T01:00:00Z',
  updatedAt: '2026-12-27T01:00:00Z',
};

describe('test-drive-requests service', () => {
  it('lists test drive requests with status and unassignedOnly query params', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        data: [SAMPLE_REQUEST],
        message: null,
        meta: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await listTestDriveRequests('jwt-token', {
      page: 1,
      pageSize: 20,
      status: 'PENDING',
      unassignedOnly: true,
    });

    expect(result.items).toHaveLength(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(
      'http://gateway.test/api/v1/sales/test-drive-requests?page=1&pageSize=20&status=PENDING&unassignedOnly=true',
    );
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer jwt-token');
  });

  it('calls PATCH assignment, POST confirm, and POST reject endpoints', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: SAMPLE_REQUEST }))
      .mockResolvedValueOnce(
        Response.json({ data: { ...SAMPLE_REQUEST, status: 'CONFIRMED', appointmentId: 'appt-1' } }),
      )
      .mockResolvedValueOnce(
        Response.json({ data: { ...SAMPLE_REQUEST, status: 'REJECTED', rejectionReason: 'Hết xe' } }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await assignTestDriveRequest('req-1', { salesStaffId: 'staff-1' }, 'jwt-token');
    await confirmTestDriveRequest('req-1', { existingAppointmentId: 'appt-1' }, 'jwt-token');
    await rejectTestDriveRequest('req-1', { reason: 'Hết xe' }, 'jwt-token');

    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://gateway.test/api/v1/sales/test-drive-requests/req-1/assignment',
    );
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      'http://gateway.test/api/v1/sales/test-drive-requests/req-1/confirm',
    );
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
    expect(String(fetchMock.mock.calls[2][0])).toBe(
      'http://gateway.test/api/v1/sales/test-drive-requests/req-1/reject',
    );
    expect(fetchMock.mock.calls[2][1]?.method).toBe('POST');
  });

  it('formats 409 conflict and 403 forbidden error messages clearly', () => {
    const alreadyConfirmed = new SalesApiError('Conflict', 409, 'REQUEST_ALREADY_CONFIRMED');
    expect(testDriveRequestErrorMessage(alreadyConfirmed)).toContain('409');
    expect(testDriveRequestErrorMessage(alreadyConfirmed)).toContain('REQUEST_ALREADY_CONFIRMED');

    const generic409 = new SalesApiError('Conflict', 409, 'CUSTOM_CONFLICT');
    expect(testDriveRequestErrorMessage(generic409)).toContain('HTTP 409');

    const forbidden = new SalesApiError('Forbidden', 403, 'FORBIDDEN');
    expect(testDriveRequestErrorMessage(forbidden)).toContain('không có quyền');
  });
});
