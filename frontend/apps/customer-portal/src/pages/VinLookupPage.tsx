import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Gauge,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { lookupVehicle } from '../services/account';
import { vehicleModels } from '../data/catalog';
import { cn } from '../lib/cn';
import { clamp, formatDate, formatNumber } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Container, Eyebrow, SectionHeading } from '../components/ui/Section';
import { Skeleton } from '../components/ui/Skeleton';

export function VinLookupPage() {
  const [params] = useSearchParams();
  const initial = params.get('vin') ?? '';
  const [input, setInput] = useState(initial);
  const [query, setQuery] = useState(initial.trim());

  useEffect(() => {
    const value = params.get('vin');
    if (value) {
      setInput(value);
      setQuery(value.trim());
    }
  }, [params]);

  const { data, isFetching } = useQuery({
    queryKey: ['vehicle-lookup', query],
    queryFn: () => lookupVehicle(query),
    enabled: query.length >= 5,
  });

  const model = useMemo(
    () => vehicleModels.find((item) => item.modelCode === data?.vehicle?.modelCode) ?? vehicleModels[0],
    [data?.vehicle?.modelCode],
  );

  const pendingRecalls = data?.recalls.filter((item) => item.status === 'CẦN XỬ LÝ') ?? [];
  const serviceProgress = data?.vehicle
    ? clamp((data.vehicle.mileage / data.vehicle.warranty.kmLimit) * 100, 0, 100)
    : 0;
  const nextServiceProgress = data?.vehicle
    ? clamp((data.vehicle.mileage / data.vehicle.nextServiceKm) * 100, 0, 100)
    : 0;

  return (
    <div className="bg-white">
      <header className="border-b border-line bg-mist/60 pt-28 pb-14 lg:pt-36">
        <Container>
          <div className="max-w-2xl">
            <Eyebrow>Tra cứu số VIN</Eyebrow>
            <h1 className="mt-3 text-4xl leading-[1.02] font-extrabold tracking-[-0.04em] text-ink sm:text-5xl">
              Một số khung.
              <br />
              Toàn bộ lịch sử.
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-muted">
              Nhập số VIN (17 ký tự) hoặc biển số để xem tình trạng bảo hành, lịch sử bảo dưỡng và cảnh báo
              triệu hồi của xe.
            </p>
          </div>

          <form
            className="mt-8 flex max-w-2xl flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(input.trim());
            }}
          >
            <div className="relative flex-1">
              <Search size={17} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
              <input
                value={input}
                onChange={(event) => setInput(event.target.value.toUpperCase())}
                placeholder="MK2026VN0001234"
                aria-label="Số VIN hoặc biển số"
                className="h-14 w-full rounded-full border border-line bg-white pr-5 pl-11 font-mono text-[14px] tracking-wide text-ink uppercase placeholder:font-sans placeholder:text-muted/60 focus:border-ink focus:outline-none"
              />
            </div>
            <Button type="submit" size="lg" className="h-14 shrink-0" disabled={isFetching}>
              {isFetching ? 'Đang tra cứu…' : 'Tra cứu'}
              {!isFetching ? <ArrowRight size={17} /> : null}
            </Button>
          </form>

          <p className="mt-3 text-[12px] text-muted">
            Chưa có VIN? Dùng thử <button type="button" onClick={() => { setInput('MK2026VN0001234'); setQuery('MK2026VN0001234'); }} className="font-semibold text-brand-600 underline underline-offset-2">MK2026VN0001234</button> để xem bản demo.
          </p>
        </Container>
      </header>

      <section className="py-14">
        <Container>
          {isFetching ? (
            <div className="grid gap-4 lg:grid-cols-3">
              <Skeleton className="h-64 lg:col-span-2" />
              <Skeleton className="h-64" />
            </div>
          ) : !data ? (
            <div className="rounded-4xl border border-dashed border-line py-16 text-center">
              <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-mist text-muted">
                <Search size={20} />
              </span>
              <p className="mt-4 text-lg font-bold text-ink">Nhập số VIN để bắt đầu</p>
              <p className="mt-1.5 text-[13px] text-muted">
                Kết quả tra cứu hiển thị ngay tại đây, không cần đăng nhập.
              </p>
            </div>
          ) : !data.found || !data.vehicle ? (
            <div className="rounded-4xl border border-line bg-mist/40 py-16 text-center">
              <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-white text-amber-500">
                <AlertTriangle size={20} />
              </span>
              <p className="mt-4 text-lg font-bold text-ink">Không tìm thấy xe trong hệ thống</p>
              <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
                Số VIN <span className="font-mono font-semibold text-ink">{data.query}</span> chưa có trong dữ
                liệu đại lý. Vui lòng kiểm tra lại hoặc liên hệ hotline 1900 6868.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {pendingRecalls.length > 0 ? (
                <div className="flex flex-col gap-4 rounded-3xl border border-amber-200 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                      <AlertTriangle size={17} />
                    </span>
                    <div>
                      <p className="text-[14px] font-bold text-amber-900">
                        Xe thuộc diện triệu hồi · {pendingRecalls[0].campaign}
                      </p>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-amber-800/80">
                        {pendingRecalls[0].description}. Thời gian xử lý khoảng {pendingRecalls[0].laborHours}{' '}
                        giờ, miễn phí theo chính sách hãng.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/customer/service-bookings"
                    className={buttonStyles({ variant: 'primary', size: 'sm', className: 'shrink-0' })}
                  >
                    Đặt lịch xử lý
                  </Link>
                </div>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
                {/* Vehicle card */}
                <div className="overflow-hidden rounded-4xl border border-line bg-white">
                  <div className="relative bg-[#f1f2f4]">
                    <img
                      src={model.cardImage}
                      alt={data.vehicle.model}
                      className="aspect-[2.4/1] w-full object-cover"
                    />
                    <div className="absolute inset-x-4 top-4 flex gap-2">
                      <Badge tone="success">
                        <CheckCircle2 size={12} /> Đang bảo hành
                      </Badge>
                      {pendingRecalls.length > 0 ? <Badge tone="warning">Triệu hồi</Badge> : null}
                    </div>
                  </div>

                  <div className="p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
                          {data.vehicle.year} · {data.vehicle.color}
                        </p>
                        <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink">
                          {data.vehicle.model} {data.vehicle.variant}
                        </h2>
                        <p className="mt-1 font-mono text-[13px] text-muted">{data.vehicle.vin}</p>
                      </div>
                      <div className="rounded-2xl bg-mist px-4 py-2 text-center">
                        <p className="text-[10px] font-semibold tracking-[0.12em] text-muted uppercase">
                          Biển số
                        </p>
                        <p className="text-[15px] font-extrabold text-ink">{data.vehicle.plate}</p>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                      {[
                        { label: 'Số km hiện tại', value: `${formatNumber(data.vehicle.mileage)} km` },
                        { label: 'Mốc bảo dưỡng', value: `${formatNumber(data.vehicle.nextServiceKm)} km` },
                        { label: 'Ngày bàn giao', value: formatDate(data.vehicle.deliveredAt) },
                        { label: 'Bảo hành đến', value: formatDate(data.vehicle.warranty.expiresAt) },
                      ].map((item) => (
                        <div key={item.label}>
                          <p className="text-[10.5px] font-semibold tracking-[0.08em] text-muted uppercase">
                            {item.label}
                          </p>
                          <p className="mt-1 text-[13.5px] font-bold text-ink tabular-nums">{item.value}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 space-y-4">
                      <div>
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="text-muted">Tiến độ tới mốc bảo dưỡng</span>
                          <span className="font-semibold text-ink">{Math.round(nextServiceProgress)}%</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-mist-2">
                          <div className="h-full rounded-full bg-ink" style={{ width: `${nextServiceProgress}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="text-muted">Giới hạn km bảo hành</span>
                          <span className="font-semibold text-ink">{Math.round(serviceProgress)}%</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-mist-2">
                          <div className="h-full rounded-full bg-brand-500" style={{ width: `${serviceProgress}%` }} />
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 flex flex-wrap gap-2">
                      <Link to="/customer/test-drives" className={buttonStyles({ variant: 'primary', size: 'sm' })}>
                        Đặt lịch lái thử
                      </Link>
                      <Link
                        to="/customer/service-bookings"
                        className={buttonStyles({ variant: 'outline', size: 'sm' })}
                      >
                        <Wrench size={14} /> Đặt lịch bảo dưỡng
                      </Link>
                      <Link
                        to="/customer/warranty"
                        className={buttonStyles({ variant: 'ghost', size: 'sm' })}
                      >
                        Sổ bảo hành
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Side column */}
                <div className="space-y-4">
                  {data.activeJobCard ? (
                    <div className="rounded-4xl border border-line bg-white p-5">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
                          Lệnh sửa chữa đang mở
                        </p>
                        <Badge tone="brand">
                          {data.activeJobCard.currentStage === 'IN_PROGRESS'
                            ? 'Đang sửa chữa'
                            : data.activeJobCard.currentStage.replace('_', ' ')}
                        </Badge>
                      </div>
                      <p className="mt-3 text-lg font-extrabold tracking-tight text-ink">
                        {data.activeJobCard.number}
                      </p>
                      <p className="mt-1 text-[12.5px] text-muted">
                        {data.activeJobCard.model} · Khoang {data.activeJobCard.bay}
                      </p>
                      <div className="mt-4 flex items-center gap-2 text-[12px] text-muted">
                        <Gauge size={14} />
                        {formatNumber(data.activeJobCard.mileage)} km khi tiếp nhận
                      </div>
                      <Link
                        to="/customer/repair-tracking"
                        className={buttonStyles({ variant: 'primary', full: true, className: 'mt-4' })}
                      >
                        Xem tiến độ
                        <ArrowRight size={15} />
                      </Link>
                    </div>
                  ) : null}

                  <div className="rounded-4xl border border-line bg-white p-5">
                    <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
                      Bảo hành còn hiệu lực
                    </p>
                    <ul className="mt-3 space-y-2">
                      {data.vehicle.warranty.coverage.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-[12.5px] text-ink-2">
                          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-4xl border border-line bg-white p-5">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
                        Lịch sử gần đây
                      </p>
                      <span className="text-[11px] text-muted">{data.history.length} lần</span>
                    </div>
                    <ul className="mt-3 divide-y divide-line">
                      {data.history.slice(0, 3).map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold text-ink">{item.title}</p>
                            <p className="text-[11px] text-muted">
                              {formatDate(item.date)} · {formatNumber(item.km)} km
                            </p>
                          </div>
                          <span
                            className={cn(
                              'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold',
                              item.type === 'Bảo hành'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-mist text-muted',
                            )}
                          >
                            {item.type}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </Container>
      </section>

      <section className="border-t border-line bg-mist/50 py-14">
        <Container>
          <SectionHeading
            eyebrow="Cần hỗ trợ thêm"
            title="Đội ngũ cố vấn luôn sẵn sàng"
            description="Gọi hotline hoặc đặt lịch để được kiểm tra trực tiếp tại xưởng."
            action={
              <Link to="/customer/service-bookings" className={buttonStyles({ variant: 'primary' })}>
                Đặt lịch dịch vụ
              </Link>
            }
          />
        </Container>
      </section>
    </div>
  );
}
