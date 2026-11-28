import { useMemo, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock3, GripVertical, LayoutGrid, UserRound, Wrench } from 'lucide-react';
import { bays as seedBays, jobCards as seedJobs, jobTotal } from '../../data/mock';
import type { Bay, JobCard, JobStatus } from '../../data/types';
import { Badge, Button, Card, CardHead, Drawer, PageHeader, Segmented } from '@mekong/ui';
import { formatCompact, formatTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

const COLUMNS: Array<{ id: string; label: string; statuses: JobStatus[] }> = [
  { id: 'queue', label: 'Chờ phân công', statuses: ['INTAKE', 'QUOTED'] },
  { id: 'working', label: 'Đang thi công', statuses: ['IN_PROGRESS'] },
  { id: 'qc', label: 'Chờ QC', statuses: ['QC_PENDING'] },
  { id: 'done', label: 'Hoàn tất hôm nay', statuses: ['COMPLETED', 'PAYMENT_PENDING'] },
];

const BAY_TONE: Record<Bay['status'], string> = {
  BUSY: 'border-brand-200 bg-brand-50 text-brand-700',
  QC: 'border-amber-200 bg-amber-50 text-amber-700',
  DONE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  FREE: 'border-line bg-white text-muted/60',
};

function bayStatusFor(status: JobStatus): Bay['status'] {
  if (status === 'IN_PROGRESS') return 'BUSY';
  if (status === 'QC_PENDING') return 'QC';
  if (status === 'COMPLETED') return 'DONE';
  return 'FREE';
}

export function KanbanPage() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<JobCard[]>(seedJobs);
  const [bays, setBays] = useState<Bay[]>(seedBays);
  const [dragging, setDragging] = useState<string | null>(null);
  const [bayDetail, setBayDetail] = useState<Bay | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'URGENT'>('ALL');

  const columns = useMemo(
    () =>
      COLUMNS.map((column) => ({
        ...column,
        jobs: jobs.filter(
          (job) =>
            column.statuses.includes(job.status) &&
            (filter === 'ALL' || (job.promise && new Date(job.promise).getTime() - Date.now() < 2 * 60 * 60 * 1000)),
        ),
      })),
    [jobs, filter],
  );

  const assigned = useMemo(() => bays.filter((bay) => bay.jobId).length, [bays]);

  const moveJob = (jobId: string, status: JobStatus) => {
    setJobs((current) =>
      current.map((job) => {
        if (job.id !== jobId) return job;
        let bay = job.bay;

        if (status === 'IN_PROGRESS' && !bay) {
          const free = bays.find((item) => item.status === 'FREE');
          if (free) {
            bay = free.no;
            setBays((currentBays) =>
              currentBays.map((item) => (item.no === free.no ? { ...item, status: 'BUSY', jobId } : item)),
            );
          }
        }
        if (status === 'COMPLETED' || status === 'PAYMENT_PENDING') {
          setBays((currentBays) =>
            currentBays.map((item) => (item.jobId === jobId ? { ...item, status: 'DONE' } : item)),
          );
        }
        if (status === 'QC_PENDING') {
          setBays((currentBays) => currentBays.map((item) => (item.jobId === jobId ? { ...item, status: 'QC' } : item)));
        }
        return { ...job, status, bay };
      }),
    );
  };

  const onDrop = (event: DragEvent, statuses: JobStatus[]) => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || dragging;
    if (id && statuses[0]) moveJob(id, statuses[0]);
    setDragging(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Điều phối 25 khoang"
        sub="Kéo thẻ giữa các cột để đổi trạng thái. Thẻ quá hạn hứa trả khách được đánh dấu đỏ."
        actions={
          <>
            <Segmented
              value={filter}
              onChange={setFilter}
              items={[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'URGENT', label: 'Sắp trễ', count: jobs.filter((job) => new Date(job.promise).getTime() - Date.now() < 7200000).length },
              ]}
            />
            <Button variant="outline">
              <Wrench size={15} /> Phân công tự động
            </Button>
          </>
        }
      />

      <Card>
        <CardHead
          title="Sơ đồ khoang"
          sub={`${assigned}/25 khoang đang sử dụng · nhấn để xem chi tiết`}
          action={<span className="text-[11px] font-bold text-muted">09:42</span>}
        />
        <div className="grid grid-cols-5 gap-1.5 p-4 sm:grid-cols-10 xl:grid-cols-[repeat(13,minmax(0,1fr))]">
          {bays.map((bay) => {
            const job = bay.jobId ? jobs.find((item) => item.id === bay.jobId) : undefined;
            return (
              <button
                key={bay.no}
                type="button"
                onClick={() => setBayDetail(bay)}
                title={job ? `${job.id} · ${job.model}` : 'Khoang trống'}
                className={cn(
                  'grid h-10 place-items-center rounded-lg border text-[10.5px] font-extrabold transition-transform hover:-translate-y-0.5',
                  BAY_TONE[bay.status],
                )}
              >
                {String(bay.no).padStart(2, '0')}
              </button>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((column) => (
          <section
            key={column.id}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => onDrop(event, column.statuses)}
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
                const done = job.tasks.filter((task) => task.status === 'FINISHED').length;
                const urgent = new Date(job.promise).getTime() - Date.now() < 2 * 60 * 60 * 1000;
                return (
                  <article
                    key={job.id}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('text/plain', job.id);
                      setDragging(job.id);
                    }}
                    onClick={() => navigate(`/staff/service/job-cards/${job.id}`)}
                    className="group cursor-grab rounded-xl border border-line bg-white p-3 transition-shadow hover:shadow-md active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 font-mono text-[10px] text-muted">
                        <GripVertical size={11} className="opacity-0 transition-opacity group-hover:opacity-60" />
                        {job.id}
                      </span>
                      {urgent ? <Badge tone="danger">Gấp</Badge> : <Badge tone="neutral">{job.bay ? `K${job.bay}` : 'Chờ'}</Badge>}
                    </div>

                    <p className="mt-1 truncate text-[12.5px] font-extrabold text-ink">{job.model}</p>
                    <p className="mt-0.5 text-[10.5px] text-muted">
                      <span className="font-bold text-ink-3">{job.plate}</span> · {job.customer}
                    </p>

                    <div className="mt-2 flex items-center gap-1.5">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-mist-2">
                        <div
                          className="h-full rounded-full bg-brand-500"
                          style={{ width: `${job.tasks.length ? (done / job.tasks.length) * 100 : 0}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-muted">
                        {done}/{job.tasks.length}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between border-t border-line/70 pt-2 text-[10px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <UserRound size={11} /> {job.tech ?? 'Chưa gán'}
                      </span>
                      <span className={cn('inline-flex items-center gap-1 tabular-nums', urgent && 'font-bold text-red-600')}>
                        <Clock3 size={11} /> {formatTime(job.promise)}
                      </span>
                    </div>
                  </article>
                );
              })}
              {column.jobs.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line/80 px-2 py-6 text-center text-[10.5px] text-muted">
                  Kéo thẻ vào đây
                </p>
              ) : null}
            </div>
          </section>
        ))}
      </div>

      <Drawer
        open={Boolean(bayDetail)}
        onClose={() => setBayDetail(null)}
        title={bayDetail ? `Khoang ${String(bayDetail.no).padStart(2, '0')}` : ''}
        sub={bayDetail ? statusOf(bayDetail.status === 'BUSY' ? 'IN_PROGRESS' : bayDetail.status === 'QC' ? 'QC_PENDING' : bayDetail.status === 'DONE' ? 'COMPLETED' : 'FREE').label : undefined}
        footer={
          bayDetail?.jobId ? (
            <Button className="w-full" onClick={() => navigate(`/staff/service/job-cards/${bayDetail.jobId}`)}>
              <LayoutGrid size={15} /> Mở Job Card
            </Button>
          ) : null
        }
      >
        {bayDetail ? (
          (() => {
            const job = jobs.find((item) => item.id === bayDetail.jobId);
            if (!job) return <p className="text-[12px] text-muted">Khoang đang trống, sẵn sàng nhận xe.</p>;
            return (
              <div className="flex flex-col gap-3">
                <div className="rounded-xl bg-mist p-3">
                  <p className="font-mono text-[10.5px] text-muted">{job.id}</p>
                  <p className="mt-0.5 text-[14px] font-extrabold text-ink">{job.model}</p>
                  <p className="text-[11.5px] text-muted">
                    {job.plate} · {job.customer}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                  <div className="rounded-xl border border-line p-2.5">
                    <p className="text-[10px] tracking-wide text-muted uppercase">Kỹ thuật viên</p>
                    <p className="font-bold text-ink">{job.tech ?? '—'}</p>
                  </div>
                  <div className="rounded-xl border border-line p-2.5">
                    <p className="text-[10px] tracking-wide text-muted uppercase">Hứa trả khách</p>
                    <p className="font-bold text-ink tabular-nums">{formatTime(job.promise)}</p>
                  </div>
                  <div className="rounded-xl border border-line p-2.5">
                    <p className="text-[10px] tracking-wide text-muted uppercase">Hạng mục</p>
                    <p className="font-bold text-ink">
                      {job.tasks.filter((task) => task.status === 'FINISHED').length}/{job.tasks.length}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line p-2.5">
                    <p className="text-[10px] tracking-wide text-muted uppercase">Tạm tính</p>
                    <p className="font-bold text-ink">{formatCompact(jobTotal(job))}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  {job.tasks.map((task) => (
                    <div key={task.id} className="flex items-center justify-between rounded-lg border border-line px-2.5 py-2 text-[11px]">
                      <span className="truncate text-ink-3">{task.name}</span>
                      <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()
        ) : null}
      </Drawer>
    </div>
  );
}
