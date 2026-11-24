import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  Gauge,
  Printer,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { getWarranty } from '../services/account';
import { listMyMaintenanceReminders } from '../services/workshop';
import { vehicleModels } from '../data/catalog';
import { usePreferredVin } from '../lib/use-preferred-vin';
import { describeApiError } from '../lib/api-error';
import { describeRemedy, REMEDY_FALLBACK_LABEL, REMEDY_FREE_NOTE } from '../lib/remedy';
import { clamp, formatDate, formatNumber, formatVND } from '../lib/format';
import { cn } from '../lib/cn';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { NoVehicleState } from '../components/customer/NoVehicleState';

const reminderMeta: Record<string, { label: string; tone: 'brand' | 'success' | 'warning' | 'danger' | 'neutral' }> = {
  OVERDUE: { label: 'Quá hạn bảo dưỡng', tone: 'danger' },
  DUE_SOON: { label: 'Sắp đến hạn', tone: 'warning' },
  UPCOMING: { label: 'Sắp tới', tone: 'neutral' },
};

export function WarrantyPage() {
  const [params] = useSearchParams();
  const { vin, isPending: vinPending, isError: vinError } = usePreferredVin(params.get('vin'));

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['warranty', vin ?? 'none'],
    queryFn: () => getWarranty(vin!),
    enabled: Boolean(vin),
    retry: false,
  });
  const { data: reminders } = useQuery({
    queryKey: ['maintenance-reminders', 'mine'],
    queryFn: listMyMaintenanceReminders,
    enabled: Boolean(vin),
    retry: false,
  });

  if (vinPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-60" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!vin) {
    return vinError ? (
      <WarrantyError
        message="Không tải được danh sách xe của tài khoản. Vui lòng thử tải lại trang."
        onRetry={() => window.location.reload()}
      />
    ) : (
      <NoVehicleState />
    );
  }

  if (isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-60" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <WarrantyError
        message={describeApiError(
          error,
          `Không tìm thấy hồ sơ xe ${vin} trong tài khoản của bạn. Vui lòng kiểm tra lại VIN hoặc liên hệ hotline 1900 6868.`,
        )}
        onRetry={() => refetch()}
      />
    );
  }

  const model = vehicleModels.find((item) => item.modelCode === data.vehicle.modelCode) ?? vehicleModels[0];
  const kmUsage = clamp((data.vehicle.mileage / data.vehicle.warranty.kmLimit) * 100, 0, 100);
  const pendingRecall = data.recalls.find((item) => item.status === 'CẦN XỬ LÝ');
  const totalSpent = data.history.reduce((sum, item) => sum + item.cost, 0);
  const expiresAt = data.vehicle.warranty.expiresAt;
  const warrantyActive = expiresAt ? new Date(expiresAt).getTime() >= Date.now() : undefined;
  const reminder = reminders?.find((item) => item.vin === vin);
  const reminderBadge = reminderMeta[reminder?.status ?? ''] ?? reminderMeta.UPCOMING;
  const recallRemedy = describeRemedy(pendingRecall?.remedyType);

  return (
    <div className="space-y-4">
      <div className="print-only mb-2 border-b border-line pb-3">
        <p className="text-[10.5px] font-bold tracking-[0.18em] text-muted uppercase">Mekong Auto</p>
        <p className="text-xl font-extrabold tracking-tight text-ink">Sổ bảo hành điện tử</p>
        <p className="mt-1 text-[12px] text-muted">
          VIN <span className="font-mono">{vin}</span> · In ngày {new Date().toLocaleDateString('vi-VN')}
        </p>
      </div>

      <div className="print-hide flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Sổ bảo hành điện tử</h1>
          <p className="mt-1 text-[13px] text-muted">
            Toàn bộ lịch sử sửa chữa và bảo dưỡng được lưu theo số VIN, không thể chỉnh sửa.
          </p>
          {data.source === 'demo' ? (
            <p className="mt-1 text-[10.5px] font-semibold tracking-wide text-muted/80 uppercase">
              Dữ liệu demo — backend chưa kết nối
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className={buttonStyles({ variant: 'outline', size: 'sm', className: 'print-hide' })}
        >
          <Printer size={14} />
          In sổ bảo hành (PDF)
        </button>
      </div>

      {/* Vehicle */}
      <div className="overflow-hidden rounded-4xl border border-line bg-white">
        <div className="grid sm:grid-cols-[minmax(0,1fr)_1.1fr]">
          <div className="bg-[radial-gradient(125%_125%_at_50%_0%,#fbfcfd_0%,#eef1f5_45%,#dfe4ea_100%)]">
            <img
              src={model.trims[0]?.colors[0]?.image ?? model.cardImage}
              alt={`${data.vehicle.model} ${data.vehicle.variant}`}
              className="h-full max-h-64 w-full object-contain p-4"
            />
          </div>
          <div className="p-6">
            <div className="flex items-center gap-2">
              {warrantyActive === undefined ? (
                <Badge tone="neutral">Chưa có ngày hết hạn</Badge>
              ) : (
                <Badge tone={warrantyActive ? 'success' : 'danger'}>
                  <ShieldCheck size={12} /> {warrantyActive ? 'Còn bảo hành' : 'Hết bảo hành'}
                </Badge>
              )}
              <Badge tone="neutral">{data.vehicle.year}</Badge>
            </div>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink">
              {`${data.vehicle.model} ${data.vehicle.variant}`.trim()}
            </h2>
            <p className="mt-1 font-mono text-[12.5px] text-muted">{data.vehicle.vin}</p>

            <dl className="mt-5 grid grid-cols-2 gap-4">
              {[
                { label: 'Biển số', value: data.vehicle.plate },
                { label: 'Màu', value: data.vehicle.color },
                {
                  label: 'Ngày bàn giao',
                  value: data.vehicle.deliveredAt
                    ? formatDate(data.vehicle.deliveredAt)
                    : 'Chưa cập nhật',
                },
                { label: 'Số km', value: `${formatNumber(data.vehicle.mileage)} km` },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="text-[10.5px] font-semibold tracking-[0.08em] text-muted uppercase">
                    {item.label}
                  </dt>
                  <dd className="mt-0.5 text-[13px] font-bold text-ink">{item.value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-5">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-muted">Đã sử dụng {formatNumber(data.vehicle.mileage)} km</span>
                <span className="font-semibold text-ink">
                  Giới hạn {formatNumber(data.vehicle.warranty.kmLimit)} km
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist-2">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${kmUsage}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Coverage */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            icon: ShieldCheck,
            title: 'Bảo hành cơ bản',
            value: `${formatNumber(data.vehicle.warranty.kmLimit)} km`,
            note: expiresAt ? `Đến ${formatDate(expiresAt)}` : 'Chưa cập nhật ngày hết hạn',
          },
          {
            icon: Gauge,
            title: 'Hệ thống Hybrid',
            value: '5 năm / 150.000 km',
            note: 'Bao gồm pin và mô-tơ điện',
          },
          {
            icon: CalendarCheck,
            title: 'Cứu hộ 24/7',
            value: 'Trong 3 năm',
            note: 'Miễn phí trong bán kính 50 km',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="rounded-3xl border border-line bg-white p-5">
              <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-mist text-ink">
                <Icon size={18} />
              </span>
              <p className="mt-3 text-[12px] font-semibold text-muted">{item.title}</p>
              <p className="mt-1 text-[15px] font-extrabold text-ink">{item.value}</p>
              <p className="mt-1 text-[11.5px] text-muted">{item.note}</p>
            </div>
          );
        })}
      </div>

      {/* Recall */}
      {pendingRecall ? (
        <div className="rounded-4xl border border-amber-200 bg-amber-50 p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <AlertTriangle size={18} />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-[14px] font-bold text-amber-900">Chiến dịch triệu hồi đang mở</p>
                  <Badge tone="warning">Cần xử lý</Badge>
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-amber-800/85">
                  {pendingRecall.campaign} · {pendingRecall.description}. Phụ tùng {pendingRecall.requiredPart},
                  thời gian xử lý {pendingRecall.laborHours} giờ.
                </p>
                <p className="mt-1.5 text-[12px] font-semibold text-amber-900">
                  {recallRemedy?.label ?? REMEDY_FALLBACK_LABEL}
                </p>
                {recallRemedy ? (
                  <p className="text-[11.5px] leading-relaxed text-amber-800/80">{recallRemedy.note}</p>
                ) : null}
                <p className="mt-0.5 text-[11.5px] text-amber-800/80">{REMEDY_FREE_NOTE}</p>
              </div>
            </div>
            <Link
              to={`/customer/service-bookings?vin=${vin}`}
              className={buttonStyles({ variant: 'primary', size: 'sm', className: 'print-hide shrink-0' })}
            >
              Đặt lịch xử lý
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      ) : null}

      {/* History */}
      <div className="rounded-4xl border border-line bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold text-ink">Lịch sử dịch vụ</h2>
          <div className="flex items-center gap-4 text-[11.5px] text-muted">
            <span>{data.history.length} lần vào xưởng</span>
            <span>
              Tổng chi phí <span className="font-semibold text-ink">{formatVND(totalSpent)}</span>
            </span>
          </div>
        </div>

        {data.history.length === 0 ? (
          <p className="mt-5 rounded-2xl bg-mist px-4 py-6 text-center text-[12.5px] text-muted">
            Chưa có lịch sử dịch vụ cho VIN này. Khi xe hoàn tất một lệnh sửa chữa, hồ sơ sẽ xuất hiện tại đây.
          </p>
        ) : null}

        <ol className="mt-5">
          {data.history.map((item, index) => (
            <li key={item.id} className="relative flex gap-4 pb-6 last:pb-0">
              <div className="relative flex flex-col items-center">
                <span
                  className={cn(
                    'inline-flex size-8 shrink-0 items-center justify-center rounded-full',
                    item.type === 'Bảo hành'
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-mist text-ink',
                  )}
                >
                  {item.type === 'Bảo hành' ? <BadgeCheck size={15} /> : <Wrench size={15} />}
                </span>
                {index < data.history.length - 1 ? <span className="mt-1 w-px flex-1 bg-line" /> : null}
              </div>

              <div className="min-w-0 flex-1 pb-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[13.5px] font-bold text-ink">{item.title}</p>
                  <span className="text-[11.5px] text-muted tabular-nums">{formatDate(item.date)}</span>
                </div>
                <p className="mt-0.5 text-[12px] text-muted">
                  {item.km !== undefined ? `${formatNumber(item.km)} km · ` : ''}
                  {item.dealer}
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-bold',
                      item.type === 'Bảo hành'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-mist text-muted',
                    )}
                  >
                    {item.type}
                  </span>
                  <span className="text-[11.5px] font-semibold text-ink">
                    {item.cost === 0 ? 'Miễn phí' : formatVND(item.cost)}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ol>

        {reminder ? (
          <div className="mt-2 rounded-2xl bg-mist p-4 text-[12.5px] leading-relaxed text-muted">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                Theo nhắc bảo dưỡng, xe cần vào xưởng ở mốc{' '}
                <span className="font-semibold text-ink">
                  {formatNumber(reminder.expectedMileage ?? 0)} km
                </span>
                {reminder.expectedDate ? (
                  <>
                    {' '}
                    (dự kiến <span className="font-semibold text-ink">{formatDate(reminder.expectedDate)}</span>)
                  </>
                ) : null}
                .
              </p>
              <Badge tone={reminderBadge.tone}>{reminderBadge.label}</Badge>
            </div>
            <p className="mt-1">
              Đại lý sẽ nhắc bạn qua điện thoại và email trước 2 tuần.{' '}
              <Link to={`/customer/service-bookings?vin=${vin}`} className="font-semibold text-brand-600">
                Đặt lịch bảo dưỡng
              </Link>
            </p>
          </div>
        ) : data.vehicle.nextServiceKm > 0 ? (
          <div className="mt-2 rounded-2xl bg-mist p-4 text-[12.5px] leading-relaxed text-muted">
            Mốc bảo dưỡng tiếp theo của xe là{' '}
            <span className="font-semibold text-ink">{formatNumber(data.vehicle.nextServiceKm)} km</span>. Đại lý
            sẽ nhắc bạn qua điện thoại và email trước 2 tuần.
          </div>
        ) : null}
      </div>
    </div>
  );
}

function WarrantyError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-4xl border border-line bg-white p-8 text-center">
      <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-mist text-muted">
        <ShieldCheck size={20} />
      </span>
      <h1 className="mt-4 text-xl font-extrabold text-ink">Chưa tải được sổ bảo hành</h1>
      <p className="mx-auto mt-2 max-w-md text-[13px] leading-relaxed text-muted">{message}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button size="sm" onClick={onRetry}>
          <RefreshCw size={14} /> Thử lại
        </Button>
        <Link to="/customer/vin-lookup" className={buttonStyles({ variant: 'outline', size: 'sm' })}>
          Tra cứu VIN khác
        </Link>
      </div>
    </div>
  );
}
