import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, Clock3, Pause, Play, RefreshCw } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  describeWorkshopError,
  getStaffVehicle,
  listStaffJobCards,
  listStaffTechnicianTasks,
  updateStaffJobTaskStatus,
  type StaffJobTask,
} from '@mekong/api-client';
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput, Segmented } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { FilterBar } from '../../shared/components/filter-bar';
import { cn } from '@mekong/ui';

type Filter = 'ALL' | 'WORKING' | 'TODO' | 'DONE';

const IN_FILTER: Record<Filter, string[] | null> = {
  ALL: null,
  WORKING: ['IN_PROGRESS', 'PAUSED'],
  TODO: ['PENDING', 'DISPATCHED'],
  DONE: ['FINISHED'],
};

function VehicleLabel({ vin }: { vin: string }) {
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  return <>{vehicleQuery.data?.model ?? 'Xe'}</>;
}

export function TasksPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // Cập nhật tiến độ hạng mục là việc của KTV; quản đốc/cố vấn chỉ theo dõi.
  const canExecute = user?.roles.includes('TECHNICIAN') ?? false;
  const [filter, setFilter] = useState<Filter>('ALL');
  const [search, setSearch] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tasksQuery = useQuery({
    queryKey: ['staff-technician-tasks'],
    queryFn: () => listStaffTechnicianTasks(),
    refetchInterval: 30_000,
  });
  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 30_000,
  });

  const jobById = useMemo(
    () => new Map((jobsQuery.data ?? []).map((job) => [job.id, job])),
    [jobsQuery.data],
  );
  const tasks = tasksQuery.data ?? [];
  const rows = useMemo(
    () =>
      tasks
        .filter((task) => {
          const allowed = IN_FILTER[filter];
          const matchStatus = allowed === null || allowed.includes(task.status);
          const job = jobById.get(task.jobCardId);
          const text = `${task.taskName} ${task.technicianName ?? ''} ${task.bayNumber ?? ''} ${job?.jobCardNumber ?? ''} ${job?.vin ?? ''}`.toLowerCase();
          return matchStatus && text.includes(search.toLowerCase());
        })
        .sort((a, b) => {
          const order: Record<string, number> = { IN_PROGRESS: 0, PAUSED: 1, DISPATCHED: 2, PENDING: 3, FINISHED: 4 };
          return (order[a.status] ?? 9) - (order[b.status] ?? 9);
        }),
    [tasks, filter, search, jobById],
  );

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 3500);
  };

  const statusMutation = useMutation({
    mutationFn: (input: { task: StaffJobTask; status: 'IN_PROGRESS' | 'PAUSED' | 'FINISHED' }) =>
      updateStaffJobTaskStatus(input.task.jobCardId, input.task.id, input.status),
    onSuccess: (task) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-technician-tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      notify(`Đã cập nhật "${task.taskName}" — ${statusOf(task.status).label.toLowerCase()}.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không cập nhật được hạng mục. Tải lại trang rồi thử lại.'));
    },
  });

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
              {rows.length} hạng mục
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
          {search ? (
            <Button variant="ghost" size="sm" onClick={() => setSearch('')}>
              Bỏ lọc
            </Button>
          ) : null}
        </div>
        <div className="flex w-full items-center gap-2 border-t border-line/70 pt-2">
          <Segmented
            value={filter}
            onChange={setFilter}
            items={[
              { id: 'ALL', label: 'Tất cả', count: counts.ALL },
              { id: 'WORKING', label: 'Đang làm', count: counts.WORKING },
              { id: 'TODO', label: 'Chưa bắt đầu', count: counts.TODO },
              { id: 'DONE', label: 'Hoàn thành', count: counts.DONE },
            ]}
          />
        </div>
      </FilterBar>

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
            const job = jobById.get(task.jobCardId);
            return (
              <Card key={task.id} className="flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-extrabold text-ink">{task.taskName}</p>
                    <Link
                      to={`/staff/service/job-cards/${task.jobCardId}`}
                      className="mt-0.5 block text-[11px] font-semibold text-brand-600 hover:underline"
                    >
                      {job?.jobCardNumber ?? task.jobCardId.slice(0, 8)} · {job?.vin ?? '—'}
                    </Link>
                  </div>
                  <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                </div>

                <p className="mt-1 text-[11px] text-muted">
                  {job ? <VehicleLabel vin={job.vin} /> : 'Xe'}
                  {task.bayNumber ? ` · Khoang ${task.bayNumber}` : ''} · {task.technicianName ?? 'Chưa gán KTV'} ·{' '}
                  {task.standardLaborHours} giờ
                </p>

                {job?.promisedAt ? (
                  <div className="mt-3 flex items-center gap-1.5 text-[10.5px] text-muted">
                    <Clock3 size={11} /> Hứa trả {formatDateTime(job.promisedAt)}
                  </div>
                ) : null}

                <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                  {!canExecute ? (
                    <span className="text-[10.5px] text-muted">
                      Chỉ kỹ thuật viên được cập nhật tiến độ hạng mục.
                    </span>
                  ) : task.status === 'FINISHED' ? (
                    <span className={cn('inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700')}>
                      <Check size={13} /> Đã hoàn thành
                    </span>
                  ) : task.status === 'IN_PROGRESS' || task.status === 'PAUSED' ? (
                    <>
                      {task.status === 'IN_PROGRESS' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={statusMutation.isPending}
                          onClick={() => statusMutation.mutate({ task, status: 'PAUSED' })}
                        >
                          <Pause size={12} /> Tạm dừng
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={statusMutation.isPending}
                          onClick={() => statusMutation.mutate({ task, status: 'IN_PROGRESS' })}
                        >
                          <Play size={12} /> Tiếp tục
                        </Button>
                      )}
                      <Button
                        size="sm"
                        disabled={statusMutation.isPending}
                        onClick={() => statusMutation.mutate({ task, status: 'FINISHED' })}
                      >
                        <Check size={12} /> Hoàn thành
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate({ task, status: 'IN_PROGRESS' })}
                    >
                      <Play size={12} /> Bắt đầu
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-[10.5px] text-muted">Dữ liệu thật từ workshop-service · tự làm mới mỗi 30 giây.</p>
    </div>
  );
}
