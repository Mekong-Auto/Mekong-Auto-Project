import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock3, Pause, Play, Check } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { jobCards } from '../../data/mock';
import type { TaskStatus } from '../../data/types';
import { Badge, Button, Card, PageHeader, Segmented } from '@mekong/ui';
import { formatTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

interface TaskRow {
  id: string;
  name: string;
  tech: string;
  status: TaskStatus;
  hours: number;
  jobId: string;
  model: string;
  plate: string;
  bay?: number;
  promise: string;
}

type Filter = 'ALL' | 'IN_PROGRESS' | 'PENDING' | 'FINISHED';

export function TasksPage() {
  const { user } = useAuth();
  const shortName = user?.displayName.split(' ').slice(-2).join(' ') ?? '';
  const isTech = user?.roles.includes('TECHNICIAN');

  const [rows, setRows] = useState<TaskRow[]>(() =>
    jobCards.flatMap((job) =>
      job.tasks.map((task) => ({
        id: `${job.id}-${task.id}`,
        name: task.name,
        tech: task.tech,
        status: task.status,
        hours: task.hours,
        jobId: job.id,
        model: job.model,
        plate: job.plate,
        bay: job.bay,
        promise: job.promise,
      })),
    ),
  );
  const [filter, setFilter] = useState<Filter>('ALL');

  const visible = useMemo(
    () =>
      rows
        .filter((row) => (isTech ? row.tech === shortName : true))
        .filter((row) => (filter === 'ALL' ? true : row.status === filter)),
    [rows, filter, isTech, shortName],
  );

  const update = (id: string, status: TaskStatus) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, status } : row)));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Việc của tôi"
        sub={isTech ? `Hạng mục được giao cho ${shortName}` : 'Toàn bộ hạng mục đang thi công trong xưởng'}
        actions={<Badge tone="brand" className="px-3 py-1.5 text-[11px]">{visible.length} hạng mục</Badge>}
      />

      <Segmented
        value={filter}
        onChange={setFilter}
        items={[
          { id: 'ALL', label: 'Tất cả' },
          { id: 'IN_PROGRESS', label: 'Đang làm' },
          { id: 'PENDING', label: 'Chưa bắt đầu' },
          { id: 'FINISHED', label: 'Hoàn thành' },
        ]}
      />

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((task) => (
          <Card key={task.id} className="flex flex-col p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-extrabold text-ink">{task.name}</p>
                <Link to={`/staff/service/job-cards/${task.jobId}`} className="mt-0.5 block text-[11px] font-semibold text-brand-600 hover:underline">
                  {task.jobId} · {task.plate}
                </Link>
              </div>
              <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
            </div>

            <p className="mt-1 text-[11px] text-muted">
              {task.model} {task.bay ? `· Khoang ${task.bay}` : ''} · {task.tech} · {task.hours} giờ
            </p>

            <div className="mt-3 flex items-center gap-1.5 text-[10.5px] text-muted">
              <Clock3 size={11} /> Hứa trả {formatTime(task.promise)}
            </div>

            <div className="mt-3 flex gap-2 border-t border-line pt-3">
              {task.status === 'FINISHED' ? (
                <span className={cn('inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700')}>
                  <Check size={13} /> Đã hoàn thành
                </span>
              ) : task.status === 'IN_PROGRESS' ? (
                <>
                  <Button size="sm" variant="outline" onClick={() => update(task.id, 'PAUSED')}>
                    <Pause size={12} /> Tạm dừng
                  </Button>
                  <Button size="sm" onClick={() => update(task.id, 'FINISHED')}>
                    <Check size={12} /> Hoàn thành
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={() => update(task.id, 'IN_PROGRESS')}>
                  <Play size={12} /> Bắt đầu
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>

      {visible.length === 0 ? (
        <Card>
          <p className="px-4 py-10 text-center text-[12px] text-muted">Không có hạng mục nào ở trạng thái này.</p>
        </Card>
      ) : null}
    </div>
  );
}
