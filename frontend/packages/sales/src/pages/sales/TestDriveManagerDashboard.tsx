import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CarFront,
  Check,
  Clock,
  MessageSquareText,
  Users,
  X,
} from 'lucide-react';
import { Badge, Card, CardHead, Drawer, Segmented, StatCard } from '@mekong/ui';
import { formatDate, formatTime } from '@mekong/ui';
import type { LeadAssignee, TestDriveResponse } from '../../features/sales/types';

type TrendScale = 'DAY' | 'WEEK' | 'MONTH';

interface TrendBucket {
  key: string;
  label: string;
  start: Date;
  end: Date;
  scheduled: number;
  completed: number;
  cancelled: number;
}

interface StaffPerformance {
  id: string;
  name: string;
  total: number;
  completed: number;
  cancelled: number;
  waitingFeedback: number;
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, amount: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
};

function startOfWeek(date: Date): Date {
  const mondayOffset = (date.getDay() + 6) % 7;
  return addDays(startOfDay(date), -mondayOffset);
}

function createTrendBuckets(scale: TrendScale, now: Date): TrendBucket[] {
  if (scale === 'DAY') {
    const first = addDays(startOfDay(now), -3);
    return Array.from({ length: 7 }, (_, index) => {
      const start = addDays(first, index);
      return {
        key: start.toISOString(),
        label: start.toLocaleDateString('vi-VN', { weekday: 'short', day: 'numeric' }),
        start,
        end: addDays(start, 1),
        scheduled: 0,
        completed: 0,
        cancelled: 0,
      };
    });
  }

  if (scale === 'WEEK') {
    const first = addDays(startOfWeek(now), -5 * 7);
    return Array.from({ length: 6 }, (_, index) => {
      const start = addDays(first, index * 7);
      const end = addDays(start, 7);
      return {
        key: start.toISOString(),
        label: `${start.getDate()}/${start.getMonth() + 1}`,
        start,
        end,
        scheduled: 0,
        completed: 0,
        cancelled: 0,
      };
    });
  }

  const first = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  return Array.from({ length: 6 }, (_, index) => {
    const start = new Date(first.getFullYear(), first.getMonth() + index, 1);
    return {
      key: start.toISOString(),
      label: start.toLocaleDateString('vi-VN', { month: 'short' }),
      start,
      end: new Date(start.getFullYear(), start.getMonth() + 1, 1),
      scheduled: 0,
      completed: 0,
      cancelled: 0,
    };
  });
}

function getTrend(rows: TestDriveResponse[], scale: TrendScale, now: Date): TrendBucket[] {
  const buckets = createTrendBuckets(scale, now);
  for (const row of rows) {
    const appointmentDate = new Date(row.appointmentDate);
    const bucket = buckets.find(
      (item) => appointmentDate >= item.start && appointmentDate < item.end,
    );
    if (!bucket) continue;
    if (row.status === 'SCHEDULED') bucket.scheduled += 1;
    if (row.status === 'COMPLETED') bucket.completed += 1;
    if (row.status === 'CANCELLED') bucket.cancelled += 1;
  }
  return buckets;
}

function getStaffPerformance(
  rows: TestDriveResponse[],
  staff: LeadAssignee[],
): StaffPerformance[] {
  const byId = new Map<string, StaffPerformance>();
  for (const member of staff) {
    byId.set(member.id, {
      id: member.id,
      name: member.name,
      total: 0,
      completed: 0,
      cancelled: 0,
      waitingFeedback: 0,
    });
  }

  for (const row of rows) {
    const member = byId.get(row.salesStaffId) ?? {
      id: row.salesStaffId,
      name: `NV · ${row.salesStaffId.slice(0, 8)}`,
      total: 0,
      completed: 0,
      cancelled: 0,
      waitingFeedback: 0,
    };
    member.total += 1;
    if (row.status === 'COMPLETED') {
      member.completed += 1;
      if (!row.feedbackNotes?.trim()) member.waitingFeedback += 1;
    }
    if (row.status === 'CANCELLED') member.cancelled += 1;
    byId.set(member.id, member);
  }

  return [...byId.values()].sort((first, second) => second.total - first.total || first.name.localeCompare(second.name, 'vi'));
}

export function TestDriveManagerDashboard({
  rows,
  staff,
  onSelectAppointment,
}: {
  rows: TestDriveResponse[];
  staff: LeadAssignee[];
  onSelectAppointment: (row: TestDriveResponse) => void;
}) {
  const [trendScale, setTrendScale] = useState<TrendScale>('WEEK');
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);
  const todayKey = startOfDay(now).toDateString();
  const todayCount = rows.filter((row) => new Date(row.appointmentDate).toDateString() === todayKey).length;
  const upcomingCount = rows.filter(
    (row) => row.status === 'SCHEDULED' && new Date(row.appointmentDate) >= now,
  ).length;
  const completedCount = rows.filter((row) => row.status === 'COMPLETED').length;
  const cancelledCount = rows.filter((row) => row.status === 'CANCELLED').length;
  const waitingFeedbackCount = rows.filter(
    (row) => row.status === 'COMPLETED' && !row.feedbackNotes?.trim(),
  ).length;
  const completionBase = completedCount + cancelledCount;
  const completionRate = completionBase ? Math.round((completedCount / completionBase) * 100) : 0;
  const trend = useMemo(() => getTrend(rows, trendScale, now), [now, rows, trendScale]);
  const performance = useMemo(() => getStaffPerformance(rows, staff), [rows, staff]);
  const selectedStaff = performance.find((member) => member.id === selectedStaffId) ?? null;
  const selectedStaffRows = useMemo(
    () =>
      selectedStaff
        ? rows
            .filter((row) => row.salesStaffId === selectedStaff.id)
            .sort((first, second) => new Date(first.appointmentDate).getTime() - new Date(second.appointmentDate).getTime())
        : [],
    [rows, selectedStaff],
  );
  const upcomingRows = useMemo(
    () =>
      rows
        .filter((row) => row.status === 'SCHEDULED' && new Date(row.appointmentDate) >= now)
        .sort((first, second) => new Date(first.appointmentDate).getTime() - new Date(second.appointmentDate).getTime())
        .slice(0, 5),
    [now, rows],
  );
  const vins = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.vin, (counts.get(row.vin) ?? 0) + 1);
    return [...counts.entries()].sort((first, second) => second[1] - first[1]).slice(0, 5);
  }, [rows]);
  const maxTrend = Math.max(1, ...trend.map((item) => item.scheduled + item.completed + item.cancelled));
  const maxVinCount = Math.max(1, ...vins.map(([, count]) => count));
  const selectedStaffClosed = selectedStaff
    ? selectedStaff.completed + selectedStaff.cancelled
    : 0;
  const selectedStaffCompletionRate = selectedStaffClosed
    ? Math.round(((selectedStaff?.completed ?? 0) / selectedStaffClosed) * 100)
    : 0;

  return (
    <section aria-label="Tổng quan quản lý lịch lái thử" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Tổng lịch" value={rows.length} hint="Trong phạm vi bộ lọc" icon={<CalendarDays size={16} />} />
        <StatCard label="Lịch hôm nay" value={todayCount} hint="Theo ngày hẹn" tone="brand" icon={<Clock size={16} />} />
        <StatCard label="Sắp diễn ra" value={upcomingCount} hint="Lịch đã lên kế hoạch" tone="brand" icon={<CalendarDays size={16} />} />
        <StatCard label="Đã hoàn thành" value={completedCount} hint={`${completionRate}% trên lịch đã kết thúc`} tone="success" icon={<Check size={16} />} />
        <StatCard label="Tỷ lệ hoàn thành" value={`${completionRate}%`} hint={`${completedCount}/${completionBase} lịch đã kết thúc`} tone="success" icon={<Check size={16} />} />
        <StatCard label="Đã hủy" value={cancelledCount} hint="Theo trạng thái backend" tone="danger" icon={<X size={16} />} />
        <StatCard label="Thiếu phản hồi" value={waitingFeedbackCount} hint="Đã xong, chưa có ghi chú" tone="warn" icon={<MessageSquareText size={16} />} />
        <StatCard label="Nhân viên có lịch" value={performance.filter((item) => item.total > 0).length} hint={`Trên ${performance.length} nhân viên`} icon={<Users size={16} />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHead
            title="Lịch lái thử theo thời gian"
            sub="Phân loại theo trạng thái thực tế"
            action={
              <Segmented
                value={trendScale}
                onChange={setTrendScale}
                items={[
                  { id: 'DAY', label: 'Ngày' },
                  { id: 'WEEK', label: 'Tuần' },
                  { id: 'MONTH', label: 'Tháng' },
                ]}
              />
            }
          />
          <div className="px-4 pt-3">
            <div className="flex flex-wrap gap-3 text-[10px] font-semibold text-muted">
              <span><i className="mr-1 inline-block size-2 rounded-sm bg-brand-500" />Đã lên lịch</span>
              <span><i className="mr-1 inline-block size-2 rounded-sm bg-emerald-500" />Hoàn thành</span>
              <span><i className="mr-1 inline-block size-2 rounded-sm bg-rose-400" />Đã hủy</span>
            </div>
          </div>
          <div className="flex h-44 items-end gap-2 px-4 pb-4 pt-3">
            {trend.map((bucket) => {
              const total = bucket.scheduled + bucket.completed + bucket.cancelled;
              const height = (total / maxTrend) * 112;
              return (
                <div key={bucket.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] font-bold tabular-nums text-ink">{total || ''}</span>
                  <div
                    className="flex w-full max-w-9 flex-col justify-end overflow-hidden rounded-t-md bg-mist"
                    style={{ height: Math.max(height, total ? 4 : 0) }}
                    title={`${bucket.label}: ${bucket.scheduled} đã lên lịch, ${bucket.completed} hoàn thành, ${bucket.cancelled} đã hủy`}
                  >
                    {bucket.cancelled ? <div className="bg-rose-400" style={{ height: `${(bucket.cancelled / maxTrend) * 112}px` }} /> : null}
                    {bucket.completed ? <div className="bg-emerald-500" style={{ height: `${(bucket.completed / maxTrend) * 112}px` }} /> : null}
                    {bucket.scheduled ? <div className="bg-brand-500" style={{ height: `${(bucket.scheduled / maxTrend) * 112}px` }} /> : null}
                  </div>
                  <span className="truncate text-[9px] font-medium text-muted">{bucket.label}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHead
            title="Hiệu suất theo nhân viên"
            sub="Lịch, hoàn thành, hủy và phản hồi còn thiếu"
          />
          <div className="max-h-64 overflow-y-auto p-4">
            {performance.length ? (
              <div className="space-y-3">
                {performance.map((member) => {
                  const closed = member.completed + member.cancelled;
                  const rate = closed ? Math.round((member.completed / closed) * 100) : 0;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedStaffId(member.id)}
                      aria-label={`Xem chi tiết lịch của ${member.name}`}
                      className="block w-full rounded-lg p-2 text-left transition-colors hover:bg-mist/60 focus-visible:outline-2 focus-visible:outline-brand-600"
                    >
                      <div className="mb-1 flex items-center justify-between gap-3 text-[11px]">
                        <span className="truncate font-bold text-ink">{member.name}</span>
                        <span className="shrink-0 font-semibold text-brand-700">Xem chi tiết</span>
                      </div>
                      <p className="mb-1 text-[10px] text-muted">
                        {member.total} lịch · {member.completed} hoàn thành · {member.cancelled} hủy · {member.waitingFeedback} thiếu phản hồi · {rate}%
                      </p>
                      <div className="h-2 overflow-hidden rounded-full bg-mist">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${rate}%` }}
                          title={`${rate}% trên các lịch đã kết thúc`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="py-8 text-center text-[12px] text-muted">Chưa có dữ liệu nhân viên.</p>
            )}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <CardHead
          title="Lượt lái thử theo VIN"
          sub="API hiện cung cấp VIN, chưa có thông tin dòng xe/phiên bản."
          action={<CarFront size={16} className="text-muted" />}
        />
        <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
          {vins.length ? vins.map(([vin, count]) => (
            <div key={vin} className="rounded-xl border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[10px] font-bold text-ink">{vin}</span>
                <span className="text-[11px] font-extrabold tabular-nums text-brand-700">{count}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${(count / maxVinCount) * 100}%` }} />
              </div>
            </div>
          )) : (
            <p className="py-5 text-[12px] text-muted">Chưa có dữ liệu VIN trong phạm vi lọc.</p>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHead title="Lịch sắp tới" sub="5 lịch đã lên lịch gần nhất" />
        {upcomingRows.length ? (
          <div className="divide-y divide-line">
            {upcomingRows.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => onSelectAppointment(row)}
                className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-mist/50"
              >
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-bold text-ink">
                    {row.customer?.fullName ?? `Lead ${row.leadId.slice(0, 8)}`}
                  </p>
                  <p className="mt-1 truncate font-mono text-[10px] text-muted">
                    {row.vin} · {staff.find((member) => member.id === row.salesStaffId)?.name ?? `NV · ${row.salesStaffId.slice(0, 8)}`}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-ink">
                  {formatDate(row.appointmentDate)} · {formatTime(row.appointmentDate)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="px-4 py-6 text-center text-[12px] text-muted">Chưa có lịch lái thử sắp tới.</p>
        )}
      </Card>

      <Drawer
        open={Boolean(selectedStaff)}
        onClose={() => setSelectedStaffId(null)}
        title={selectedStaff ? `Hiệu suất · ${selectedStaff.name}` : 'Hiệu suất nhân viên'}
        sub="Lịch lái thử trong phạm vi bộ lọc hiện tại"
      >
        {selectedStaff ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <StatCard label="Tổng lịch" value={selectedStaff.total} />
              <StatCard label="Hoàn thành" value={selectedStaff.completed} tone="success" />
              <StatCard label="Đã hủy" value={selectedStaff.cancelled} tone="danger" />
              <StatCard label="Thiếu phản hồi" value={selectedStaff.waitingFeedback} tone="warn" />
              <StatCard label="Tỷ lệ hoàn thành" value={`${selectedStaffCompletionRate}%`} hint="Trên lịch đã kết thúc" />
            </div>
            <div>
              <h3 className="mb-3 text-[13px] font-extrabold text-ink">Lịch của nhân viên</h3>
              {selectedStaffRows.length ? (
                <div className="space-y-2">
                  {selectedStaffRows.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        setSelectedStaffId(null);
                        onSelectAppointment(row);
                      }}
                      className="w-full rounded-xl border border-line p-3 text-left transition-colors hover:border-brand-300 hover:bg-mist/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-mono text-[10px] text-muted">{row.id.slice(0, 8).toUpperCase()}</span>
                        <Badge tone={row.status === 'COMPLETED' ? 'success' : row.status === 'CANCELLED' ? 'danger' : 'brand'}>
                          {row.status === 'COMPLETED' ? 'Đã hoàn thành' : row.status === 'CANCELLED' ? 'Đã hủy' : 'Đã lên lịch'}
                        </Badge>
                      </div>
                      <p className="mt-2 text-[12px] font-bold text-ink">
                        {row.customer?.fullName ?? `Lead ${row.leadId.slice(0, 8)}`}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {row.customer?.phone ?? 'Chưa có số điện thoại'} · {row.vin}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {formatDate(row.appointmentDate)} · {formatTime(row.appointmentDate)} – {formatTime(row.endAt)}
                        {' · '}
                        {row.feedbackNotes?.trim() ? 'Đã có phản hồi' : 'Chưa có phản hồi'}
                      </p>
                      <span className="mt-2 inline-block text-[10px] font-bold text-brand-700">Xem chi tiết</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-[12px] text-muted">Nhân viên chưa có lịch trong phạm vi này.</p>
              )}
            </div>
          </div>
        ) : null}
      </Drawer>
    </section>
  );
}
