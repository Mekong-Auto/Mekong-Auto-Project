import { beforeEach, describe, expect, it, vi } from 'vitest';

const salesApi = vi.hoisted(() => ({
  get: vi.fn(),
  multipart: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
}));

vi.mock('./sales-api', () => ({
  getSalesApi: salesApi.get,
  postMultipartSalesApi: salesApi.multipart,
  patchSalesApi: salesApi.patch,
  postSalesApi: salesApi.post,
  SalesApiError: class SalesApiError extends Error {},
}));

import {
  listTestDrives,
  updateTestDriveFeedback,
  updateTestDriveStatus,
  uploadTestDriveLicenseImage,
} from './test-drives';

describe('test drive API service', () => {
  beforeEach(() => {
    salesApi.get.mockReset();
    salesApi.multipart.mockReset();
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

  it('uploads the GPLX image as multipart form data scoped to its Lead', async () => {
    salesApi.multipart.mockResolvedValue({
      data: {
        imageId: 'image-1',
        licenseImageUrl: 'https://sales.example/api/v1/sales/test-drives/license-images/lead-1/image-1',
        contentType: 'image/jpeg',
        sizeBytes: 512,
      },
    });
    const file = new File(['jpeg bytes'], 'gplx.jpg', { type: 'image/jpeg' });

    await expect(uploadTestDriveLicenseImage('lead-1', file, 'token')).resolves.toMatchObject({
      imageId: 'image-1',
      contentType: 'image/jpeg',
      sizeBytes: 512,
    });

    const [path, token, params, body] = salesApi.multipart.mock.calls[0];
    expect(path).toBe('test-drives/license-images');
    expect(token).toBe('token');
    expect(params.get('leadId')).toBe('lead-1');
    expect(body.get('file')).toBe(file);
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
