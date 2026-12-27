/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { StaffJobCard, StaffJobTask } from '@mekong/api-client';
import { JobCardDetailPage } from '../JobCardDetailPage';

const api = vi.hoisted(() => ({
  getStaffJobCard: vi.fn(),
  getStaffVehicle: vi.fn(),
  getStaffVehicleServiceHistory: vi.fn(),
  listStaffJobTasks: vi.fn(),
  listStaffQuotations: vi.fn(),
  listStaffServiceOperations: vi.fn(),
  listStaffTechnicians: vi.fn(),
  getStaffServiceBays: vi.fn(),
  listStaffJobCardChangeLogs: vi.fn(),
  listStaffJobCardBackorders: vi.fn(),
  listStaffCsat: vi.fn(),
  listStaffInspectionPackages: vi.fn(),
  listStaffInspectionGroups: vi.fn(),
  checkStaffRecallByVin: vi.fn().mockResolvedValue([]),
  listStaffWarrantyClaims: vi.fn().mockResolvedValue([]),
  getStaffInspectionReport: vi.fn(),
  updateStaffJobCard: vi.fn(),
  checkoutStaffJobCard: vi.fn(),
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    user: {
      id: 'advisor-1',
      fullName: 'Cố vấn A',
      roles: ['SERVICE_ADVISOR'],
      permissions: ['JOB_CARD_VIEW', 'JOB_CARD_UPDATE'],
    },
  }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function job(overrides: Partial<StaffJobCard> = {}): StaffJobCard {
  return {
    id: 'job-1',
    jobCardNumber: 'JC-INSPECT-01',
    vin: 'VIN12345678901234',
    customerId: 'cust-1',
    serviceType: 'GENERAL_REPAIR',
    status: 'INTAKE',
    createdAt: '2026-12-18T08:00:00+07:00',
    intakePhotos: ['https://example.test/intake-1.jpg'],
    inspectionPackageCode: 'TOPIC',
    inspectionSystemCodes: ['BRAKE'],
    initialSymptoms:
      '[WORKSHOP-FLOW]\nrequestMode=INSPECT_THEN_REPAIR\nlane=INSPECT_FIRST\nforemanAccepted=true\n[/WORKSHOP-FLOW]\nTiếng gõ gầm trước',
    ...overrides,
  };
}

function diagnosisTask(): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Kiểm tra · BRAKE',
    standardLaborHours: 0,
    hourlyRate: 0,
    status: 'DISPATCHED',
    taskType: 'DIAGNOSIS',
    approvalStatus: 'NOT_REQUIRED',
    notes: [
      '[NHÓM:BRAKE]',
      'Gói: Chuyên đề · Nhóm: Phanh',
      '',
      '[KẾT QUẢ KIỂM TRA]',
      'BRAKE|Độ dày má phanh, tình trạng đĩa phanh|PASS||',
      '[/KẾT QUẢ KIỂM TRA]',
    ].join('\n'),
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={['/staff/service/job-cards/job-1']}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/staff/service/job-cards/:id" element={<JobCardDetailPage />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function clickCompleteInspection() {
  const button = await screen.findByRole('button', { name: /Chốt chỉ kiểm tra/i });
  await waitFor(() => expect(button).toHaveProperty('disabled', false));
  fireEvent.click(button);
}

beforeEach(() => {
  api.getStaffJobCard.mockReset().mockResolvedValue(job());
  api.getStaffVehicle.mockReset().mockResolvedValue({
    vin: 'VIN12345678901234',
    model: 'CX-5',
    licensePlate: '30A-12345',
  });
  api.getStaffVehicleServiceHistory.mockReset().mockResolvedValue([]);
  api.listStaffJobTasks.mockReset().mockResolvedValue([diagnosisTask()]);
  api.listStaffQuotations.mockReset().mockResolvedValue([]);
  api.listStaffServiceOperations.mockReset().mockResolvedValue([]);
  api.listStaffTechnicians.mockReset().mockResolvedValue([]);
  api.getStaffServiceBays.mockReset().mockResolvedValue([]);
  api.listStaffJobCardChangeLogs.mockReset().mockResolvedValue([]);
  api.listStaffJobCardBackorders.mockReset().mockResolvedValue([]);
  api.listStaffCsat.mockReset().mockResolvedValue([]);
  api.listStaffInspectionPackages.mockReset().mockResolvedValue([
    {
      code: 'TOPIC',
      name: 'Chuyên đề',
      summary: 'Kiểm tra sâu các hệ thống khách chọn.',
      selectionMode: 'CHOOSE_MULTIPLE',
      minSystems: 1,
      includedSystems: 1,
      basePrice: 600000,
      extraSystemPrice: 50000,
      repairDiscountPercent: 50,
      includedSystemCodes: ['BRAKE'],
      durationMinutes: 90,
      active: true,
    },
  ]);
  api.listStaffInspectionGroups.mockReset().mockResolvedValue([
    {
      code: 'BRAKE',
      name: 'Phanh',
      summary: 'Độ mòn, rò rỉ dầu phanh, hiệu quả phanh.',
      items: ['Độ dày má phanh, tình trạng đĩa phanh'],
      sortOrder: 1,
      active: true,
    },
  ]);
  api.getStaffInspectionReport.mockReset().mockRejectedValue(new Error('chưa có báo cáo'));
  api.updateStaffJobCard.mockReset().mockImplementation(async (_id: string, payload: { initialSymptoms?: string }) => ({
    ...job(),
    initialSymptoms: payload.initialSymptoms ?? job().initialSymptoms,
  }));
  api.checkoutStaffJobCard.mockReset().mockResolvedValue({
    invoiceNumber: 'INV-001',
    jobCardId: 'job-1',
    quotationId: 'quote-1',
    customerId: 'cust-1',
    subtotal: 600000,
    taxAmount: 0,
    totalAmount: 600000,
  });
});

afterEach(cleanup);

describe('JobCardDetailPage — hoàn tất kiểm tra gọi checkout BE', () => {
  it('gọi checkoutStaffJobCard sau khi lưu quyết định và báo thành công', async () => {
    renderPage();

    await clickCompleteInspection();

    await waitFor(() => expect(api.checkoutStaffJobCard).toHaveBeenCalledWith('job-1'));
    expect(api.updateStaffJobCard).toHaveBeenCalled();
    expect(
      await screen.findByText('Đã hoàn tất kiểm tra — phiếu chuyển sang Hoàn tất kiểm tra.'),
    ).toBeTruthy();
  });

  it('checkout BE từ chối thì hiện lỗi và không báo hoàn tất kiểm tra', async () => {
    api.checkoutStaffJobCard.mockRejectedValue(new Error('Báo cáo kiểm tra chưa được nghiệm thu.'));
    renderPage();

    await clickCompleteInspection();

    await waitFor(() => expect(api.checkoutStaffJobCard).toHaveBeenCalledWith('job-1'));
    expect(await screen.findByText('Báo cáo kiểm tra chưa được nghiệm thu.')).toBeTruthy();
    expect(
      screen.queryByText('Đã hoàn tất kiểm tra — phiếu chuyển sang Hoàn tất kiểm tra.'),
    ).toBeNull();
  });
});
