import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
}));

vi.mock('./http-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./http-client')>();
  return { ...actual, staffWorkshopHttp: http };
});

import { ApiError } from './http-client';

import {
  assignStaffJobTask,
  cancelStaffPreDeliveryAccessory,
  checkStaffRecallByVin,
  checkoutStaffJobCard,
  confirmStaffPreDeliveryAccessory,
  createStaffAppointment,
  createStaffJobCardFromReception,
  createStaffJobTask,
  createStaffWarrantyClaimFromJobCard,
  createStaffWarrantyReturnedPart,
  createStaffWarrantyReturnedPartForClaim,
  decideStaffJobTaskApproval,
  dispatchStaffJobCard,
  evaluateStaffPreDeliveryPricing,
  exportStaffWorkshopKpiCsv,
  exportStaffWorkshopVehicleHistoryCsv,
  getStaffJobCardInvoice,
  getStaffPreDeliveryAccessory,
  getStaffSalesDeliverySyncStatus,
  getStaffServiceBays,
  getStaffVehicleLifecycle,
  getStaffWorkshopKpiReport,
  getStaffWorkshopSlaAlerts,
  getStaffWorkshopVehicleHistory,
  handoverStaffJobCard,
  issueStaffPolicyParts,
  listStaffInspectionGroups,
  listStaffInspectionPackages,
  listStaffJobCardsPage,
  listStaffTechnicians,
  listStaffTechnicianTasksPage,
  listStaffVehicleOwnershipHistory,
  listStaffWarrantyReturnedParts,
  listStaffWarrantyReturnedPartsByClaim,
  payoutStaffWarrantyClaimFromOem,
  quoteStaffInspectionPackage,
  reconcileStaffPreDeliveryCancellation,
  reconcileStaffSalesDeliveries,
  rejectStaffPreDeliveryAccessory,
  requestRevisionStaffPreDeliveryAccessory,
  reserveStaffPolicyParts,
  setStaffServiceBayActive,
  submitStaffWarrantyClaimToOem,
  syncStaffPreDeliveryExecution,
  syncStaffRecallCampaignsFromOem,
  syncStaffSalesDeliveryOne,
  syncStaffSalesDeliveries,
  transferStaffVehicleOwnership,
  updateStaffJobCardInspectionSelection,
  updateStaffJobCardTask,
  updateStaffPreDeliveryScheduleOrShortage,
  updateStaffReceptionInspectionSelection,
  updateStaffReceptionPreliminaryDiagnosis,
  updateStaffWarrantyClaimStatus,
  updateStaffWarrantyReturnedPartStatus,
} from './staff-workshop';

beforeEach(() => {
  http.get.mockReset();
  http.post.mockReset();
  http.patch.mockReset();
});

describe('staff-workshop API client — FE-WS-01/02/03', () => {
  it('checkStaffRecallByVin chuẩn hóa response legacy campaignId/campaignName sang shape StaffRecallCampaign', async () => {
    http.get.mockResolvedValue({
      data: {
        vin: 'RL4BZ3CDX00000010',
        recallFound: true,
        campaigns: [
          {
            campaignId: 'RC-2026-01',
            campaignName: 'Thay túi khí lái',
            requiredPartCode: 'K1234',
            laborHours: 1.5,
            issuedAt: '2026-12-01T08:00:00+07:00',
            remedyType: 'REPLACE_ALL',
            completionStatus: 'NOT_STARTED',
          },
        ],
      },
    });

    const result = await checkStaffRecallByVin('RL4BZ3CDX00000010');

    expect(http.get).toHaveBeenCalledWith('/recalls/check/RL4BZ3CDX00000010');
    expect(result).toMatchObject({ vin: 'RL4BZ3CDX00000010', recallFound: true });
    expect(result.campaigns[0]).toMatchObject({
      id: 'RC-2026-01',
      campaignCode: 'RC-2026-01',
      title: 'Thay túi khí lái',
      defaultTaskName: 'Thay túi khí lái',
      status: 'ACTIVE',
      createdAt: '2026-12-01T08:00:00+07:00',
      issuedAt: '2026-12-01T08:00:00+07:00',
      requiredPartCode: 'K1234',
      laborHours: 1.5,
      remedyType: 'REPLACE_ALL',
    });
  });

  it('checkStaffRecallByVin giữ shape mới và chịu được campaign legacy thiếu ngày/trường bắt buộc', async () => {
    http.get.mockResolvedValue({
      data: {
        vin: 'RL4BZ3CDX00000010',
        recallFound: true,
        campaigns: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            campaignCode: 'RC-2026-02',
            title: 'Cập nhật phần mềm',
            defaultTaskName: 'Flash ECU',
            status: 'ACTIVE',
            createdAt: '2026-12-10T09:00:00+07:00',
            issuedAt: null,
          },
          { campaignId: 'RC-LEGACY', campaignName: 'Chiến dịch cũ' },
        ],
      },
    });

    const result = await checkStaffRecallByVin('RL4BZ3CDX00000010');

    expect(result.campaigns).toHaveLength(2);
    expect(result.campaigns[0]).toMatchObject({
      id: '11111111-1111-4111-8111-111111111111',
      campaignCode: 'RC-2026-02',
      title: 'Cập nhật phần mềm',
      defaultTaskName: 'Flash ECU',
      createdAt: '2026-12-10T09:00:00+07:00',
      issuedAt: null,
    });
    expect(result.campaigns[1]).toMatchObject({
      id: 'RC-LEGACY',
      campaignCode: 'RC-LEGACY',
      title: 'Chiến dịch cũ',
      defaultTaskName: 'Chiến dịch cũ',
      status: 'ACTIVE',
      createdAt: '',
    });
  });
  it('listStaffJobCardsPage gửi đủ params lọc/phân trang và đọc meta từ header', async () => {
    http.get.mockResolvedValue({
      data: [{ id: 'job-1' }, { id: 'job-2' }],
      headers: {
        'x-total-count': '120',
        'x-page': '1',
        'x-page-size': '50',
        'x-total-pages': '3',
      },
    });

    const result = await listStaffJobCardsPage({
      page: 1,
      size: 50,
      status: 'IN_PROGRESS',
      fromDate: '2026-12-01',
      toDate: '2026-12-15',
      includeHistorical: true,
      vin: 'VIN123',
    });

    expect(http.get).toHaveBeenCalledWith('/job-cards', {
      params: {
        page: 1,
        size: 50,
        status: 'IN_PROGRESS',
        fromDate: '2026-12-01',
        toDate: '2026-12-15',
        includeHistorical: true,
        vin: 'VIN123',
      },
    });
    expect(result.meta).toEqual({ total: 120, page: 1, pageSize: 50, totalPages: 3 });
  });

  it('listStaffJobCardsPage fallback meta theo số dòng khi BE chưa trả header', async () => {
    http.get.mockResolvedValue({ data: [{ id: 'a' }, { id: 'b' }], headers: {} });
    const result = await listStaffJobCardsPage({ page: 0, size: 2 });
    expect(result.meta).toEqual({ total: 2, page: 0, pageSize: 2, totalPages: 1 });
  });

  it('availability gửi jobCardId để BE loại trừ chính Job Card đang mở', async () => {
    http.get.mockResolvedValue({ data: [] });
    await getStaffServiceBays('job-1');
    await listStaffTechnicians('job-1');
    expect(http.get).toHaveBeenNthCalledWith(1, '/service-bays', { params: { jobCardId: 'job-1' } });
    expect(http.get).toHaveBeenNthCalledWith(2, '/technicians', { params: { jobCardId: 'job-1' } });

    await getStaffServiceBays();
    await listStaffTechnicians();
    expect(http.get).toHaveBeenNthCalledWith(3, '/service-bays', { params: {} });
    expect(http.get).toHaveBeenNthCalledWith(4, '/technicians', { params: {} });
  });

  it('setStaffServiceBayActive gọi PATCH admin service-bays/{id}/active với body active', async () => {
    http.patch.mockResolvedValue({ data: { id: 2, bayNumber: 'BAY-02', active: false } });
    const result = await setStaffServiceBayActive(2, false);
    expect(http.patch).toHaveBeenCalledWith('/admin/service-bays/2/active', { active: false });
    expect(result).toEqual({ id: 2, bayNumber: 'BAY-02', active: false });
  });

  it('listStaffTechnicianTasksPage gửi params phân trang/lọc và đọc meta', async () => {
    http.get.mockResolvedValue({
      data: [{ id: 'task-1' }],
      headers: { 'X-Total-Count': '9', 'X-Page': '2', 'X-Page-Size': '50', 'X-Total-Pages': '1' },
    });
    const result = await listStaffTechnicianTasksPage({
      technicianId: 'tech-1',
      page: 2,
      size: 50,
      fromDate: '2026-12-01',
      toDate: '2026-12-15',
      includeHistorical: false,
    });
    expect(http.get).toHaveBeenCalledWith('/job-cards/technician-tasks', {
      params: {
        technicianId: 'tech-1',
        page: 2,
        size: 50,
        fromDate: '2026-12-01',
        toDate: '2026-12-15',
        includeHistorical: false,
      },
    });
    expect(result.meta).toEqual({ total: 9, page: 2, pageSize: 50, totalPages: 1 });
  });

  it('assignStaffJobTask chỉ gọi API khi có đủ technicianId và bayId, không gửi bayId rỗng/null', async () => {
    await expect(
      assignStaffJobTask('job-1', 'task-1', { technicianId: 'tech-1', bayId: Number.NaN }),
    ).rejects.toThrow('Cần chọn đủ kỹ thuật viên và khoang');
    await expect(
      assignStaffJobTask('job-1', 'task-1', { technicianId: '', bayId: 6 }),
    ).rejects.toThrow('Cần chọn đủ kỹ thuật viên và khoang');
    expect(http.patch).not.toHaveBeenCalled();

    http.patch.mockResolvedValue({ data: { id: 'task-1' } });
    await assignStaffJobTask('job-1', 'task-1', { technicianId: 'tech-1', bayId: 6 });
    expect(http.patch).toHaveBeenCalledWith('/job-cards/job-1/tasks/task-1/assignment', null, {
      params: { technicianId: 'tech-1', bayId: 6 },
    });
  });

  it('dispatchStaffJobCard kiểm tra KTV chính, khoang và trùng KTV phụ trước khi gọi API', async () => {
    await expect(
      dispatchStaffJobCard('job-1', { bayId: 6, leadTechnicianId: '' }),
    ).rejects.toThrow('Cần chọn kỹ thuật viên chính');
    await expect(
      dispatchStaffJobCard('job-1', { bayId: 6, leadTechnicianId: 'tech-1', helperTechnicianId: 'tech-1' }),
    ).rejects.toThrow('Kỹ thuật viên phụ phải khác kỹ thuật viên chính');
    await expect(dispatchStaffJobCard('job-1', { leadTechnicianId: 'tech-1' })).rejects.toThrow(
      'Cần chọn khoang dịch vụ',
    );
    expect(http.patch).not.toHaveBeenCalled();

    http.patch.mockResolvedValue({
      data: {
        jobCardId: 'job-1',
        bayId: 6,
        bayNumber: 'BAY-6',
        leadTechnicianId: 'tech-1',
        helperTechnicianId: null,
        dispatchedTaskCount: 1,
        skippedTasks: [{ taskId: 't2', taskName: 'Phát sinh', approvalStatus: 'PENDING_APPROVAL' }],
      },
    });
    const result = await dispatchStaffJobCard('job-1', { bayId: 6, leadTechnicianId: 'tech-1' });
    expect(http.patch).toHaveBeenCalledWith('/job-cards/job-1/dispatch', {
      bayId: 6,
      leadTechnicianId: 'tech-1',
    });
    expect(result.skippedTasks[0]).toMatchObject({ taskId: 't2', approvalStatus: 'PENDING_APPROVAL' });
  });

  it('createStaffJobCardFromReception chuyển nguyên payload chính sách/ghi đè cho BE', async () => {
    http.post.mockResolvedValue({ data: { id: 'job-2' } });
    await createStaffJobCardFromReception('rec-1', {
      billingMode: 'MIXED',
      recallCampaignId: 'camp-1',
      recallCampaignVinId: 'vin-row-1',
      warrantyOverride: true,
      warrantyOverrideReason: 'Quản lý duyệt',
      reason: 'Quản lý duyệt',
    });
    expect(http.post).toHaveBeenCalledWith('/job-cards/from-reception/rec-1', {
      billingMode: 'MIXED',
      recallCampaignId: 'camp-1',
      recallCampaignVinId: 'vin-row-1',
      warrantyOverride: true,
      warrantyOverrideReason: 'Quản lý duyệt',
      reason: 'Quản lý duyệt',
    });
  });

  it('checkout và handover dùng đúng endpoint hiện có', async () => {
    http.post.mockResolvedValue({
      data: { invoiceNumber: 'INV-01', totalAmount: 1080000 },
    });
    http.patch.mockResolvedValue({ data: { id: 'job-1', status: 'COMPLETED' } });

    const invoice = await checkoutStaffJobCard('job-1');
    expect(http.post).toHaveBeenCalledWith('/job-cards/job-1/checkout');
    expect(invoice.invoiceNumber).toBe('INV-01');

    const job = await handoverStaffJobCard('job-1');
    expect(http.patch).toHaveBeenCalledWith('/job-cards/job-1/handover');
    expect(job.status).toBe('COMPLETED');
  });

  it('gọi đúng endpoint hóa đơn, chẩn đoán sơ bộ, lựa chọn kiểm tra và danh mục gói', async () => {
    http.get.mockResolvedValue({ data: {} });
    http.post.mockResolvedValue({ data: {} });
    http.patch.mockResolvedValue({ data: {} });

    await getStaffJobCardInvoice('job-1');
    expect(http.get).toHaveBeenLastCalledWith('/job-cards/job-1/invoice');

    await updateStaffReceptionPreliminaryDiagnosis('rec-1', {
      symptoms: 'Tiếng kêu gầm',
      findings: 'Cao su thanh giằng nứt',
      checks: ['Chạy thử'],
    });
    expect(http.patch).toHaveBeenLastCalledWith('/receptions/rec-1/preliminary-diagnosis', {
      symptoms: 'Tiếng kêu gầm',
      findings: 'Cao su thanh giằng nứt',
      checks: ['Chạy thử'],
    });

    await updateStaffReceptionInspectionSelection('rec-1', {
      inspectionPackageCode: 'TOPIC',
      systemCodes: ['BRAKE', 'STEERING'],
    });
    expect(http.patch).toHaveBeenLastCalledWith('/receptions/rec-1/inspection-selection', {
      inspectionPackageCode: 'TOPIC',
      systemCodes: ['BRAKE', 'STEERING'],
    });

    await listStaffInspectionPackages();
    expect(http.get).toHaveBeenLastCalledWith('/inspection-packages');
    await listStaffInspectionGroups();
    expect(http.get).toHaveBeenLastCalledWith('/inspection-groups');
    await quoteStaffInspectionPackage('TOPIC', { systemCodes: ['BRAKE', 'STEERING'], resolution: 'PENDING' });
    expect(http.post).toHaveBeenLastCalledWith('/inspection-packages/TOPIC/quote', {
      systemCodes: ['BRAKE', 'STEERING'],
      resolution: 'PENDING',
    });
  });

  it('createStaffAppointment gửi nguyên payload cấu trúc requestMode/gói kiểm tra', async () => {
    http.post.mockResolvedValue({ data: { id: 'apt-1' } });
    await createStaffAppointment({
      vin: 'VIN12345678901234',
      customerId: 'cust-1',
      appointmentDate: '2026-12-17T09:00:00',
      serviceType: 'INSPECTION_PACKAGE',
      inspectionPackageCode: 'TOPIC',
      systemCodes: ['BRAKE'],
      note: 'Khách chờ tại quầy',
    });
    expect(http.post).toHaveBeenLastCalledWith('/appointments', {
      vin: 'VIN12345678901234',
      customerId: 'cust-1',
      appointmentDate: '2026-12-17T09:00:00',
      serviceType: 'INSPECTION_PACKAGE',
      inspectionPackageCode: 'TOPIC',
      systemCodes: ['BRAKE'],
      note: 'Khách chờ tại quầy',
    });
  });

  it('decideStaffJobTaskApproval gửi status/reason và chặn REJECTED thiếu lý do trước khi gọi API', async () => {
    await expect(
      decideStaffJobTaskApproval('job-1', 'task-1', { status: 'REJECTED', reason: '   ' }),
    ).rejects.toThrow('Vui lòng nhập lý do từ chối hạng mục.');
    expect(http.patch).not.toHaveBeenCalled();

    http.patch.mockResolvedValue({ data: { id: 'task-1', approvalStatus: 'APPROVED' } });
    await decideStaffJobTaskApproval('job-1', 'task-1', { status: 'APPROVED' });
    expect(http.patch).toHaveBeenLastCalledWith('/job-cards/job-1/tasks/task-1/approval', {
      status: 'APPROVED',
    });

    http.patch.mockResolvedValue({ data: { id: 'task-1', approvalStatus: 'REJECTED' } });
    await decideStaffJobTaskApproval('job-1', 'task-1', {
      status: 'REJECTED',
      reason: '  Khách đồng ý bỏ hạng mục  ',
    });
    expect(http.patch).toHaveBeenLastCalledWith('/job-cards/job-1/tasks/task-1/approval', {
      status: 'REJECTED',
      reason: 'Khách đồng ý bỏ hạng mục',
    });
  });

  it('submitStaffWarrantyClaimToOem và payoutStaffWarrantyClaimFromOem gọi đúng endpoint/body', async () => {
    http.post.mockResolvedValue({ data: { id: 7, status: 'APPROVED', oemRef: 'OEM-77' } });

    await submitStaffWarrantyClaimToOem(7);
    expect(http.post).toHaveBeenLastCalledWith('/warranty-claims/7/submit-oem', null);

    await submitStaffWarrantyClaimToOem(7, {
      claimedAmount: 2_500_000,
      notes: '  Kèm ảnh chẩn đoán  ',
    });
    expect(http.post).toHaveBeenLastCalledWith('/warranty-claims/7/submit-oem', {
      claimedAmount: 2_500_000,
      notes: 'Kèm ảnh chẩn đoán',
    });

    http.post.mockClear();
    await payoutStaffWarrantyClaimFromOem(7);
    expect(http.post).toHaveBeenCalledWith('/warranty-claims/7/payout-oem');
  });

  it('syncStaffRecallCampaignsFromOem gọi POST sync-oem và trả kết quả campaign/vinsAdded/totalVins', async () => {
    http.post.mockResolvedValue({
      data: { campaign: { id: 'camp-1', campaignCode: 'R26' }, vinsAdded: 2, totalVins: 5 },
    });
    const result = await syncStaffRecallCampaignsFromOem();
    expect(http.post).toHaveBeenCalledWith('/recalls/campaigns/sync-oem');
    expect(result).toEqual({
      campaign: { id: 'camp-1', campaignCode: 'R26' },
      vinsAdded: 2,
      totalVins: 5,
    });
  });

  it('listStaffVehicleOwnershipHistory và transferStaffVehicleOwnership đúng endpoint, trim/omit field rỗng', async () => {
    http.get.mockResolvedValue({ data: [{ id: 'hist-1' }] });
    const history = await listStaffVehicleOwnershipHistory('VIN12345678901234');
    expect(http.get).toHaveBeenCalledWith('/vehicles/VIN12345678901234/ownership-history');
    expect(history).toEqual([{ id: 'hist-1' }]);

    await expect(
      transferStaffVehicleOwnership('VIN12345678901234', { newCustomerId: '   ' }),
    ).rejects.toThrow('Cần nhập mã khách hàng mới (newCustomerId).');
    expect(http.post).not.toHaveBeenCalled();

    http.post.mockResolvedValue({ data: { vehicle: { vin: 'VIN12345678901234' }, history: { id: 'hist-2' } } });
    await transferStaffVehicleOwnership('VIN12345678901234', {
      newCustomerId: '  cust-new  ',
      newCustomerName: '  Nguyễn Văn B  ',
      newCustomerPhone: '',
      reason: '  Bán xe  ',
      evidenceRef: '   ',
    });
    expect(http.post).toHaveBeenCalledWith('/vehicles/VIN12345678901234/transfer-ownership', {
      newCustomerId: 'cust-new',
      newCustomerName: 'Nguyễn Văn B',
      reason: 'Bán xe',
    });

    http.post.mockClear();
    await transferStaffVehicleOwnership('VIN12345678901234', {
      newCustomerId: 'cust-new',
      effectiveAt: '2026-12-19T10:00:00+07:00',
    });
    expect(http.post).toHaveBeenCalledWith('/vehicles/VIN12345678901234/transfer-ownership', {
      newCustomerId: 'cust-new',
      effectiveAt: '2026-12-19T10:00:00+07:00',
    });
  });

  it('updateStaffWarrantyClaimStatus gửi status và reason (đã trim) khi từ chối', async () => {
    http.patch.mockResolvedValue({ data: { id: 7, status: 'REJECTED' } });

    await updateStaffWarrantyClaimStatus(7, 'REJECTED', '  Thiếu hồ sơ chẩn đoán  ');
    expect(http.patch).toHaveBeenCalledWith('/warranty-claims/7/status', null, {
      params: { status: 'REJECTED', reason: 'Thiếu hồ sơ chẩn đoán' },
    });

    http.patch.mockClear();
    await updateStaffWarrantyClaimStatus(7, 'APPROVED');
    expect(http.patch).toHaveBeenCalledWith('/warranty-claims/7/status', null, {
      params: { status: 'APPROVED' },
    });
  });

  it('updateStaffJobCardInspectionSelection gọi PATCH inspection-selection nguyên tử và cho phép xoá chọn Reception', async () => {
    http.patch.mockResolvedValue({ data: { id: 'job-1', inspectionSystemCodes: ['BRAKE'] } });

    const updated = await updateStaffJobCardInspectionSelection('job-1', {
      inspectionPackageCode: 'TOPIC',
      systemCodes: ['BRAKE'],
    });
    expect(http.patch).toHaveBeenLastCalledWith('/job-cards/job-1/inspection-selection', {
      inspectionPackageCode: 'TOPIC',
      systemCodes: ['BRAKE'],
    });
    expect(updated.inspectionSystemCodes).toEqual(['BRAKE']);

    await updateStaffReceptionInspectionSelection('rec-1', { inspectionPackageCode: null, systemCodes: [] });
    expect(http.patch).toHaveBeenLastCalledWith('/receptions/rec-1/inspection-selection', {
      inspectionPackageCode: null,
      systemCodes: [],
    });
  });

  it('gọi đúng endpoint sales-delivery sync và pre-delivery accessories', async () => {
    http.get.mockResolvedValue({ data: {} });
    http.post.mockResolvedValue({ data: {} });

    await getStaffSalesDeliverySyncStatus();
    expect(http.get).toHaveBeenLastCalledWith('/integrations/sales-deliveries/status');
    await syncStaffSalesDeliveries();
    expect(http.post).toHaveBeenLastCalledWith('/integrations/sales-deliveries/sync');
    await reconcileStaffSalesDeliveries();
    expect(http.post).toHaveBeenLastCalledWith('/integrations/sales-deliveries/reconcile');
    await syncStaffSalesDeliveryOne('handover-1');
    expect(http.post).toHaveBeenLastCalledWith('/integrations/sales-deliveries/handover-1/sync');

    await getStaffPreDeliveryAccessory('req-1');
    expect(http.get).toHaveBeenLastCalledWith('/pre-delivery-accessories/req-1');
    await evaluateStaffPreDeliveryPricing('req-1');
    expect(http.post).toHaveBeenLastCalledWith('/pre-delivery-accessories/req-1/evaluate-pricing');
    await confirmStaffPreDeliveryAccessory('req-1', { jobCardId: 'job-1', advisorNotes: 'OK' });
    expect(http.post).toHaveBeenLastCalledWith('/pre-delivery-accessories/req-1/confirm', {
      jobCardId: 'job-1',
      advisorNotes: 'OK',
    });
    await requestRevisionStaffPreDeliveryAccessory('req-1', { reason: 'Thiếu mô tả' });
    expect(http.post).toHaveBeenLastCalledWith('/pre-delivery-accessories/req-1/request-revision', {
      reason: 'Thiếu mô tả',
    });
    await rejectStaffPreDeliveryAccessory('req-1', { reason: 'Không khả thi', advisorNotes: 'Model khác' });
    expect(http.post).toHaveBeenLastCalledWith('/pre-delivery-accessories/req-1/reject', {
      reason: 'Không khả thi',
      advisorNotes: 'Model khác',
    });
    await syncStaffPreDeliveryExecution('req-1', 'job-1');
    expect(http.post).toHaveBeenLastCalledWith('/pre-delivery-accessories/req-1/sync-execution', {
      jobCardId: 'job-1',
    });
    await cancelStaffPreDeliveryAccessory(
      'req-1',
      { requestVersion: 3, reason: 'Khách đổi ý' },
      '00000000-0000-4000-8000-000000000001',
    );
    expect(http.post).toHaveBeenLastCalledWith(
      '/pre-delivery-accessories/req-1/cancel',
      { requestVersion: 3, reason: 'Khách đổi ý' },
      { headers: { 'Idempotency-Key': '00000000-0000-4000-8000-000000000001' } },
    );
    await reconcileStaffPreDeliveryCancellation('req-1');
    expect(http.post).toHaveBeenLastCalledWith('/pre-delivery-accessories/req-1/reconcile-cancellation');
  });

  it('createStaffWarrantyClaimFromJobCard trim field, bỏ field rỗng và gửi null khi không có body', async () => {
    http.post.mockResolvedValue({ data: { id: 8, status: 'SUBMITTED' } });

    await createStaffWarrantyClaimFromJobCard('job-1');
    expect(http.post).toHaveBeenLastCalledWith('/warranty-claims/from-job-card/job-1', null);

    await createStaffWarrantyClaimFromJobCard('  job-1  ', {
      claimType: ' RECALL ',
      issueDescription: '  Có tiếng kêu  ',
      oemLaborRate: 300_000,
      evidenceImages: '  []  ',
    });
    expect(http.post).toHaveBeenLastCalledWith('/warranty-claims/from-job-card/job-1', {
      claimType: 'RECALL',
      issueDescription: 'Có tiếng kêu',
      oemLaborRate: 300_000,
      evidenceImages: '[]',
    });
  });

  it('API phụ tùng thu hồi bảo hành gọi đúng endpoint, params và body', async () => {
    http.get.mockResolvedValue({ data: [] });
    http.post.mockResolvedValue({ data: { id: 'part-1' } });
    http.patch.mockResolvedValue({ data: { id: 'part-1', returnStatus: 'SHIPPED_TO_OEM' } });

    await listStaffWarrantyReturnedParts();
    expect(http.get).toHaveBeenLastCalledWith('/returned-parts', undefined);
    await listStaffWarrantyReturnedParts({ warrantyClaimId: 7, jobCardId: ' job-1 ' });
    expect(http.get).toHaveBeenLastCalledWith('/returned-parts', {
      params: { warrantyClaimId: 7, jobCardId: 'job-1' },
    });
    await listStaffWarrantyReturnedPartsByClaim(7);
    expect(http.get).toHaveBeenLastCalledWith('/warranty-claims/7/returned-parts');

    await createStaffWarrantyReturnedPartForClaim(7, {
      partNumber: ' 1A0-18-110 ',
      partName: '  Cuộn đánh lửa ',
      quantity: 2,
      trackingNumber: '  TRK-1 ',
      note: '  Gửi kho  ',
    });
    expect(http.post).toHaveBeenLastCalledWith('/warranty-claims/7/returned-parts', {
      partNumber: '1A0-18-110',
      partName: 'Cuộn đánh lửa',
      quantity: 2,
      trackingNumber: 'TRK-1',
      note: 'Gửi kho',
    });

    await createStaffWarrantyReturnedPart({
      warrantyClaimId: 7,
      jobCardId: ' job-1 ',
      partNumber: 'P1',
      partName: 'Part 1',
      quantity: 1,
    });
    expect(http.post).toHaveBeenLastCalledWith('/returned-parts', {
      warrantyClaimId: 7,
      jobCardId: 'job-1',
      partNumber: 'P1',
      partName: 'Part 1',
      quantity: 1,
    });

    await updateStaffWarrantyReturnedPartStatus(' part-1 ', {
      returnStatus: ' SHIPPED_TO_OEM ',
      trackingNumber: ' TRK-2 ',
      note: ' Đã gửi ',
    });
    expect(http.patch).toHaveBeenLastCalledWith('/returned-parts/part-1/status', {
      returnStatus: 'SHIPPED_TO_OEM',
      trackingNumber: 'TRK-2',
      note: 'Đã gửi',
    });
  });

  it('API phụ tùng chính sách reserve/issue gọi POST đúng endpoint, gửi null khi rỗng', async () => {
    http.post.mockResolvedValue({ data: undefined });

    await reserveStaffPolicyParts('job-1');
    expect(http.post).toHaveBeenLastCalledWith('/job-cards/job-1/policy-parts/reserve', null);

    await issueStaffPolicyParts('job-1', {
      items: [{ partNumber: ' 1A0-18-110 ', quantity: 2 }],
      notes: '  Xuất triệu hồi  ',
    });
    expect(http.post).toHaveBeenLastCalledWith('/job-cards/job-1/policy-parts/issue', {
      items: [{ partNumber: '1A0-18-110', quantity: 2 }],
      notes: 'Xuất triệu hồi',
    });
  });

  it('createStaffJobTask và updateStaffJobCardTask truyền đúng sourceSalesItemId tùy chọn', async () => {
    const salesItemId = 'a1b2c3d4-e5f6-4890-abcd-ef1234567890';
    http.post.mockResolvedValue({ data: { id: 'task-1', sourceSalesItemId: salesItemId } });
    http.patch.mockResolvedValue({ data: { id: 'task-1', sourceSalesItemId: salesItemId } });

    await createStaffJobTask('job-1', {
      taskName: 'Lắp phim cách nhiệt 3M',
      standardLaborHours: 1,
      hourlyRate: 300_000,
      sourceSalesItemId: salesItemId,
    });
    expect(http.post).toHaveBeenLastCalledWith('/job-cards/job-1/tasks', {
      taskName: 'Lắp phim cách nhiệt 3M',
      standardLaborHours: 1,
      hourlyRate: 300_000,
      sourceSalesItemId: salesItemId,
    });

    await updateStaffJobCardTask('job-1', 'task-1', {
      notes: 'Phụ kiện Sales',
      sourceSalesItemId: salesItemId,
    });
    expect(http.patch).toHaveBeenLastCalledWith('/job-cards/job-1/tasks/task-1', {
      notes: 'Phụ kiện Sales',
      sourceSalesItemId: salesItemId,
    });
  });

  it('updateStaffPreDeliveryScheduleOrShortage gọi đúng endpoint schedule-or-shortage', async () => {
    http.post.mockResolvedValue({
      data: { salesRequestId: 'req-1', executionStatus: 'WAITING_PARTS' },
    });

    const payload = {
      scheduleChangeReason: 'Thiếu phim cách nhiệt',
      partsEta: '2026-12-27T10:00:00+07:00',
      shortageItems: [{ partNumber: 'ACC-FILM-3M', missingQuantity: 1 }],
    };
    const res = await updateStaffPreDeliveryScheduleOrShortage('req-1', payload);

    expect(http.post).toHaveBeenLastCalledWith('/pre-delivery-accessories/req-1/schedule-or-shortage', payload);
    expect(res.executionStatus).toBe('WAITING_PARTS');
  });

  it('API Analytics, VIN 360°, SLA Alerts và xuất CSV gọi đúng đường dẫn, params và đọc filename', async () => {
    http.get.mockResolvedValueOnce({ data: { vehicle: { vin: 'RL4BZ3CDX00000001' }, events: [], totalEvents: 0 } });
    await getStaffVehicleLifecycle(' rl4bz3cdx00000001 ', { fromDate: '2026-12-01', toDate: '2026-12-25' });
    expect(http.get).toHaveBeenLastCalledWith('/vehicles/RL4BZ3CDX00000001/lifecycle', {
      params: { fromDate: '2026-12-01', toDate: '2026-12-25' },
    });

    http.get.mockResolvedValueOnce({ data: { groupByApplied: 'DAY', trend: [] } });
    await getStaffWorkshopKpiReport({ fromDate: '2026-12-01', toDate: '2026-12-25', groupBy: 'DAY' });
    expect(http.get).toHaveBeenLastCalledWith('/reports/kpi', {
      params: { fromDate: '2026-12-01', toDate: '2026-12-25', groupBy: 'DAY' },
    });

    http.get.mockResolvedValueOnce({
      data: new Blob(['col1\nval1'], { type: 'text/csv' }),
      headers: { 'content-disposition': 'attachment; filename="workshop-kpi-2026-12-01_2026-12-25.csv"' },
    });
    const kpiCsv = await exportStaffWorkshopKpiCsv({ groupBy: 'AUTO' });
    expect(http.get).toHaveBeenLastCalledWith('/reports/kpi/export', {
      params: { groupBy: 'AUTO' },
      responseType: 'blob',
      headers: { Accept: 'text/csv, application/json' },
    });
    expect(kpiCsv.filename).toBe('workshop-kpi-2026-12-01_2026-12-25.csv');

    http.get.mockResolvedValueOnce({ data: { summary: { totalAlerts: 2 }, alerts: [] } });
    await getStaffWorkshopSlaAlerts();
    expect(http.get).toHaveBeenLastCalledWith('/reports/sla-alerts');

    http.get.mockResolvedValueOnce({ data: { items: [], totalElements: 0, page: 0, size: 20 } });
    await getStaffWorkshopVehicleHistory({ status: 'WAITING_PARTS', page: 0, size: 20 });
    expect(http.get).toHaveBeenLastCalledWith('/reports/vehicle-history', {
      params: { status: 'WAITING_PARTS', page: 0, size: 20 },
    });

    http.get.mockResolvedValueOnce({
      data: new Blob(['jc\n1'], { type: 'text/csv' }),
      headers: { 'Content-Disposition': 'attachment; filename="workshop-vehicle-history-2026-12-18_2026-12-25.csv"' },
    });
    const historyCsv = await exportStaffWorkshopVehicleHistoryCsv({ status: 'WAITING_PARTS' });
    expect(http.get).toHaveBeenLastCalledWith('/reports/vehicle-history/export', {
      params: { status: 'WAITING_PARTS' },
      responseType: 'blob',
      headers: { Accept: 'text/csv, application/json' },
    });
    expect(historyCsv.filename).toBe('workshop-vehicle-history-2026-12-18_2026-12-25.csv');
  });

  it('giải mã Blob JSON lỗi thành ApiError có code khi xuất CSV KPI hoặc lịch sử xe gặp 4xx', async () => {
    const kpiBlob = new Blob(
      [
        JSON.stringify({
          code: 'INVALID_DATE_RANGE_FOR_HOURLY_GROUP',
          message: 'Nhóm theo giờ chỉ hỗ trợ tối đa 3 ngày.',
        }),
      ],
      { type: 'application/json' },
    );
    http.get.mockRejectedValueOnce(new ApiError(400, 'Request failed with status code 400', kpiBlob));

    await expect(exportStaffWorkshopKpiCsv({ groupBy: 'HOUR' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Nhóm theo giờ chỉ hỗ trợ tối đa 3 ngày.',
      details: { code: 'INVALID_DATE_RANGE_FOR_HOURLY_GROUP' },
    });

    const historyBlob = new Blob(
      [JSON.stringify({ code: 'INVALID_DATE_RANGE', message: 'Ngày bắt đầu không được sau ngày kết thúc.' })],
      { type: 'application/json' },
    );
    http.get.mockRejectedValueOnce(new ApiError(400, 'Bad Request', historyBlob));

    await expect(exportStaffWorkshopVehicleHistoryCsv({ fromDate: '2026-12-25', toDate: '2026-12-01' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'Ngày bắt đầu không được sau ngày kết thúc.',
      details: { code: 'INVALID_DATE_RANGE' },
    });
  });
});
