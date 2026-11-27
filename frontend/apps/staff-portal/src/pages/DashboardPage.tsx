import { Link } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import {
  ArrowUpRight,
  CalendarClock,
  CarFront,
  CircleDollarSign,
  ClipboardCheck,
  PackageCheck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  activities,
  bays,
  jobCards,
  leads,
  parts,
  quotes,
  payments,
  requisitions,
  vehicles,
} from '../data/mock';
import { Badge, Card, CardHead, PageHeader, Progress, StatCard, buttonClass } from '@mekong/ui';
import { formatCompact, formatDate, relativeTime } from '@mekong/ui';
import { statusOf } from '../shared/lib/status';
import { requiresApproval } from '../features/sales/lib/approval';
import { cn } from '@mekong/ui';

interface MyTask {
  id: string;
  title: string;
  meta: string;
  to: string;
  badge?: { label: string; tone: 'neutral' | 'brand' | 'success' | 'warn' | 'danger' | 'dark' };
}

function tasksForRole(role: string | undefined): { title: string; sub: string; items: MyTask[] } {
  if (role === 'GENERAL_MANAGER' || role === 'SALES_MANAGER') {
    return {
      title: 'Hồ sơ chờ bạn duyệt',
      sub: 'Chiết khấu vượt hạn mức và VIN giữ quá hạn',
      items: quotes
        .filter((quote) => quote.status === 'SENT' && requiresApproval(quote.price, quote.discount))
        .map((quote) => ({
          id: quote.id,
          title: `${quote.customer} · ${quote.model}`,
          meta: `Chiết khấu ${((quote.discount / quote.price) * 100).toFixed(1)}% · ${quote.owner}`,
          to: '/staff/sales/approvals',
          badge: { label: 'Chờ duyệt', tone: 'danger' as const },
        })),
    };
  }

  if (role === 'CAR_SALES_STAFF' || role === 'SALES_MANAGER') {
    return {
      title: 'Khách cần gọi hôm nay',
      sub: 'Ưu tiên theo điểm AI và thời gian chờ',
      items: leads
        .filter((lead) => lead.temperature === 'HOT')
        .slice(0, 5)
        .map((lead) => ({
          id: lead.id,
          title: lead.name,
          meta: `${lead.interest} · ${lead.phone}`,
          to: '/staff/sales/leads',
          badge: { label: `Điểm ${lead.score}`, tone: lead.score >= 85 ? 'danger' : 'warn' },
        })),
    };
  }

  if (role === 'TECHNICIAN') {
    return {
      title: 'Hạng mục được giao',
      sub: 'Cập nhật trạng thái ngay tại khoang',
      items: jobCards
        .filter((job) => job.tasks.some((task) => task.status === 'IN_PROGRESS'))
        .slice(0, 5)
        .map((job) => ({
          id: job.id,
          title: job.tasks[0].name,
          meta: `${job.plate} · ${job.model}${job.bay ? ` · Khoang ${job.bay}` : ''}`,
          to: '/staff/service/tasks',
          badge: { label: 'Đang làm', tone: 'warn' },
        })),
    };
  }

  if (role === 'WAREHOUSE_STAFF') {
    return {
      title: 'Phiếu chờ xuất kho',
      sub: 'Yêu cầu vật tư từ xưởng',
      items: requisitions
        .filter((item) => item.status === 'PENDING')
        .map((item) => ({
          id: item.id,
          title: `${item.items.length} mã vật tư · ${item.plate}`,
          meta: `${item.jobId} · ${item.model}`,
          to: '/staff/parts/requisitions',
          badge: { label: 'Chờ xuất', tone: 'warn' },
        })),
    };
  }

  if (role === 'VEHICLE_WAREHOUSE') {
    return {
      title: 'Xe chờ PDI',
      sub: 'Kiểm tra trước khi bàn giao kinh doanh',
      items: vehicles
        .filter((vehicle) => vehicle.status === 'PDI')
        .map((vehicle) => ({
          id: vehicle.vin,
          title: `${vehicle.model} · ${vehicle.version}`,
          meta: `${vehicle.color} · ${vehicle.location}`,
          to: '/staff/vehicle/vins',
          badge: { label: 'PDI', tone: 'brand' },
        })),
    };
  }

  if (role === 'FINANCE_CASHIER') {
    return {
      title: 'Chờ xác nhận thanh toán',
      sub: 'Cọc xe và quyết toán dịch vụ',
      items: payments
        .filter((payment) => payment.status === 'PENDING')
        .map((payment) => ({
          id: payment.id,
          title: `${payment.customer} · ${formatCompact(payment.amount)}`,
          meta: `${payment.type === 'DEPOSIT' ? 'Cọc xe' : 'Quyết toán'} · ${payment.ref}`,
          to: '/staff/finance/queue',
          badge: { label: 'Chờ thu', tone: 'danger' },
        })),
    };
  }

  const qcJobs = jobCards.filter((job) => job.status === 'QC_PENDING');
  return {
    title: 'Hàng chờ kiểm định QC',
    sub: 'Xe đã hoàn tất thi công, chờ nghiệm thu',
    items: qcJobs.map((job) => ({
      id: job.id,
      title: `${job.plate} · ${job.model}`,
      meta: `Khoang ${job.bay ?? '—'} · ${job.tech ?? 'Chưa gán'}`,
      to: '/staff/service/qc',
      badge: { label: 'Chờ QC', tone: 'warn' },
    })),
  };
}

export function DashboardPage() {
  const { user } = useAuth();
  const role = user?.roles[0];
  const tasks = tasksForRole(role);
  const can = (permission: string) => user?.permissions.includes(permission) ?? false;

  const openJobs = jobCards.filter((job) => !['COMPLETED', 'CLOSED'].includes(job.status));
  const busy = bays.filter((bay) => bay.status === 'BUSY').length;
  const qc = bays.filter((bay) => bay.status === 'QC').length;
  const done = bays.filter((bay) => bay.status === 'DONE').length;
  const free = bays.filter((bay) => bay.status === 'FREE').length;
  const occupancy = Math.round(((busy + qc) / bays.length) * 100);
  const hotLeads = leads.filter((lead) => lead.temperature === 'HOT').length;
  const belowMin = parts.filter((part) => part.stock <= part.min).length;
  const revenue = payments
    .filter((payment) => payment.type === 'SETTLEMENT' && payment.status === 'CONFIRMED')
    .reduce((sum, payment) => sum + payment.amount, 0);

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
            {can('JOB_CARD_UPDATE') ? (
              <Link to="/staff/service/reception" className={buttonClass('primary')}>
                <CarFront size={15} /> Tiếp nhận xe
              </Link>
            ) : null}
          </>
        }
      />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label="Doanh thu dịch vụ hôm nay"
          value={formatCompact(revenue)}
          delta={{ value: '8,4%' }}
          hint="so với hôm qua"
          icon={<CircleDollarSign size={15} />}
          tone="brand"
        />
        <StatCard
          label="Lệnh sửa chữa đang mở"
          value={openJobs.length}
          hint={`${jobCards.filter((job) => job.status === 'QC_PENDING').length} chờ QC`}
          icon={<ClipboardCheck size={15} />}
          tone="warn"
        />
        <StatCard
          label="Lấp đầy khoang"
          value={`${occupancy}%`}
          hint={`${busy} thi công · ${free} khoang trống`}
          delta={{ value: '4,2 điểm' }}
          icon={<Wrench size={15} />}
          tone="success"
        />
        <StatCard
          label="Lead nóng"
          value={hotLeads}
          hint={`${belowMin} mã phụ tùng dưới định mức`}
          icon={<Users size={15} />}
          tone="danger"
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead
              title={tasks.title}
              sub={tasks.sub}
              action={
                <Link to="/staff/service/job-cards" className="text-[11px] font-bold text-brand-600 hover:underline">
                  Xem tất cả
                </Link>
              }
            />
            <div className="divide-y divide-line/70">
              {tasks.items.length === 0 ? (
                <p className="px-4 py-8 text-center text-[12px] text-muted">Không còn việc nào đang chờ.</p>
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

          <Card>
            <CardHead
              title="Sơ đồ 25 khoang"
              sub={`${busy} đang thi công · ${qc} chờ QC · ${done} hoàn tất · ${free} trống`}
              action={
                <Link to="/staff/service/kanban" className="text-[11px] font-bold text-brand-600 hover:underline">
                  Mở Kanban
                </Link>
              }
            />
            <div className="grid grid-cols-5 gap-1.5 p-4 sm:grid-cols-10">
              {bays.map((bay) => (
                <Link
                  key={bay.no}
                  to="/staff/service/kanban"
                  className={cn(
                    'grid h-10 place-items-center rounded-lg border text-[10.5px] font-extrabold transition-transform hover:-translate-y-0.5',
                    bay.status === 'BUSY' && 'border-brand-200 bg-brand-50 text-brand-700',
                    bay.status === 'QC' && 'border-amber-200 bg-amber-50 text-amber-700',
                    bay.status === 'DONE' && 'border-emerald-200 bg-emerald-50 text-emerald-700',
                    bay.status === 'FREE' && 'border-line bg-white text-muted/70',
                  )}
                >
                  {String(bay.no).padStart(2, '0')}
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
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHead title="Hoạt động gần đây" sub="Toàn chi nhánh" />
            <div className="flex flex-col gap-0.5 px-4 py-3">
              {activities.slice(0, 6).map((activity) => (
                <div key={activity.id} className="flex gap-2.5 py-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                  <div className="min-w-0">
                    <p className="text-[11.5px] leading-snug text-ink-3">
                      <span className="font-bold text-ink">{activity.who}</span> · {activity.action}{' '}
                      <span className="text-muted">{activity.target}</span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted">{relativeTime(activity.at)}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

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
              {jobCards.filter((job) => job.status === 'PAYMENT_PENDING').length} xe đã QC xong nhưng chưa quyết toán.
            </p>
            <p className="mt-1 text-[11px] text-white/60">Liên hệ thu quỹ để kịp bàn giao trong ngày.</p>
            <Link
              to="/staff/finance/queue"
              className="mt-3 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-extrabold text-ink"
            >
              Mở hàng chờ <ArrowUpRight size={12} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
