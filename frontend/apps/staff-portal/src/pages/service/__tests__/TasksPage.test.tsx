/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { StaffJobCard, StaffJobTask, StaffListPage } from '@mekong/api-client';
import { TasksPage } from '../TasksPage';

const api = vi.hoisted(() => ({
  listStaffTechnicianTasksPage: vi.fn(),
  listStaffJobCards: vi.fn(),
  getStaffVehicle: vi.fn(),
  updateStaffJobTaskStatus: vi.fn(),
  updateStaffJobCardTask: vi.fn(),
  getStaffJobCard: vi.fn(),
  describeWorkshopError: vi.fn((error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
  ),
}));

vi.mock('@mekong/auth', () => ({
  useAuth: () => ({
    user: { id: 'tech-user', fullName: 'KTV A', roles: ['TECHNICIAN'], permissions: [] },
  }),
}));

vi.mock('@mekong/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mekong/api-client')>();
  return { ...actual, ...api };
});

function job(id: string, jobCardNumber: string, status = 'IN_PROGRESS'): StaffJobCard {
  return {
    id,
    jobCardNumber,
    vin: `VIN${id.padEnd(14, '0')}`,
    customerId: 'cust-1',
    serviceType: 'PERIODIC_MAINTENANCE',
    status,
    vehicleModel: 'CX-5',
    createdAt: '2026-12-15T08:00:00+07:00',
  };
}

function task(id: string, overrides: Partial<StaffJobTask> = {}): StaffJobTask {
  return {
    id,
    jobCardId: 'job-1',
    taskName: `Hạng mục ${id}`,
    standardLaborHours: 1,
    hourlyRate: 200_000,
    status: 'DISPATCHED',
    taskType: 'MAINTENANCE',
    approvalStatus: 'NOT_REQUIRED',
    technicianName: 'KTV A',
    bayNumber: 'BAY-6',
    jobCardNumber: 'JC-T-01',
    vin: 'VIN0000000000001',
    vehicleModel: 'CX-5',
    ...overrides,
  };
}

function page(data: StaffJobTask[], pageNumber: number): StaffListPage<StaffJobTask> {
  return { data, meta: { total: 120, page: pageNumber, pageSize: 50, totalPages: 3 } };
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={['/staff/service/tasks']}>
      <QueryClientProvider client={client}>
        <TasksPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  api.listStaffTechnicianTasksPage.mockReset().mockImplementation(async (params: { page?: number }) =>
    page(
      params.page === 1
        ? [task('task-page-2', { jobCardId: 'job-2', taskName: 'Cân chỉnh thước lái', jobCardNumber: 'JC-T-02' })]
        : [
            task('task-1', { jobCardId: 'job-1', taskName: 'Thay dầu', jobCardNumber: 'JC-T-01' }),
            task('task-2', {
              jobCardId: 'job-2',
              taskName: 'Kiểm tra phanh',
              status: 'IN_PROGRESS',
              jobCardNumber: 'JC-T-02',
            }),
          ],
      params.page ?? 0,
    ),
  );
  api.listStaffJobCards.mockReset().mockResolvedValue([job('job-1', 'JC-T-01'), job('job-2', 'JC-T-02')]);
  api.getStaffVehicle.mockReset().mockResolvedValue({ model: 'CX-5' });
  api.getStaffJobCard.mockReset().mockResolvedValue(job('job-1', 'JC-T-01', 'IN_PROGRESS'));
  api.updateStaffJobTaskStatus.mockReset();
  api.updateStaffJobCardTask.mockReset();
});

afterEach(cleanup);

describe('Việc của tôi — phân trang/lọc & cập nhật task (FE-WS-03)', () => {
  it('gửi params phân trang/lọc xuống API và đọc meta từ header', async () => {
    renderPage();

    expect(await screen.findByText('Trang 1/3 · 120 hạng mục')).toBeTruthy();
    expect(api.listStaffTechnicianTasksPage).toHaveBeenCalledWith({
      page: 0,
      size: 50,
      fromDate: undefined,
      toDate: undefined,
      includeHistorical: false,
      includeFinished: true,
    });
    expect((await screen.findAllByText(/CX-5/)).length).toBe(2);
    expect(screen.getAllByText(/JC-T-01/).length).toBeGreaterThan(0);
    // BE đã enrichment Job Card/VIN/model vào task DTO: FE không gọi danh sách Job Card N+1.
    expect(api.listStaffJobCards).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Trang sau/i }));
    expect(await screen.findByText('Trang 2/3 · 120 hạng mục')).toBeTruthy();
    await waitFor(() =>
      expect(api.listStaffTechnicianTasksPage).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, size: 50 }),
      ),
    );
    expect(await screen.findByText('Cân chỉnh thước lái')).toBeTruthy();

    fireEvent.click(screen.getByLabelText(/Từ ngày/i));
    fireEvent.click(await screen.findByLabelText('Tháng'));
    fireEvent.click(screen.getByRole('option', { name: 'Tháng 12' }));
    fireEvent.click(screen.getByLabelText('Năm'));
    fireEvent.click(screen.getByRole('option', { name: '2026' }));
    fireEvent.click(screen.getByRole('button', { name: /01\/12\/2026/ }));
    await waitFor(() =>
      expect(api.listStaffTechnicianTasksPage).toHaveBeenCalledWith(
        expect.objectContaining({ page: 0, fromDate: '2026-12-01' }),
      ),
    );

    fireEvent.click(screen.getByLabelText(/Gồm lịch sử/i));
    await waitFor(() =>
      expect(api.listStaffTechnicianTasksPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 0, fromDate: '2026-12-01', includeHistorical: true }),
      ),
    );
  });

  it('cập nhật task trả về vào cache, chống double-submit và chỉ refetch đúng Job Card liên quan', async () => {
    let resolveUpdate: (value: StaffJobTask) => void = () => undefined;
    api.updateStaffJobTaskStatus.mockImplementationOnce(
      () =>
        new Promise<StaffJobTask>((resolve) => {
          resolveUpdate = resolve;
        }),
    );
    renderPage();

    expect(await screen.findByText('Thay dầu')).toBeTruthy();
    const startButton = screen.getByRole('button', { name: 'Bắt đầu' });
    fireEvent.click(startButton);

    await waitFor(() => expect(api.updateStaffJobTaskStatus).toHaveBeenCalledTimes(1));
    expect(api.updateStaffJobTaskStatus).toHaveBeenCalledWith('job-1', 'task-1', 'IN_PROGRESS');
    const pendingButton = await screen.findByRole('button', { name: /Đang lưu…/i });
    expect(pendingButton).toHaveProperty('disabled', true);
    fireEvent.click(pendingButton);
    expect(api.updateStaffJobTaskStatus).toHaveBeenCalledTimes(1);

    resolveUpdate(task('task-1', { status: 'IN_PROGRESS', jobCardId: 'job-1', taskName: 'Thay dầu' }));
    expect(await screen.findByText(/Đã cập nhật "Thay dầu"/)).toBeTruthy();
    await waitFor(() => expect(api.getStaffJobCard).toHaveBeenCalledWith('job-1'));
    expect((await screen.findAllByRole('button', { name: 'Tạm dừng' })).length).toBe(2);
    // Không invalidate/refetch lại danh sách task toàn cục sau khi đã cập nhật cache.
    expect(api.listStaffTechnicianTasksPage).toHaveBeenCalledTimes(1);
  });

  it('tab Hoàn thành gọi API lịch sử với status FINISHED thay vì lọc rỗng ở client', async () => {
    renderPage();
    expect(await screen.findByText('Thay dầu')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Hoàn thành/ })[0]);
    await waitFor(() =>
      expect(api.listStaffTechnicianTasksPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 0, status: 'FINISHED', includeFinished: true }),
      ),
    );
    expect(api.getStaffVehicle).not.toHaveBeenCalled();
  });

  it('lỗi cập nhật task hiển thị thông báo nghiệp vụ và mở khóa nút sau khi kết thúc', async () => {
    api.updateStaffJobTaskStatus.mockRejectedValueOnce(new Error('KTV không có quyền cập nhật hạng mục này'));
    renderPage();

    expect(await screen.findByText('Thay dầu')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }));

    expect(await screen.findByText('KTV không có quyền cập nhật hạng mục này')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Bắt đầu' })).toHaveProperty('disabled', false),
    );
  });

  it('hiển thị khoang, giờ ước tính, mốc bắt đầu/kết thúc và link checklist kiểm tra', async () => {
    api.listStaffTechnicianTasksPage.mockResolvedValue({
      data: [
        task('task-done', {
          status: 'FINISHED',
          standardLaborHours: 1.5,
          bayNumber: 'BAY-9',
          startedAt: '2026-12-15T08:30:00+07:00',
          finishedAt: '2026-12-15T10:15:00+07:00',
        }),
      ],
      meta: { total: 1, page: 0, pageSize: 50, totalPages: 1 },
    });
    renderPage();

    expect(await screen.findByText('Hạng mục task-done')).toBeTruthy();
    expect(screen.getByText(/Khoang BAY-9/)).toBeTruthy();
    expect(screen.getByText(/Ước tính 1.5 giờ/)).toBeTruthy();
    expect(screen.getByText(/Bắt đầu/)).toBeTruthy();
    expect(screen.getByText(/Kết thúc/)).toBeTruthy();

    const checklist = screen.getByRole('link', { name: /Mở checklist kiểm tra/i });
    expect(checklist.getAttribute('href')).toBe('/staff/service/job-cards/job-1#inspection-flow');
  });

  it('lưu ghi chú kết quả qua PATCH notes và cập nhật lại thẻ', async () => {
    api.listStaffTechnicianTasksPage.mockResolvedValue({
      data: [task('task-1', { jobCardId: 'job-1', taskName: 'Thay dầu' })],
      meta: { total: 1, page: 0, pageSize: 50, totalPages: 1 },
    });
    api.updateStaffJobCardTask.mockResolvedValue(
      task('task-1', { jobCardId: 'job-1', taskName: 'Thay dầu', notes: 'Đã thay 4L dầu 5W-30' }),
    );
    renderPage();

    expect(await screen.findByText('Thay dầu')).toBeTruthy();
    expect(screen.queryByLabelText('Ghi chú kết quả')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Ghi chú kết quả/i }));
    const notes = screen.getByLabelText('Ghi chú kết quả');
    fireEvent.change(notes, { target: { value: 'Đã thay 4L dầu 5W-30' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu ghi chú/i }));

    await waitFor(() =>
      expect(api.updateStaffJobCardTask).toHaveBeenCalledWith('job-1', 'task-1', {
        notes: 'Đã thay 4L dầu 5W-30',
      }),
    );
    expect(await screen.findByText(/Đã lưu ghi chú cho "Thay dầu"/)).toBeTruthy();
  });

  it('lỗi lưu ghi chú hiển thị thông báo nghiệp vụ từ BE', async () => {
    api.listStaffTechnicianTasksPage.mockResolvedValue({
      data: [task('task-1', { jobCardId: 'job-1', taskName: 'Thay dầu' })],
      meta: { total: 1, page: 0, pageSize: 50, totalPages: 1 },
    });
    api.updateStaffJobCardTask.mockRejectedValue(new Error('KTV chỉ được sửa ghi chú hạng mục của mình'));
    renderPage();

    expect(await screen.findByText('Thay dầu')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Ghi chú kết quả/i }));
    fireEvent.change(screen.getByLabelText('Ghi chú kết quả'), { target: { value: 'Ghi chú thử' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu ghi chú/i }));

    expect(await screen.findByText('KTV chỉ được sửa ghi chú hạng mục của mình')).toBeTruthy();
  });
});
