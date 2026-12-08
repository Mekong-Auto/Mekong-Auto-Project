import { beforeEach, describe, expect, it, vi } from 'vitest';

const salesApi = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
}));

vi.mock('./sales-api', () => ({
  getSalesApi: salesApi.get,
  patchSalesApi: salesApi.patch,
  postSalesApi: salesApi.post,
  SalesApiError: class SalesApiError extends Error {},
}));

import { listTestDrives, updateTestDriveFeedback, updateTestDriveStatus } from './test-drives';

describe('test drive API service', () => {
  beforeEach(() => {
    salesApi.get.mockReset();
    salesApi.patch.mockReset();
    salesApi.post.mockReset();
  });

  it('loads all pages while preserving the requested lead and status filters', async () => {
    salesApi.get
      .mockResolvedValueOnce({
        data: [{ id: 'appointment-1' }],
        meta: { page: 1, pageSize: 100, total: 101, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [{ id: 'appointment-2' }],
        meta: { page: 2, pageSize: 100, total: 101, totalPages: 2 },
      });

    const result = await listTestDrives('token', { leadId: 'lead-1', status: 'SCHEDULED' });

    expect(result.items.map((item) => item.id)).toEqual(['appointment-1', 'appointment-2']);
    expect(salesApi.get).toHaveBeenCalledTimes(2);
    for (const [, , params] of salesApi.get.mock.calls) {
      expect(params.get('leadId')).toBe('lead-1');
      expect(params.get('status')).toBe('SCHEDULED');
      expect(params.get('pageSize')).toBe('100');
    }
  });

  it('uses the backend status and feedback endpoints', async () => {
    salesApi.patch
      .mockResolvedValueOnce({ data: { id: 'appointment-1', status: 'COMPLETED' } })
      .mockResolvedValueOnce({ data: { id: 'appointment-1', feedbackNotes: 'Khách hài lòng.' } });

    await updateTestDriveStatus('appointment-1', 'COMPLETED', 'token');
    await updateTestDriveFeedback('appointment-1', 'Khách hài lòng.', 'token');

    expect(salesApi.patch).toHaveBeenNthCalledWith(
      1,
      'test-drives/appointment-1/status',
      'token',
      { status: 'COMPLETED' },
    );
    expect(salesApi.patch).toHaveBeenNthCalledWith(
      2,
      'test-drives/appointment-1/feedback',
      'token',
      { feedbackNotes: 'Khách hài lòng.' },
    );
  });
});
