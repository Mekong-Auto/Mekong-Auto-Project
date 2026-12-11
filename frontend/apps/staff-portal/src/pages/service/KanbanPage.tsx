import { useMemo, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { CheckCircle2, Clock3, GripVertical, LayoutGrid, RefreshCw, UserRound } from 'lucide-react';
import {
  describeWorkshopError,
  getStaffServiceBays,
  getStaffVehicle,
  listStaffJobCards,
  listStaffTechnicianTasks,
  listStaffTechnicians,
  updateStaffJobCardStatus,
  type StaffJobCard,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Drawer, EmptyState, PageHeader, Segmented } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { parseFlowMeta } from '../../features/service/workflow/reception-flow';
import { inspectionPackageOf } from '../../features/service/workflow/inspection';
import { cn } from '@mekong/ui';

const COLUMNS: Array<{ id: string; label: string; statuses: string[] }> = [
  // Cố vấn còn giữ hồ sơ tới khi khách duyệt báo giá — quản đốc không kéo các cột này.
  { id: 'advisor', label: 'Cố vấn xử lý', statuses: ['INTAKE', 'INSPECTING', 'QUOTED'] },
  { id: 'queue', label: 'Chờ phân công', statuses: ['CUSTOMER_APPROVED'] },
  { id: 'working', label: 'Đang thi công', statuses: ['IN_PROGRESS'] },
  { id: 'qc', label: 'Chờ QC', statuses: ['QC_PENDING', 'QC_PASSED'] },
  { id: 'done', label: 'Hoàn tất', statuses: ['PAYMENT_PENDING', 'COMPLETED', 'CLOSED', 'INSPECTION_COMPLETED'] },
];

/** BE đi tuần tự từng bước một (JobCardService.validateTransition); COMPLETED phải qua handover. */
const NEXT_STATUS: Record<string, string> = {
  INTAKE: 'QUOTED',
  QUOTED: 'CUSTOMER_APPROVED',
  CUSTOMER_APPROVED: 'IN_PROGRESS',
  IN_PROGRESS: 'QC_PENDING',
  QC_PENDING: 'QC_PASSED',
  QC_PASSED: 'PAYMENT_PENDING',
  PAYMENT_PENDING: 'COMPLETED',
  COMPLETED: 'CLOSED',
};

/** Kanban chỉ kéo bước vận hành vật lý; báo giá/khách duyệt/QC/thu tiền/bàn giao làm ở màn chuyên trách. */
const DRAG_TRANSITIONS: Record<string, string> = {
  CUSTOMER_APPROVED: 'IN_PROGRESS',
  IN_PROGRESS: 'QC_PENDING',
};

const HANDLED_ELSEWHERE: Record<string, string> = {
  INTAKE: 'màn Job Card (kiểm tra, chốt hạng mục)',
  QUOTED: 'màn Báo giá / Job Card',
  CUSTOMER_APPROVED: 'cổng khách hàng',
  QC_PASSED: 'màn QC',
  PAYMENT_PENDING: 'màn Quyết toán (checkout)',
  COMPLETED: 'màn Quyết toán & giao xe',
  CLOSED: 'màn Quyết toán & giao xe',
};

const BAY_TONE: Record<string, string> = {
  BUSY: 'border-brand-200 bg-brand-50 text-brand-700',
  AVAILABLE: 'border-line bg-white text-muted/60',
  INACTIVE: 'border-line bg-mist text-muted/40 line-through',
};

function VehicleLabel({ vin }: { vin: string }) {
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const vehicle = vehicleQuery.data;
  return (
    <>
      <span className="font-bold text-ink-3">{vehicle?.licensePlate ?? vin}</span>
      <span className="text-muted"> · {vehicle?.model ?? 'Xe'}</span>
    </>
  );
}

export function KanbanPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  // Điều phối khoang (kéo thẻ đổi trạng thái) thuộc quản đốc — vai trò khác chỉ xem.
  const canAssign = user?.permissions.includes('JOB_CARD_ASSIGN') ?? false;
  const [dragging, setDragging] = useState<string | null>(null);
  const [bayDetail, setBayDetail] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'URGENT'>('ALL');
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 15_000,
  });
  const baysQuery = useQuery({
    queryKey: ['staff-service-bays'],
    queryFn: () => getStaffServiceBays(),
    staleTime: 15_000,
    retry: false,
  });
  const techniciansQuery = useQuery({
    queryKey: ['staff-technicians'],
    queryFn: () => listStaffTechnicians(),
    staleTime: 60_000,
    retry: false,
  });
  const technicianTasksQuery = useQuery({
    queryKey: ['staff-technician-tasks'],
    queryFn: () => listStaffTechnicianTasks(),
    staleTime: 30_000,
    retry: false,
  });

  const jobs = jobsQuery.data ?? [];
  const bays = baysQuery.data ?? [];
  const technicians = techniciansQuery.data ?? [];
  const bayLabel = useMemo(() => new Map(bays.map((bay) => [bay.bayNumber, bay])), [bays]);

  // Tải KTV tạm tính ở FE: giờ công các hạng mục đã giao nhưng chưa xong.
  const loadByTechnician = useMemo(() => {
    const load = new Map<string, { hours: number; tasks: number }>();
    for (const task of technicianTasksQuery.data ?? []) {
      if (!task.technicianId || !['DISPATCHED', 'IN_PROGRESS', 'PAUSED'].includes(task.status)) continue;
      const current = load.get(task.technicianId) ?? { hours: 0, tasks: 0 };
      current.hours += task.standardLaborHours;
      current.tasks += 1;
      load.set(task.technicianId, current);
    }
    return load;
  }, [technicianTasksQuery.data]);

  const columns = useMemo(
    () =>
      COLUMNS.map((column) => ({
        ...column,
        jobs: jobs.filter(
          (job) =>
            column.statuses.includes(job.status) &&
            (filter === 'ALL' ||
              (job.promisedAt && new Date(job.promisedAt).getTime() - Date.now() < 2 * 60 * 60 * 1000)),
        ),
      })),
    [jobs, filter],
  );

  const busyBays = bays.filter((bay) => bay.status === 'BUSY').length;
  const urgentCount = jobs.filter(
    (job) => job.promisedAt && new Date(job.promisedAt).getTime() - Date.now() < 7200000,
  ).length;

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 3200);
  };

  const moveMutation = useMutation({
    mutationFn: ({ job, next }: { job: StaffJobCard; next: string }) => updateStaffJobCardStatus(job.id, next),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-service-bays'] });
      notify(`${updated.jobCardNumber} → ${statusOf(updated.status).label}.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không chuyển được trạng thái. Tải lại rồi thử lại.'));
      setFlash(null);
    },
  });

  const onDrop = (event: DragEvent, column: (typeof COLUMNS)[number]) => {
    event.preventDefault();
    if (!canAssign) return;
    const id = event.dataTransfer.getData('text/plain') || dragging;
    setDragging(null);
    if (!id) return;
    const job = jobs.find((item) => item.id === id);
    if (!job) return;
    const next = NEXT_STATUS[job.status];
    const draggable = DRAG_TRANSITIONS[job.status];
    if (draggable && column.statuses.includes(draggable)) {
      // BE không chặn vào Thi công khi xe chưa được phân khoang/KTV — FE giữ chốt ở đây.
      if (draggable === 'IN_PROGRESS' && !job.bayNumber && (job.technicianNames?.length ?? 0) === 0) {
        setError(`${job.jobCardNumber}: chưa phân khoang/KTV — mở Job Card phân công trước khi bắt đầu thi công.`);
        setFlash(null);
        return;
      }
      moveMutation.mutate({ job, next: draggable });
      return;
    }
    if (next && !draggable) {
      setError(
        `${job.jobCardNumber}: bước «${statusOf(next).label}» làm ở ${HANDLED_ELSEWHERE[next] ?? 'màn chuyên trách'}, không kéo trên bảng.`,
      );
      return;
    }
    setError(
      next
        ? `${job.jobCardNumber}: bước kế tiếp là "${statusOf(next).label}" — kéo sang cột tương ứng.`
        : `${job.jobCardNumber} không còn bước chuyển trạng thái.`,
    );
  };

  const selectedBay = bayDetail ? bayLabel.get(bayDetail) : undefined;
  const bayJob = useMemo(
    () => (bayDetail ? jobs.find((job) => job.bayNumber === bayDetail) : undefined),
    [jobs, bayDetail],
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Điều phối khoang"
        sub={
          canAssign
            ? 'Kéo thẻ chỉ cho bước vận hành: đã duyệt → thi công → gửi QC. Báo giá, khách duyệt, QC đạt, thu tiền, bàn giao làm ở màn chuyên trách.'
            : 'Theo dõi tiến độ theo khoang. Việc kéo thẻ/điều phối thuộc quản đốc xưởng.'
        }
        actions={
          <>
            <Segmented
              value={filter}
              onChange={setFilter}
              items={[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'URGENT', label: 'Sắp trễ', count: urgentCount },
              ]}
            />
            <Button
              variant="outline"
              onClick={() => {
                void jobsQuery.refetch();
                void baysQuery.refetch();
                void technicianTasksQuery.refetch();
              }}
              disabled={jobsQuery.isFetching || baysQuery.isFetching || technicianTasksQuery.isFetching}
            >
              <RefreshCw size={15} className={jobsQuery.isFetching ? 'animate-spin' : undefined} /> Làm mới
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

      <Card>
        <CardHead
          title="Sơ đồ khoang"
          sub={`${busyBays}/${bays.length} khoang đang sử dụng · ${technicians.filter((tech) => tech.status === 'BUSY').length}/${technicians.length} KTV đang bận`}
          action={<span className="text-[11px] font-bold text-muted">workshop-service</span>}
        />
        {baysQuery.isError ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-muted">
            Tài khoản hiện tại không được xem sơ đồ khoang.
          </p>
        ) : (
          <div className="grid grid-cols-5 gap-1.5 p-4 sm:grid-cols-10 xl:grid-cols-[repeat(13,minmax(0,1fr))]">
            {bays.map((bay) => {
              const job = jobs.find((item) => item.bayNumber === bay.bayNumber);
              return (
                <button
                  key={bay.id}
                  type="button"
                  onClick={() => setBayDetail(bay.bayNumber)}
                  title={job ? `${job.jobCardNumber} · ${job.vin}` : `${bay.bayNumber} · trống`}
                  className={cn(
                    'grid h-10 place-items-center rounded-lg border text-[10.5px] font-extrabold transition-transform hover:-translate-y-0.5',
                    BAY_TONE[bay.status] ?? BAY_TONE.AVAILABLE,
                  )}
                >
                  {bay.bayNumber.replace('BAY-', '')}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      <Card>
        <CardHead
          title="Tải kỹ thuật viên"
          sub="Giờ công đang giữ (đã giao, chưa xong) · cảnh báo khi vượt 8 giờ/ngày"
          action={<span className="text-[11px] font-bold text-muted">workshop-service</span>}
        />
        {techniciansQuery.isPending || technicianTasksQuery.isPending ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-muted">Đang tải tải kỹ thuật viên…</p>
        ) : techniciansQuery.isError ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-muted">Tài khoản hiện tại không được xem danh sách KTV.</p>
        ) : technicians.length === 0 ? (
          <p className="px-4 py-6 text-center text-[11.5px] text-muted">Chưa có kỹ thuật viên trong xưởng.</p>
        ) : (
          <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
            {technicians.map((technician) => {
              const load = loadByTechnician.get(technician.id);
              const hours = load?.hours ?? 0;
              const heavy = hours > 8;
              return (
                <div
                  key={technician.id}
                  className={cn(
                    'rounded-xl border p-2.5',
                    heavy ? 'border-amber-200 bg-amber-50' : 'border-line bg-white',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[12px] font-bold text-ink">{technician.fullName}</p>
                    <Badge tone={technician.status === 'BUSY' ? 'brand' : 'success'}>
                      {technician.status === 'BUSY' ? 'Đang làm' : 'Rảnh'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    {load?.tasks ?? 0} hạng mục ·{' '}
                    {hours.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giờ công
                  </p>
                  {heavy ? (
                    <p className="mt-0.5 text-[10.5px] font-semibold text-amber-700">Vượt tải ca 8 giờ — cân nhắc chia việc.</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
        <p className="border-t border-line px-4 py-2.5 text-[10.5px] text-muted">
          Tạm tính ở FE từ hạng mục DISPATCHED/IN_PROGRESS/PAUSED; quỹ giờ ca và công suất thật cần BE (BE-P3-17).
        </p>
      </Card>

      {jobsQuery.isPending ? (
        <Card>
          <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
            Đang tải Job Card…
          </div>
        </Card>
      ) : jobsQuery.isError ? (
        <Card>
          <EmptyState
            title="Không tải được Job Card"
            sub={describeWorkshopError(jobsQuery.error, 'Workshop-service không phản hồi. Thử lại sau ít phút.')}
            action={
              <Button variant="outline" onClick={() => jobsQuery.refetch()}>
                Thử lại
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-5">
          {columns.map((column) => (
            <section
              key={column.id}
              onDragOver={(event) => {
                if (canAssign) event.preventDefault();
              }}
              onDrop={(event) => onDrop(event, column)}
              className="flex min-h-[420px] flex-col rounded-2xl border border-line bg-mist/60 p-2"
            >
              <header className="flex items-center justify-between px-1.5 py-1.5">
                <p className="text-[10.5px] font-extrabold tracking-[0.12em] text-muted uppercase">{column.label}</p>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-muted">
                  {column.jobs.length}
                </span>
              </header>

              <div className="flex flex-1 flex-col gap-2">
                {column.jobs.map((job) => {
                  const urgent = Boolean(
                    job.promisedAt && new Date(job.promisedAt).getTime() - Date.now() < 2 * 60 * 60 * 1000,
                  );
                  const flow = parseFlowMeta(job.initialSymptoms).meta;
                  const inspectionPkg = inspectionPackageOf(flow.inspectionPackage);
                  const inspectionOnly = flow.resolution === 'INSPECTION_ONLY';
                  return (
                    <article
                      key={job.id}
                      draggable={canAssign}
                      onDragStart={(event) => {
                        if (!canAssign) return;
                        event.dataTransfer.setData('text/plain', job.id);
                        setDragging(job.id);
                      }}
                      onClick={() => navigate(`/staff/service/job-cards/${job.id}`)}
                      className={cn(
                        'group rounded-xl border border-line bg-white p-3 transition-shadow hover:shadow-md',
                        canAssign && 'cursor-grab active:cursor-grabbing',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 font-mono text-[10px] text-muted">
                          <GripVertical size={11} className="opacity-0 transition-opacity group-hover:opacity-60" />
                          {job.jobCardNumber}
                        </span>
                        {urgent ? (
                          <Badge tone="danger">Gấp</Badge>
                        ) : (
                          <Badge tone={statusOf(job.status).tone}>{statusOf(job.status).label}</Badge>
                        )}
                      </div>

                      <p className="mt-1 truncate text-[12.5px]">
                        <VehicleLabel vin={job.vin} />
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted">{job.vin}</p>
                      {inspectionPkg || inspectionOnly ? (
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge tone="brand">Gói {inspectionPkg?.name ?? 'kiểm tra'}</Badge>
                          {inspectionOnly ? (
                            <Badge tone={flow.deferredRepair ? 'warn' : 'success'}>
                              {flow.deferredRepair ? 'Hẹn sửa sau' : 'Chỉ kiểm tra'}
                            </Badge>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="mt-2 flex items-center justify-between border-t border-line/70 pt-2 text-[10px] text-muted">
                        <span className="inline-flex items-center gap-1">
                          <UserRound size={11} />
                          {job.technicianNames && job.technicianNames.length > 0
                            ? job.technicianNames.join(', ')
                            : job.advisorName ?? 'Chưa phân công'}
                        </span>
                        <span className={cn('inline-flex items-center gap-1 tabular-nums', urgent && 'font-bold text-red-600')}>
                          <Clock3 size={11} />
                          {job.promisedAt ? formatDateTime(job.promisedAt) : '—'}
                        </span>
                      </div>
                      {job.bayNumber ? (
                        <p className="mt-1 text-[10px] font-bold text-brand-600">Khoang {job.bayNumber}</p>
                      ) : null}
                    </article>
                  );
                })}
                {column.jobs.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line/80 px-2 py-6 text-center text-[10.5px] text-muted">
                    {column.id === 'advisor'
                      ? 'Cố vấn đang kiểm tra/chốt báo giá'
                      : canAssign
                        ? column.id === 'working' || column.id === 'qc'
                          ? 'Kéo thẻ vào đây'
                          : 'Không nhận kéo thả'
                        : 'Không có xe'}
                  </p>
                ) : null}
              </div>
            </section>
          ))}
        </div>
      )}

      <Drawer
        open={Boolean(bayDetail)}
        onClose={() => setBayDetail(null)}
        title={bayDetail ? `Khoang ${bayDetail.replace('BAY-', '')}` : ''}
        sub={selectedBay ? (selectedBay.status === 'BUSY' ? 'Đang sử dụng' : selectedBay.status === 'AVAILABLE' ? 'Trống' : 'Ngừng hoạt động') : undefined}
        footer={
          bayJob ? (
            <Button className="w-full" onClick={() => navigate(`/staff/service/job-cards/${bayJob.id}`)}>
              <LayoutGrid size={15} /> Mở Job Card
            </Button>
          ) : null
        }
      >
        {bayJob ? (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl bg-mist p-3">
              <p className="font-mono text-[10.5px] text-muted">{bayJob.jobCardNumber}</p>
              <p className="mt-0.5 text-[14px] font-extrabold text-ink">
                <VehicleLabel vin={bayJob.vin} />
              </p>
              <p className="text-[11.5px] text-muted">{bayJob.vin}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              <div className="rounded-xl border border-line p-2.5">
                <p className="text-[10px] tracking-wide text-muted uppercase">Kỹ thuật viên</p>
                <p className="font-bold text-ink">
                  {bayJob.technicianNames && bayJob.technicianNames.length > 0
                    ? bayJob.technicianNames.join(', ')
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-line p-2.5">
                <p className="text-[10px] tracking-wide text-muted uppercase">Hứa trả khách</p>
                <p className="font-bold text-ink tabular-nums">
                  {bayJob.promisedAt ? formatDateTime(bayJob.promisedAt) : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-line p-2.5">
                <p className="text-[10px] tracking-wide text-muted uppercase">Trạng thái</p>
                <Badge tone={statusOf(bayJob.status).tone}>{statusOf(bayJob.status).label}</Badge>
              </div>
              <div className="rounded-xl border border-line p-2.5">
                <p className="text-[10px] tracking-wide text-muted uppercase">Cố vấn</p>
                <p className="font-bold text-ink">{bayJob.advisorName ?? '—'}</p>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-muted">
            {selectedBay?.status === 'INACTIVE'
              ? 'Khoang đang ngừng hoạt động.'
              : 'Khoang đang trống, sẵn sàng nhận xe.'}
          </p>
        )}
      </Drawer>
    </div>
  );
}
