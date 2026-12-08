import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Check,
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
import { createServiceBooking, type AppointmentServiceType } from '../services/bookings';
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
import { TimeSlotPicker } from '../components/ui/TimeSlotPicker';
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
    id: 'request-repair',
    name: 'Kiểm tra - sửa theo yêu cầu',
    description: 'Chọn chỉ kiểm tra hoặc mô tả hạng mục cần sửa chữa.',
    duration: 'Theo hạng mục',
    icon: Settings2,
    apiType: 'GENERAL_REPAIR',
  },
];

type RequestRepairMode = 'INSPECTION' | 'REPAIR';

export function ServiceBookingPage() {
  const [params] = useSearchParams();
  const [step, setStep] = useState(0);
  const [serviceType, setServiceType] = useState('maintenance');
  const [pkg, setPkg] = useState<MaintenancePackage>(maintenancePackages[0]);
  const [vin, setVin] = useState(() => preferredWorkshopVin(params.get('vin')) ?? '');
  const [plate, setPlate] = useState('');
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('');
  const [note, setNote] = useState('');
  const [requestRepairMode, setRequestRepairMode] = useState<RequestRepairMode | null>(null);
  const [repairDescription, setRepairDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const isRequestRepair = serviceType === 'request-repair';
  const appointmentNote = (() => {
    const additionalNote = note.trim();
    if (!isRequestRepair) return additionalNote || undefined;

    const requestNote =
      requestRepairMode === 'INSPECTION'
        ? '[CHỈ KIỂM TRA]'
        : repairDescription.trim();
    return [requestNote, additionalNote].filter(Boolean).join('\n') || undefined;
  })();

  const service = useMemo(
    () => serviceTypes.find((item) => item.id === serviceType) ?? serviceTypes[0],
    [serviceType],
  );

  const mutation = useMutation({ mutationFn: createServiceBooking });

  useEffect(() => {
    if (!mutation.isSuccess) return;
    rememberWorkshopVin(vin);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [mutation.isSuccess, vin]);

  const estimate = serviceType === 'maintenance' ? pkg.price : 0;
  const today = format(new Date(), 'yyyy-MM-dd');

  const next = () => {
    const nextErrors: Record<string, string> = {};
    if (step === 0 && isRequestRepair) {
      if (!requestRepairMode) {
        nextErrors.requestRepairMode = 'Chọn chỉ kiểm tra hoặc sửa theo yêu cầu.';
      }
      if (requestRepairMode === 'REPAIR' && !repairDescription.trim()) {
        nextErrors.repairDescription = 'Nhập mô tả yêu cầu sửa chữa.';
      }
    }
    if (step === 1) {
      if (!isValidVin(vin)) nextErrors.vin = 'Nhập số VIN gồm 17 ký tự (không gồm I, O, Q)';
      if (!date) nextErrors.date = 'Chọn ngày mong muốn';
      if (!slot) nextErrors.slot = 'Chọn khung giờ';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) setStep((value) => Math.min(value + 1, 2));
  };

  const submit = () => {
    mutation.mutate({
      serviceType: service.apiType,
      packageKm: serviceType === 'maintenance' ? pkg.km : undefined,
      vin: normalizeVin(vin),
      plate: plate.trim() || undefined,
      date,
      timeSlot: slot,
      note: appointmentNote,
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
                        <p className="text-[12px] font-bold tracking-[0.12em] text-muted uppercase">
                          Chọn mốc bảo dưỡng
                        </p>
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

                    {isRequestRepair ? (
                      <div className="mt-6 rounded-2xl border border-line bg-mist/60 p-4">
                        <p className="text-[12px] font-bold tracking-[0.12em] text-muted uppercase">
                          Chọn hình thức yêu cầu <span className="text-red-500">*</span>
                        </p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2" role="group" aria-label="Hình thức yêu cầu">
                          {([
                            ['INSPECTION', 'Chỉ kiểm tra'],
                            ['REPAIR', 'Sửa theo yêu cầu'],
                          ] as const).map(([mode, label]) => (
                            <button
                              key={mode}
                              type="button"
                              aria-pressed={requestRepairMode === mode}
                              onClick={() => setRequestRepairMode(mode)}
                              className={cn(
                                'rounded-xl border bg-white p-3 text-left text-[13px] font-semibold transition-colors',
                                requestRepairMode === mode
                                  ? 'border-ink text-ink'
                                  : 'border-line text-muted hover:border-ink/25',
                              )}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {errors.requestRepairMode ? (
                          <p className="mt-2 text-[12px] font-medium text-red-600">
                            {errors.requestRepairMode}
                          </p>
                        ) : null}
                        {requestRepairMode === 'INSPECTION' ? (
                          <p className="mt-3 rounded-xl bg-white p-3 text-[12px] leading-relaxed text-ink-2">
                            Phí kiểm tra chuyên sâu tham khảo: <strong>350.000đ/giờ</strong>. Cố vấn sẽ xác nhận
                            thời lượng và chi phí trước khi thực hiện; kiểm tra nhanh 20 hạng mục cơ bản vẫn miễn
                            phí.
                          </p>
                        ) : null}
                        {requestRepairMode === 'REPAIR' ? (
                          <Field
                            className="mt-3"
                            label="Mô tả yêu cầu sửa chữa"
                            htmlFor="repair-description"
                            required
                            error={errors.repairDescription}
                          >
                            <Textarea
                              id="repair-description"
                              value={repairDescription}
                              onChange={(event) => setRepairDescription(event.target.value)}
                              placeholder="Mô tả cụ thể hiện tượng hoặc hạng mục bạn muốn sửa"
                            />
                          </Field>
                        ) : null}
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
                        <TimeSlotPicker value={slot} onChange={setSlot} />
                      </Field>

                      <Field label="Mô tả tình trạng" htmlFor="note">
                        <Textarea
                          id="note"
                          value={note}
                          onChange={(event) => setNote(event.target.value)}
                          placeholder="Ví dụ: xe có tiếng kêu khi phanh, đèn cảnh báo động cơ sáng…"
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
                        ...(isRequestRepair
                          ? [
                              {
                                label: 'Hình thức',
                                value:
                                  requestRepairMode === 'INSPECTION'
                                    ? 'Chỉ kiểm tra'
                                    : 'Sửa theo yêu cầu',
                              },
                            ]
                          : []),
                        ...(serviceType === 'maintenance'
                          ? [{ label: 'Mốc bảo dưỡng', value: `${pkg.label} · ${pkg.duration}` }]
                          : []),
                        { label: 'Số VIN', value: vin.toUpperCase() || '—' },
                        { label: 'Biển số', value: plate.toUpperCase() || 'Chưa cung cấp' },
                        { label: 'Ngày hẹn', value: date ? date.split('-').reverse().join('/') : '—' },
                        { label: 'Khung giờ', value: slot || '—' },
                        { label: 'Ghi chú', value: appointmentNote || 'Không có' },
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
                <div className="flex items-start justify-between gap-4">
                  <span className="text-muted">Thời lượng</span>
                  <span className="flex items-center gap-1.5 text-right font-semibold text-ink">
                    <Clock size={13} /> {service.duration}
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
                    {estimate > 0
                      ? 'Chi phí dự kiến'
                      : isRequestRepair && requestRepairMode === 'INSPECTION'
                        ? 'Phí kiểm tra tham khảo'
                        : 'Chi phí'}
                  </span>
                  <span className="text-xl font-extrabold text-ink tabular-nums">
                    {estimate > 0
                      ? formatVND(estimate)
                      : isRequestRepair && requestRepairMode === 'INSPECTION'
                        ? '350.000đ/giờ'
                        : 'Báo giá sau kiểm tra'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {isRequestRepair && requestRepairMode === 'INSPECTION'
                    ? 'Chi phí cuối cùng phụ thuộc thời lượng và sẽ được cố vấn xác nhận trước khi thực hiện.'
                    : 'Đã gồm công và phụ tùng cơ bản, chưa gồm VAT và hạng mục phát sinh.'}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2 rounded-2xl bg-mist p-3">
                <Badge tone="success">Miễn phí</Badge>
                <span className="text-[11.5px] text-muted">Rửa xe và kiểm tra nhanh 20 hạng mục cơ bản</span>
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
