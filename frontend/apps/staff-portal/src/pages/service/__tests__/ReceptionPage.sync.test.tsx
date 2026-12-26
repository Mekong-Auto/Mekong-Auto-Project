/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError, type StaffReception } from '@mekong/api-client';
import { ReceptionPage } from '../ReceptionPage';

const api = vi.hoisted(() => ({
  getStaffReception: vi.fn(),
  getStaffReceptionHistory: vi.fn(),
  getStaffVehicle: vi.fn(),
  listStaffAppointments: vi.fn(),
  listStaffJobCards: vi.fn(),
  listStaffMaintenancePackages: vi.fn(),
  checkStaffRecallByVin: vi.fn(),
  listStaffWarrantyClaims: vi.fn(),
  listStaffRecallVins: vi.fn(),
  listStaffReceptions: vi.fn(),
  listStaffInspectionPackages: vi.fn(),
  listStaffInspectionGroups: vi.fn(),
  updateStaffReceptionPreliminaryDiagnosis: vi.fn(),
  updateStaffReceptionInspectionSelection: vi.fn(),
  receiveStaffReception: vi.fn(),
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

function reception(overrides: Partial<StaffReception> = {}): StaffReception {
  return {
    id: 'rec-1',
    receptionCode: 'REC-0001',
    receptionType: 'WALK_IN',
    appointmentId: null,
    vin: 'VIN12345678901234',
    customerId: 'cust-1',
    status: 'CHECKING',
    checkInNote: null,
    handedOverBy: null,
    safetyWarningFlag: false,
    safetyNote: null,
    exteriorChecklist: [],
    interiorNote: null,
    odometerAtReception: null,
    fuelLevel: null,
    additionalDamageNote: null,
    customerAcknowledged: false,
    customerAcknowledgedAt: null,
    receivedAt: null,
    createdAt: '2026-12-18T08:00:00+07:00',
    preliminarySymptoms: null,
    preliminaryFindings: null,
    preliminaryChecks: [],
    diagnosedAt: null,
    inspectionPackageCode: null,
    inspectionSystemCodes: [],
    items: [],
    photos: [
      {
        id: 'photo-1',
        photoUrl: 'https://example.test/photo-1.jpg',
        contentType: 'image/jpeg',
        createdAt: '2026-12-18T08:01:00+07:00',
      },
    ],
    ...overrides,
  };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={['/staff/service/reception?receptionId=rec-1']}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/staff/service/reception" element={<ReceptionPage />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function fillReceiveStep() {
  fireEvent.change(screen.getByLabelText(/Người bàn giao xe/), {
    target: { value: 'Nguyễn Văn Khách' },
  });
  fireEvent.change(screen.getByLabelText(/Số km tiếp nhận/), { target: { value: '45000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Thân xe nguyên vẹn' }));
  fireEvent.click(screen.getByLabelText(/Khách đã ký biên bản tiếp nhận/));
}

beforeEach(() => {
  api.getStaffReception.mockReset();
  api.getStaffReceptionHistory.mockReset().mockResolvedValue([]);
  api.getStaffVehicle.mockReset().mockResolvedValue({
    vin: 'VIN12345678901234',
    model: 'CX-5',
    licensePlate: '30A-12345',
  });
  api.listStaffAppointments.mockReset().mockResolvedValue([]);
  api.listStaffJobCards.mockReset().mockResolvedValue([]);
  api.listStaffMaintenancePackages.mockReset().mockResolvedValue([]);
  api.checkStaffRecallByVin.mockReset().mockResolvedValue({ campaigns: [] });
  api.listStaffWarrantyClaims.mockReset().mockResolvedValue([]);
  api.listStaffRecallVins.mockReset().mockResolvedValue([]);
  api.listStaffReceptions.mockReset().mockResolvedValue({ data: [], totalElements: 0 });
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
  api.updateStaffReceptionPreliminaryDiagnosis.mockReset();
  api.updateStaffReceptionInspectionSelection.mockReset();
  api.receiveStaffReception.mockReset();
});

afterEach(cleanup);

describe('ReceptionPage — đồng bộ bản nháp lên BE trước khi chốt', () => {
  it('xoá chẩn đoán sơ bộ cũ trên BE trước khi chốt tiếp nhận', async () => {
    const current = reception({
      preliminarySymptoms: 'Tiếng gõ ở gầm trước',
      preliminaryFindings: 'Nghi cao su cân bằng',
      preliminaryChecks: ['Kiểm tra gầm'],
      diagnosedAt: '2026-12-18T08:10:00+07:00',
      items: [
        {
          id: 'item-1',
          itemType: 'REPAIR',
          name: 'Kiểm tra gầm trước',
          diagnosisStatus: 'NOT_STARTED',
          approvalStatus: 'ACCEPTED',
          repairAuthorized: true,
        },
      ],
    });
    api.getStaffReception.mockResolvedValue(current);
    const cleared = { ...current, preliminarySymptoms: '', preliminaryFindings: '', preliminaryChecks: [] };
    api.updateStaffReceptionPreliminaryDiagnosis.mockResolvedValue(cleared);
    api.receiveStaffReception.mockResolvedValue({
      ...cleared,
      status: 'RECEIVED',
      receivedAt: '2026-12-18T08:20:00+07:00',
    });

    renderPage();

    expect(await screen.findByText('Chẩn đoán sơ bộ (sửa chữa chung)')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Triệu chứng khách khai/), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Đánh giá sơ bộ của cố vấn/), { target: { value: '' } });
    fireEvent.click(screen.getByLabelText('Kiểm tra gầm'));

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fillReceiveStep();
    fireEvent.click(screen.getByRole('button', { name: 'Chốt tiếp nhận' }));

    await waitFor(() => expect(api.receiveStaffReception).toHaveBeenCalledTimes(1));
    expect(api.updateStaffReceptionPreliminaryDiagnosis).toHaveBeenCalledWith('rec-1', {
      symptoms: '',
      findings: '',
      checks: [],
    });
    expect(api.updateStaffReceptionPreliminaryDiagnosis.mock.invocationCallOrder[0]).toBeLessThan(
      api.receiveStaffReception.mock.invocationCallOrder[0],
    );
  });

  it('xoá gói kiểm tra cũ bằng payload rỗng hợp lệ trước khi chốt tiếp nhận', async () => {
    const current = reception({
      inspectionPackageCode: 'TOPIC',
      inspectionSystemCodes: ['BRAKE'],
      items: [
        {
          id: 'item-1',
          itemType: 'REPAIR',
          name: 'Kiểm tra hệ thống phanh',
          diagnosisStatus: 'NOT_STARTED',
          approvalStatus: 'ACCEPTED',
          repairAuthorized: true,
        },
      ],
    });
    api.getStaffReception.mockResolvedValue(current);
    const cleared = { ...current, inspectionPackageCode: null, inspectionSystemCodes: [] };
    api.updateStaffReceptionInspectionSelection.mockResolvedValue(cleared);
    api.receiveStaffReception.mockResolvedValue({
      ...cleared,
      status: 'RECEIVED',
      receivedAt: '2026-12-18T08:20:00+07:00',
    });

    renderPage();

    expect(await screen.findByText('Gói kiểm tra')).toBeTruthy();
    fireEvent.click(screen.getByRole('combobox', { name: /Gói khách chọn/ }));
    fireEvent.click(screen.getByRole('option', { name: 'Chọn gói kiểm tra…' }));

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fillReceiveStep();
    fireEvent.click(screen.getByRole('button', { name: 'Chốt tiếp nhận' }));

    await waitFor(() => expect(api.receiveStaffReception).toHaveBeenCalledTimes(1));
    expect(api.updateStaffReceptionInspectionSelection).toHaveBeenCalledWith('rec-1', {
      inspectionPackageCode: null,
      systemCodes: [],
    });
    expect(api.updateStaffReceptionPreliminaryDiagnosis).not.toHaveBeenCalled();
  });

  it('phiếu đã RECEIVED chỉ hiển thị dữ liệu đã chốt và không gọi PATCH bản nháp', async () => {
    const received = reception({
      status: 'RECEIVED',
      receivedAt: '2026-12-18T08:20:00+07:00',
      handedOverBy: 'Nguyễn Văn Khách',
      odometerAtReception: 45000,
      fuelLevel: 'HALF',
      exteriorChecklist: ['Thân xe nguyên vẹn'],
      customerAcknowledged: true,
      customerAcknowledgedAt: '2026-12-18T08:20:00+07:00',
      preliminarySymptoms: 'Tiếng gõ ở gầm trước',
      preliminaryChecks: ['Kiểm tra gầm'],
      diagnosedAt: '2026-12-18T08:10:00+07:00',
      inspectionPackageCode: 'TOPIC',
      inspectionSystemCodes: ['BRAKE'],
    });
    api.getStaffReception.mockResolvedValue(received);

    renderPage();

    expect(await screen.findByText('Bàn giao xưởng')).toBeTruthy();
    const receiveStep = screen
      .getAllByRole('button')
      .find((button) => button.textContent?.includes('Chốt tiếp nhận') && button.textContent?.includes('Đã chốt tiếp nhận'));
    expect(receiveStep).toBeTruthy();
    fireEvent.click(receiveStep!);

    expect(await screen.findByText('Đã chốt')).toBeTruthy();
    expect(screen.queryByLabelText(/Người bàn giao xe/)).toBeNull();
    expect(api.updateStaffReceptionPreliminaryDiagnosis).not.toHaveBeenCalled();
    expect(api.updateStaffReceptionInspectionSelection).not.toHaveBeenCalled();
    expect(api.receiveStaffReception).not.toHaveBeenCalled();
  });
});

describe('ReceptionPage — chặn chốt tiếp nhận khi phiếu bảo hành/triệu hồi chưa có hạng mục', () => {
  it.each([
    ['bảo hành', 'WARRANTY_CLAIM', 'Hạng mục khách tự trả ngoài chính sách'],
    ['triệu hồi', 'RECALL_SERVICE', 'Hạng mục khách tự trả ngoài chính sách'],
  ])('phiếu %s không có hạng mục bị chặn ở bước chốt và giải thích RECEPTION_ITEM_REQUIRED', async (_label, serviceType, stepOneTitle) => {
    api.getStaffReception.mockResolvedValue(reception({ appointmentId: 'appt-1', items: [] }));
    api.listStaffAppointments.mockResolvedValue([
      { id: 'appt-1', serviceType } as never,
    ]);

    renderPage();

    expect(await screen.findByText(stepOneTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));

    expect((await screen.findAllByText(/RECEPTION_ITEM_REQUIRED/)).length).toBeGreaterThan(0);
    fillReceiveStep();
    expect(screen.getByRole('button', { name: 'Chốt tiếp nhận' }).hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Quay lại thêm hạng mục' }));
    expect(await screen.findByText(/Chưa có hạng mục khách tự trả/)).toBeTruthy();
    expect(api.receiveStaffReception).not.toHaveBeenCalled();
  });

  it('hiển thị hướng dẫn RECEPTION_ITEM_REQUIRED khi BE vẫn trả 422 lúc chốt', async () => {
    api.getStaffReception.mockResolvedValue(
      reception({
        appointmentId: 'appt-1',
        items: [
          {
            id: 'item-1',
            itemType: 'REPAIR',
            name: 'Thay má phanh',
            diagnosisStatus: 'NOT_STARTED',
            approvalStatus: 'ACCEPTED',
            repairAuthorized: true,
          },
        ],
      }),
    );
    api.listStaffAppointments.mockResolvedValue([
      { id: 'appt-1', serviceType: 'WARRANTY_CLAIM' } as never,
    ]);
    api.receiveStaffReception.mockRejectedValue(
      new ApiError(422, 'Cần có ít nhất một hạng mục', { code: 'RECEPTION_ITEM_REQUIRED' }),
    );

    renderPage();

    expect(await screen.findByText('Hạng mục khách tự trả ngoài chính sách')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
    fillReceiveStep();
    fireEvent.click(await screen.findByRole('button', { name: 'Chốt tiếp nhận' }));

    await waitFor(() => expect(api.receiveStaffReception).toHaveBeenCalledTimes(1));
    expect((await screen.findAllByText(/RECEPTION_ITEM_REQUIRED/)).length).toBeGreaterThan(0);
  });
});
