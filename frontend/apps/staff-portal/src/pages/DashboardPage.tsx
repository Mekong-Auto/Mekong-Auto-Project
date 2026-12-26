import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  ArrowUpRight,
  CalendarClock,
  CarFront,
  CircleDollarSign,
  ClipboardCheck,
  Gauge,
  PackageCheck,
  Wrench,
} from 'lucide-react';
import {
  describeWorkshopError,
  getStaffDashboardSummary,
  getStaffServiceBays,
  listStaffJobCards,
  listStaffMaintenanceReminders,
  listStaffTechnicianTasks,
} from '@mekong/api-client';
import { Badge, Card, CardHead, PageHeader, Progress, StatCard, buttonClass } from '@mekong/ui';
import type { Tone } from '@mekong/ui';
import { formatDate, formatTime, formatVND } from '@mekong/ui';
import { statusOf } from '../shared/lib/status';
import { isTechnicianRole } from '../shared/lib/roles';
import { cn } from '@mekong/ui';

interface MyTask {
  id: string;
  title: string;
  meta: string;
  to: string;
  badge?: { label: string; tone: Tone };
}

export function DashboardPage() {
  const { user } = useAuth();
  const roles = (user?.roles ?? []).map((item) => item.replace(/^ROLE_/i, '').toUpperCase());
  const role = roles[0];
  const hasAnyRole = (allowed: string[]) => roles.some((item) => allowed.includes(item));
  const can = (permission: string) => user?.permissions.includes(permission) ?? false;
  const isTechnician = isTechnicianRole(user?.roles);
  // Khớp 1:1 SecurityConfig.java để không bắn 403 khi role ngoài xưởng hoặc role quản trị mở Dashboard.
  const canViewJobs =
    !isTechnician &&
    hasAnyRole([
      'SERVICE_ADVISOR',
      'FOREMAN_QC',
      'WARRANTY_SPECIALIST',
      'MANAGER',
      'GM',
      'ADMIN',
      'SYSTEM_ADMIN',
      'GENERAL_MANAGER',
      'SERVICE_MANAGER',
    ]);
  const canViewBays =
    !isTechnician &&
    hasAnyRole([
      'SERVICE_ADVISOR',
      'FOREMAN_QC',
      'MANAGER',
      'GM',
      'ADMIN',
      'SYSTEM_ADMIN',
      'GENERAL_MANAGER',
      'SERVICE_MANAGER',
    ]);
  const canViewReminders = !isTechnician && hasAnyRole(['SERVICE_ADVISOR', 'FOREMAN_QC']);
  const canViewSummary = hasAnyRole([
    'SERVICE_ADVISOR',
    'FOREMAN_QC',
    'ADMIN',
    'SYSTEM_ADMIN',
    'GENERAL_MANAGER',
    'SALES_MANAGER',
  ]);

  const jobsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    enabled: canViewJobs,
    staleTime: 30_000,
  });
  const baysQuery = useQuery({
    queryKey: ['staff-service-bays'],
    queryFn: () => getStaffServiceBays(),
    enabled: canViewBays,
    staleTime: 30_000,
  });
  const technicianTasksQuery = useQuery({
    queryKey: ['staff-technician-tasks', 'dashboard'],
    queryFn: () => listStaffTechnicianTasks({ includeFinished: true, size: 200 }),
    enabled: isTechnician,
    staleTime: 30_000,
    refetchInterval: isTechnician ? 30_000 : undefined,
  });
  const remindersQuery = useQuery({
    queryKey: ['staff-maintenance-reminders'],
    queryFn: () => listStaffMaintenanceReminders(),
    enabled: canViewReminders,
    staleTime: 60_000,
  });
  const summaryQuery = useQuery({
    queryKey: ['staff-dashboard-summary'],
    queryFn: () => getStaffDashboardSummary(),
    enabled: canViewSummary,
    staleTime: 60_000,
  });

  if (isTechnician) {
    const techTasks = technicianTasksQuery.data ?? [];
    const techLoading = technicianTasksQuery.isPending;
    const workingTasks = techTasks.filter((task) => task.status === 'IN_PROGRESS');
    const pausedTasks = techTasks.filter((task) => task.status === 'PAUSED');
    const waitingTasks = techTasks.filter((task) => task.status === 'PENDING' || task.status === 'DISPATCHED');
    const openStatuses = ['PENDING', 'DISPATCHED', 'IN_PROGRESS', 'PAUSED'];
    const openTasks = techTasks.filter((task) => openStatuses.includes(task.status));
    const estimatedHours = openTasks.reduce((sum, task) => {
      const hours = Number(task.standardLaborHours);
      return sum + (Number.isFinite(hours) ? hours : 0);
    }, 0);
    const roundedHours = Math.round(estimatedHours * 10) / 10;
    const todayKey = new Date().toDateString();
    const finishedToday = techTasks.filter((task) => {
      if (task.status !== 'FINISHED' || !task.finishedAt) return false;
      const finishedAt = new Date(task.finishedAt);
      return !Number.isNaN(finishedAt.getTime()) && finishedAt.toDateString() === todayKey;
    });
    const order: Record<string, number> = { IN_PROGRESS: 0, PAUSED: 1, DISPATCHED: 2, PENDING: 3 };
    const sortedOpenTasks = [...openTasks].sort(
      (a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9),
    );

    return (
      <div className="flex flex-col gap-5">
        <PageHeader
          eyebrow="Bảng điều khiển kỹ thuật viên"
          title={`Chào ${user?.displayName ?? 'bạn'}, hôm nay làm gì?`}
          sub={`${formatDate(new Date())} · Ca sáng 08:00 – 12:00 · Chi nhánh Biên Hòa`}
          actions={
            <>
              <Link to="/staff/service/tasks" className={buttonClass('primary')}>
                <Wrench size={15} /> Mở việc của tôi
              </Link>
              {can('JOB_CARD_VIEW') ? (
                <Link to="/staff/service/job-cards" className={buttonClass('outline')}>
                  <ClipboardCheck size={15} /> Lệnh sửa chữa
                </Link>
              ) : null}
            </>
          }
        />

        {technicianTasksQuery.error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
            {describeWorkshopError(
              technicianTasksQuery.error,
              'Không tải được hạng mục được giao từ workshop-service.',
            )}
          </div>
        ) : null}

        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard
            label="Đang làm"
            value={techLoading ? '—' : workingTasks.length}
            hint={
              techLoading
                ? 'Đang tải…'
                : pausedTasks.length > 0
                  ? `${pausedTasks.length} tạm dừng`
                  : 'Sẵn sàng nhận việc'
            }
            icon={<Wrench size={15} />}
            tone="brand"
          />
          <StatCard
            label="Chờ bắt đầu"
            value={techLoading ? '—' : waitingTasks.length}
            hint={techLoading ? 'Đang tải…' : 'Hạng mục đã phân công chờ bạn'}
            icon={<CalendarClock size={15} />}
            tone="warn"
          />
          <StatCard
            label="Ước tính giờ"
            value={techLoading ? '—' : `${roundedHours.toLocaleString('vi-VN')} h`}
            hint={techLoading ? 'Đang tải…' : `${openTasks.length} hạng mục đang mở`}
            icon={<Gauge size={15} />}
            tone="success"
          />
          <StatCard
            label="Hoàn thành hôm nay"
            value={techLoading ? '—' : finishedToday.length}
            hint={techLoading ? 'Đang tải…' : 'Tính theo giờ kết thúc thực tế'}
            icon={<ClipboardCheck size={15} />}
            tone="brand"
          />
        </section>

        <Card>
          <CardHead
            title="Hạng mục được giao"
            sub="Cập nhật trạng thái và ghi chú kết quả ngay tại khoang"
            action={
              <Link to="/staff/service/tasks" className="text-[11px] font-bold text-brand-600 hover:underline">
                Xem tất cả
              </Link>
            }
          />
          <div className="divide-y divide-line/70">
            {techLoading ? (
              <p className="px-4 py-8 text-center text-[12px] text-muted">Đang tải hạng mục…</p>
            ) : sortedOpenTasks.length === 0 ? (
              <p className="px-4 py-8 text-center text-[12px] text-muted">
                Không còn việc nào đang chờ.
              </p>
            ) : (
              sortedOpenTasks.map((task) => (
                <Link
                  key={task.id}
                  to={`/staff/service/job-cards/${task.jobCardId}#inspection-flow`}
                  className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-mist/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-bold text-ink">{task.taskName}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted">
                      {task.jobCardNumber ?? task.jobCardId.slice(0, 8)} · {task.vin ?? '—'}
                    </p>
                    <p className="mt-0.5 truncate text-[10.5px] text-muted">
                      {task.vehicleModel ?? 'Xe'}
                      {task.licensePlate ? ` · ${task.licensePlate}` : ''} ·{' '}
                      {task.bayNumber ? `Khoang ${task.bayNumber}` : 'Chưa xếp khoang'} · Ước tính{' '}
                      {task.standardLaborHours} giờ
                      {task.startedAt ? ` · Bắt đầu ${formatTime(task.startedAt)}` : ''}
                    </p>
                  </div>
                  <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                  <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-muted/60" />
                </Link>
              ))
            )}
          </div>
        </Card>

        <p className="text-[10.5px] text-muted">
          Dữ liệu thật từ workshop-service theo tài khoản kỹ thuật viên · tự làm mới mỗi 30 giây.
        </p>
      </div>
    );
  }

  const jobs = jobsQuery.data ?? [];
  const bays = [...(baysQuery.data ?? [])].sort((a, b) => a.id - b.id);
  const loading = canViewJobs && jobsQuery.isPending;

  const openJobs = jobs.filter((job) => !['COMPLETED', 'CLOSED', 'CANCELLED'].includes(job.status));
  const inProgress = jobs.filter((job) => job.status === 'IN_PROGRESS').length;
  const waitingParts = jobs.filter((job) => job.status === 'WAITING_PARTS').length;
  const qcPending = jobs.filter((job) => job.status === 'QC_PENDING').length;
  const qcPassed = jobs.filter((job) => job.status === 'QC_PASSED').length;
  const paymentPending = jobs.filter((job) => job.status === 'PAYMENT_PENDING').length;
  const waitingSettlement = jobs.filter((job) => job.status === 'QC_PASSED' || job.status === 'PAYMENT_PENDING');

  const busy = bays.filter((bay) => bay.status === 'BUSY').length;
  const free = bays.filter((bay) => bay.status === 'AVAILABLE').length;
  const inactive = bays.filter((bay) => bay.status === 'INACTIVE').length;
  const activeBays = bays.length - inactive;
  const occupancy = activeBays > 0 ? Math.round((busy / activeBays) * 100) : 0;

  const jobById = new Map(jobs.map((job) => [job.id, job]));

  const tasks = ((): { title: string; sub: string; to: string; items: MyTask[] } => {
    if (role === 'TECHNICIAN') {
      const order: Record<string, number> = { IN_PROGRESS: 0, PAUSED: 1, DISPATCHED: 2, PENDING: 3 };
      return {
        title: 'Hạng mục được giao',
        sub: 'Cập nhật trạng thái ngay tại khoang',
        to: '/staff/service/tasks',
        items: (technicianTasksQuery.data ?? [])
          .filter((task) => task.status !== 'FINISHED')
          .sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9))
          .slice(0, 5)
          .map((task) => {
            const job = jobById.get(task.jobCardId);
            return {
              id: task.id,
              title: task.taskName,
              meta: `${job?.jobCardNumber ?? '—'} · ${job?.vin ?? '—'}${task.bayNumber ? ` · ${task.bayNumber}` : ''}`,
              to: `/staff/service/job-cards/${task.jobCardId}`,
              badge: { label: statusOf(task.status).label, tone: statusOf(task.status).tone },
            };
          }),
      };
    }

    if (role === 'FOREMAN_QC') {
      return {
        title: 'Hàng chờ kiểm định QC',
        sub: 'Xe đã hoàn tất thi công, chờ nghiệm thu',
        to: '/staff/service/qc',
        items: jobs
          .filter((job) => job.status === 'QC_PENDING')
          .map((job) => ({
            id: job.id,
            title: `${job.jobCardNumber} · ${job.vin}`,
            meta: `${job.bayNumber ?? 'Chưa xếp khoang'} · ${job.technicianNames?.join(', ') ?? 'Chưa gán KTV'}`,
            to: `/staff/service/job-cards/${job.id}`,
            badge: { label: 'Chờ QC', tone: 'warn' as const },
          })),
      };
    }

    return {
      title: 'Xe chờ quyết toán & bàn giao',
      sub: 'QC đạt → thu tiền → bàn giao → đóng hồ sơ',
      to: '/staff/service/handover',
      items: waitingSettlement.map((job) => ({
        id: job.id,
        title: `${job.jobCardNumber} · ${job.vin}`,
        meta: `${job.bayNumber ?? 'Không khoang'} · ${job.technicianNames?.join(', ') ?? 'Chưa gán KTV'}`,
        to: '/staff/service/handover',
        badge: { label: statusOf(job.status).label, tone: statusOf(job.status).tone },
      })),
    };
  })();

  const reminderPriority: Record<string, number> = { OVERDUE: 0, DUE_SOON: 1, UPCOMING: 2 };
  const reminders = [...(remindersQuery.data ?? [])]
    .sort((a, b) => (reminderPriority[a.status] ?? 9) - (reminderPriority[b.status] ?? 9))
    .slice(0, 5);

  const queryError = jobsQuery.error ?? baysQuery.error ?? undefined;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Bảng điều khiển"
        title={`Chào ${user?.displayName ?? 'bạn'}, hôm nay làm gì?`}
        sub={`${formatDate(new Date())} · Ca sáng 08:00 – 12:00 · Chi nhánh Biên Hòa`}
        actions={
          <>
            {can('JOB_CARD_VIEW') ? (
              <Link to="/staff/service/kanban" className={buttonClass('outline')}>
                <CalendarClock size={15} /> Điều phối khoang
              </Link>
            ) : null}
            {can('APPOINTMENT_MANAGE') ? (
              <Link to="/staff/service/reception" className={buttonClass('primary')}>
                <CarFront size={15} /> Tiếp nhận xe
              </Link>
            ) : null}
          </>
        }
      />

      {queryError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          {describeWorkshopError(queryError, 'Không tải được dữ liệu xưởng từ workshop-service.')}
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Lệnh sửa chữa đang mở"
          value={loading ? '—' : openJobs.length}
          hint={
            loading
              ? 'Đang tải…'
              : `${inProgress} đang thi công${waitingParts > 0 ? ` · ${waitingParts} chờ phụ tùng` : ''} · ${qcPending} chờ QC`
          }
          icon={<ClipboardCheck size={15} />}
          tone="brand"
        />
        <StatCard
          label="Chờ kiểm định QC"
          value={loading ? '—' : qcPending}
          hint="Xe đã xong thi công"
          icon={<Wrench size={15} />}
          tone="warn"
        />
        <StatCard
          label="Chờ quyết toán"
          value={loading ? '—' : qcPassed + paymentPending}
          hint={loading ? 'Đang tải…' : `${qcPassed} QC đạt · ${paymentPending} chờ thu tiền`}
          icon={<CircleDollarSign size={15} />}
          tone="danger"
        />
        <StatCard
          label="Lấp đầy khoang"
          value={!canViewBays || baysQuery.isPending ? '—' : `${occupancy}%`}
          hint={!canViewBays ? 'Không thuộc phạm vi xem khoang' : baysQuery.isPending ? 'Đang tải…' : `${busy} đang dùng · ${free} khoang trống`}
          icon={<Gauge size={15} />}
          tone="success"
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead
              title={tasks.title}
              sub={tasks.sub}
              action={
                <Link to={tasks.to} className="text-[11px] font-bold text-brand-600 hover:underline">
                  Xem tất cả
                </Link>
              }
            />
            <div className="divide-y divide-line/70">
              {tasks.items.length === 0 ? (
                <p className="px-4 py-8 text-center text-[12px] text-muted">
                  {loading ? 'Đang tải…' : 'Không còn việc nào đang chờ.'}
                </p>
              ) : (
                tasks.items.map((item) => (
                  <Link
                    key={item.id}
                    to={item.to}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-mist/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-bold text-ink">{item.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-muted">{item.meta}</p>
                    </div>
                    {item.badge ? <Badge tone={item.badge.tone}>{item.badge.label}</Badge> : null}
                    <ArrowUpRight size={14} className="shrink-0 text-muted/60" />
                  </Link>
                ))
              )}
            </div>
          </Card>

          {canViewBays ? (
          <Card>
            <CardHead
              title={`Sơ đồ ${bays.length || 25} khoang`}
              sub={`${busy} đang thi công · ${free} trống · ${inactive} tạm ngưng`}
              action={
                <Link to="/staff/service/kanban" className="text-[11px] font-bold text-brand-600 hover:underline">
                  Mở Kanban
                </Link>
              }
            />
            <div className="grid grid-cols-5 gap-1.5 p-4 sm:grid-cols-10">
              {baysQuery.isPending
                ? null
                : bays.map((bay) => (
                    <Link
                      key={bay.id}
                      to="/staff/service/kanban"
                      className={cn(
                        'grid h-10 place-items-center rounded-lg border text-[10.5px] font-extrabold transition-transform hover:-translate-y-0.5',
                        bay.status === 'BUSY' && 'border-brand-200 bg-brand-50 text-brand-700',
                        bay.status === 'AVAILABLE' && 'border-line bg-white text-muted/70',
                        bay.status === 'INACTIVE' && 'border-line bg-mist text-muted/40',
                      )}
                    >
                      {bay.bayNumber.replace('BAY-', '')}
                    </Link>
                  ))}
            </div>
            <div className="border-t border-line px-4 py-3">
              <Progress value={occupancy} />
              <p className="mt-1.5 text-[11px] text-muted">
                Công suất hôm nay <span className="font-bold text-ink">{occupancy}%</span> · còn {free} khoang trống
              </p>
            </div>
          </Card>
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
          {canViewReminders ? (
          <Card>
            <CardHead
              title="Nhắc bảo dưỡng"
              sub="Xe sắp đến hạn hoặc quá hạn mốc km"
              action={
                <Link to="/staff/service/maintenance" className="text-[11px] font-bold text-brand-600 hover:underline">
                  Xem tất cả
                </Link>
              }
            />
            <div className="flex flex-col gap-0.5 px-4 py-3">
              {remindersQuery.isPending ? (
                <p className="py-4 text-center text-[11.5px] text-muted">Đang tải…</p>
              ) : reminders.length === 0 ? (
                <p className="py-4 text-center text-[11.5px] text-muted">Chưa có xe nào cần nhắc.</p>
              ) : (
                reminders.map((reminder) => (
                  <Link
                    key={reminder.vin}
                    to="/staff/service/maintenance"
                    className="flex items-center justify-between gap-2 py-2 transition-colors hover:bg-mist/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-bold text-ink">
                        {reminder.customerName ?? `${reminder.model ?? 'Xe'} · ${reminder.licensePlate ?? reminder.vin}`}
                      </p>
                      <p className="mt-0.5 truncate text-[10.5px] text-muted">
                        {reminder.model ?? 'Xe'}
                        {reminder.licensePlate ? ` · ${reminder.licensePlate}` : ''} · hạn{' '}
                        {reminder.expectedDate ? formatDate(reminder.expectedDate) : '—'}
                      </p>
                    </div>
                    <Badge tone={statusOf(reminder.status).tone}>{statusOf(reminder.status).label}</Badge>
                  </Link>
                ))
              )}
            </div>
          </Card>
          ) : null}

          {canViewSummary ? (
            <Card>
              <CardHead
                title="Hiệu quả dịch vụ"
                sub="Toàn bộ dữ liệu xưởng"
                action={
                  <Link to="/staff/service/analytics" className="text-[11px] font-bold text-brand-600 hover:underline">
                    Báo cáo KPI →
                  </Link>
                }
              />
              {summaryQuery.isPending ? (
                <p className="px-4 py-5 text-center text-[11.5px] text-muted">Đang tải…</p>
              ) : summaryQuery.isError ? (
                <p className="px-4 py-5 text-center text-[11.5px] text-red-600">
                  {describeWorkshopError(summaryQuery.error, 'Không tải được tổng hợp.')}
                </p>
              ) : summaryQuery.data ? (
                <div className="grid grid-cols-2 gap-2 p-4">
                  <div className="rounded-xl border border-line p-2.5">
                    <p className="text-[10px] tracking-wide text-muted uppercase">Doanh thu</p>
                    <p className="mt-0.5 font-extrabold tabular-nums text-ink">
                      {formatVND(summaryQuery.data.totalRevenue)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-line p-2.5">
                    <p className="text-[10px] tracking-wide text-muted uppercase">CSAT trung bình</p>
                    <p className="mt-0.5 font-extrabold tabular-nums text-ink">
                      {summaryQuery.data.csatCount > 0
                        ? `${summaryQuery.data.averageCsat.toFixed(1)}/5`
                        : 'Chưa có'}
                      <span className="ml-1 text-[10px] font-semibold text-muted">
                        {summaryQuery.data.csatCount} đánh giá
                      </span>
                    </p>
                  </div>
                  <div className="col-span-2 flex items-center justify-between rounded-xl border border-line p-2.5 text-[11px]">
                    <span className="text-muted">Tổng lệnh sửa chữa</span>
                    <span className="font-extrabold tabular-nums text-ink">{summaryQuery.data.totalJobCards}</span>
                  </div>
                </div>
              ) : null}
            </Card>
          ) : null}

          <Card>
            <CardHead title="Lối tắt" sub="Theo vai trò của bạn" />
            <div className="grid grid-cols-2 gap-2 p-3">
              {[
                { label: 'Kanban xưởng', to: '/staff/service/kanban', icon: Wrench, permission: 'JOB_CARD_VIEW' },
                { label: 'Cấp vật tư', to: '/staff/parts/requisitions', icon: PackageCheck, permission: 'PARTS_ISSUE' },
                { label: 'Kho xe', to: '/staff/vehicle/vins', icon: CarFront, permission: 'VIN_VIEW' },
                { label: 'Thu quỹ', to: '/staff/finance/queue', icon: CircleDollarSign, permission: 'PAYMENT_CONFIRM' },
              ]
                .filter((shortcut) => can(shortcut.permission))
                .map((shortcut) => (
                  <Link
                    key={shortcut.to}
                    to={shortcut.to}
                    className="flex items-center gap-2 rounded-xl border border-line px-2.5 py-2.5 text-[11.5px] font-bold text-ink transition-colors hover:border-ink/25 hover:bg-mist/60"
                  >
                    <shortcut.icon size={14} className="text-muted" />
                    {shortcut.label}
                  </Link>
                ))}
            </div>
          </Card>

          <div className="rounded-2xl bg-ink p-4 text-white">
            <p className="text-[10px] font-extrabold tracking-[0.16em] text-white/50 uppercase">Nhắc việc</p>
            <p className="mt-1.5 text-[13px] leading-snug font-bold">
              {paymentPending} xe đã QC xong nhưng chưa quyết toán.
            </p>
            <p className="mt-1 text-[11px] text-white/60">Liên hệ thu quỹ để kịp bàn giao trong ngày.</p>
            <Link
              to="/staff/service/handover"
              className="mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-extrabold text-ink"
            >
              Mở quyết toán <ArrowUpRight size={12} />
            </Link>
          </div>
        </div>
      </section>

      <p className="text-[10.5px] text-muted">Dữ liệu thật từ workshop-service · tự làm mới mỗi 30 giây.</p>
    </div>
  );
}
