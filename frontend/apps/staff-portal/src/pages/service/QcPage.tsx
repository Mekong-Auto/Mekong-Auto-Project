import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import {
  createStaffQcInspection,
  describeWorkshopError,
  getStaffVehicle,
  listStaffJobCards,
  listStaffJobTasks,
  listStaffQcInspections,
  updateStaffJobCardStatus,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, EmptyState, PageHeader, Textarea } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

const CHECKLIST = [
  'Chạy thử 5 km, kiểm tra phanh và vô lăng',
  'Không rò rỉ dầu, nước làm mát',
  'Siết bu lông bánh đúng lực',
  'Vệ sinh khoang máy và nội thất',
  'Đèn, còi, camera hoạt động',
  'Chụp ảnh bàn giao 4 góc xe',
];

/** FE-WS-04: hạng mục CANCELLED không tính vào điều kiện hoàn thành QC. */
export function activeQcTasks(tasks: Array<{ status: string }>) {
  return tasks.filter((task) => task.status !== 'CANCELLED');
}

export function qcAllFinished(tasks: Array<{ status: string }>): boolean {
  const active = activeQcTasks(tasks);
  return active.length > 0 && active.every((task) => task.status === 'FINISHED');
}

function VehicleLabel({ vin }: { vin: string }) {
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  return <>{vehicleQuery.data?.model ?? 'Xe'}</>;
}

export function QcPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards', 'QC_PENDING'],
    queryFn: () => listStaffJobCards({ status: 'QC_PENDING' }),
    staleTime: 15_000,
  });
  const jobs = jobsQuery.data ?? [];
  const selected = jobs.find((job) => job.id === selectedId) ?? jobs[0] ?? null;
  const effectiveId = selected?.id ?? '';

  const tasksQuery = useQuery({
    queryKey: ['staff-job-tasks', effectiveId],
    queryFn: () => listStaffJobTasks(effectiveId),
    enabled: Boolean(effectiveId),
  });
  const inspectionsQuery = useQuery({
    queryKey: ['staff-qc-inspections', effectiveId],
    queryFn: () => listStaffQcInspections(effectiveId),
    enabled: Boolean(effectiveId),
  });
  const tasks = tasksQuery.data ?? [];
  const inspections = useMemo(
    () => [...(inspectionsQuery.data ?? [])].sort((a, b) => new Date(b.inspectedAt).getTime() - new Date(a.inspectedAt).getTime()),
    [inspectionsQuery.data],
  );
  const activeTasks = useMemo(() => activeQcTasks(tasks), [tasks]);
  const allFinished = qcAllFinished(tasks);
  const allChecked = checked.length === CHECKLIST.length;
  const busy = tasksQuery.isPending || inspectionsQuery.isPending;
  const canPassQc = allFinished && allChecked && activeTasks.length > 0;

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 4500);
  };

  const resetForm = () => {
    setChecked([]);
    setNote('');
  };

  const passMutation = useMutation({
    mutationFn: async (jobCardId: string) => {
      const inspection = await createStaffQcInspection(jobCardId, {
        result: 'PASSED',
        checklistItems: JSON.stringify(CHECKLIST.map((item) => ({ item, passed: true }))),
      });
      // BE không tự đổi trạng thái Job Card khi tạo phiếu QC — FE chuyển QC_PASSED.
      await updateStaffJobCardStatus(jobCardId, 'QC_PASSED');
      return inspection;
    },
    onSuccess: (inspection, jobCardId) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards', 'QC_PENDING'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-job-card', jobCardId] });
      void queryClient.invalidateQueries({ queryKey: ['staff-qc-inspections', jobCardId] });
      resetForm();
      setSelectedId(null);
      notify(`QC đạt — phiếu ${inspection.id.slice(0, 8)} đã ghi, Job Card chuyển sang QC_PASSED chờ quyết toán.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không ghi nhận được phiếu QC. Tải lại rồi thử lại.'));
      setFlash(null);
    },
  });

  const failMutation = useMutation({
    mutationFn: (jobCardId: string) =>
      createStaffQcInspection(jobCardId, {
        result: 'FAILED',
        checklistItems: JSON.stringify(
          CHECKLIST.map((item) => ({ item, passed: checked.includes(item) })),
        ),
        failureReason: note.trim(),
      }),
    onSuccess: (_inspection, jobCardId) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-qc-inspections', jobCardId] });
      resetForm();
      notify(
        'Đã ghi nhận QC không đạt. Lưu ý: BE chưa có luồng trả Job Card về IN_PROGRESS — phiếu vẫn ở QC_PENDING (xem BE-P3-13).',
      );
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không ghi nhận được phiếu QC. Tải lại rồi thử lại.'));
      setFlash(null);
    },
  });

  const selectJob = (jobId: string) => {
    setSelectedId(jobId);
    resetForm();
    setError(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Quản đốc"
        title="Kiểm định chất lượng"
        sub="Chỉ chuyển xe sang thanh toán khi mọi hạng mục đã hoàn thành và checklist đạt 100%."
        actions={
          <>
            <Badge tone="warn" className="px-3 py-1.5 text-[11px]">
              {jobs.length} xe chờ QC
            </Badge>
            <Button variant="outline" onClick={() => jobsQuery.refetch()} disabled={jobsQuery.isFetching}>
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

      <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
        <Card className="self-start">
          <CardHead title="Xe chờ QC" sub={`${jobs.length} lệnh · dữ liệu thật`} />
          <div className="flex max-h-[640px] flex-col gap-1.5 overflow-y-auto p-2">
            {jobsQuery.isPending ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">Đang tải…</p>
            ) : jobsQuery.isError ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-red-600">
                {describeWorkshopError(jobsQuery.error, 'Không tải được danh sách QC.')}
              </p>
            ) : jobs.length === 0 ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">Không còn xe nào chờ QC.</p>
            ) : (
              jobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => selectJob(job.id)}
                  className={cn(
                    'rounded-xl border p-3 text-left transition-colors',
                    job.id === effectiveId ? 'border-ink bg-mist/60' : 'border-line hover:border-ink/20',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] text-muted">{job.jobCardNumber}</span>
                    {job.bayNumber ? <Badge tone="warn">K{job.bayNumber.replace('BAY-', '')}</Badge> : null}
                  </div>
                  <p className="mt-1 text-[12.5px] font-extrabold text-ink">
                    <VehicleLabel vin={job.vin} />
                  </p>
                  <p className="text-[11px] text-muted">{job.vin}</p>
                  <p className="mt-1 text-[10.5px] text-muted">
                    Hứa trả {job.promisedAt ? formatDateTime(job.promisedAt) : '—'}
                  </p>
                </button>
              ))
            )}
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card className="self-start">
            <CardHead
              title={selected ? `${selected.jobCardNumber} · ${selected.vin}` : 'Chọn một xe'}
              sub={
                selected
                  ? `${selected.bayNumber ?? 'Chưa xếp khoang'} · ${selected.technicianNames?.join(', ') ?? 'Chưa gán KTV'}`
                  : 'Danh sách bên trái'
              }
              action={<ShieldCheck size={16} className="text-muted" />}
            />
            {!selected ? (
              <p className="px-4 py-16 text-center text-[12px] text-muted">Chọn một xe bên trái để bắt đầu kiểm định.</p>
            ) : busy ? (
              <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
                <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
                Đang tải hạng mục…
              </div>
            ) : (
              <div className="flex flex-col gap-4 p-4">
                <div className="rounded-xl border border-line">
                  <div className="flex items-center justify-between border-b border-line px-3 py-2">
                    <p className="text-[11px] font-extrabold tracking-wide text-muted uppercase">Hạng mục công việc</p>
                    <Badge tone={allFinished ? 'success' : 'warn'}>
                      {activeTasks.filter((task) => task.status === 'FINISHED').length}/{activeTasks.length} hoàn thành
                    </Badge>
                  </div>
                  <div className="divide-y divide-line/70">
                    {activeTasks.length === 0 ? (
                      <p className="px-3 py-4 text-center text-[11.5px] text-amber-700">
                        {tasks.length > 0
                          ? 'Toàn bộ hạng mục đã hủy — không có hạng mục hợp lệ để nghiệm thu QC.'
                          : 'Job Card chưa có hạng mục — BE sẽ từ chối phiếu QC.'}
                      </p>
                    ) : (
                      tasks.map((task) => (
                        <div key={task.id} className="flex items-center justify-between gap-2 px-3 py-2 text-[11.5px]">
                          <span className="truncate text-ink-3">{task.taskName}</span>
                          <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                        </div>
                      ))
                    )}
                  </div>
                  {!allFinished && activeTasks.length > 0 ? (
                    <p className="border-t border-line px-3 py-2 text-[10.5px] text-amber-700">
                      KTV phải hoàn thành tất cả hạng mục còn hiệu lực trước khi nghiệm thu QC (hạng mục đã hủy được bỏ qua).
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {CHECKLIST.map((item, index) => {
                    const active = checked.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          setChecked((current) =>
                            current.includes(item) ? current.filter((entry) => entry !== item) : [...current, item],
                          )
                        }
                        className={cn(
                          'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[11.5px] font-semibold transition-colors',
                          active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-line bg-white text-ink-3 hover:border-ink/20',
                        )}
                      >
                        <span
                          className={cn(
                            'grid size-5 shrink-0 place-items-center rounded-full border text-[10px]',
                            active ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line text-muted',
                          )}
                        >
                          {active ? '✓' : index + 1}
                        </span>
                        {item}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-bold text-ink">Tiến độ checklist</span>
                    <span className="font-bold text-muted">
                      {checked.length}/{CHECKLIST.length}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-mist-2">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-[width]"
                      style={{ width: `${(checked.length / CHECKLIST.length) * 100}%` }}
                    />
                  </div>
                </div>

                <Textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Ghi chú QC: lỗi phát hiện, hạng mục cần làm lại… (bắt buộc khi không đạt)"
                />

                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <Button
                    variant="outline"
                    onClick={() => selected && failMutation.mutate(selected.id)}
                    disabled={!note.trim() || failMutation.isPending || passMutation.isPending}
                  >
                    <XCircle size={15} /> Không đạt
                  </Button>
                  <Button
                    onClick={() => selected && passMutation.mutate(selected.id)}
                    disabled={!canPassQc || passMutation.isPending || failMutation.isPending}
                  >
                    <ClipboardCheck size={15} /> Xác nhận QC đạt
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {selected ? (
            <Card className="self-start">
              <CardHead title="Lịch sử QC của lệnh" sub={`${inspections.length} phiếu`} />
              <div className="divide-y divide-line/70">
                {inspections.length === 0 ? (
                  <p className="px-4 py-4 text-center text-[11.5px] text-muted">Chưa có phiếu QC nào.</p>
                ) : (
                  inspections.map((inspection) => (
                    <div key={inspection.id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[11.5px] font-semibold text-ink">{formatDateTime(inspection.inspectedAt)}</p>
                        {inspection.failureReason ? (
                          <p className="mt-0.5 text-[11px] text-muted">{inspection.failureReason}</p>
                        ) : null}
                      </div>
                      <Badge tone={inspection.result === 'PASSED' ? 'success' : 'danger'}>
                        {inspection.result === 'PASSED' ? 'Đạt' : 'Không đạt'}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>
          ) : null}

          {jobsQuery.isError && !selected ? (
            <Card>
              <EmptyState
                title="Không tải được danh sách QC"
                sub={describeWorkshopError(jobsQuery.error, 'Workshop-service không phản hồi.')}
                action={
                  <Button variant="outline" onClick={() => jobsQuery.refetch()}>
                    Thử lại
                  </Button>
                }
              />
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
