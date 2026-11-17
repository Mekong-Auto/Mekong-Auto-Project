import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { format } from 'date-fns';
import { ArrowRight, CalendarDays, Check, Clock, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { vehicleModels } from '../data/catalog';
import { dealer } from '../data/content';
import { createTestDrive } from '../services/bookings';
import { cn } from '../lib/cn';
import { formatDate, formatVND } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Checkbox, Field, Input, Select, Textarea } from '../components/ui/Field';
import { DatePicker } from '../components/ui/DatePicker';
import { TimeSlotPicker } from '../components/ui/TimeSlotPicker';
import { Container, Eyebrow } from '../components/ui/Section';
import { Reveal } from '../components/ui/Reveal';

const locations = ['Showroom Mekong Auto — Biên Hòa', 'Lái thử tại nhà (trong bán kính 15 km)'];

const schema = z.object({
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ và tên'),
  phone: z
    .string()
    .trim()
    .regex(/^0\d{9,10}$/, 'Số điện thoại phải bắt đầu bằng 0 và có 10–11 chữ số'),
  email: z.string().trim().email('Email không hợp lệ').or(z.literal('')),
  modelCode: z.string().min(1, 'Vui lòng chọn dòng xe'),
  trimId: z.string().min(1, 'Vui lòng chọn phiên bản'),
  date: z.string().min(1, 'Vui lòng chọn ngày lái thử'),
  timeSlot: z.string().min(1, 'Vui lòng chọn khung giờ'),
  location: z.string().min(1),
  note: z.string().max(300, 'Ghi chú tối đa 300 ký tự').optional(),
  consent: z.boolean().refine((value) => value, 'Bạn cần đồng ý để đại lý liên hệ'),
});

type FormValues = z.infer<typeof schema>;

/** Điểm "nổi" của màu: bão hoà cao, không quá tối/cháy. */
function vividScore(hex: string) {
  const value = hex.replace('#', '');
  if (value.length !== 6) return 0;
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  return saturation - Math.abs(lightness - 0.5) * 0.5;
}

export function TestDrivePage() {
  const [params] = useSearchParams();
  const preselected = params.get('model') ?? vehicleModels[0].modelCode;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      fullName: '',
      phone: '',
      email: '',
      modelCode: vehicleModels.some((model) => model.modelCode === preselected)
        ? preselected
        : vehicleModels[0].modelCode,
      trimId: (vehicleModels.find((model) => model.modelCode === preselected) ?? vehicleModels[0])
        .trims[0].id,
      date: '',
      timeSlot: '',
      location: locations[0],
      note: '',
      consent: false,
    },
  });

  const selectedCode = watch('modelCode');
  const selectedModel = useMemo(
    () => vehicleModels.find((model) => model.modelCode === selectedCode) ?? vehicleModels[0],
    [selectedCode],
  );

  const selectedTrimId = watch('trimId');
  const selectedTrim =
    selectedModel.trims.find((trim) => trim.id === selectedTrimId) ?? selectedModel.trims[0];
  const trimIndex = selectedModel.trims.findIndex((trim) => trim.id === selectedTrim.id);
  // Các bản cùng thế hệ dùng chung bộ ảnh: ưu tiên màu nổi rồi xoay theo thứ tự phiên bản.
  const trimPalette = [...selectedTrim.colors].sort((a, b) => vividScore(b.hex) - vividScore(a.hex));
  const trimColor = trimPalette[trimIndex % Math.max(1, trimPalette.length)] ?? selectedTrim.colors[0];
  const trimImage = trimColor?.image ?? selectedModel.cardImage;

  useEffect(() => {
    if (!selectedModel.trims.some((trim) => trim.id === selectedTrimId)) {
      setValue('trimId', selectedModel.trims[0].id, { shouldValidate: true });
    }
  }, [selectedModel, selectedTrimId, setValue]);

  const mutation = useMutation({
    mutationFn: createTestDrive,
  });

  useEffect(() => {
    if (mutation.isSuccess) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [mutation.isSuccess]);

  const onSubmit = (values: FormValues) => {
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        const key = issue.path[0] as keyof FormValues;
        setError(key, { message: issue.message });
      });
      return;
    }
    mutation.mutate({
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      email: parsed.data.email || undefined,
      modelCode: parsed.data.modelCode,
      trimId: parsed.data.trimId,
      trimName: `${selectedTrim.name} ${selectedTrim.year}`,
      date: parsed.data.date,
      timeSlot: parsed.data.timeSlot,
      location: parsed.data.location,
      note: parsed.data.note,
    });
  };

  const today = format(new Date(), 'yyyy-MM-dd');

  return (
    <div className="bg-mist/60 pt-24 pb-20 lg:pt-32">
      <Container>
        <div className="max-w-2xl">
          <Eyebrow>Đăng ký lái thử</Eyebrow>
          <h1 className="mt-3 text-4xl leading-[1.02] font-extrabold tracking-[-0.04em] text-ink sm:text-5xl">
            Ngồi sau vô lăng
            <br />
            trước khi quyết định.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">
            Điền thông tin bên dưới, đội ngũ tư vấn sẽ xác nhận lịch trong 15 phút trong giờ làm việc. Lái
            thử hoàn toàn miễn phí, chỉ cần giấy phép lái xe còn hiệu lực.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
          <div className="rounded-4xl border border-line bg-white p-6 sm:p-8">
            {mutation.isSuccess ? (
              <div className="py-6 text-center">
                <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <Check size={26} strokeWidth={2.5} />
                </span>
                <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-ink">
                  Đã ghi nhận lịch lái thử
                </h2>
                <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-muted">
                  Mã đặt lịch <span className="font-bold text-ink">{mutation.data.code}</span>. Chúng tôi sẽ
                  gọi xác nhận trước giờ hẹn ít nhất 2 giờ.
                </p>

                <dl className="mx-auto mt-6 max-w-sm space-y-2 rounded-2xl bg-mist p-4 text-left text-[13px]">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Dòng xe</dt>
                    <dd className="font-semibold text-ink">{selectedModel.name}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Phiên bản</dt>
                    <dd className="font-semibold text-ink">
                      {selectedTrim.name} · {selectedTrim.year}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Thời gian</dt>
                    <dd className="font-semibold text-ink">
                      {watch('timeSlot')} · {formatDate(watch('date'))}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Địa điểm</dt>
                    <dd className="text-right font-semibold text-ink">Mekong Auto Biên Hòa</dd>
                  </div>
                </dl>

                <div className="mt-7 flex flex-wrap justify-center gap-3">
                  <Link to="/customer/vehicles" className={buttonStyles({ variant: 'primary' })}>
                    Tiếp tục xem xe
                  </Link>
                  <Link to="/customer" className={buttonStyles({ variant: 'outline' })}>
                    Về trang chủ
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-7" noValidate>
                <div>
                  <p className="text-[11px] font-bold tracking-[0.18em] text-muted uppercase">
                    1 · Thông tin liên hệ
                  </p>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Field label="Họ và tên" htmlFor="fullName" required error={errors.fullName?.message}>
                      <Input id="fullName" placeholder="Nguyễn Văn A" {...register('fullName')} />
                    </Field>
                    <Field label="Số điện thoại" htmlFor="phone" required error={errors.phone?.message}>
                      <Input id="phone" inputMode="tel" placeholder="0909 123 456" {...register('phone')} />
                    </Field>
                    <Field
                      label="Email"
                      htmlFor="email"
                      hint="Không bắt buộc — dùng để gửi xác nhận"
                      error={errors.email?.message}
                      className="sm:col-span-2"
                    >
                      <Input id="email" type="email" placeholder="ban@example.com" {...register('email')} />
                    </Field>
                  </div>
                </div>

                <div className="border-t border-line pt-6">
                  <p className="text-[11px] font-bold tracking-[0.18em] text-muted uppercase">
                    2 · Chọn xe và thời gian
                  </p>

                  <div className="mt-4 grid gap-4">
                    <Field label="Dòng xe" htmlFor="modelCode" required error={errors.modelCode?.message}>
                      <Select id="modelCode" {...register('modelCode')}>
                        {vehicleModels.map((model) => (
                          <option key={model.modelCode} value={model.modelCode}>
                            {model.name} — từ {formatVND(model.priceFrom)}
                          </option>
                        ))}
                      </Select>
                    </Field>

                    <Field label="Phiên bản" htmlFor="trimId" required error={errors.trimId?.message}>
                      <Select id="trimId" {...register('trimId')}>
                        {selectedModel.trims.map((trim) => (
                          <option key={trim.id} value={trim.id}>
                            {trim.name} · {trim.year} — từ {formatVND(trim.price)}
                          </option>
                        ))}
                      </Select>
                    </Field>

                    <Field label="Ngày lái thử" htmlFor="date" required error={errors.date?.message}>
                      <DatePicker
                        id="date"
                        label="Ngày lái thử"
                        min={today}
                        value={watch('date')}
                        onChange={(iso) => setValue('date', iso, { shouldValidate: true })}
                      />
                    </Field>

                    <Field label="Khung giờ" required error={errors.timeSlot?.message}>
                      <TimeSlotPicker
                        value={watch('timeSlot')}
                        onChange={(value) => setValue('timeSlot', value, { shouldValidate: true })}
                      />
                    </Field>

                    <Field label="Địa điểm" htmlFor="location" error={errors.location?.message}>
                      <Select id="location" {...register('location')}>
                        {locations.map((location) => (
                          <option key={location} value={location}>
                            {location}
                          </option>
                        ))}
                      </Select>
                    </Field>

                    <Field label="Ghi chú" htmlFor="note" error={errors.note?.message}>
                      <Textarea
                        id="note"
                        placeholder="Ví dụ: muốn thử cung đường cao tốc, cần ghế trẻ em…"
                        {...register('note')}
                      />
                    </Field>
                  </div>
                </div>

                <div className="border-t border-line pt-6">
                  <Checkbox
                    label={
                      <>
                        Tôi đồng ý để Mekong Auto liên hệ qua điện thoại/email về lịch lái thử và chính sách
                        bán hàng.
                      </>
                    }
                    {...register('consent')}
                  />
                  {errors.consent?.message ? (
                    <p className="mt-2 text-[12px] font-medium text-red-600">{errors.consent.message}</p>
                  ) : null}
                </div>

                <Button type="submit" size="lg" full disabled={mutation.isPending}>
                  {mutation.isPending ? 'Đang gửi…' : 'Xác nhận đặt lịch'}
                  {!mutation.isPending ? <ArrowRight size={17} /> : null}
                </Button>

                {mutation.isError ? (
                  <p className="text-center text-[12px] font-medium text-red-600">
                    Có lỗi khi gửi yêu cầu. Vui lòng thử lại hoặc gọi 1900 6868.
                  </p>
                ) : null}
              </form>
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-28">
            <div className="overflow-hidden rounded-4xl border border-line bg-white">
              <div className="relative bg-[radial-gradient(125%_125%_at_50%_0%,#fbfcfd_0%,#eef1f5_45%,#dfe4ea_100%)]">
                <img
                  key={`${selectedTrim.id}-${trimColor?.name ?? 'default'}`}
                  src={trimImage}
                  alt={`${selectedModel.name} ${selectedTrim.name} — ${trimColor?.name ?? 'minh họa'}`}
                  className="aspect-[1.9/1] w-full object-contain p-4"
                />
                <span className="absolute top-3 right-3 rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-muted uppercase">
                  Minh họa
                </span>
              </div>
              <div className="p-5">
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">{selectedModel.segment}</Badge>
                  <Badge tone="neutral">{selectedTrim.year}</Badge>
                  {selectedModel.badge ? <Badge tone="brand">{selectedModel.badge}</Badge> : null}
                </div>
                <h2 className="mt-3 text-lg font-extrabold tracking-tight text-ink">
                  {selectedModel.name} {selectedTrim.name}
                </h2>
                <p className="mt-1 text-[13px] text-muted">{selectedModel.tagline}</p>
                <p className="mt-3 text-[13px] text-muted">
                  Giá <span className="font-bold text-ink">{formatVND(selectedTrim.price)}</span>
                </p>
              </div>
            </div>

            <div className="rounded-4xl border border-line bg-white p-5">
              <p className="text-[13px] font-bold text-ink">Buổi lái thử bao gồm</p>
              <ul className="mt-3 space-y-2.5">
                {[
                  { icon: Clock, text: 'Khoảng 30 phút, lộ trình theo yêu cầu' },
                  { icon: MapPin, text: 'Xuất phát tại showroom Biên Hòa' },
                  { icon: ShieldCheck, text: 'Xe được bảo hiểm và khử khuẩn' },
                  { icon: CalendarDays, text: 'Xác nhận lịch trong 15 phút' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.text} className="flex items-start gap-2.5 text-[12.5px] text-muted">
                      <Icon size={15} className="mt-0.5 shrink-0 text-brand-600" />
                      {item.text}
                    </li>
                  );
                })}
              </ul>
            </div>

            <Reveal>
              <div className="rounded-4xl bg-ink p-5 text-white">
                <p className="text-[11px] font-bold tracking-[0.16em] text-white/45 uppercase">
                  Cần tư vấn ngay
                </p>
                <a
                  href={dealer.hotlineHref}
                  className="mt-2 flex items-center gap-2 text-lg font-extrabold tracking-tight"
                >
                  <Phone size={18} className="text-brand-300" />
                  {dealer.hotline}
                </a>
                <p className="mt-2 text-[12px] leading-relaxed text-white/55">{dealer.hours}</p>
              </div>
            </Reveal>
          </aside>
        </div>
      </Container>
    </div>
  );
}
