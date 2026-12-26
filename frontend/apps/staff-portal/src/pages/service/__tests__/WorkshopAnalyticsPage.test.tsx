/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { WorkshopAnalyticsPage } from '../WorkshopAnalyticsPage';

const api = vi.hoisted(() => ({
  getStaffWorkshopKpiReport: vi.fn(),
  exportStaffWorkshopKpiCsv: vi.fn(),
  getStaffWorkshopVehicleHistory: vi.fn(),
  exportStaffWorkshopVehicleHistoryCsv: vi.fn(),
  getStaffWorkshopSlaAlerts: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: {
    id: 'u-sa',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_VIEW', 'QUOTE_CREATE', 'WARRANTY_VIEW', 'RECALL_VIEW', 'APPOINTMENT_VIEW'],
  },
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({ user: authState.user }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function renderPage(initialEntry = '/staff/service/analytics') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={client}>
        <WorkshopAnalyticsPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  vi.clearAllMocks();
  authState.user = {
    id: 'u-sa',
    roles: ['SERVICE_ADVISOR'],
    permissions: ['JOB_CARD_VIEW', 'QUOTE_CREATE', 'WARRANTY_VIEW', 'RECALL_VIEW', 'APPOINTMENT_VIEW'],
  };
  URL.createObjectURL = vi.fn(() => 'blob:mock-csv');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  api.getStaffWorkshopKpiReport.mockResolvedValue({
    fromDate: '2026-12-01T00:00:00+07:00',
    toDate: '2026-12-25T23:59:59+07:00',
    groupByApplied: 'DAY',
    generatedAt: '2026-12-25T10:00:00+07:00',
    qcQuality: {
      totalQcInspections: 20,
      passedQcInspections: 18,
      failedQcInspections: 2,
      firstTimeRightRate: 90,
    },
    capacityAndBottlenecks: {
      activeBays: 20,
      busyBays: 12,
      availableBays: 8,
      bayUtilizationRate: 60,
      waitingPartsJobCards: 2,
      waitingPartsPreDeliveryRequests: 1,
    },
    cycleTime: {
      completedJobCardsCount: 18,
      avgCycleTimeHours: 4.5,
    },
    financialReconciliation: {
      customerSettledRevenue: 45_000_000,
      totalOemClaimsCount: 3,
      totalOemClaimsAmount: 12_000_000,
      oemClaimsByStatus: {
        APPROVED: { count: 2, totalAmount: 9_000_000 },
        SUBMITTED: { count: 1, totalAmount: 3_000_000 },
      },
    },
    trend: [
      {
        bucketStart: '2026-12-24T00:00:00+07:00',
        bucketLabel: '2026-12-24',
        intakeJobCardsCount: 6,
        completedJobCardsCount: 5,
        qcPassedCount: 5,
        qcFailedCount: 0,
        customerSettledRevenue: 15_000_000,
      },
    ],
  });

  api.exportStaffWorkshopKpiCsv.mockResolvedValue({
    blob: new Blob(['csv-kpi'], { type: 'text/csv;charset=utf-8' }),
    filename: 'workshop-kpi-2026-12.csv',
  });

  api.getStaffWorkshopVehicleHistory.mockResolvedValue({
    items: [
      {
        jobCardId: 'jc-hist-1',
        jobCardCode: 'JC-2026-0099',
        vin: 'RL4BZ3CDX00000001',
        licensePlate: '51A-99999',
        vehicleModel: 'Mazda CX-5',
        customerName: 'Nguyễn Văn B',
        serviceType: 'GENERAL_REPAIR',
        status: 'WAITING_PARTS',
        receivedAt: '2026-12-24T08:00:00+07:00',
        promisedAt: '2026-12-25T17:00:00+07:00',
        handoverAt: null,
        cycleTimeMinutes: 150,
        bayCode: 'BAY-05',
        serviceAdvisorName: 'Trần Cố Vấn',
        technicianNames: ['Lê KTV'],
        customerAmount: 3_200_000,
        oemClaimAmount: 0,
        qcResult: null,
      },
    ],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  });

  api.exportStaffWorkshopVehicleHistoryCsv.mockResolvedValue({
    blob: new Blob(['csv-hist'], { type: 'text/csv;charset=utf-8' }),
    filename: 'workshop-vehicle-history.csv',
  });

  api.getStaffWorkshopSlaAlerts.mockResolvedValue({
    generatedAt: '2026-12-25T10:05:00+07:00',
    summary: {
      totalAlerts: 2,
      highSeverityCount: 1,
      mediumSeverityCount: 1,
      byType: {
        JOB_CARD_OVERDUE: 1,
        PRE_DELIVERY_WAITING_PARTS: 1,
      },
    },
    alerts: [
      {
        alertType: 'JOB_CARD_OVERDUE',
        severity: 'HIGH',
        referenceId: 'jc-overdue-1',
        referenceCode: 'JC-OVER-01',
        vin: 'RL4BZ3CDX00000001',
        status: 'IN_PROGRESS',
        detectedSince: '2026-12-24T17:00:00+07:00',
        overdueHours: 14,
        reason: 'Quá giờ hẹn giao khách 14 giờ',
      },
      {
        alertType: 'PRE_DELIVERY_WAITING_PARTS',
        severity: 'MEDIUM',
        referenceId: 'req-pre-1',
        referenceCode: 'REQ-PRE-01',
        vin: 'RL4BZ3CDX00000002',
        status: 'WAITING_PARTS',
        detectedSince: '2026-12-24T12:00:00+07:00',
        overdueHours: 22,
        reason: 'Thiếu phim cách nhiệt 3M',
      },
    ],
  });
});

afterEach(() => {
  cleanup();
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  vi.restoreAllMocks();
});

describe('WorkshopAnalyticsPage', () => {
  it('hiển thị KPI, xu hướng, OEM claims và xuất CSV KPI', async () => {
    renderPage();

    expect(await screen.findByText('90.0%')).toBeTruthy();
    expect(screen.getByText('60.0%')).toBeTruthy();
    expect(screen.getByText('4.5 giờ')).toBeTruthy();
    expect(screen.getByText('2026-12-24')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Xuất CSV KPI/i }));
    await waitFor(() => expect(api.exportStaffWorkshopKpiCsv).toHaveBeenCalledWith({ groupBy: 'AUTO' }));
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('chuyển tab Nhật ký xe, lọc trạng thái WAITING_PARTS và xuất CSV nhật ký', async () => {
    renderPage();
    await screen.findByText('90.0%');

    fireEvent.click(screen.getByRole('button', { name: 'Nhật ký xe trong xưởng' }));
    expect(await screen.findByText('JC-2026-0099')).toBeTruthy();
    expect(screen.getAllByText('Chờ phụ tùng').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc trạng thái nhật ký xe' }));
    fireEvent.click(screen.getByRole('option', { name: 'Chờ phụ tùng' }));
    await waitFor(() =>
      expect(api.getStaffWorkshopVehicleHistory).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'WAITING_PARTS', page: 0, size: 20 }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: /Xuất CSV Nhật ký/i }));
    await waitFor(() =>
      expect(api.exportStaffWorkshopVehicleHistoryCsv).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'WAITING_PARTS' }),
      ),
    );
  });

  it('mở tab Cảnh báo SLA theo query param, lọc mức HIGH và giữ deep-link xử lý', async () => {
    renderPage('/staff/service/analytics?tab=sla');

    expect(await screen.findByText('JC-OVER-01')).toBeTruthy();
    expect(screen.getByText('REQ-PRE-01')).toBeTruthy();

    fireEvent.click(screen.getByRole('combobox', { name: 'Lọc mức độ cảnh báo SLA' }));
    fireEvent.click(screen.getByRole('option', { name: 'Cao (HIGH)' }));

    expect(screen.getByText('JC-OVER-01')).toBeTruthy();
    expect(screen.queryByText('REQ-PRE-01')).toBeNull();

    const actionLink = screen.getByRole('link', { name: /Mở xử lý/i });
    expect(actionLink.getAttribute('href')).toBe('/staff/service/job-cards/jc-overdue-1');
  });

  it('không nhân 100 các tỷ lệ KPI trong khoảng (0, 1] từ BE thang 0–100 (HIGH-4)', async () => {
    api.getStaffWorkshopKpiReport.mockResolvedValueOnce({
      fromDate: '2026-12-01T00:00:00+07:00',
      toDate: '2026-12-25T23:59:59+07:00',
      groupByApplied: 'DAY',
      generatedAt: '2026-12-25T10:00:00+07:00',
      qcQuality: {
        totalQcInspections: 200,
        passedQcInspections: 1,
        failedQcInspections: 199,
        firstTimeRightRate: 0.5,
      },
      capacityAndBottlenecks: {
        activeBays: 100,
        busyBays: 1,
        availableBays: 99,
        bayUtilizationRate: 1,
        waitingPartsJobCards: 0,
        waitingPartsPreDeliveryRequests: 0,
      },
      cycleTime: { completedJobCardsCount: 1, avgCycleTimeHours: 1.2 },
      financialReconciliation: {
        customerSettledRevenue: 0,
        totalOemClaimsCount: 0,
        totalOemClaimsAmount: 0,
        oemClaimsByStatus: {},
      },
      trend: [],
    });

    renderPage();
    expect(await screen.findByText('0.5%')).toBeTruthy();
    expect(screen.getByText('1.0%')).toBeTruthy();
  });

  it('ẩn deep-link SLA Job Card khi role không có JOB_CARD_VIEW (Medium #5)', async () => {
    authState.user = {
      id: 'u-sysadmin',
      roles: ['SYSTEM_ADMIN'],
      permissions: ['USER_MANAGE', 'REPORT_VIEW', 'WARRANTY_VIEW'],
    };
    renderPage('/staff/service/analytics?tab=sla');
    expect(await screen.findByText('JC-OVER-01')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Mở xử lý/i })?.getAttribute('href')).not.toBe(
      '/staff/service/job-cards/jc-overdue-1',
    );
  });
});
