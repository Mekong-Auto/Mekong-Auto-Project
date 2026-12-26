import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CarFront, History, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  describeWorkshopError,
  getStaffVehicleLifecycle,
  type StaffVehicleLifecycleEvent,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, EmptyState, Field, Input, PageHeader } from '@mekong/ui';
import { formatDate, formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import {
  LIFECYCLE_EVENT_META,
  lifecycleEventLink,
  lifecycleEventMeta,
  type ViewerAccess,
} from '../../features/service/workflow/analytics-helpers';

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/i;

function formatDetailValue(value: unknown): string {
  if (value == null) return '—';
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  if (typeof value === 'number') return value.toLocaleString('vi-VN');
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((item) => formatDetailValue(item)).join(', ');
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function EventCard({ event, viewer }: { event: StaffVehicleLifecycleEvent; viewer?: ViewerAccess | null }) {
  const meta = lifecycleEventMeta(event.eventType);
  const link = lifecycleEventLink(event, viewer);
  const detailEntries = Object.entries(event.details ?? {}).filter(
    ([, val]) => val != null && val !== '' && (!Array.isArray(val) || val.length > 0),
  );

  return (
    <div className="rounded-xl border border-line bg-white p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={meta.tone}>{meta.label}</Badge>
          {event.status ? <Badge tone={statusOf(event.status).tone}>{statusOf(event.status).label}</Badge> : null}
          {event.referenceCode ? (
            <span className="font-mono text-[11px] font-bold text-ink">{event.referenceCode}</span>
          ) : null}
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="text-muted">{event.occurredAt ? formatDateTime(event.occurredAt) : '—'}</span>
          {link ? (
            <Link to={link} className="font-bold text-brand-600 hover:underline">
              Mở chi tiết →
            </Link>
          ) : null}
        </div>
      </div>

      {event.title ? <p className="mt-1.5 text-[12.5px] font-bold text-ink">{event.title}</p> : null}
      {event.summary ? <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-3">{event.summary}</p> : null}

      {detailEntries.length > 0 ? (
        <dl className="mt-2.5 grid gap-1.5 rounded-lg bg-mist/60 p-2.5 text-[10.5px] sm:grid-cols-2 lg:grid-cols-3">
          {detailEntries.map(([key, value]) => (
            <div key={key} className="min-w-0">
              <dt className="font-semibold text-muted">{key}</dt>
              <dd className="truncate font-bold text-ink" title={formatDetailValue(value)}>
                {formatDetailValue(value)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

export function VehicleLifecyclePage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlVin = (searchParams.get('vin') ?? '').trim().toUpperCase();
  const [vinInput, setVinInput] = useState(urlVin);
  const [activeVin, setActiveVin] = useState(VIN_RE.test(urlVin) ? urlVin : '');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState<string>('ALL');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!urlVin) return;
    setVinInput(urlVin);
    if (VIN_RE.test(urlVin)) {
      setActiveVin(urlVin);
      setEventTypeFilter('ALL');
      setFormError(null);
    }
  }, [urlVin]);

  const lifecycleQuery = useQuery({
    queryKey: ['staff-vehicle-lifecycle', activeVin, appliedFromDate, appliedToDate],
    queryFn: () =>
      getStaffVehicleLifecycle(activeVin, {
        ...(appliedFromDate ? { fromDate: appliedFromDate } : {}),
        ...(appliedToDate ? { toDate: appliedToDate } : {}),
      }),
    enabled: Boolean(activeVin),
    retry: false,
  });

  const submitLookup = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = vinInput.trim().toUpperCase();
    if (!VIN_RE.test(cleaned)) {
      setFormError('VIN phải gồm đúng 17 ký tự hợp lệ (không chứa I, O, Q).');
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      setFormError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
      return;
    }
    setFormError(null);
    const sameParams = cleaned === activeVin && fromDate === appliedFromDate && toDate === appliedToDate;
    setSearchParams({ vin: cleaned }, { replace: true });
    setAppliedFromDate(fromDate);
    setAppliedToDate(toDate);
    if (sameParams) {
      void lifecycleQuery.refetch();
    } else {
      setActiveVin(cleaned);
    }
  };

  const data = lifecycleQuery.data;
  const eventCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of data?.events ?? []) {
      counts[item.eventType] = (counts[item.eventType] ?? 0) + 1;
    }
    return counts;
  }, [data?.events]);

  const visibleEvents = useMemo(() => {
    const events = data?.events ?? [];
    if (eventTypeFilter === 'ALL') return events;
    return events.filter((item) => item.eventType === eventTypeFilter);
  }, [data?.events, eventTypeFilter]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Hồ sơ xe 360°"
        title="Vòng đời xe theo số khung (VIN 360°)"
        sub="Tổng hợp 8 nhóm sự kiện lịch sử xe từ bàn giao Sales, phụ kiện trước giao, chuyển chủ, lịch hẹn, lệnh sửa chữa, triệu hồi đến bảo hành và phụ tùng thu hồi."
        actions={
          <Link
            to="/staff/service/analytics"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-2 text-[11.5px] font-bold text-ink hover:bg-mist"
          >
            <History size={14} /> Báo cáo & SLA xưởng
          </Link>
        }
      />

      {formError ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" /> {formError}
        </div>
      ) : null}

      <Card>
        <CardHead title="Tra cứu số khung (VIN)" sub="Nhập 17 ký tự VIN và tuỳ chọn khoảng ngày lọc sự kiện." />
        <form className="grid gap-3 p-4 sm:grid-cols-[1.5fr_1fr_1fr_auto]" onSubmit={submitLookup}>
          <Field label="Số khung (VIN)" required>
            <Input
              value={vinInput}
              maxLength={17}
              placeholder="VD: RL4BZ3CDX00000001"
              className="font-mono uppercase"
              onChange={(e) => setVinInput(e.target.value)}
            />
          </Field>
          <Field label="Từ ngày (tuỳ chọn)">
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </Field>
          <Field label="Đến ngày (tuỳ chọn)">
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <Button type="submit" disabled={!vinInput.trim()}>
              <Search size={14} /> Tra cứu VIN 360°
            </Button>
          </div>
        </form>
      </Card>

      {activeVin ? (
        lifecycleQuery.isPending ? (
          <Card className="p-10 text-center text-[12px] text-muted">Đang tải hồ sơ vòng đời VIN {activeVin}…</Card>
        ) : lifecycleQuery.isError ? (
          <Card>
            <EmptyState
              title="Không tải được hồ sơ VIN 360°"
              sub={describeWorkshopError(lifecycleQuery.error, `Không tìm thấy dữ liệu cho VIN ${activeVin}.`)}
              action={
                <Button variant="outline" onClick={() => void lifecycleQuery.refetch()}>
                  Thử lại
                </Button>
              }
            />
          </Card>
        ) : data ? (
          <>
            <Card>
              <CardHead
                title={`${data.vehicle.brand ?? ''} ${data.vehicle.model ?? 'Xe'}${data.vehicle.variant ? ` · ${data.vehicle.variant}` : ''}`.trim()}
                sub={`VIN ${data.vehicle.vin}${data.vehicle.licensePlate ? ` · Biển số ${data.vehicle.licensePlate}` : ''}`}
                action={
                  <div className="flex items-center gap-2">
                    {data.vehicle.warranty ? (
                      <Badge tone={data.vehicle.warranty.eligible ? 'success' : 'danger'}>
                        <ShieldCheck size={12} className="mr-1 inline" />
                        {data.vehicle.warranty.eligible ? 'Còn bảo hành' : 'Hết / không đủ điều kiện BH'}
                      </Badge>
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void lifecycleQuery.refetch()}
                      disabled={lifecycleQuery.isFetching}
                    >
                      <RefreshCw size={13} className={lifecycleQuery.isFetching ? 'animate-spin' : undefined} /> Tải lại
                    </Button>
                  </div>
                }
              />
              <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Chủ sở hữu hiện tại', data.vehicle.currentOwnerName ?? '—'],
                  ['Điện thoại chủ xe', data.vehicle.currentOwnerPhone ?? '—'],
                  [
                    'Số km hiện tại',
                    data.vehicle.currentMileage != null
                      ? `${data.vehicle.currentMileage.toLocaleString('vi-VN')} km`
                      : '—',
                  ],
                  ['Ngày bàn giao xe', data.vehicle.deliveredAt ? formatDate(data.vehicle.deliveredAt) : '—'],
                  ['Mã dòng xe / Năm SX', `${data.vehicle.modelCode ?? '—'} · ${data.vehicle.productionYear ?? '—'}`],
                  ['Màu sơn', data.vehicle.color ?? '—'],
                  [
                    'Hạn bảo hành',
                    data.vehicle.warranty?.endDate ? formatDate(data.vehicle.warranty.endDate) : '—',
                  ],
                  [
                    'Hạn mức km bảo hành',
                    data.vehicle.warranty?.kmLimit != null
                      ? `${data.vehicle.warranty.kmLimit.toLocaleString('vi-VN')} km`
                      : '—',
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-line p-2.5">
                    <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                    <p className="mt-0.5 text-[12px] font-bold text-ink">{value}</p>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <CardHead
                title={`Dòng thời gian sự kiện (${visibleEvents.length}/${data.totalEvents})`}
                sub={`Sắp xếp mới nhất trước (${data.sortOrder}) · trích xuất lúc ${formatDateTime(data.generatedAt)}`}
                action={<CarFront size={15} className="text-muted" />}
              />
              <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-3">
                <button
                  type="button"
                  onClick={() => setEventTypeFilter('ALL')}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                    eventTypeFilter === 'ALL'
                      ? 'bg-ink text-white'
                      : 'border border-line bg-white text-muted hover:text-ink'
                  }`}
                >
                  Tất cả ({data.totalEvents})
                </button>
                {Object.entries(LIFECYCLE_EVENT_META).map(([type, meta]) => {
                  const count = eventCounts[type] ?? 0;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setEventTypeFilter(type)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                        eventTypeFilter === type
                          ? 'bg-ink text-white'
                          : 'border border-line bg-white text-muted hover:text-ink'
                      }`}
                    >
                      {meta.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-3 p-4">
                {visibleEvents.length === 0 ? (
                  <p className="py-8 text-center text-[12px] text-muted">
                    Không có sự kiện nào thuộc nhóm đã chọn trong khoảng thời gian lọc.
                  </p>
                ) : (
                  visibleEvents.map((item, index) => (
                    <EventCard
                      key={`${item.eventType}-${item.referenceId ?? index}-${index}`}
                      event={item}
                      viewer={user}
                    />
                  ))
                )}
              </div>
            </Card>
          </>
        ) : null
      ) : null}
    </div>
  );
}
