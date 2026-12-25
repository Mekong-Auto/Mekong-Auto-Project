import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuth } from '@mekong/auth';
import { z } from 'zod';
import { format } from 'date-fns';
import { ArrowRight, CalendarDays, Check, Clock, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { vehicleModels } from '../data/catalog';
import { dealer } from '../data/content';
import { useCreateCustomerTestDriveRequest } from '../hooks/use-customer-test-drive-requests';
import {
  describeSalesTestDriveError,
  formatHcmDate,
  formatHcmDateTime,
  formatHcmTime,
  SalesCustomerRequestError,
  type CreateCustomerTestDriveRequestPayload,
  type CustomerTestDriveRequest,
  type CustomerTestDriveRequestStatus,
} from '../services/sales-test-drive-requests';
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

interface PendingSubmitAttempt {
  userId: string;
  idempotencyKey: string;
  createdAt: number;
  payload: CreateCustomerTestDriveRequestPayload;
}

const PENDING_STORAGE_PREFIX = 'mekong.td.pending.v1:';
const PENDING_TTL_MS = 30 * 60 * 1000;

function pendingStorageKey(userId: string): string {
  return `${PENDING_STORAGE_PREFIX}${userId}`;
}

function isValidPendingPayload(value: unknown): value is CreateCustomerTestDriveRequestPayload {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.fullName === 'string' &&
    p.fullName.trim().length > 0 &&
    typeof p.phone === 'string' &&
    p.phone.trim().length > 0 &&
    typeof p.modelCode === 'string' &&
    p.modelCode.trim().length > 0 &&
    typeof p.date === 'string' &&
    p.date.trim().length > 0 &&
    typeof p.timeSlot === 'string' &&
    p.timeSlot.trim().length > 0 &&
    typeof p.location === 'string' &&
    p.location.trim().length > 0
  );
}

function loadPendingAttempt(userId: string): PendingSubmitAttempt | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(pendingStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingSubmitAttempt> | null;
    if (
      !parsed ||
      parsed.userId !== userId ||
      typeof parsed.idempotencyKey !== 'string' ||
      !parsed.idempotencyKey.trim() ||
      typeof parsed.createdAt !== 'number' ||
      !Number.isFinite(parsed.createdAt) ||
      Date.now() - parsed.createdAt > PENDING_TTL_MS ||
      !isValidPendingPayload(parsed.payload)
    ) {
      window.sessionStorage.removeItem(pendingStorageKey(userId));
      return null;
    }
    return parsed as PendingSubmitAttempt;
  } catch {
    try {
      window.sessionStorage.removeItem(pendingStorageKey(userId));
    } catch {
      // ignore storage failure
    }
    return null;
  }
}

function savePendingAttempt(userId: string, attempt: PendingSubmitAttempt): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(pendingStorageKey(userId), JSON.stringify(attempt));
  } catch {
    // ignore storage quota/security error
  }
}

function clearPendingAttempt(userId?: string | null): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.sessionStorage.removeItem(pendingStorageKey(userId));
  } catch {
    // ignore storage error
  }
}

const REQUEST_STATUS_DISPLAY: Record<
  CustomerTestDriveRequestStatus,
  { title: string; badge: string; tone: 'warning' | 'success' | 'danger' | 'neutral' }
> = {
  PENDING: {
    title: 'Đã gửi yêu cầu lái thử',
    badge: 'Chờ đại lý xác nhận',
    tone: 'warning',
  },
  CONFIRMED: {
    title: 'Yêu cầu lái thử đã được xác nhận',
    badge: 'Đã xác nhận lịch hẹn',
    tone: 'success',
  },
  REJECTED: {
    title: 'Yêu cầu lái thử đã bị từ chối',
    badge: 'Đã từ chối',
    tone: 'danger',
  },
  CANCELLED: {
    title: 'Yêu cầu lái thử đã hủy',
    badge: 'Đã hủy',
    tone: 'neutral',
  },
};

export function TestDrivePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, session, isAuthenticated, isInitializing } = useAuth();
  const preselected = params.get('model') ?? vehicleModels[0].modelCode;
  const preselectedModel =
    vehicleModels.find((model) => model.modelCode === preselected) ?? vehicleModels[0];
  const preselectedTrimParam = params.get('trim');
  const initialTrimId = preselectedModel.trims.some((t) => t.id === preselectedTrimParam)
    ? (preselectedTrimParam as string)
    : preselectedModel.trims[0].id;

  const [pendingAttempt, setPendingAttempt] = useState<PendingSubmitAttempt | null>(null);
  const [completedResult, setCompletedResult] = useState<{
    userId: string;
    data: CustomerTestDriveRequest;
  } | null>(null);
  const [submitError, setSubmitError] = useState<{ userId: string; error: unknown } | null>(null);
  const [inFlightState, setInFlightState] = useState<{ userId: string; epoch: number } | null>(null);
  const inFlightRef = useRef<string | null>(null);
  const requestEpochRef = useRef(0);
  const activeUserIdRef = useRef<string | undefined>(user?.id);
  const prevUserIdRef = useRef<string | undefined>(user?.id);
  activeUserIdRef.current = user?.id;

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      fullName: '',
      phone: '',
      email: '',
      modelCode: preselectedModel.modelCode,
      trimId: initialTrimId,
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

  const mutation = useCreateCustomerTestDriveRequest();
  const activePending = pendingAttempt && pendingAttempt.userId === user?.id ? pendingAttempt : null;
  const activeResult = completedResult && completedResult.userId === user?.id ? completedResult.data : null;
  const activeError = submitError && submitError.userId === user?.id ? submitError.error : null;
  const isSubmittingForCurrentUser = Boolean(
    inFlightState &&
      inFlightState.userId === user?.id &&
      inFlightState.epoch === requestEpochRef.current,
  );

  useEffect(() => {
    const previousUserId = prevUserIdRef.current;
    const accountChanged = previousUserId !== user?.id;

    if (accountChanged || !isAuthenticated) {
      requestEpochRef.current += 1;
      inFlightRef.current = null;
      setInFlightState(null);
      setCompletedResult(null);
      setSubmitError(null);
    }

    if (previousUserId && accountChanged) {
      reset({
        fullName: '',
        phone: '',
        email: '',
        modelCode: preselectedModel.modelCode,
        trimId: initialTrimId,
        date: '',
        timeSlot: '',
        location: locations[0],
        note: '',
        consent: false,
      });
    }

    prevUserIdRef.current = user?.id;

    if (!isInitializing && isAuthenticated && user?.id && user.roles.includes('CUSTOMER')) {
      setPendingAttempt(loadPendingAttempt(user.id));
    } else if (!isInitializing) {
      setPendingAttempt(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isAuthenticated, isInitializing]);

  useEffect(() => {
    if (activeResult) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeResult]);

  const sendAttempt = (attempt: PendingSubmitAttempt) => {
    const currentEpoch = requestEpochRef.current;
    const attemptToken = `${attempt.userId}:${currentEpoch}`;
    if (isInitializing || inFlightRef.current === attemptToken || isSubmittingForCurrentUser) {
      return;
    }
    savePendingAttempt(attempt.userId, attempt);
    setPendingAttempt(attempt);
    setSubmitError(null);
    inFlightRef.current = attemptToken;
    setInFlightState({ userId: attempt.userId, epoch: currentEpoch });

    mutation.mutate(
      {
        payload: attempt.payload,
        idempotencyKey: attempt.idempotencyKey,
        userId: attempt.userId,
      },
      {
        onSuccess: (data) => {
          clearPendingAttempt(attempt.userId);
          if (activeUserIdRef.current === attempt.userId && requestEpochRef.current === currentEpoch) {
            setPendingAttempt(null);
            setSubmitError(null);
            setCompletedResult({ userId: attempt.userId, data });
          }
        },
        onError: (err) => {
          const definitiveClientRejection =
            err instanceof SalesCustomerRequestError &&
            [400, 401, 403, 409, 422].includes(err.status);
          if (definitiveClientRejection) {
            clearPendingAttempt(attempt.userId);
          } else {
            savePendingAttempt(attempt.userId, attempt);
          }
          if (activeUserIdRef.current === attempt.userId && requestEpochRef.current === currentEpoch) {
            setPendingAttempt(definitiveClientRejection ? null : attempt);
            setSubmitError({ userId: attempt.userId, error: err });
          }
        },
        onSettled: () => {
          if (inFlightRef.current === attemptToken) {
            inFlightRef.current = null;
          }
          setInFlightState((prev) =>
            prev && prev.userId === attempt.userId && prev.epoch === currentEpoch ? null : prev,
          );
        },
      },
    );
  };

  const retryPendingAttempt = () => {
    if (!activePending || !isAuthenticated || !user?.id || !user.roles.includes('CUSTOMER')) {
      return;
    }
    sendAttempt(activePending);
  };

  const onSubmit = (values: FormValues) => {
    if (isInitializing || isSubmittingForCurrentUser) {
      return;
    }

    if (activePending && isAuthenticated && user?.id && user.roles.includes('CUSTOMER')) {
      sendAttempt(activePending);
      return;
    }

    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        const key = issue.path[0] as keyof FormValues;
        setError(key, { message: issue.message });
      });
      return;
    }

    const isCustomerSession = Boolean(
      isAuthenticated &&
        user?.id &&
        session?.accessToken &&
        !session.accessToken.startsWith('demo.') &&
        user.roles.includes('CUSTOMER'),
    );

    if (!isCustomerSession) {
      const nextParams = new URLSearchParams(location.search);
      nextParams.set('model', parsed.data.modelCode);
      nextParams.set('trim', parsed.data.trimId);
      const returnTo = `${location.pathname}?${nextParams.toString()}`;
      navigate('/login', { state: { from: returnTo } });
      return;
    }

    const payload: CreateCustomerTestDriveRequestPayload = {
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
    };

    const attempt: PendingSubmitAttempt = {
      userId: user!.id,
      idempotencyKey: globalThis.crypto.randomUUID(),
      createdAt: Date.now(),
      payload,
    };
    sendAttempt(attempt);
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
            {activeResult ? (
              (() => {
                const res = activeResult;
                const statusInfo = REQUEST_STATUS_DISPLAY[res.status] ?? REQUEST_STATUS_DISPLAY.PENDING;
                const responseModelName =
                  vehicleModels.find((m) => m.modelCode === res.modelCode)?.name ?? res.modelCode;
                const preferredWindow = res.preferredStartAt
                  ? `${formatHcmTime(res.preferredStartAt)}${
                      res.preferredEndAt ? ` – ${formatHcmTime(res.preferredEndAt)}` : ''
                    } · ${formatHcmDate(res.preferredStartAt)}`
                  : '—';
                return (
                  <div className="py-6 text-center">
                    <span className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                      <Check size={26} strokeWidth={2.5} />
                    </span>
                    <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-ink">
                      {statusInfo.title}
                    </h2>
                    <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-muted">
                      Mã yêu cầu <span className="font-bold text-ink">{res.requestCode}</span> · Trạng
                      thái:{' '}
                      <Badge tone={statusInfo.tone} className="ml-1">
                        {statusInfo.badge}
                      </Badge>
                    </p>
                    {res.status === 'PENDING' ? (
                      <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-muted">
                        Yêu cầu của bạn đang chờ đại lý xác nhận. Lịch hẹn chính thức và khung giờ chưa được
                        giữ chỗ cho đến khi nhân viên tư vấn xác nhận.
                      </p>
                    ) : null}
                    {res.status === 'CONFIRMED' && res.confirmedAppointment ? (
                      <div className="mx-auto mt-4 max-w-sm rounded-2xl border border-brand-200 bg-brand-50/70 p-3 text-left text-[13px] text-ink">
                        <p className="font-bold text-brand-700">Lịch hẹn chính thức từ đại lý</p>
                        <p className="mt-1">
                          Thời gian hẹn:{' '}
                          <strong>
                            {res.confirmedAppointment.appointmentDate
                              ? formatHcmDateTime(res.confirmedAppointment.appointmentDate)
                              : '—'}
                          </strong>
                        </p>
                        <p className="mt-0.5">
                          VIN: <strong className="font-mono">{res.confirmedAppointment.vin ?? '—'}</strong> ·{' '}
                          Trạng thái: <strong>{res.confirmedAppointment.status}</strong>
                        </p>
                      </div>
                    ) : null}
                    {res.status === 'REJECTED' ? (
                      <p className="mx-auto mt-3 max-w-sm rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-800">
                        Lý do từ chối: <strong>{res.rejectionReason || 'Không có ghi chú lý do.'}</strong>
                      </p>
                    ) : null}
                    {res.status === 'CANCELLED' ? (
                      <p className="mx-auto mt-3 max-w-sm rounded-2xl border border-line bg-mist px-3 py-2 text-[12.5px] text-muted">
                        Yêu cầu đã hủy
                        {res.cancellationReason ? ` · Lý do: ${res.cancellationReason}` : ''}
                      </p>
                    ) : null}

                    <dl className="mx-auto mt-6 max-w-sm space-y-2 rounded-2xl bg-mist p-4 text-left text-[13px]">
                      <div className="flex justify-between gap-4">
                        <dt className="text-muted">Dòng xe</dt>
                        <dd className="font-semibold text-ink">{responseModelName}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-muted">Phiên bản</dt>
                        <dd className="font-semibold text-ink">{res.trimName ?? res.trimId ?? '—'}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-muted">Thời gian mong muốn</dt>
                        <dd className="font-semibold text-ink">{preferredWindow}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-muted">Địa điểm</dt>
                        <dd className="text-right font-semibold text-ink">{res.location}</dd>
                      </div>
                    </dl>

                    <div className="mt-7 flex flex-wrap justify-center gap-3">
                      <Link
                        to="/customer/appointments?tab=test-drive"
                        className={buttonStyles({ variant: 'primary' })}
                      >
                        Theo dõi lịch lái thử
                      </Link>
                      <Link to="/customer/vehicles" className={buttonStyles({ variant: 'outline' })}>
                        Tiếp tục xem xe
                      </Link>
                    </div>
                  </div>
                );
              })()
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

                {activePending ? (
                  <div
                    role="status"
                    className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-900"
                  >
                    <p className="font-bold">
                      Có yêu cầu lái thử chưa xác định kết quả ({activePending.payload.modelCode} ·{' '}
                      {activePending.payload.date} {activePending.payload.timeSlot})
                    </p>
                    <p className="mt-1">
                      Bấm &ldquo;Kiểm tra lại yêu cầu&rdquo; để đối soát bằng đúng mã giao dịch cũ mà không
                      cần nhập lại biểu mẫu.
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isInitializing || isSubmittingForCurrentUser}
                        onClick={retryPendingAttempt}
                      >
                        {isInitializing
                          ? 'Đang kiểm tra phiên…'
                          : isSubmittingForCurrentUser
                            ? 'Đang gửi…'
                            : 'Kiểm tra lại yêu cầu'}
                      </Button>
                      <button
                        type="button"
                        disabled={isSubmittingForCurrentUser}
                        onClick={() => {
                          clearPendingAttempt(user?.id);
                          setPendingAttempt(null);
                        }}
                        className="font-bold underline"
                      >
                        Hủy giữ khóa cũ để nhập yêu cầu mới
                      </button>
                    </div>
                  </div>
                ) : (
                  <Button type="submit" size="lg" full disabled={isInitializing || isSubmittingForCurrentUser}>
                    {isInitializing
                      ? 'Đang kiểm tra phiên…'
                      : isSubmittingForCurrentUser
                        ? 'Đang gửi…'
                        : 'Gửi yêu cầu lái thử'}
                    {!isInitializing && !isSubmittingForCurrentUser ? <ArrowRight size={17} /> : null}
                  </Button>
                )}

                {activeError ? (
                  <p role="alert" className="text-center text-[12px] font-medium text-red-600">
                    {describeSalesTestDriveError(
                      activeError,
                      'Có lỗi khi gửi yêu cầu. Vui lòng thử lại hoặc gọi 1900 6868.',
                    )}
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
