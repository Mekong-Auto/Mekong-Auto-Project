import { beforeEach, describe, expect, it, vi } from 'vitest';

const salesApi = vi.hoisted(() => ({
  blob: vi.fn(),
  get: vi.fn(),
  multipart: vi.fn(),
  patch: vi.fn(),
  post: vi.fn(),
}));

vi.mock('./sales-api', () => ({
  getSalesApiBlob: salesApi.blob,
  getSalesApi: salesApi.get,
  postMultipartSalesApi: salesApi.multipart,
  patchSalesApi: salesApi.patch,
  postSalesApi: salesApi.post,
  SalesApiError: class SalesApiError extends Error {},
}));

import {
  assignTestDriveStaff,
  classifyTestDriveLicenseImageUrl,
  listTestDrives,
  getTestDriveLicenseImage,
  patchTestDrive,
  updateTestDriveFeedback,
  updateTestDriveStatus,
  uploadTestDriveLicenseImage,
} from './test-drives';

describe('test drive API service', () => {
  beforeEach(() => {
    salesApi.get.mockReset();
    salesApi.blob.mockReset();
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

  it('loads the protected GPLX endpoint using the embedded Lead and image IDs', async () => {
    const image = new Blob(['image bytes'], { type: 'image/jpeg' });
    salesApi.blob.mockResolvedValue(image);

    await expect(
      getTestDriveLicenseImage(
        'lead-1',
        'https://sales.example/api/v1/sales/test-drives/license-images/lead-1/image-1',
        'token',
      ),
    ).resolves.toBe(image);
    expect(salesApi.blob).toHaveBeenCalledWith(
      'test-drives/license-images/lead-1/image-1',
      'token',
    );
  });

  it('rejects GPLX URLs that do not match the associated Lead', async () => {
    await expect(
      getTestDriveLicenseImage(
        'lead-1',
        'https://sales.example/api/v1/sales/test-drives/license-images/lead-2/image-1',
        'token',
      ),
    ).rejects.toThrow('Đường dẫn ảnh giấy phép lái xe không hợp lệ.');
    expect(salesApi.blob).not.toHaveBeenCalled();
  });

  it('distinguishes protected API images from valid external image URLs', () => {
    expect(
      classifyTestDriveLicenseImageUrl(
        'lead-1',
        '/api/v1/sales/test-drives/license-images/lead-1/image-1',
      ),
    ).toEqual({ kind: 'internal', imageId: 'image-1' });
    expect(
      classifyTestDriveLicenseImageUrl(
        'lead-1',
        'https://storage.mekongauto.vn/licenses/gplx_sample.jpg',
      ),
    ).toEqual({
      kind: 'external',
      url: 'https://storage.mekongauto.vn/licenses/gplx_sample.jpg',
    });
    expect(
      classifyTestDriveLicenseImageUrl(
        'lead-1',
        'https://sales.example/api/v1/sales/test-drives/license-images/lead-2/image-1',
      ),
    ).toEqual({ kind: 'invalid' });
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

  it('updates only supported schedule fields through the backend patch endpoint', async () => {
    salesApi.patch.mockResolvedValue({ data: { id: 'appointment-1' } });

    await patchTestDrive(
      'appointment-1',
      { vin: 'MR2KUAA94N0040869', appointmentDate: '2030-01-01T09:00:00Z' },
      'token',
    );

    expect(salesApi.patch).toHaveBeenCalledWith(
      'test-drives/appointment-1',
      'token',
      { vin: 'MR2KUAA94N0040869', appointmentDate: '2030-01-01T09:00:00Z' },
    );
  });

  it('assigns sales staff through PATCH test-drives/{id}/assignment with only salesStaffId and surfaces 409', async () => {
    salesApi.patch.mockResolvedValueOnce({
      data: { id: 'appointment-1', leadId: 'lead-1', salesStaffId: 'staff-2', status: 'SCHEDULED' },
    });

    const assigned = await assignTestDriveStaff('appointment-1', 'staff-2', 'token');
    expect(assigned).toEqual({
      id: 'appointment-1',
      leadId: 'lead-1',
      salesStaffId: 'staff-2',
      status: 'SCHEDULED',
    });
    expect(salesApi.patch).toHaveBeenCalledWith(
      'test-drives/appointment-1/assignment',
      'token',
      { salesStaffId: 'staff-2' },
    );

    const conflict = Object.assign(new Error('Xung đột lịch lái thử'), { status: 409, code: 'TEST_DRIVE_ASSIGNMENT_CONFLICT' });
    salesApi.patch.mockRejectedValueOnce(conflict);

    await expect(assignTestDriveStaff('appointment-1', 'staff-2', 'token')).rejects.toMatchObject({
      status: 409,
    });
  });
});
