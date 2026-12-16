/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { StaffJobCard, StaffJobTask, StaffTechnician } from '@mekong/api-client';
import { KanbanPage } from '../KanbanPage';

const api = vi.hoisted(() => ({
  listStaffJobCards: vi.fn(),
  getStaffServiceBays: vi.fn(),
  getStaffVehicle: vi.fn(),
  listStaffTechnicians: vi.fn(),
  listStaffTechnicianTasks: vi.fn(),
  listStaffInspectionPackages: vi.fn().mockResolvedValue([]),
  listStaffInspectionGroups: vi.fn().mockResolvedValue([]),
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      fullName: 'Quản đốc',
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

function job(id: string, jobCardNumber: string): StaffJobCard {
  return {
    id,
    jobCardNumber,
    vin: `VIN-${id}`,
    customerId: 'cust-1',
    serviceType: 'PERIODIC_MAINTENANCE',
    status: 'IN_PROGRESS',
    createdAt: '2026-12-15T08:00:00+07:00',
  };
}

function task(overrides: Partial<StaffJobTask>): StaffJobTask {
  return {
    id: 'task-1',
    jobCardId: 'job-1',
    taskName: 'Thay dầu động cơ',
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'IN_PROGRESS',
    ...overrides,
  };
}

function technician(overrides: Partial<StaffTechnician>): StaffTechnician {
  return {
    id: 'tech-1',
    fullName: 'Nguyễn Văn An',
    roleCode: 'TECHNICIAN',
    status: 'BUSY',
    ...overrides,
  };
}

async function openTechnicianPanel() {
  const bubble = await screen.findByRole('button', { name: /Mở bảng kỹ thuật viên/ });
  fireEvent.click(bubble);
  return screen.findByRole('dialog', { name: 'Bảng kỹ thuật viên' });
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

describe('KanbanPage — bảng tải kỹ thuật viên', () => {
  beforeEach(() => {
    api.listStaffJobCards.mockResolvedValue([job('job-1', 'JC-001'), job('job-2', 'JC-002')]);
    api.getStaffServiceBays.mockResolvedValue([]);
    api.getStaffVehicle.mockResolvedValue({ vin: 'VIN-job-1', licensePlate: '51A-111.11', model: 'Tucson' });
    api.listStaffTechnicians.mockResolvedValue([
      technician({ id: 'tech-1', fullName: 'Nguyễn Văn An', status: 'BUSY' }),
      technician({ id: 'tech-2', fullName: 'Trần Thị Bích', status: 'AVAILABLE' }),
      technician({ id: 'tech-3', fullName: 'Lê Quốc Cường', status: 'BUSY' }),
    ]);
    api.listStaffTechnicianTasks.mockResolvedValue([
      task({
        id: 'task-1',
        jobCardId: 'job-1',
        technicianId: 'tech-1',
        taskName: 'Thay dầu động cơ',
        standardLaborHours: 5,
        status: 'IN_PROGRESS',
        bayNumber: 'BAY-01',
      }),
      task({
        id: 'task-2',
        jobCardId: 'job-2',
        technicianId: 'tech-1',
        taskName: 'Kiểm tra phanh',
        standardLaborHours: 4,
        status: 'DISPATCHED',
        bayNumber: 'BAY-02',
      }),
      task({
        id: 'task-3',
        jobCardId: 'job-2',
        technicianId: 'tech-3',
        taskName: 'Vệ sinh kim phun',
        standardLaborHours: 2,
        status: 'PAUSED',
      }),
    ]);
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it('ẩn bảng sau bong bóng nổi và chỉ mở khi bấm bong bóng', async () => {
    renderPage();

    const bubble = await screen.findByRole('button', { name: /Mở bảng kỹ thuật viên/ });
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(bubble.getAttribute('aria-label')).toContain('3 KTV'));

    fireEvent.click(bubble);
    expect(await screen.findByRole('dialog', { name: 'Bảng kỹ thuật viên' })).toBeTruthy();
    expect(await screen.findByText('Nguyễn Văn An')).toBeTruthy();
    expect(screen.getByText('Trần Thị Bích')).toBeTruthy();
    expect(screen.getAllByText('Quá tải').length).toBeGreaterThan(0);
    expect(screen.getByText('9 / 8 giờ')).toBeTruthy();
    expect(api.listStaffTechnicianTasks).toHaveBeenCalledWith({ size: 200 });

    fireEvent.click(screen.getByRole('button', { name: 'Đóng bảng kỹ thuật viên' }));
    expect(screen.getByRole('dialog').getAttribute('data-closing')).toBe('true');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('đóng bảng bằng Escape và kéo bong bóng không mở bảng', async () => {
    renderPage();
    const bubble = await screen.findByRole('button', { name: /Mở bảng kỹ thuật viên/ });

    fireEvent.pointerDown(bubble, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(bubble, { pointerId: 1, pointerType: 'mouse', clientX: 160, clientY: 140 });
    fireEvent.pointerUp(bubble, { pointerId: 1, pointerType: 'mouse', clientX: 160, clientY: 140 });
    fireEvent.click(bubble);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(window.localStorage.getItem('mekong.workshop.techBubble.v1')).not.toBeNull();

    fireEvent.click(bubble);
    await screen.findByRole('dialog', { name: 'Bảng kỹ thuật viên' });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog').getAttribute('data-closing')).toBe('true');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('kéo thả tự bám cạnh gần nhất và không vượt topbar hoặc sidebar', async () => {
    const header = document.createElement('div');
    header.setAttribute('data-staff-header', 'true');
    const headerRect = {
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 1024,
      bottom: 60,
      width: 1024,
      height: 60,
      toJSON: () => ({}),
    } as DOMRect;
    header.getBoundingClientRect = () => headerRect;
    const sidebar = document.createElement('div');
    sidebar.setAttribute('data-staff-sidebar', 'true');
    const sidebarRect = {
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 248,
      bottom: 768,
      width: 248,
      height: 768,
      toJSON: () => ({}),
    } as DOMRect;
    sidebar.getBoundingClientRect = () => sidebarRect;
    document.body.append(header, sidebar);
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1009 });

    try {
      renderPage();
      const bubble = await screen.findByRole('button', { name: /Mở bảng kỹ thuật viên/ });
      const drag = (deltaX: number, deltaY: number, pointerId: number) => {
        fireEvent.pointerDown(bubble, { pointerId, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(bubble, {
          pointerId,
          pointerType: 'mouse',
          clientX: 100 + deltaX,
          clientY: 100 + deltaY,
        });
        fireEvent.pointerUp(bubble, {
          pointerId,
          pointerType: 'mouse',
          clientX: 100 + deltaX,
          clientY: 100 + deltaY,
        });
      };

      drag(0, -10, 11);
      expect(JSON.parse(window.localStorage.getItem('mekong.workshop.techBubble.v1') ?? '{}')).toEqual({
        x: 260,
        y: 72,
      });

      drag(580, 358, 12);
      expect(JSON.parse(window.localStorage.getItem('mekong.workshop.techBubble.v1') ?? '{}')).toEqual({
        x: 941,
        y: 358,
      });
    } finally {
      delete (document.documentElement as unknown as { clientWidth?: number }).clientWidth;
      header.remove();
      sidebar.remove();
    }
  });

  it('bóng mờ đi sau 5 giây không đụng và sáng lại khi tương tác', async () => {
    renderPage();
    const bubble = await screen.findByRole('button', { name: /Mở bảng kỹ thuật viên/ });
    expect(bubble.className).not.toContain('opacity-50');

    vi.useFakeTimers();
    try {
      fireEvent.pointerMove(bubble, { pointerId: 21, pointerType: 'mouse', clientX: 20, clientY: 20 });
      act(() => {
        vi.advanceTimersByTime(4999);
      });
      expect(bubble.className).not.toContain('opacity-50');
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(bubble.className).toContain('opacity-50');

      fireEvent.pointerEnter(bubble);
      expect(bubble.className).not.toContain('opacity-50');
    } finally {
      vi.useRealTimers();
    }
  });

  it('lọc KTV vượt 8 giờ và tìm theo số lệnh', async () => {
    renderPage();
    await openTechnicianPanel();
    await screen.findByText('Nguyễn Văn An');

    fireEvent.click(screen.getByRole('button', { name: /Vượt 8 giờ/ }));
    expect(screen.getByText('Nguyễn Văn An')).toBeTruthy();
    expect(screen.queryByText('Trần Thị Bích')).toBeNull();
    expect(screen.queryByText('Lê Quốc Cường')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Tất cả\s*3/ }));
    fireEvent.change(screen.getByPlaceholderText('Tìm KTV, hạng mục, số lệnh…'), {
      target: { value: 'JC-002' },
    });
    expect(screen.getByText('Nguyễn Văn An')).toBeTruthy();
    expect(screen.getByText('Lê Quốc Cường')).toBeTruthy();
    expect(screen.queryByText('Trần Thị Bích')).toBeNull();
  });

  it('mở rộng dòng để xem việc đang giữ và mở Job Card', async () => {
    renderPage();
    await openTechnicianPanel();
    await screen.findByText('Nguyễn Văn An');

    const expandButtons = screen.getAllByRole('button', { name: /Xem việc/ });
    fireEvent.click(expandButtons[0]);

    expect(await screen.findByText('Việc đang giữ · 2 hạng mục · 9 giờ công')).toBeTruthy();
    expect(screen.getByText('Vượt tải ca 8 giờ — cân nhắc chia việc.')).toBeTruthy();
    expect(screen.getByText('Khoang BAY-01')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Mở Job Card' })[0]);
    await waitFor(() => expect(screen.getByText('Trang Job Card')).toBeTruthy());
  });

  it('phân trang khi có nhiều kỹ thuật viên và giữ đúng số dòng mỗi trang', async () => {
    api.listStaffTechnicians.mockResolvedValue(
      Array.from({ length: 25 }, (_, index) =>
        technician({
          id: `tech-${index + 1}`,
          fullName: `KTV ${String(index + 1).padStart(2, '0')}`,
          status: index % 2 === 0 ? 'BUSY' : 'AVAILABLE',
        }),
      ),
    );
    renderPage();
    await openTechnicianPanel();
    await screen.findByText('KTV 01');

    expect(screen.getByText('Hiển thị 1–10 / 25 KTV')).toBeTruthy();
    expect(screen.getByText('Trang 1/3')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Xem việc/ })).toHaveLength(10);
    expect(screen.queryByText('KTV 11')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sau' }));
    expect(screen.getByText('Trang 2/3')).toBeTruthy();
    expect(screen.getByText('KTV 11')).toBeTruthy();
    expect(screen.queryByText('KTV 01')).toBeNull();

    fireEvent.click(screen.getByRole('combobox', { name: 'Số dòng mỗi trang' }));
    fireEvent.click(screen.getByRole('option', { name: '20' }));
    expect(screen.getByText('Trang 1/2')).toBeTruthy();
    expect(screen.getByText('Hiển thị 1–20 / 25 KTV')).toBeTruthy();
  });
});
