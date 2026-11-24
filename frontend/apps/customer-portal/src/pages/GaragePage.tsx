import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarPlus,
  CarFront,
  CheckCircle2,
  Gauge,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { listMyVehicles } from '../services/bookings';
import { describeApiError } from '../lib/api-error';
import { preferredWorkshopVin, rememberWorkshopVin } from '../lib/workshop-vin';
import { cn } from '../lib/cn';
import { formatDate, formatNumber } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { NoVehicleState } from '../components/customer/NoVehicleState';

export function GaragePage() {
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['my-vehicles'],
    queryFn: listMyVehicles,
    retry: false,
  });
  const [selectedVin, setSelectedVin] = useState<string | null>(null);

  const vehicles = data ?? [];
  const storedVin = preferredWorkshopVin();
  const fallbackVin =
    storedVin && vehicles.some((vehicle) => vehicle.vin === storedVin)
      ? storedVin
      : (vehicles[0]?.vin ?? null);
  const activeVin = selectedVin ?? fallbackVin;

  const choose = (vin: string) => {
    rememberWorkshopVin(vin);
    setSelectedVin(vin);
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
    </div>
  );
}
