import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarPlus,
  CarFront,
  CheckCircle2,
  Gauge,
  History,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { CustomerVehicleLifecycleEvent } from '@mekong/api-client';
import { listMyVehicles } from '../services/bookings';
import { getMyVehicleLifecycle } from '../services/workshop';
import { describeApiError } from '../lib/api-error';
import { preferredWorkshopVin, rememberWorkshopVin } from '../lib/workshop-vin';
import { cn } from '../lib/cn';
import { formatDate, formatDateTime, formatNumber } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { NoVehicleState } from '../components/customer/NoVehicleState';

type LifecycleTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const LIFECYCLE_EVENT_META: Record<string, { label: string; tone: LifecycleTone }> = {
  SALES_DELIVERY_SYNC: { label: 'Bàn giao xe mới', tone: 'success' },
  PRE_DELIVERY_ACCESSORY: { label: 'Phụ kiện trước giao', tone: 'brand' },
  OWNERSHIP_TRANSFER: { label: 'Chuyển chủ sở hữu', tone: 'warning' },
  APPOINTMENT: { label: 'Lịch hẹn dịch vụ', tone: 'neutral' },
  JOB_CARD: { label: 'Lệnh sửa chữa', tone: 'brand' },
  RECALL_CAMPAIGN: { label: 'Chiến dịch triệu hồi', tone: 'danger' },
  WARRANTY_CLAIM: { label: 'Hồ sơ bảo hành', tone: 'warning' },
  WARRANTY_RETURNED_PART: { label: 'Phụ tùng thu hồi', tone: 'neutral' },
};

const LIFECYCLE_STATUS_LABEL: Record<string, string> = {
  COMPLETED: 'Hoàn tất',
  CLOSED: 'Đã đóng',
  IN_PROGRESS: 'Đang thực hiện',
  WAITING_PARTS: 'Chờ phụ tùng',
  CANCELLED: 'Đã huỷ',
  CONFIRMED: 'Đã xác nhận',
  PENDING: 'Đang chờ',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  QC_PENDING: 'Chờ nghiệm thu',
  QC_PASSED: 'Đạt QC',
  PAYMENT_PENDING: 'Chờ thanh toán',
};

function customerEventLink(event: CustomerVehicleLifecycleEvent, vin: string): { to: string; label: string } | null {
  switch (event.eventType) {
    case 'JOB_CARD':
      return { to: `/customer/repair-tracking?vin=${encodeURIComponent(vin)}`, label: 'Xem tiến độ' };
    case 'WARRANTY_CLAIM':
    case 'RECALL_CAMPAIGN':
      return { to: `/customer/warranty?vin=${encodeURIComponent(vin)}`, label: 'Mở sổ bảo hành' };
    case 'APPOINTMENT':
      return { to: '/customer/appointments', label: 'Xem lịch hẹn' };
    default:
      return null;
  }
}

export function GaragePage() {
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['my-vehicles'],
    queryFn: listMyVehicles,
    retry: false,
  });
  const [selectedVin, setSelectedVin] = useState<string | null>(null);
  const [eventFilter, setEventFilter] = useState<string>('ALL');

  const vehicles = data ?? [];
  const storedVin = preferredWorkshopVin();
  const fallbackVin =
    storedVin && vehicles.some((vehicle) => vehicle.vin === storedVin)
      ? storedVin
      : (vehicles[0]?.vin ?? null);
  const validSelectedVin =
    selectedVin && vehicles.some((vehicle) => vehicle.vin === selectedVin) ? selectedVin : null;
  const activeVin = validSelectedVin ?? fallbackVin;

  const lifecycleQuery = useQuery({
    queryKey: ['my-vehicle-lifecycle', activeVin ?? 'none'],
    queryFn: () => getMyVehicleLifecycle(activeVin!),
    enabled: Boolean(activeVin),
    retry: false,
  });

  const lifecycleEvents = lifecycleQuery.data?.events ?? [];
  const eventCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of lifecycleEvents) {
      counts[item.eventType] = (counts[item.eventType] ?? 0) + 1;
    }
    return counts;
  }, [lifecycleEvents]);

  const visibleEvents = useMemo(
    () =>
      eventFilter === 'ALL'
        ? lifecycleEvents
        : lifecycleEvents.filter((item) => item.eventType === eventFilter),
    [lifecycleEvents, eventFilter],
  );

  const choose = (vin: string) => {
    rememberWorkshopVin(vin);
    setSelectedVin(vin);
    setEventFilter('ALL');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Xe của tôi</h1>
          <p className="mt-1 text-[13px] text-muted">
            Chọn xe để xem sổ bảo hành, tiến độ sửa chữa và đặt lịch dịch vụ.
          </p>
        </div>
        <div className="flex gap-2">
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

      {isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : isError ? (
        <div className="rounded-4xl border border-line bg-white p-8 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle size={20} />
          </span>
          <h2 className="mt-4 text-xl font-extrabold text-ink">Chưa tải được danh sách xe</h2>
          <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">
            {describeApiError(error, 'Vui lòng thử lại sau hoặc gọi hotline 1900 6868.')}
          </p>
          <Button size="sm" className="mt-5" onClick={() => refetch()}>
            <RefreshCw size={14} /> Thử lại
          </Button>
        </div>
      ) : vehicles.length === 0 ? (
        <NoVehicleState description="Tài khoản của bạn chưa được gắn số VIN nào. Xe sẽ xuất hiện tại đây sau khi đại lý bàn giao và liên kết VIN với tài khoản. Nếu bạn vừa nhận xe, hãy gọi hotline 1900 6868 để được hỗ trợ." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {vehicles.map((vehicle) => {
            const active = vehicle.vin === activeVin;
            const model = [vehicle.brand, vehicle.model].filter(Boolean).join(' ') || 'Xe theo VIN';
            return (
              <article
                key={vehicle.vin}
                className={cn(
                  'rounded-4xl border bg-white p-6',
                  active ? 'border-brand-500 ring-2 ring-brand-500/15' : 'border-line',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={active ? 'brand' : 'neutral'}>
                        {active ? <CheckCircle2 size={12} /> : <CarFront size={12} />}
                        {active ? 'Đang chọn' : 'Xe trong tài khoản'}
                      </Badge>
                      {vehicle.productionYear ? <Badge tone="neutral">{vehicle.productionYear}</Badge> : null}
                    </div>
                    <h2 className="mt-3 text-lg font-extrabold tracking-tight text-ink">
                      {model} {vehicle.variant ?? ''}
                    </h2>
                    <p className="mt-0.5 font-mono text-[11.5px] text-muted">{vehicle.vin}</p>
                  </div>
                  <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-mist text-ink">
                    <CarFront size={20} />
                  </span>
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-[12.5px]">
                  <div>
                    <dt className="text-[10.5px] font-semibold tracking-[0.08em] text-muted uppercase">
                      Biển số
                    </dt>
                    <dd className="mt-0.5 font-bold text-ink">{vehicle.licensePlate?.trim() || 'Đang cập nhật'}</dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] font-semibold tracking-[0.08em] text-muted uppercase">
                      Số km
                    </dt>
                    <dd className="mt-0.5 flex items-center gap-1 font-bold text-ink">
                      <Gauge size={12} /> {formatNumber(vehicle.currentMileage ?? 0)} km
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] font-semibold tracking-[0.08em] text-muted uppercase">
                      Bảo hành đến
                    </dt>
                    <dd className="mt-0.5 font-bold text-ink">
                      {vehicle.warrantyEndDate ? formatDate(vehicle.warrantyEndDate) : 'Đang cập nhật'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10.5px] font-semibold tracking-[0.08em] text-muted uppercase">
                      Mốc bảo dưỡng
                    </dt>
                    <dd className="mt-0.5 font-bold text-ink">
                      {vehicle.nextServiceKm && vehicle.nextServiceKm > 0
                        ? `${formatNumber(vehicle.nextServiceKm)} km`
                        : 'Đang cập nhật'}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 flex flex-wrap gap-2">
                  {active ? null : (
                    <Button size="sm" onClick={() => choose(vehicle.vin)}>
                      <CheckCircle2 size={14} /> Chọn xe này
                    </Button>
                  )}
                  <Link
                    to={`/customer/warranty?vin=${vehicle.vin}`}
                    className={buttonStyles({ variant: active ? 'primary' : 'outline', size: 'sm' })}
                  >
                    <ShieldCheck size={14} /> Sổ bảo hành
                  </Link>
                  <Link
                    to={`/customer/repair-tracking?vin=${vehicle.vin}`}
                    className={buttonStyles({ variant: 'outline', size: 'sm' })}
                  >
                    <Wrench size={14} /> Tiến độ sửa chữa
                  </Link>
                  <Link
                    to={`/customer/service-bookings?vin=${vehicle.vin}`}
                    className={buttonStyles({ variant: 'outline', size: 'sm' })}
                  >
                    <CalendarPlus size={14} /> Đặt lịch
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {activeVin ? (
        <section className="rounded-4xl border border-line bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-ink">
                  <History size={18} className="text-brand-600" />
                  Hồ sơ vòng đời xe 360°
                </h2>
                <Badge tone="neutral">
                  <span className="font-mono">{activeVin}</span>
                </Badge>
                {lifecycleQuery.data?.vehicle.warranty ? (
                  <Badge tone={lifecycleQuery.data.vehicle.warranty.eligible ? 'success' : 'danger'}>
                    <ShieldCheck size={12} />
                    {lifecycleQuery.data.vehicle.warranty.eligible ? 'Còn bảo hành' : 'Hết bảo hành'}
                  </Badge>
                ) : null}
              </div>
              <p className="mt-1 text-[12.5px] text-muted">
                Dòng thời gian đầy đủ từ lúc bàn giao xe, phụ kiện trước giao, lịch hẹn, lệnh sửa chữa đến bảo
                hành và triệu hồi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void lifecycleQuery.refetch()}
              disabled={lifecycleQuery.isFetching}
              className={buttonStyles({ variant: 'outline', size: 'sm' })}
            >
              <RefreshCw size={14} className={lifecycleQuery.isFetching ? 'animate-spin' : ''} />
              Tải lại 360°
            </button>
          </div>

          {lifecycleQuery.isPending ? (
            <div className="mt-5 space-y-2.5">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : lifecycleQuery.isError ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] text-red-700">
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle size={15} className="shrink-0" />
                {describeApiError(lifecycleQuery.error, 'Chưa tải được hồ sơ vòng đời xe 360°.')}
              </span>
              <Button size="sm" variant="outline" onClick={() => void lifecycleQuery.refetch()}>
                Thử lại
              </Button>
            </div>
          ) : lifecycleEvents.length === 0 ? (
            <p className="mt-5 rounded-2xl bg-mist px-4 py-6 text-center text-[12.5px] text-muted">
              Chưa có sự kiện vòng đời nào được ghi nhận cho xe {activeVin}.
            </p>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setEventFilter('ALL')}
                  className={cn(
                    'rounded-full px-3 py-1 text-[11.5px] font-bold transition-colors',
                    eventFilter === 'ALL'
                      ? 'bg-ink text-white'
                      : 'border border-line bg-white text-muted hover:text-ink',
                  )}
                >
                  Tất cả ({lifecycleQuery.data?.totalEvents ?? lifecycleEvents.length})
                </button>
                {Object.entries(LIFECYCLE_EVENT_META)
                  .filter(([type]) => (eventCounts[type] ?? 0) > 0)
                  .map(([type, meta]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setEventFilter(type)}
                      className={cn(
                        'rounded-full px-3 py-1 text-[11.5px] font-bold transition-colors',
                        eventFilter === type
                          ? 'bg-ink text-white'
                          : 'border border-line bg-white text-muted hover:text-ink',
                      )}
                    >
                      {meta.label} ({eventCounts[type]})
                    </button>
                  ))}
              </div>

              <ol className="mt-5 space-y-3">
                {visibleEvents.map((event, index) => {
                  const meta = LIFECYCLE_EVENT_META[event.eventType] ?? {
                    label: event.eventType,
                    tone: 'neutral' as LifecycleTone,
                  };
                  const statusLabel = event.status
                    ? (LIFECYCLE_STATUS_LABEL[event.status] ?? event.status)
                    : null;
                  const link = customerEventLink(event, activeVin);
                  return (
                    <li
                      key={`${event.eventType}-${event.referenceId ?? index}-${index}`}
                      className="rounded-2xl border border-line bg-mist/35 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          {statusLabel ? <Badge tone="neutral">{statusLabel}</Badge> : null}
                          {event.referenceCode ? (
                            <span className="font-mono text-[11px] font-semibold text-muted">
                              {event.referenceCode}
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-3 text-[11.5px]">
                          {event.occurredAt ? (
                            <span className="text-muted tabular-nums">
                              {formatDateTime(event.occurredAt)}
                            </span>
                          ) : null}
                          {link ? (
                            <Link to={link.to} className="font-bold text-brand-600 hover:underline">
                              {link.label} →
                            </Link>
                          ) : null}
                        </div>
                      </div>
                      {event.title ? (
                        <p className="mt-2 text-[13.5px] font-bold text-ink">{event.title}</p>
                      ) : null}
                      {event.summary ? (
                        <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{event.summary}</p>
                      ) : null}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
