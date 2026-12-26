/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { StaffJobCard } from '@mekong/api-client';
import { KanbanPage } from '../KanbanPage';

const api = vi.hoisted(() => ({
  listStaffJobCards: vi.fn(),
  getStaffServiceBays: vi.fn(),
  getStaffVehicle: vi.fn(),
  listStaffTechnicians: vi.fn(),
  listStaffTechnicianTasks: vi.fn(),
  listStaffInspectionPackages: vi.fn().mockResolvedValue([]),
  listStaffInspectionGroups: vi.fn().mockResolvedValue([]),
  updateStaffJobCardStatus: vi.fn(),
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      username: 'foreman.qc',
      displayName: 'Nguyễn Văn An',
      roles: ['FOREMAN_QC'],
      permissions: ['JOB_CARD_ASSIGN'],
    },
    logout: vi.fn(),
    login: vi.fn(),
  }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function job(overrides: Partial<StaffJobCard> & Pick<StaffJobCard, 'id' | 'jobCardNumber'>): StaffJobCard {
  return {
    vin: `VIN-${overrides.id}`,
    customerId: 'cust-1',
    serviceType: 'PERIODIC_MAINTENANCE',
    status: 'IN_PROGRESS',
    createdAt: '2026-12-15T08:00:00+07:00',
    ...overrides,
  };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/staff/service/kanban']}>
        <Routes>
          <Route path="/staff/service/kanban" element={<KanbanPage />} />
          <Route path="/staff/service/job-cards/:id" element={<div>Trang Job Card</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('KanbanPage — bảng vận hành thu gọn Hoàn tất', () => {
  beforeEach(() => {
    api.getStaffServiceBays.mockResolvedValue([]);
    api.getStaffVehicle.mockImplementation((vin: string) =>
      Promise.resolve({ vin, licensePlate: `51A-${vin.slice(-2)}`, model: 'Vios' }),
    );
    api.listStaffTechnicians.mockResolvedValue([]);
    api.listStaffTechnicianTasks.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('ẩn thẻ Hoàn tất khỏi board, chỉ mở 5 thẻ gần nhất và xem tất cả trong drawer', async () => {
    const doneJobs = Array.from({ length: 7 }, (_, index) =>
      job({
        id: `done-${index + 1}`,
        jobCardNumber: `JC-DONE-${index + 1}`,
        status: 'COMPLETED',
        endTime: `2026-12-${String(10 + index).padStart(2, '0')}T10:00:00+07:00`,
      }),
    );
    api.listStaffJobCards.mockResolvedValue([
      job({ id: 'active-1', jobCardNumber: 'JC-ACTIVE', status: 'IN_PROGRESS' }),
      ...doneJobs,
    ]);

    renderPage();

    expect(await screen.findByText('JC-ACTIVE')).toBeTruthy();
    expect(screen.queryByText('JC-DONE-1')).toBeNull();
    expect(screen.getByText('Hoàn tất')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xem tất cả (7)' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất/ }));
    expect(await screen.findByText('JC-DONE-7')).toBeTruthy();
    expect(screen.getByText('JC-DONE-3')).toBeTruthy();
    expect(screen.queryByText('JC-DONE-2')).toBeNull();
    expect(screen.getByRole('button', { name: 'Xem thêm 2 thẻ hoàn tất' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả (7)' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Job Card hoàn tất');
    expect(dialog.querySelectorAll('li')).toHaveLength(7);

    fireEvent.change(screen.getByPlaceholderText('Tìm mã lệnh, VIN, cố vấn/KTV…'), {
      target: { value: 'JC-DONE-2' },
    });
    expect(dialog.querySelectorAll('li')).toHaveLength(1);
    expect(dialog.textContent).toContain('JC-DONE-2');
  });

  it('lọc bảng theo Hôm nay, Sắp trễ và Của tôi', async () => {
    api.listStaffJobCards.mockResolvedValue([
      job({
        id: 'now-1',
        jobCardNumber: 'JC-NOW',
        status: 'IN_PROGRESS',
        promisedAt: new Date().toISOString(),
        technicianNames: ['Nguyễn Văn An'],
      }),
      job({
        id: 'later-1',
        jobCardNumber: 'JC-LATER',
        status: 'INTAKE',
        promisedAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        advisorName: 'Cố vấn khác',
      }),
    ]);

    renderPage();
    expect(await screen.findByText('JC-NOW')).toBeTruthy();
    expect(screen.getByText('JC-LATER')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Hôm nay/ }));
    expect(screen.getByText('JC-NOW')).toBeTruthy();
    expect(screen.queryByText('JC-LATER')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Của tôi/ }));
    expect(screen.getByText('JC-NOW')).toBeTruthy();
    expect(screen.queryByText('JC-LATER')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Sắp trễ/ }));
    expect(screen.getByText('JC-NOW')).toBeTruthy();
    expect(screen.queryByText('JC-LATER')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tất cả' }));
    await waitFor(() => expect(screen.getByText('JC-LATER')).toBeTruthy());
  });

  it('một ô tìm kiếm và lọc Gấp dùng chung lọc mọi cột, hiển thị số khớp từng cột', async () => {
    api.listStaffJobCards.mockResolvedValue([
      job({
        id: 'col-a',
        jobCardNumber: 'JC-COL-A',
        vin: 'RL4BZ3CDX00000001',
        status: 'IN_PROGRESS',
        promisedAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      }),
      job({
        id: 'col-b',
        jobCardNumber: 'JC-COL-B',
        vin: 'RL4BZ3CDX00000002',
        status: 'INTAKE',
        promisedAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
      }),
    ]);

    renderPage();
    expect(await screen.findByText('JC-COL-A')).toBeTruthy();
    expect(screen.getByText('JC-COL-B')).toBeTruthy();

    const searchInput = screen.getByLabelText('Tìm kiếm trên bảng điều phối');
    expect(screen.getAllByLabelText('Tìm kiếm trên bảng điều phối')).toHaveLength(1);

    fireEvent.change(searchInput, { target: { value: '00000001' } });
    expect(screen.getByText('JC-COL-A')).toBeTruthy();
    expect(screen.queryByText('JC-COL-B')).toBeNull();
    expect(screen.getByText('1/1')).toBeTruthy();
    expect(screen.getByText('0/1')).toBeTruthy();

    fireEvent.change(searchInput, { target: { value: 'khong-ton-tai' } });
    expect(screen.queryByText('JC-COL-A')).toBeNull();
    expect(screen.queryByText('JC-COL-B')).toBeNull();
    expect(screen.getAllByText('Không có thẻ khớp tìm kiếm.')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm trên bảng' }));
    expect(screen.getByText('JC-COL-A')).toBeTruthy();
    expect(screen.getByText('JC-COL-B')).toBeTruthy();

    const urgentButtons = screen.getAllByRole('button', { name: 'Chỉ thẻ Gấp trên bảng' });
    expect(urgentButtons).toHaveLength(1);
    fireEvent.click(urgentButtons[0]);
    expect(urgentButtons[0].getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('JC-COL-A')).toBeTruthy();
    expect(screen.queryByText('JC-COL-B')).toBeNull();
    expect(screen.getByText('1/1')).toBeTruthy();
    expect(screen.getByText('0/1')).toBeTruthy();

    fireEvent.click(urgentButtons[0]);
    expect(urgentButtons[0].getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('JC-COL-A')).toBeTruthy();
    expect(screen.getByText('JC-COL-B')).toBeTruthy();
  });

  it('hiển thị cột Chờ phụ tùng (WAITING_PARTS) và cho kéo hai chiều với Đang thi công khi đã điều phối', async () => {
    const waitingJob = job({
      id: 'wait-1',
      jobCardNumber: 'JC-WAIT-1',
      status: 'WAITING_PARTS',
      bayNumber: 'BAY-01',
      technicianNames: ['Nguyễn Văn An'],
    });
    const workingJob = job({ id: 'work-1', jobCardNumber: 'JC-WORK-1', status: 'IN_PROGRESS' });
    api.listStaffJobCards.mockResolvedValue([waitingJob, workingJob]);
    api.updateStaffJobCardStatus.mockResolvedValue({ ...waitingJob, status: 'IN_PROGRESS' });

    renderPage();
    expect(await screen.findByText('JC-WAIT-1')).toBeTruthy();
    expect(screen.getByText('JC-WORK-1')).toBeTruthy();

    const waitingCol = document.querySelector('[data-kanban-column="waiting_parts"]') as HTMLElement;
    const workingCol = document.querySelector('[data-kanban-column="working"]') as HTMLElement;
    expect(waitingCol).toBeTruthy();
    expect(workingCol).toBeTruthy();

    fireEvent.drop(workingCol, {
      dataTransfer: { getData: () => 'wait-1' },
    });
    await waitFor(() => expect(api.updateStaffJobCardStatus).toHaveBeenCalledWith('wait-1', 'IN_PROGRESS'));

    api.updateStaffJobCardStatus.mockResolvedValueOnce({ ...workingJob, status: 'WAITING_PARTS' });
    fireEvent.drop(waitingCol, {
      dataTransfer: { getData: () => 'work-1' },
    });
    await waitFor(() => expect(api.updateStaffJobCardStatus).toHaveBeenCalledWith('work-1', 'WAITING_PARTS'));
  });

  it('chặn kéo WAITING_PARTS -> IN_PROGRESS khi chưa phân khoang/KTV (tránh 409 DISPATCH_REQUIRED)', async () => {
    const undispatchedWaiting = job({
      id: 'wait-unassigned',
      jobCardNumber: 'JC-WAIT-UNASSIGNED',
      status: 'WAITING_PARTS',
    });
    api.listStaffJobCards.mockResolvedValue([undispatchedWaiting]);

    renderPage();
    expect(await screen.findByText('JC-WAIT-UNASSIGNED')).toBeTruthy();

    const workingCol = document.querySelector('[data-kanban-column="working"]') as HTMLElement;
    fireEvent.drop(workingCol, {
      dataTransfer: { getData: () => 'wait-unassigned' },
    });

    expect(
      await screen.findByText(/chưa phân khoang\/KTV — mở Job Card phân công trước khi bắt đầu thi công/i),
    ).toBeTruthy();
    expect(api.updateStaffJobCardStatus).not.toHaveBeenCalled();
  });
});
