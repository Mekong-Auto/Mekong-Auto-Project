import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus,
  CarFront,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Gauge,
  RefreshCw,
  Wrench,
  X,
} from 'lucide-react';
import {
  cancelAppointment,
  listMyAppointments,
  rescheduleAppointment,
  type CustomerAppointment,
} from '../services/bookings';
import { describeApiError } from '../lib/api-error';
import { formatDateTime, formatNumber } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { DatePicker } from '../components/ui/DatePicker';
import { TimeSlotPicker, TIME_SLOTS } from '../components/ui/TimeSlotPicker';
import { TestDriveRequestsSection } from '../components/customer/TestDriveRequestsSection';
import { cn } from '../lib/cn';

type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

type CalendarFilter = 'all' | 'service' | 'test-drive';

const FILTERS: { value: CalendarFilter; label: string; icon: typeof CalendarDays }[] = [
  { value: 'all', label: 'Tất cả', icon: CalendarDays },
  { value: 'service', label: 'Lịch dịch vụ', icon: Wrench },
  { value: 'test-drive', label: 'Lịch lái thử', icon: CarFront },
];

const statusMeta: Record<string, { label: string; tone: BadgeTone; dot: string }> = {
  PENDING_CONFIRMATION: { label: 'Chờ xưởng xác nhận', tone: 'warning', dot: 'bg-amber-500' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'brand', dot: 'bg-brand-500' },
  ARRIVED: { label: 'Xe đã đến xưởng', tone: 'success', dot: 'bg-emerald-500' },
  NO_SHOW: { label: 'Không đến', tone: 'danger', dot: 'bg-red-400' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger', dot: 'bg-red-400' },
};

const LEGEND = ['PENDING_CONFIRMATION', 'CONFIRMED', 'ARRIVED', 'NO_SHOW', 'CANCELLED'];

const serviceTypeLabel: Record<string, string> = {
  PERIODIC_MAINTENANCE: 'Bảo dưỡng định kỳ',
  RECALL: 'Xử lý triệu hồi',
  GENERAL_REPAIR: 'Sửa chữa chung',
  INSPECTION_PACKAGE: 'Kiểm tra theo gói',
};

const serviceTypeShort: Record<string, string> = {
  PERIODIC_MAINTENANCE: 'Bảo dưỡng',
  RECALL: 'Triệu hồi',
  GENERAL_REPAIR: 'Sửa chữa',
  INSPECTION_PACKAGE: 'Kiểm tra',
};

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const MAX_DOTS = 3;
const MAX_LINES = 3;

const dayKey = (iso: string) => iso.slice(0, 10);

function timeOf(iso: string) {
  return iso.slice(11, 16);
}

function metaOf(status: string) {
  return statusMeta[status] ?? { label: status, tone: 'neutral' as BadgeTone, dot: 'bg-ink/40' };
}

export function MyBookingsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') ?? searchParams.get('filter');
  const { data, isPending, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['my-appointments', user?.id ?? null],
    queryFn: listMyAppointments,
    retry: false,
  });

  const [filter, setFilter] = useState<CalendarFilter>(
    initialTab === 'test-drive' ? 'test-drive' : initialTab === 'service' ? 'service' : 'all',
  );
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState<CustomerAppointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlot, setRescheduleSlot] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduling, setRescheduling] = useState(false);

  const serviceAppointments = useMemo(() => data ?? [], [data]);
  const visibleAppointments = filter === 'test-drive' ? [] : serviceAppointments;

  const byDay = useMemo(() => {
    const map = new Map<string, CustomerAppointment[]>();
    for (const appointment of visibleAppointments) {
      const key = dayKey(appointment.appointmentDate);
      const bucket = map.get(key);
      if (bucket) bucket.push(appointment);
      else map.set(key, [appointment]);
    }
    for (const bucket of map.values()) {
      bucket.sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate));
    }
    return map;
  }, [visibleAppointments]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);

  const monthCount = visibleAppointments.filter((item) =>
    dayKey(item.appointmentDate).startsWith(format(cursor, 'yyyy-MM')),
  ).length;

  const closeDay = () => {
    setSelectedDay(null);
    setConfirmingId(null);
  };

  useEffect(() => {
    if (!selectedDay) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (confirmingId) {
        setConfirmingId(null);
        return;
      }
      setSelectedDay(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedDay, confirmingId]);

  const cancel = async (appointment: CustomerAppointment) => {
    setCancellingId(appointment.id);
    setActionError('');
    try {
      await cancelAppointment(appointment.id);
      await refetch();
      setConfirmingId(null);
    } catch (nextError) {
      setActionError(describeApiError(nextError, 'Không huỷ được lịch hẹn, vui lòng thử lại.'));
    } finally {
      setCancellingId(null);
    }
  };

  const openReschedule = (appointment: CustomerAppointment) => {
    const start = appointment.appointmentDate.slice(11, 16);
    setActionError('');
    setRescheduleDate(appointment.appointmentDate.slice(0, 10));
    setRescheduleSlot(TIME_SLOTS.find((slot) => slot.startsWith(start)) ?? TIME_SLOTS[0]);
    setRescheduleReason('');
    setRescheduleTarget(appointment);
  };

  const submitReschedule = async () => {
    if (!rescheduleTarget) return;
    if (!rescheduleDate || !rescheduleSlot) {
      setActionError('Chọn ngày và khung giờ mới trước khi xác nhận.');
      return;
    }
    if (new Date(`${rescheduleDate}T00:00:00`).getDay() === 0) {
      setActionError('Chủ nhật xưởng nghỉ. Vui lòng chọn ngày khác.');
      return;
    }
    setRescheduling(true);
    setActionError('');
    try {
      await rescheduleAppointment(rescheduleTarget.id, {
        date: rescheduleDate,
        timeSlot: rescheduleSlot,
        reason: rescheduleReason,
      });
      await refetch();
      setRescheduleTarget(null);
    } catch (nextError) {
      setActionError(describeApiError(nextError, 'Không đổi được giờ hẹn, vui lòng chọn khung khác.'));
    } finally {
      setRescheduling(false);
    }
  };

  const goToday = () => {
    setCursor(startOfMonth(new Date()));
    setSelectedDay(new Date());
  };

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">Hồ sơ của tôi</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          Lịch hẹn của tôi
        </h1>
        <p className="mt-2 text-[13.5px] text-muted">
          Xem lịch theo tháng, bấm vào một ngày để xem chi tiết và huỷ khi cần.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => refetch()}
          className={buttonStyles({ variant: 'outline', size: 'sm' })}
          disabled={isFetching}
        >
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
          Làm mới
        </button>
        <Link to="/customer/service-bookings" className={buttonStyles({ size: 'sm' })}>
          <CalendarPlus size={14} />
          Đặt lịch mới
        </Link>
      </div>
    </div>
  );

  if (filter === 'service' && isPending) {
    return (
      <div className="space-y-4">
        {header}
        <Skeleton className="h-[460px] rounded-4xl" />
      </div>
    );
  }

  if (filter === 'service' && isError) {
    return (
      <div className="space-y-4">
        {header}
        <div className="rounded-4xl border border-line bg-white p-8 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle size={20} />
          </span>
          <h2 className="mt-4 text-xl font-extrabold text-ink">Chưa tải được lịch hẹn</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            {describeApiError(error, 'Vui lòng thử lại sau hoặc gọi hotline 1900 6868.')}
          </p>
          <Button size="sm" className="mt-5" onClick={() => refetch()}>
            <RefreshCw size={14} /> Thử lại
          </Button>
        </div>
      </div>
    );
  }

  const selectedKey = selectedDay ? format(selectedDay, 'yyyy-MM-dd') : null;
  const selectedAppointments = selectedKey ? byDay.get(selectedKey) ?? [] : [];
  const confirmTarget = confirmingId
    ? selectedAppointments.find((appointment) => appointment.id === confirmingId) ?? null
    : null;
  const emptyCta =
    filter === 'test-drive'
      ? { to: '/customer/test-drives', label: 'Đăng ký lái thử' }
      : { to: '/customer/service-bookings', label: 'Đặt lịch' };

  const denseLayout = selectedAppointments.length >= 3;
  const dialogWidthClass = denseLayout
    ? 'sm:max-w-2xl'
    : selectedAppointments.length === 2
      ? 'sm:max-w-lg'
      : 'sm:max-w-md';

  return (
    <div className="space-y-4">
      {header}

      <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-line bg-white p-1">
        {FILTERS.map((item) => {
          const Icon = item.icon;
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => {
                setFilter(item.value);
                closeDay();
              }}
              aria-pressed={active}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-bold transition-colors',
                active ? 'bg-ink text-white' : 'text-ink-2 hover:bg-mist',
              )}
            >
              <Icon size={13} />
              {item.label}
            </button>
          );
        })}
      </div>

      {filter !== 'service' ? <TestDriveRequestsSection /> : null}

      {filter !== 'test-drive' && isError ? (
        <div role="alert" className="rounded-4xl border border-red-200 bg-red-50 p-6 text-center">
          <span className="mx-auto inline-flex size-10 items-center justify-center rounded-full bg-white text-red-600">
            <AlertTriangle size={18} />
          </span>
          <h2 className="mt-3 text-base font-extrabold text-ink">Chưa tải được lịch dịch vụ Workshop</h2>
          <p className="mx-auto mt-1 max-w-md text-[12.5px] leading-relaxed text-muted">
            {describeApiError(error, 'Vui lòng thử lại sau hoặc gọi hotline 1900 6868.')}
          </p>
          <Button size="sm" className="mt-4" onClick={() => refetch()}>
            <RefreshCw size={14} /> Thử lại
          </Button>
        </div>
      ) : null}

      {filter !== 'test-drive' && isPending ? (
        <Skeleton className="h-[460px] rounded-4xl" />
      ) : null}

      {actionError && !selectedDay ? (
        <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] font-medium text-red-700">
          {actionError}
        </p>
      ) : null}

      {filter !== 'test-drive' && !isPending && !isError ? (
      <div className="rounded-4xl border border-line bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-ink">
              Tháng {cursor.getMonth() + 1}, {cursor.getFullYear()}
            </h2>
            <p className="text-[11.5px] text-muted">{monthCount} lịch trong tháng</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCursor(addMonths(cursor, -1))}
              aria-label="Tháng trước"
              className="grid size-8 place-items-center rounded-full border border-line text-ink-2 transition-colors hover:bg-mist"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="rounded-full border border-line px-3 py-1.5 text-[11.5px] font-bold text-ink-2 transition-colors hover:bg-mist"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => setCursor(addMonths(cursor, 1))}
              aria-label="Tháng sau"
              className="grid size-8 place-items-center rounded-full border border-line text-ink-2 transition-colors hover:bg-mist"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {LEGEND.map((status) => {
            const meta = metaOf(status);
            return (
              <span key={status} className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-muted">
                <span className={cn('size-2 rounded-full', meta.dot)} />
                {meta.label}
              </span>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-7 border-t border-l border-line/70">
          {WEEKDAYS.map((label) => (
            <div
              key={label}
              className="border-r border-b border-line/70 bg-mist/60 py-1.5 text-center text-[10px] font-extrabold tracking-[0.08em] text-muted uppercase"
            >
              {label}
            </div>
          ))}
          {days.map((day) => {
            const key = format(day, 'yyyy-MM-dd');
            const list = byDay.get(key) ?? [];
            const inMonth = day.getMonth() === cursor.getMonth();
            const today = isToday(day);
            const lines = list.length > MAX_LINES ? list.slice(0, MAX_LINES - 1) : list;
            const hiddenCount = list.length - lines.length;

            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  if (!inMonth) {
                    setCursor(startOfMonth(day));
                    return;
                  }
                  setConfirmingId(null);
                  setActionError('');
                  setSelectedDay(day);
                }}
                aria-label={`${format(day, 'dd/MM/yyyy')}${list.length ? `, ${list.length} lịch` : ''}`}
                className={cn(
                  'flex h-16 flex-col items-start gap-1 overflow-hidden border-r border-b border-line/70 p-1.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 sm:h-[100px] sm:p-2',
                  inMonth ? 'bg-white hover:bg-mist/70' : 'bg-mist/30',
                )}
              >
                <span
                  className={cn(
                    'inline-flex size-6 items-center justify-center rounded-full text-[11.5px] font-bold tabular-nums',
                    today
                      ? 'bg-brand-600 text-white'
                      : inMonth
                        ? 'text-ink'
                        : 'text-muted/70',
                  )}
                >
                  {format(day, 'd')}
                </span>
                {list.length > 0 ? (
                  <>
                    <span className="hidden w-full min-w-0 flex-col gap-[3px] sm:flex">
                      {lines.map((appointment) => (
                        <span key={appointment.id} className="flex min-w-0 items-center gap-1">
                          <span className={cn('size-1.5 shrink-0 rounded-full', metaOf(appointment.status).dot)} />
                          <span className="truncate text-[9.5px] font-semibold leading-[13px] text-ink-2">
                            {timeOf(appointment.appointmentDate)}{' '}
                            {serviceTypeShort[appointment.serviceType] ?? appointment.serviceType}
                          </span>
                        </span>
                      ))}
                      {hiddenCount > 0 ? (
                        <span className="pl-[10px] text-[9px] font-bold text-muted">
                          +{hiddenCount} sự kiện nữa
                        </span>
                      ) : null}
                    </span>
                    <span className="flex items-center gap-1 sm:hidden">
                      {list.slice(0, MAX_DOTS).map((appointment) => (
                        <span
                          key={appointment.id}
                          className={cn('size-1.5 rounded-full', metaOf(appointment.status).dot)}
                        />
                      ))}
                      {list.length > MAX_DOTS ? (
                        <span className="text-[9px] font-bold text-muted">+{list.length - MAX_DOTS}</span>
                      ) : null}
                    </span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-mist px-4 py-3 text-[12.5px] text-muted">
        <Gauge size={14} className="text-muted" />
        Cần đổi giờ hoặc thêm hạng mục? Gọi hotline
        <a href="tel:19006868" className="font-semibold text-ink">
          1900 6868
        </a>
        để cố vấn hỗ trợ.
      </div>

      {selectedDay ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Lịch hẹn ngày ${format(selectedDay, 'dd/MM/yyyy')}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDay();
          }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 backdrop-blur-[2px] sm:items-center sm:p-6"
        >
          <div
            className={cn(
              'flex max-h-[88vh] w-full flex-col rounded-t-4xl bg-white shadow-2xl sm:rounded-4xl',
              dialogWidthClass,
            )}
          >
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink">
                  Ngày {format(selectedDay, 'dd/MM/yyyy')}
                </h2>
                <p className="text-[11.5px] text-muted">
                  {selectedAppointments.length === 0
                    ? 'Không có lịch hẹn'
                    : `${selectedAppointments.length} lịch hẹn`}
                </p>
              </div>
              <button
                type="button"
                onClick={closeDay}
                aria-label="Đóng"
                className="grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
              >
                <X size={15} />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4">
              {actionError ? (
                <p className="mb-3 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] font-medium text-red-700">
                  {actionError}
                </p>
              ) : null}

              {selectedAppointments.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-2xl bg-mist/60 px-4 py-8 text-center">
                  <span className="inline-flex size-10 items-center justify-center rounded-full bg-white text-muted">
                    <CalendarDays size={17} />
                  </span>
                  <p className="text-[12.5px] font-bold text-ink">Ngày này chưa có lịch hẹn</p>
                  <p className="max-w-[240px] text-[11.5px] text-muted">
                    Chọn ngày khác có chấm màu hoặc tạo lịch mới.
                  </p>
                  <Link to={emptyCta.to} className={buttonStyles({ size: 'sm', className: 'mt-2' })}>
                    <CalendarPlus size={13} /> {emptyCta.label}
                  </Link>
                </div>
              ) : (
                <ul className={cn('grid gap-2.5', denseLayout && 'sm:grid-cols-2')}>
                  {selectedAppointments.map((appointment) => {
                    const status = metaOf(appointment.status);
                    const canCancel =
                      appointment.status === 'PENDING_CONFIRMATION' || appointment.status === 'CONFIRMED';

                    return (
                      <li
                        key={appointment.id}
                        className="flex h-full flex-col rounded-2xl border border-line p-3.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={status.tone}>{status.label}</Badge>
                          <span className="text-[11px] text-muted">
                            {serviceTypeLabel[appointment.serviceType] ?? appointment.serviceType}
                          </span>
                        </div>

                        <p className="mt-2 text-[15px] font-extrabold tracking-tight text-ink">
                          {formatDateTime(appointment.appointmentDate)}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-muted">
                          VIN <span className="font-mono font-semibold text-ink">{appointment.vin}</span>
                          {appointment.licensePlate ? ` · ${appointment.licensePlate}` : ''}
                          {appointment.mileageMilestone
                            ? ` · ${formatNumber(appointment.mileageMilestone)} km`
                            : ''}
                        </p>
                        <div className="mt-0.5 flex items-center justify-between gap-3">
                          {appointment.appointmentCode ? (
                            <p className="font-mono text-[10.5px] text-muted">{appointment.appointmentCode}</p>
                          ) : (
                            <span />
                          )}
                          {canCancel ? (
                            <span className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openReschedule(appointment)}
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-700"
                              >
                                <Clock3 size={12} />
                                Đổi giờ
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionError('');
                                  setConfirmingId(appointment.id);
                                }}
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-50 hover:text-red-700"
                              >
                                <X size={12} />
                                Huỷ lịch
                              </button>
                            </span>
                          ) : null}
                        </div>

                        {appointment.status === 'ARRIVED' ? (
                          <div className="mt-auto pt-3">
                            <Link
                              to={`/customer/repair-tracking?vin=${appointment.vin}`}
                              className={buttonStyles({ variant: 'outline', size: 'sm' })}
                            >
                              <Wrench size={13} />
                              Theo dõi sửa chữa
                            </Link>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {confirmTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Huỷ lịch hẹn"
          className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[2px] sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmingId(null);
          }}
        >
          <div className="fade-in w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-red-50 text-red-600">
                <AlertTriangle size={18} />
              </span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-extrabold text-ink">Huỷ lịch hẹn này?</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  {formatDateTime(confirmTarget.appointmentDate)} · VIN{' '}
                  <span className="font-mono font-semibold text-ink">{confirmTarget.vin}</span>
                  <br />
                  Lịch sẽ chuyển sang Đã huỷ và không khôi phục được.
                </p>
              </div>
            </div>

            {actionError ? (
              <p className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700">
                {actionError}
              </p>
            ) : null}

            <div className="mt-5 flex gap-2">
              <Button
                variant="outline"
                size="md"
                full
                disabled={cancellingId === confirmTarget.id}
                onClick={() => setConfirmingId(null)}
              >
                Giữ lịch
              </Button>
              <Button
                variant="danger"
                size="md"
                full
                disabled={cancellingId === confirmTarget.id}
                onClick={() => cancel(confirmTarget)}
              >
                {cancellingId === confirmTarget.id ? 'Đang huỷ…' : 'Huỷ lịch'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {rescheduleTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Đổi giờ hẹn"
          className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/45 p-4 backdrop-blur-[2px] sm:items-center"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setRescheduleTarget(null);
          }}
        >
          <div className="fade-in w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-extrabold text-ink">Đổi giờ hẹn</h3>
                <p className="mt-1 text-[12px] text-muted">
                  VIN <span className="font-mono font-semibold text-ink">{rescheduleTarget.vin}</span> ·{' '}
                  {formatDateTime(rescheduleTarget.appointmentDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                aria-label="Đóng"
                className="grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-mist hover:text-ink"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 grid gap-3">
              <div>
                <p className="mb-1.5 text-[12px] font-semibold text-ink-2">Ngày mới</p>
                <DatePicker
                  label="Ngày mới"
                  min={format(new Date(), 'yyyy-MM-dd')}
                  value={rescheduleDate}
                  onChange={setRescheduleDate}
                />
              </div>
              <div>
                <p className="mb-1.5 text-[12px] font-semibold text-ink-2">Khung giờ mới</p>
                <TimeSlotPicker value={rescheduleSlot} onChange={setRescheduleSlot} />
              </div>
              <textarea
                value={rescheduleReason}
                onChange={(event) => setRescheduleReason(event.target.value)}
                rows={2}
                placeholder="Lý do đổi giờ (không bắt buộc)"
                className="w-full rounded-xl border border-line px-3 py-2 text-[13px] text-ink outline-none focus:border-ink/40"
              />
            </div>

            {actionError ? (
              <p className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700">
                {actionError}
              </p>
            ) : null}

            <div className="mt-5 flex gap-2">
              <Button variant="outline" size="md" full onClick={() => setRescheduleTarget(null)}>
                Giữ lịch cũ
              </Button>
              <Button size="md" full disabled={rescheduling} onClick={submitReschedule}>
                {rescheduling ? 'Đang đổi…' : 'Xác nhận đổi giờ'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
