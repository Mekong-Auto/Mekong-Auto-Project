import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, ChevronLeft, ChevronRight, ListChecks, Pause, Play, RefreshCw } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  describeWorkshopError,
  getStaffJobCard,
  listStaffTechnicianTasksPage,
  updateStaffJobTaskStatus,
  type StaffJobCard,
  type StaffJobTask,
  type StaffListPage,
} from '@mekong/api-client';
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput, Segmented, formatDateTime } from '@mekong/ui';
import { DatePicker } from '../../shared/components/date-picker';
import { statusOf } from '../../shared/lib/status';
import { FilterBar } from '../../shared/components/filter-bar';
import { isTechnicianRole } from '../../shared/lib/roles';
import { TechnicianTaskNotes } from '../../features/service/components/TechnicianTaskNotes';
import { cn } from '@mekong/ui';

type Filter = 'ALL' | 'WORKING' | 'TODO' | 'DONE';

const IN_FILTER: Record<Filter, string[] | null> = {
  ALL: null,
  WORKING: ['IN_PROGRESS', 'PAUSED'],
  TODO: ['PENDING', 'DISPATCHED'],
  DONE: ['FINISHED'],
};

const PAGE_SIZE = 50;

export function TasksPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Cập nhật tiến độ hạng mục là việc của KTV; quản đốc/cố vấn chỉ theo dõi.
  const canExecute = isTechnicianRole(user?.roles);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [includeHistorical, setIncludeHistorical] = useState(false);
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const taskParams = useMemo(
    () => ({
      page,
      size: PAGE_SIZE,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      includeHistorical,
      // BE mặc định chỉ trả task đang mở; tab Hoàn thành/Tất cả phải xin thêm nhóm FINISHED từ server.
      ...(filter === 'DONE' ? { status: 'FINISHED' as const } : {}),
      includeFinished: filter === 'ALL' || filter === 'DONE' || includeHistorical,
    }),
    [page, fromDate, toDate, includeHistorical, filter],
  );
  const tasksQuery = useQuery({
    queryKey: ['staff-technician-tasks', taskParams],
    queryFn: () => listStaffTechnicianTasksPage(taskParams),
    refetchInterval: 30_000,
  });

  const tasks = tasksQuery.data?.data ?? [];
  const meta = tasksQuery.data?.meta;
  const rows = useMemo(
    () =>
      tasks
        .filter((task) => {
          const allowed = IN_FILTER[filter];
          const matchStatus = allowed === null || allowed.includes(task.status);
          const text =
            `${task.taskName} ${task.technicianName ?? ''} ${task.bayNumber ?? ''} ${task.jobCardNumber ?? ''} ${task.vin ?? ''} ${task.vehicleModel ?? ''} ${task.licensePlate ?? ''} ${task.customerName ?? ''}`.toLowerCase();
          return matchStatus && text.includes(search.toLowerCase());
        })
        .sort((a, b) => {
          const order: Record<string, number> = { IN_PROGRESS: 0, PAUSED: 1, DISPATCHED: 2, PENDING: 3, FINISHED: 4 };
          return (order[a.status] ?? 9) - (order[b.status] ?? 9);
        }),
    [tasks, filter, search],
  );

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 3500);
  };

  const handleTaskSaved = (updatedTask: StaffJobTask) => {
    queryClient.setQueryData<StaffListPage<StaffJobTask>>(
      ['staff-technician-tasks', taskParams],
      (current) =>
        current
          ? {
              ...current,
              data: current.data.map((item) => (item.id === updatedTask.id ? updatedTask : item)),
            }
          : current,
    );
    void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', updatedTask.jobCardId] });
    notify(`Đã lưu ghi chú cho "${updatedTask.taskName}".`);
  };

  const changeFilter = (next: Filter) => {
    setFilter(next);
    setPage(0);
  };

  const statusMutation = useMutation({
    mutationFn: (input: { task: StaffJobTask; status: 'IN_PROGRESS' | 'PAUSED' | 'FINISHED' }) =>
      updateStaffJobTaskStatus(input.task.jobCardId, input.task.id, input.status),
    onSuccess: async (updatedTask) => {
      // FE-WS-03: cập nhật task trả về vào cache hiện tại thay vì gọi lại toàn bộ danh sách.
      queryClient.setQueryData<StaffListPage<StaffJobTask>>(
        ['staff-technician-tasks', taskParams],
        (current) =>
          current
            ? {
                ...current,
                data: current.data.map((item) => (item.id === updatedTask.id ? updatedTask : item)),
              }
            : current,
      );
      // BE tự chuyển trạng thái Job Card khi task IN_PROGRESS/FINISHED; FE chỉ refetch đúng Job Card đó.
      try {
        const freshJob = await getStaffJobCard(updatedTask.jobCardId);
        queryClient.setQueryData<StaffJobCard>(['staff-job-card', updatedTask.jobCardId], freshJob);
      } catch {
        void queryClient.invalidateQueries({ queryKey: ['staff-job-card', updatedTask.jobCardId] });
      }
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', updatedTask.jobCardId] });
      notify(`Đã cập nhật "${updatedTask.taskName}" — ${statusOf(updatedTask.status).label.toLowerCase()}.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không cập nhật được hạng mục. Tải lại trang rồi thử lại.'));
    },
  });

  const changeStatus = (task: StaffJobTask, status: 'IN_PROGRESS' | 'PAUSED' | 'FINISHED') => {
    if (pendingTaskIds.has(task.id)) return;
    setPendingTaskIds((current) => new Set(current).add(task.id));
    statusMutation.mutate(
      { task, status },
      {
        onSettled: () =>
          setPendingTaskIds((current) => {
            const next = new Set(current);
            next.delete(task.id);
            return next;
          }),
      },
    );
  };

  const counts = {
    ALL: tasks.length,
    WORKING: tasks.filter((task) => IN_FILTER.WORKING?.includes(task.status)).length,
    TODO: tasks.filter((task) => IN_FILTER.TODO?.includes(task.status)).length,
    DONE: tasks.filter((task) => task.status === 'FINISHED').length,
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Việc của tôi"
        sub={
          canExecute
            ? `Hạng mục trong xưởng · ${counts.WORKING} đang làm · ${counts.TODO} chờ bắt đầu`
            : 'Toàn bộ hạng mục trong xưởng — chỉ kỹ thuật viên cập nhật tiến độ tại khoang'
        }
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {meta ? `${meta.total} hạng mục` : `${rows.length} hạng mục`}
            </Badge>
            <Button variant="outline" onClick={() => tasksQuery.refetch()} disabled={tasksQuery.isFetching}>
              <RefreshCw size={15} className={tasksQuery.isFetching ? 'animate-spin' : undefined} /> Làm mới
            </Button>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}
      {error ? (
        <div className="fade-in rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      <FilterBar className="gap-2.5">
        <div className="flex w-full flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Tìm hạng mục, KTV, số lệnh, VIN…"
            className="w-full min-w-44 flex-1 sm:max-w-80"
          />
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            Từ ngày
            <DatePicker
              size="sm"
              className="w-36"
              value={fromDate}
              onChange={(value) => {
                setFromDate(value);
                setPage(0);
              }}
            />
          </label>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            Đến ngày
            <DatePicker
              size="sm"
              className="w-36"
              value={toDate}
              onChange={(value) => {
                setToDate(value);
                setPage(0);
              }}
            />
          </label>
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <input
              type="checkbox"
              checked={includeHistorical}
              onChange={(event) => {
                setIncludeHistorical(event.target.checked);
                setPage(0);
              }}
            />
            Gồm lịch sử
          </label>
          {search ? (
            <Button variant="ghost" size="sm" onClick={() => setSearch('')}>
              Bỏ lọc
            </Button>
          ) : null}
        </div>
        <div className="flex w-full items-center gap-2 border-t border-line/70 pt-2">
          <Segmented
            value={filter}
            onChange={changeFilter}
            items={[
              { id: 'ALL', label: 'Tất cả', count: counts.ALL },
              { id: 'WORKING', label: 'Đang làm', count: counts.WORKING },
              { id: 'TODO', label: 'Chưa bắt đầu', count: counts.TODO },
              { id: 'DONE', label: 'Hoàn thành', count: counts.DONE },
            ]}
          />
        </div>
      </FilterBar>

      {canExecute ? (
        <p className="text-[10.5px] text-muted">
          Tab Hoàn thành lấy dữ liệu FINISHED từ API lịch sử của workshop-service; «Gồm lịch sử» mở rộng thêm các
          trạng thái cũ theo bộ lọc ngày.
        </p>
      ) : null}

      {tasksQuery.isPending ? (
        <Card>
          <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
            Đang tải hạng mục…
          </div>
        </Card>
      ) : tasksQuery.isError ? (
        <Card>
          <EmptyState
            title="Không tải được hạng mục"
            sub={describeWorkshopError(tasksQuery.error, 'Workshop-service không phản hồi. Thử lại sau ít phút.')}
            action={
              <Button variant="outline" onClick={() => tasksQuery.refetch()}>
                Thử lại
              </Button>
            }
          />
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            title="Chưa có hạng mục"
            sub="Hạng mục do cố vấn/quản đốc ghi nhận trong Job Card rồi phân công cho kỹ thuật viên."
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((task) => {
            const pending = pendingTaskIds.has(task.id);
            return (
              <Card key={task.id} className="flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-extrabold text-ink">{task.taskName}</p>
                    <Link
                      to={`/staff/service/job-cards/${task.jobCardId}`}
                      className="mt-0.5 block text-[11px] font-semibold text-brand-600 hover:underline"
                    >
                      {task.jobCardNumber ?? task.jobCardId.slice(0, 8)} · {task.vin ?? '—'}
                    </Link>
                  </div>
                  <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                </div>

                <p className="mt-1 text-[11px] text-muted">
                  {task.vehicleModel ?? 'Xe'}
                  {task.licensePlate ? ` · ${task.licensePlate}` : ''}
                  {task.customerName ? ` · ${task.customerName}` : ''}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {task.bayNumber ? `Khoang ${task.bayNumber}` : 'Chưa xếp khoang'} ·{' '}
                  {task.technicianName ?? 'Chưa gán KTV'} · Ước tính {task.standardLaborHours} giờ
                </p>
                {task.startedAt || task.finishedAt ? (
                  <p className="mt-0.5 text-[10.5px] text-muted">
                    {task.startedAt ? `Bắt đầu ${formatDateTime(task.startedAt)}` : 'Chưa bắt đầu'}
                    {task.finishedAt ? ` · Kết thúc ${formatDateTime(task.finishedAt)}` : ''}
                  </p>
                ) : null}
                <Link
                  to={`/staff/service/job-cards/${task.jobCardId}#inspection-flow`}
                  className="mt-2 inline-flex w-fit items-center gap-1 text-[10.5px] font-bold text-brand-600 hover:underline"
                >
                  <ListChecks size={12} /> Mở checklist kiểm tra
                </Link>

                {canExecute ? (
                  <TechnicianTaskNotes
                    jobCardId={task.jobCardId}
                    taskId={task.id}
                    notes={task.notes}
                    disabled={pending || task.status === 'FINISHED' || task.status === 'CANCELLED'}
                    onSaved={handleTaskSaved}
                  />
                ) : task.notes?.trim() ? (
                  <p className="mt-2 rounded-lg bg-mist/50 px-2.5 py-2 text-[10.5px] leading-relaxed text-muted">
                    {task.notes.trim()}
                  </p>
                ) : null}

                <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                  {!canExecute ? (
                    <span className="text-[10.5px] text-muted">
                      Chỉ kỹ thuật viên được cập nhật tiến độ hạng mục.
                    </span>
                  ) : task.status === 'FINISHED' || task.status === 'CANCELLED' ? (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-[11px] font-bold',
                        task.status === 'FINISHED' ? 'text-emerald-700' : 'text-red-600',
                      )}
                    >
                      <Check size={13} /> {task.status === 'FINISHED' ? 'Đã hoàn thành' : 'Đã huỷ'}
                    </span>
                  ) : task.status === 'IN_PROGRESS' || task.status === 'PAUSED' ? (
                    <>
                      {task.status === 'IN_PROGRESS' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => changeStatus(task, 'PAUSED')}
                        >
                          <Pause size={12} /> {pending ? 'Đang lưu…' : 'Tạm dừng'}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => changeStatus(task, 'IN_PROGRESS')}
                        >
                          <Play size={12} /> {pending ? 'Đang lưu…' : 'Tiếp tục'}
                        </Button>
                      )}
                      <Button size="sm" disabled={pending} onClick={() => changeStatus(task, 'FINISHED')}>
                        <Check size={12} /> Hoàn thành
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" disabled={pending} onClick={() => changeStatus(task, 'IN_PROGRESS')}>
                      <Play size={12} /> {pending ? 'Đang lưu…' : 'Bắt đầu'}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {meta && meta.totalPages > 1 ? (
        <div className="flex items-center justify-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 0 || tasksQuery.isFetching}
            onClick={() => setPage((current) => Math.max(0, current - 1))}
          >
            <ChevronLeft size={14} /> Trang trước
          </Button>
          <span className="text-[11px] font-semibold text-muted">
            Trang {meta.page + 1}/{meta.totalPages} · {meta.total} hạng mục
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page + 1 >= meta.totalPages || tasksQuery.isFetching}
            onClick={() => setPage((current) => current + 1)}
          >
            Trang sau <ChevronRight size={14} />
          </Button>
        </div>
      ) : null}

      <p className="text-[10.5px] text-muted">Dữ liệu thật từ workshop-service · tự làm mới mỗi 30 giây.</p>
    </div>
  );
}
