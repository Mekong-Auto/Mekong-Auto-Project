import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  Check,
  ClipboardCheck,
  Clock,
  Settings2,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '../lib/cn';
import { describeApiError } from '../lib/api-error';
import { formatVND } from '../lib/format';
import { maintenancePackages, type MaintenancePackage } from '../data/content';
import {
  checkBookingAvailability,
  createServiceBooking,
  describeAvailabilityReason,
  listMyVehicles,
  type AppointmentItemPayload,
  type AppointmentServiceType,
} from '../services/bookings';
import {
  isValidVin,
  normalizeVin,
  preferredWorkshopVin,
  rememberWorkshopVin,
} from '../lib/workshop-vin';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Field, Input, Textarea } from '../components/ui/Field';
import { DatePicker } from '../components/ui/DatePicker';
import { TimeSlotPicker, TIME_SLOTS, type SlotStatus } from '../components/ui/TimeSlotPicker';
import { Container, Eyebrow } from '../components/ui/Section';

const serviceTypes: Array<{
  id: string;
  name: string;
  description: string;
  duration: string;
  icon: typeof Wrench;
  apiType: AppointmentServiceType;
}> = [
  {
    id: 'maintenance',
    name: 'Bảo dưỡng định kỳ',
    description: 'Thay dầu, kiểm tra theo mốc km và vệ sinh hệ thống.',
    duration: '60 – 180 phút',
    icon: Wrench,
    apiType: 'PERIODIC_MAINTENANCE',
  },
  {
    id: 'repair',
    name: 'Sửa chữa chung',
    description: 'Khắc phục tiếng kêu, hệ thống phanh, gầm và điện.',
    duration: 'Từ 2 giờ',
    icon: Settings2,
    apiType: 'GENERAL_REPAIR',
  },
  {
    id: 'recall',
    name: 'Triệu hồi / Bảo hành',
    description: 'Xử lý theo chiến dịch triệu hồi hoặc hồ sơ bảo hành.',
    duration: 'Theo hạng mục',
    icon: ShieldCheck,
    apiType: 'RECALL',
  },
  {
    id: 'check-request',
    name: 'Kiểm tra – sửa chữa theo yêu cầu',
    description: 'Xưởng chỉ kiểm tra báo lỗi, hoặc chỉ sửa đúng hạng mục bạn yêu cầu.',
    duration: 'Theo yêu cầu',
    icon: ClipboardCheck,
    apiType: 'GENERAL_REPAIR',
  },
];

const requestModes: Array<{
  id: 'inspection' | 'repair-request';
  name: string;
  description: string;
  duration: string;
}> = [
  {
    id: 'inspection',
    name: 'Chỉ kiểm tra',
    description: 'Xưởng kiểm tra, báo lỗi và báo giá — không sửa. Chỉ thu phí kiểm tra.',
    duration: 'Khoảng 60 phút',
  },
  {
    id: 'repair-request',
    name: 'Sửa chữa theo yêu cầu',
    description: 'Xưởng chỉ xử lý đúng các hạng mục bạn nêu, không làm phát sinh ngoài yêu cầu.',
    duration: 'Theo hạng mục',
  },
];

export function ServiceBookingPage() {
  const [params] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const [step, setStep] = useState(0);
  const [serviceType, setServiceType] = useState('maintenance');
  const [requestMode, setRequestMode] = useState<'inspection' | 'repair-request'>('inspection');
  const [pkg, setPkg] = useState<MaintenancePackage>(maintenancePackages[0]);
  const [vin, setVin] = useState(() => preferredWorkshopVin(params.get('vin')) ?? '');
  const [plate, setPlate] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [slotStatus, setSlotStatus] = useState<Record<string, SlotStatus | undefined>>({});
  const [checkingSlots, setCheckingSlots] = useState(false);

  const service = useMemo(
    () => serviceTypes.find((item) => item.id === serviceType) ?? serviceTypes[0],
    [serviceType],
  );

  const myVehicles = useQuery({
    queryKey: ['my-vehicles'],
    queryFn: listMyVehicles,
    enabled: isAuthenticated,
    retry: false,
    staleTime: 60_000,
  });

  const mutation = useMutation({ mutationFn: createServiceBooking });

  const bookingItems = useMemo<AppointmentItemPayload[] | undefined>(
    () =>
      serviceType === 'maintenance'
        ? [{ type: 'MAINTENANCE_PACKAGE' as const, code: `MAINT-${pkg.km}` }]
        : undefined,
    [serviceType, pkg.km],
  );

  useEffect(() => {
    if (!mutation.isSuccess) return;
    rememberWorkshopVin(vin);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [mutation.isSuccess, vin]);

  useEffect(() => {
    if (!isValidVin(vin) || !date) {
      setSlotStatus({});
      setCheckingSlots(false);
      return;
    }
    let cancelled = false;
    setCheckingSlots(true);
    const timer = setTimeout(async () => {
      const entries = await Promise.all(
        TIME_SLOTS.map(async (candidate) => {
          try {
            const result = await checkBookingAvailability({
              vin,
              date,
              timeSlot: candidate,
              items: bookingItems,
            });
            const status: SlotStatus =
              result.status === 'AVAILABLE'
                ? { state: 'available' }
                : { state: 'blocked', reason: describeAvailabilityReason(result.reason) };
            return [candidate, status] as const;
          } catch {
            return [candidate, undefined] as const;
          }
        }),
      );
      if (cancelled) return;
      setSlotStatus(Object.fromEntries(entries));
      setCheckingSlots(false);
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      setCheckingSlots(false);
    };
  }, [vin, date, bookingItems]);

  useEffect(() => {
    if (slot && slotStatus[slot]?.state === 'blocked') {
      setSlot('');
      setErrors((current) => ({
        ...current,
        slot: slotStatus[slot]?.reason ?? 'Khung giờ này không còn khả dụng.',
      }));
    }
  }, [slot, slotStatus]);

  const estimate = serviceType === 'maintenance' ? pkg.price : 0;
  const today = format(new Date(), 'yyyy-MM-dd');

  const isCheckRequest = serviceType === 'check-request';
  const requestModeInfo = requestModes.find((mode) => mode.id === requestMode) ?? requestModes[0];
  const noteRequired = isCheckRequest && requestMode === 'repair-request';
  const noteLabel = !isCheckRequest
    ? 'Mô tả tình trạng'
    : requestMode === 'inspection'
      ? 'Mô tả lỗi cần kiểm tra'
      : 'Yêu cầu sửa chữa cụ thể';
  const notePlaceholder = !isCheckRequest
    ? 'Ví dụ: xe có tiếng kêu khi phanh, đèn cảnh báo động cơ sáng…'
    : requestMode === 'inspection'
      ? 'Ví dụ: kiểm tra gầm và hệ thống phanh sau khi đi đường ngập…'
      : 'Ví dụ: thay má phanh trước, cân chỉnh thước lái, sơn lại cánh cửa trái…';

  const next = () => {
    const nextErrors: Record<string, string> = {};
    if (step === 1) {
      if (!isValidVin(vin)) nextErrors.vin = 'Nhập số VIN gồm 17 ký tự (không gồm I, O, Q)';
      if (!date) nextErrors.date = 'Chọn ngày mong muốn';
      else if (new Date(`${date}T00:00:00`).getDay() === 0) {
        nextErrors.date = 'Chủ nhật xưởng nghỉ. Vui lòng chọn ngày khác.';
      }
      if (!slot) nextErrors.slot = 'Chọn khung giờ';
      else if (slotStatus[slot]?.state === 'blocked') {
        nextErrors.slot = slotStatus[slot]?.reason ?? 'Khung giờ này không còn khả dụng.';
      }
      if (noteRequired && !note.trim()) {
        nextErrors.note = 'Vui lòng nêu các hạng mục bạn muốn xưởng sửa chữa';
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) setStep((value) => Math.min(value + 1, 2));
  };

  const submit = () => {
    // BE chưa có trường hình thức (BE-P3-39); ghi tiền tố vào note để staff đọc và lọc được.
    // Tiền tố [Chỉ kiểm tra] khớp heuristic ReceptionService.isInspectionRequest (không phân biệt hoa/thường).
    const noteText = isCheckRequest
      ? [`[${requestModeInfo.name}]`, note.trim()].filter(Boolean).join(' ')
      : note.trim();
    mutation.mutate({
      serviceType: service.apiType,
      packageKm: serviceType === 'maintenance' ? pkg.km : undefined,
      vin: normalizeVin(vin),
      plate: plate.trim() || undefined,
      date,
      timeSlot: slot,
      note: noteText || undefined,
      items: bookingItems,
    });
  };

  const steps = ['Chọn dịch vụ', 'Thông tin xe & lịch', 'Xác nhận'];

  return (
    <div className="bg-mist/60 pt-24 pb-20 lg:pt-32">
      <Container>
        <div className="max-w-2xl">
          <Eyebrow>Đặt lịch dịch vụ</Eyebrow>
          <h1 className="mt-3 text-4xl leading-[1.02] font-extrabold tracking-[-0.04em] text-ink sm:text-5xl">
            Đặt lịch trong
            <br />
            60 giây.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            Chọn dịch vụ, khung giờ và để lại số VIN. Đại lý xác nhận qua điện thoại và chuẩn bị khoang
            trước khi xe đến.
          </p>
        </div>

        {mutation.isSuccess ? (
          <div className="mx-auto mt-10 max-w-2xl rounded-4xl border border-line bg-white p-8 text-center sm:p-12">
            <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check size={26} strokeWidth={2.5} />
            </span>
            <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-ink">Đã ghi nhận lịch hẹn</h2>
            <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-muted">
              Mã lịch hẹn <span className="font-bold text-ink">{mutation.data.code}</span>. Cố vấn dịch vụ sẽ
              gọi xác nhận và gửi báo giá dự kiến trước ngày hẹn.
            </p>
            <div className="mt-3 flex justify-center">
              <Badge tone="warning">Chờ xưởng xác nhận</Badge>
            </div>
            <dl className="mx-auto mt-6 max-w-sm space-y-2 rounded-2xl bg-mist p-4 text-left text-[13px]">
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Dịch vụ</dt>
                <dd className="font-semibold text-ink">{service.name}</dd>
              </div>
              {serviceType === 'maintenance' ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Mốc bảo dưỡng</dt>
                  <dd className="font-semibold text-ink">{pkg.label}</dd>
                </div>
              ) : null}
              {isCheckRequest ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Hình thức</dt>
                  <dd className="font-semibold text-ink">{requestModeInfo.name}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Thời gian</dt>
                <dd className="font-semibold text-ink">
                  {slot} · {date.split('-').reverse().join('/')}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted">Số VIN</dt>
                <dd className="font-mono font-semibold text-ink">{vin.toUpperCase()}</dd>
              </div>
            </dl>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link
                to={`/customer/repair-tracking?vin=${normalizeVin(vin)}`}
                className={buttonStyles({ variant: 'primary' })}
              >
                Theo dõi tiến độ
              </Link>
              <Link to="/customer" className={buttonStyles({ variant: 'outline' })}>
                Về trang chủ
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <div className="rounded-4xl border border-line bg-white p-6 sm:p-8">
              {/* Stepper */}
              <ol className="flex items-center gap-2">
                {steps.map((label, index) => {
                  const done = index < step;
                  const active = index === step;
                  return (
                    <li key={label} className="flex flex-1 items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors',
                          done && 'bg-ink text-white',
                          active && 'bg-brand-600 text-white',
                          !done && !active && 'bg-mist text-muted',
                        )}
                      >
                        {done ? <Check size={13} /> : index + 1}
                      </span>
                      <span
                        className={cn(
                          'hidden text-[12px] font-semibold sm:block',
                          active ? 'text-ink' : 'text-muted',
                        )}
                      >
                        {label}
                      </span>
                      {index < steps.length - 1 ? (
                        <span className={cn('h-px flex-1', done ? 'bg-ink/20' : 'bg-line')} />
                      ) : null}
                    </li>
                  );
                })}
              </ol>

              <div className="mt-7">
                {step === 0 ? (
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight text-ink">
                      Bạn cần đại lý hỗ trợ gì?
                    </h2>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {serviceTypes.map((item) => {
                        const Icon = item.icon;
                        const active = item.id === serviceType;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setServiceType(item.id)}
                            className={cn(
                              'rounded-2xl border p-4 text-left transition-all',
                              active ? 'border-ink bg-ink/[0.03]' : 'border-line hover:border-ink/25',
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={cn(
                                  'inline-flex size-9 items-center justify-center rounded-xl',
                                  active ? 'bg-ink text-white' : 'bg-mist text-ink',
                                )}
                              >
                                <Icon size={16} />
                              </span>
                              <span className="text-[11px] text-muted">{item.duration}</span>
                            </div>
                            <p className="mt-3 text-[14px] font-bold text-ink">{item.name}</p>
                            <p className="mt-1 text-[12px] leading-relaxed text-muted">{item.description}</p>
                          </button>
                        );
                      })}
                    </div>

                    {serviceType === 'maintenance' ? (
                      <div className="mt-6 rounded-2xl bg-mist p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[12px] font-bold tracking-[0.12em] text-muted uppercase">
                            Chọn mốc bảo dưỡng
                          </p>
                          <Link
                            to="/customer/service-prices"
                            className="text-[12px] font-bold text-brand-600 hover:text-brand-700 hover:underline"
                          >
                            Xem bảng giá dịch vụ
                          </Link>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {maintenancePackages.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setPkg(item)}
                              className={cn(
                                'rounded-xl border bg-white p-3 text-left transition-colors',
                                item.id === pkg.id ? 'border-ink' : 'border-line hover:border-ink/25',
                              )}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[13px] font-bold text-ink">{item.label}</span>
                                <span className="text-[12px] font-semibold text-ink">
                                  {formatVND(item.price)}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] text-muted">{item.items.join(' · ')}</p>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {isCheckRequest ? (
                      <div className="mt-6 rounded-2xl bg-mist p-4">
                        <p className="text-[12px] font-bold tracking-[0.12em] text-muted uppercase">
                          Chọn hình thức
                        </p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {requestModes.map((mode) => {
                            const active = mode.id === requestMode;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() => {
                                  setRequestMode(mode.id);
                                  setErrors((current) => ({ ...current, note: '' }));
                                }}
                                className={cn(
                                  'rounded-xl border bg-white p-3 text-left transition-colors',
                                  active ? 'border-ink' : 'border-line hover:border-ink/25',
                                )}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-[13px] font-bold text-ink">{mode.name}</span>
                                  <span className="text-[11px] text-muted">{mode.duration}</span>
                                </div>
                                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                                  {mode.description}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {step === 1 ? (
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight text-ink">Thông tin xe và lịch hẹn</h2>
                    <div className="mt-4 grid gap-4">
                      <Field
                        label="Số VIN"
                        htmlFor="vin"
                        required
                        error={errors.vin}
                        hint="17 ký tự trên số khung, ví dụ RL4BZ3CDX00000001"
                      >
                        <Input
                          id="vin"
                          value={vin}
                          onChange={(event) => setVin(event.target.value.toUpperCase())}
                          placeholder="RL4BZ3CDX00000001"
                          maxLength={17}
                          className="font-mono uppercase"
                        />
                      </Field>

                      {myVehicles.data?.length ? (
                        <div className="rounded-2xl bg-mist p-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
                            <CarFront size={12} />
                            Chọn nhanh xe trong garage
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {myVehicles.data.map((vehicle) => {
                              const active = normalizeVin(vin) === vehicle.vin;
                              const name = [vehicle.brand, vehicle.model, vehicle.variant]
                                .filter(Boolean)
                                .join(' ');
                              return (
                                <button
                                  key={vehicle.vin}
                                  type="button"
                                  onClick={() => {
                                    setVin(vehicle.vin);
                                    if (vehicle.licensePlate) setPlate(vehicle.licensePlate);
                                    setErrors((current) => ({ ...current, vin: '' }));
                                  }}
                                  className={cn(
                                    'rounded-xl border bg-white px-3 py-2 text-left transition-colors',
                                    active ? 'border-ink' : 'border-line hover:border-ink/30',
                                  )}
                                >
                                  <span className="block font-mono text-[11.5px] font-bold text-ink">
                                    {vehicle.vin}
                                  </span>
                                  <span className="block text-[10.5px] text-muted">
                                    {[name, vehicle.licensePlate].filter(Boolean).join(' · ') || 'Xe của tôi'}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}

                      <Field label="Biển số (nếu có)" htmlFor="plate" hint="Giúp cố vấn nhận diện xe nhanh hơn">
                        <Input
                          id="plate"
                          value={plate}
                          onChange={(event) => setPlate(event.target.value.toUpperCase())}
                          placeholder="60A-123.45"
                        />
                      </Field>

                      <Field label="Ngày mong muốn" htmlFor="date" required error={errors.date}>
                        <DatePicker id="date" label="Ngày mong muốn" min={today} value={date} onChange={setDate} />
                      </Field>

                      <Field label="Khung giờ" required error={errors.slot}>
                        <TimeSlotPicker
                          value={slot}
                          onChange={(nextSlot) => {
                            setSlot(nextSlot);
                            setErrors((current) => ({ ...current, slot: '' }));
                          }}
                          statusBySlot={isValidVin(vin) && date ? slotStatus : undefined}
                          checking={checkingSlots}
                        />
                      </Field>

                      <Field
                        label={noteLabel}
                        htmlFor="note"
                        required={noteRequired}
                        error={errors.note}
                      >
                        <Textarea
                          id="note"
                          value={note}
                          onChange={(event) => {
                            setNote(event.target.value);
                            setErrors((current) => ({ ...current, note: '' }));
                          }}
                          placeholder={notePlaceholder}
                        />
                      </Field>
                    </div>
                  </div>
                ) : null}

                {step === 2 ? (
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight text-ink">Xác nhận thông tin</h2>
                    <dl className="mt-4 divide-y divide-line rounded-2xl border border-line">
                      {[
                        { label: 'Dịch vụ', value: service.name },
                        ...(serviceType === 'maintenance'
                          ? [{ label: 'Mốc bảo dưỡng', value: `${pkg.label} · ${pkg.duration}` }]
                          : []),
                        ...(isCheckRequest
                          ? [{ label: 'Hình thức', value: `${requestModeInfo.name} · ${requestModeInfo.duration}` }]
                          : []),
                        { label: 'Số VIN', value: vin.toUpperCase() || '—' },
                        { label: 'Biển số', value: plate.toUpperCase() || 'Chưa cung cấp' },
                        { label: 'Ngày hẹn', value: date ? date.split('-').reverse().join('/') : '—' },
                        { label: 'Khung giờ', value: slot || '—' },
                        { label: 'Ghi chú', value: note || 'Không có' },
                      ].map((row) => (
                        <div key={row.label} className="flex items-start justify-between gap-6 px-4 py-3">
                          <dt className="text-[12.5px] text-muted">{row.label}</dt>
                          <dd className="text-right text-[13px] font-semibold text-ink">{row.value}</dd>
                        </div>
                      ))}
                    </dl>

                    <div className="mt-4 rounded-2xl bg-brand-50 p-4 text-[12.5px] leading-relaxed text-brand-800">
                      Đây là lịch hẹn dự kiến. Cố vấn dịch vụ sẽ xác nhận lại và gửi báo giá chi tiết sau khi
                      kiểm tra xe. Bạn chỉ thanh toán các hạng mục đã phê duyệt.
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-6">
                <button
                  type="button"
                  onClick={() => setStep((value) => Math.max(0, value - 1))}
                  disabled={step === 0}
                  className={buttonStyles({ variant: 'ghost', className: 'px-0 disabled:opacity-0' })}
                >
                  <ArrowLeft size={16} />
                  Quay lại
                </button>

                {step < 2 ? (
                  <Button onClick={next} size="md">
                    Tiếp tục
                    <ArrowRight size={16} />
                  </Button>
                ) : (
                  <Button onClick={submit} size="md" disabled={mutation.isPending}>
                    {mutation.isPending ? 'Đang gửi…' : 'Xác nhận đặt lịch'}
                    {!mutation.isPending ? <Check size={16} /> : null}
                  </Button>
                )}
              </div>

              {mutation.isError ? (
                <p className="mt-3 text-right text-[12px] font-medium text-red-600">
                  {describeApiError(mutation.error, 'Có lỗi khi gửi yêu cầu. Vui lòng thử lại.')}
                </p>
              ) : null}
            </div>

            <aside className="rounded-4xl border border-line bg-white p-6 lg:sticky lg:top-28">
              <p className="text-[11px] font-bold tracking-[0.18em] text-muted uppercase">Tóm tắt lịch hẹn</p>

              <div className="mt-4 space-y-3 text-[13px]">
                <div className="flex items-start justify-between gap-4">
                  <span className="text-muted">Dịch vụ</span>
                  <span className="text-right font-semibold text-ink">{service.name}</span>
                </div>
                {serviceType === 'maintenance' ? (
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-muted">Mốc</span>
                    <span className="text-right font-semibold text-ink">{pkg.label}</span>
                  </div>
                ) : null}
                {isCheckRequest ? (
                  <div className="flex items-start justify-between gap-4">
                    <span className="text-muted">Hình thức</span>
                    <span className="text-right font-semibold text-ink">{requestModeInfo.name}</span>
                  </div>
                ) : null}
                <div className="flex items-start justify-between gap-4">
                  <span className="text-muted">Thời lượng</span>
                  <span className="flex items-center gap-1.5 text-right font-semibold text-ink">
                    <Clock size={13} /> {isCheckRequest ? requestModeInfo.duration : service.duration}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <span className="text-muted">Thời gian</span>
                  <span className="text-right font-semibold text-ink">
                    {slot || '—'} {date ? `· ${date.split('-').reverse().join('/')}` : ''}
                  </span>
                </div>
              </div>

              <div className="mt-5 border-t border-line pt-5">
                <div className="flex items-end justify-between">
                  <span className="text-[12px] text-muted">
                    {estimate > 0 ? 'Chi phí dự kiến' : 'Chi phí'}
                  </span>
                  <span className="text-xl font-extrabold text-ink tabular-nums">
                    {estimate > 0 ? formatVND(estimate) : 'Báo giá sau kiểm tra'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  Đã gồm công và phụ tùng cơ bản, chưa gồm VAT và hạng mục phát sinh.
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2 rounded-2xl bg-mist p-3">
                {isCheckRequest && requestMode === 'inspection' ? (
                  <>
                    <Badge tone="warning">Phí kiểm tra</Badge>
                    <span className="text-[11.5px] text-muted">
                      Chỉ thu phí kiểm tra, báo lỗi và báo giá — không sửa xe
                    </span>
                  </>
                ) : (
                  <>
                    <Badge tone="success">Miễn phí</Badge>
                    <span className="text-[11.5px] text-muted">Rửa xe và kiểm tra 20 hạng mục</span>
                  </>
                )}
              </div>

              <a
                href="tel:19006868"
                className={buttonStyles({ variant: 'outline', full: true, className: 'mt-4' })}
              >
                Cần hỗ trợ? Gọi 1900 6868
              </a>
            </aside>
          </div>
        )}
      </Container>
    </div>
  );
}
