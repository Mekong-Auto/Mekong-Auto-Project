import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, ImagePlus, RefreshCcw, SearchX, Trash2, TriangleAlert } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  createStaffJobCardFromAppointment,
  describeWorkshopError,
  getStaffVehicle,
  listStaffAppointments,
  uploadStaffIntakeImages,
  type StaffAppointment,
  type StaffFuelLevel,
  type StaffIntakeImage,
  type StaffJobCard,
  type StaffJobCardServiceType,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  CardHead,
  Field,
  Input,
  PageHeader,
  SearchInput,
  Select,
  Textarea,
  formatDate,
  formatTime,
} from '@mekong/ui';
import { staff } from '../../data/mock';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

const ELIGIBLE_STATUS = new Set(['BOOKED', 'RESCHEDULED']);

const SERVICE_LABEL: Record<string, string> = {
  PERIODIC_MAINTENANCE: 'Bảo dưỡng định kỳ',
  RECALL: 'Xử lý triệu hồi',
  GENERAL_REPAIR: 'Sửa chữa chung',
};

/** appointment_type → job_cards.service_type (enum của bảng job_cards khác appointment). */
const JOB_SERVICE_TYPE: Record<string, StaffJobCardServiceType> = {
  PERIODIC_MAINTENANCE: 'PERIODIC_MAINTENANCE',
  GENERAL_REPAIR: 'GENERAL_REPAIR',
  RECALL: 'RECALL_SERVICE',
};

const FUEL_LEVELS: { value: StaffFuelLevel; label: string }[] = [
  { value: 'FULL', label: 'Đầy' },
  { value: 'THREE_QUARTER', label: '3/4' },
  { value: 'HALF', label: '1/2' },
  { value: 'QUARTER', label: '1/4' },
  { value: 'EMPTY', label: 'Cạn' },
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ReceptionPage() {
  const { user } = useAuth();
  const isAdvisor = (user?.roles ?? []).includes('SERVICE_ADVISOR');
  const [searchParams] = useSearchParams();
  const deepLinkId = searchParams.get('appointmentId');

  const advisors = useMemo(() => staff.filter((item) => item.role === 'SERVICE_ADVISOR' && item.backendId), []);
  const foremen = useMemo(() => staff.filter((item) => item.role === 'FOREMAN_QC' && item.backendId), []);
  const defaultAdvisorId = (advisors.find((item) => item.id === user?.id) ?? advisors[0])?.backendId ?? '';
  const defaultForemanId = foremen[0]?.backendId ?? '';

  const appointmentsQuery = useQuery({
    queryKey: ['staff-appointments'],
    queryFn: () => listStaffAppointments(),
    retry: false,
  });

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [handledIds, setHandledIds] = useState<string[]>([]);
  const [created, setCreated] = useState<StaffJobCard | null>(null);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [images, setImages] = useState<StaffIntakeImage[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [form, setForm] = useState({
    advisorId: '',
    foremanId: '',
    odometer: '',
    fuel: 'HALF' as StaffFuelLevel,
    symptoms: '',
  });

  const appointments = useMemo(() => appointmentsQuery.data ?? [], [appointmentsQuery.data]);

  const eligible = useMemo(
    () =>
      appointments
        .filter((row) => ELIGIBLE_STATUS.has(row.status) && !handledIds.includes(row.id))
        .sort((a, b) => new Date(a.appointmentDate).getTime() - new Date(b.appointmentDate).getTime()),
    [appointments, handledIds],
  );

  const visible = useMemo(
    () =>
      eligible.filter((row) => {
        const text = `${row.appointmentCode ?? ''} ${row.id} ${row.vin} ${row.licensePlate ?? ''} ${row.customerId}`.toLowerCase();
        return text.includes(search.toLowerCase());
      }),
    [eligible, search],
  );

  const selected = selectedId ? appointments.find((row) => row.id === selectedId) ?? null : null;

  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', selected?.vin],
    queryFn: () => getStaffVehicle(selected!.vin),
    enabled: Boolean(selected?.vin),
    retry: false,
  });

  const openAppointment = useCallback(
    (appointment: StaffAppointment) => {
      setSelectedId(appointment.id);
      setCreated(null);
      setPhotoFiles([]);
      setImages([]);
      setPhotoError(null);
      setForm({
        advisorId: defaultAdvisorId,
        foremanId: defaultForemanId,
        odometer: appointment.mileageMilestone ? String(appointment.mileageMilestone) : '',
        fuel: 'HALF',
        symptoms: appointment.note ?? '',
      });
    },
    [defaultAdvisorId, defaultForemanId],
  );

  const appliedDeepLink = useRef<string | null>(null);
  useEffect(() => {
    if (!deepLinkId || appliedDeepLink.current === deepLinkId) return;
    const appointment = appointments.find((row) => row.id === deepLinkId);
    if (!appointment) return;
    appliedDeepLink.current = deepLinkId;
    openAppointment(appointment);
  }, [appointments, deepLinkId, openAppointment]);

  const selectedKm = vehicleQuery.data?.currentMileage;
  useEffect(() => {
    if (!selectedId || selectedKm == null) return;
    setForm((current) => (current.odometer ? current : { ...current, odometer: String(selectedKm) }));
  }, [selectedId, selectedKm]);

  const createMutation = useMutation({
    mutationFn: ({ appointment, payload }: { appointment: StaffAppointment; payload: Parameters<typeof createStaffJobCardFromAppointment>[1] }) =>
      createStaffJobCardFromAppointment(appointment.id, payload),
    onSuccess: (jobCard, variables) => {
      setHandledIds((current) => [...current, variables.appointment.id]);
      setPhotoFiles([]);
      setImages([]);
      setPhotoError(null);
      setCreated(jobCard);
    },
  });

  const uploadMutation = useMutation({
    mutationFn: ({ jobCardId, files }: { jobCardId: string; files: File[] }) =>
      uploadStaffIntakeImages(jobCardId, files),
    onSuccess: (uploaded) => {
      setImages((current) => [...current, ...uploaded]);
      setPhotoFiles([]);
      setPhotoError(null);
    },
  });

  const pickPhotos = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const incoming = Array.from(list);
    if (incoming.some((file) => !['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024)) {
      setPhotoError('Chỉ nhận ảnh JPG/PNG, tối đa 5MB mỗi ảnh.');
      return;
    }
    const room = 10 - images.length - photoFiles.length;
    if (incoming.length > room) {
      setPhotoError(`Chỉ còn ${Math.max(room, 0)} ảnh trống (tối đa 10 ảnh mỗi Job Card).`);
      return;
    }
    setPhotoError(null);
    setPhotoFiles((current) => [...current, ...incoming]);
  };

  const odometer = Number(form.odometer);
  const canSubmit =
    isAdvisor &&
    Boolean(selected) &&
    UUID_RE.test(form.advisorId) &&
    UUID_RE.test(form.foremanId) &&
    form.odometer !== '' &&
    Number.isInteger(odometer) &&
    odometer >= 0 &&
    form.symptoms.trim().length >= 3;

  const submit = () => {
    if (!selected || !canSubmit) return;
    createMutation.mutate({
      appointment: selected,
      payload: {
        serviceAdvisorId: form.advisorId,
        foremanId: form.foremanId,
        intakeOdometer: odometer,
        fuelLevel: form.fuel,
        initialSymptoms: form.symptoms.trim(),
        serviceType: JOB_SERVICE_TYPE[selected.serviceType] ?? 'GENERAL_REPAIR',
      },
    });
  };

  const header = (
    <PageHeader
      eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
      title="Tiếp nhận xe"
      sub="Chọn lịch hẹn đang chờ, ghi nhận hiện trạng và tạo Job Card."
      actions={
        <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
          {eligible.length} lịch chờ tiếp nhận
        </Badge>
      }
    />
  );

  if (appointmentsQuery.isPending) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <Card className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
          <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
          Đang tải lịch hẹn…
        </Card>
      </div>
    );
  }

  if (appointmentsQuery.isError) {
    return (
      <div className="flex flex-col gap-5">
        {header}
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-red-50 text-red-600">
            <TriangleAlert size={18} />
          </span>
          <p className="text-[13px] font-extrabold text-ink">Chưa tải được lịch hẹn</p>
          <p className="max-w-md text-[11.5px] text-muted">
            {describeWorkshopError(appointmentsQuery.error, 'Kiểm tra workshop-service rồi thử lại.')}
          </p>
          <Button size="sm" onClick={() => appointmentsQuery.refetch()}>
            <RefreshCcw size={13} className={appointmentsQuery.isFetching ? 'animate-spin' : ''} /> Thử lại
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {header}

      <div className="grid gap-4 xl:grid-cols-[1fr_1.15fr]">
        <Card className="flex flex-col">
          <CardHead title="Lịch hẹn chờ tiếp nhận" sub="Chỉ lịch Đã đặt / Đổi lịch — bấm để chọn." />
          <div className="p-3">
            <SearchInput value={search} onChange={setSearch} placeholder="Tìm mã lịch, VIN, biển số…" />
          </div>
          <div className="thin-scrollbar max-h-[560px] flex-1 space-y-2 overflow-y-auto px-3 pb-3">
            {visible.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <span className="grid size-10 place-items-center rounded-full bg-mist text-muted">
                  <SearchX size={16} />
                </span>
                <p className="text-[12px] font-bold text-ink">Không có lịch chờ tiếp nhận</p>
                <p className="text-[11px] text-muted">
                  {eligible.length === 0
                    ? 'Mọi lịch đã được xử lý trong phiên này hoặc chưa có lịch mới.'
                    : 'Thử từ khoá khác.'}
                </p>
              </div>
            ) : (
              visible.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => openAppointment(row)}
                  className={cn(
                    'w-full rounded-xl border p-3 text-left transition-colors',
                    selectedId === row.id
                      ? 'border-ink/40 bg-mist'
                      : 'border-line bg-white hover:border-ink/25',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] text-muted">
                      {row.appointmentCode ?? row.id.slice(0, 8).toUpperCase()}
                    </span>
                    <Badge tone={statusOf(row.status).tone} className="whitespace-nowrap">
                      {statusOf(row.status).label}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[12.5px] font-extrabold text-ink tabular-nums">
                    {formatTime(row.appointmentDate)} · {formatDate(row.appointmentDate)}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-ink-3">{row.vin}</p>
                  <p className="text-[11px] text-muted">
                    {row.licensePlate ?? 'Chưa biển số'} ·{' '}
                    {SERVICE_LABEL[row.serviceType] ?? row.serviceType} · {row.customerName ?? `Khách ${row.customerId.slice(0, 8)}`}
                  </p>
                </button>
              ))
            )}
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHead
            title="Thông tin tiếp nhận"
            sub={selected ? `${selected.appointmentCode ?? selected.id.slice(0, 8)} · VIN ${selected.vin}` : 'Chọn một lịch hẹn bên trái'}
          />

          {!isAdvisor ? (
            <p className="px-4 py-10 text-center text-[12px] text-muted">
              Chỉ <span className="font-bold text-ink">Cố vấn dịch vụ</span> được tạo Job Card. Chuyển vai trò demo
              sang Lê Thu Hà để thao tác.
            </p>
          ) : created ? (
            <div className="flex flex-col gap-4 p-5">
              <div className="flex flex-col items-center gap-2 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={24} />
                </span>
                <p className="text-[17px] font-extrabold text-ink">Đã tạo Job Card {created.jobCardNumber}</p>
                <p className="max-w-sm text-[11.5px] text-muted">
                  Xe {created.vin} đã được tiếp nhận ở trạng thái{' '}
                  <span className="font-semibold text-ink">{statusOf(created.status).label}</span>; lịch hẹn đã chuyển
                  sang <span className="font-semibold text-ink">Đã đến</span>.
                </p>
              </div>

              <div className="rounded-xl border border-line p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-extrabold text-ink">
                    Ảnh hiện trạng ({images.length + photoFiles.length}/10)
                  </p>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-bold text-ink transition-colors hover:bg-mist">
                    <ImagePlus size={13} /> Chọn ảnh
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png"
                      className="hidden"
                      onChange={(event) => {
                        pickPhotos(event.target.files);
                        event.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <p className="mt-1 text-[10.5px] text-muted">JPG/PNG, tối đa 5MB mỗi ảnh, tổng 10 ảnh.</p>
                {photoError ? (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-800">
                    {photoError}
                  </p>
                ) : null}
                {images.length > 0 ? (
                  <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {images.map((image) => (
                      <a
                        key={image.id}
                        href={image.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block overflow-hidden rounded-lg border border-line"
                        title={`Chụp lúc ${formatTime(image.takenAt)}`}
                      >
                        <img src={image.url} alt="Ảnh hiện trạng" className="aspect-square w-full object-cover" />
                      </a>
                    ))}
                  </div>
                ) : null}
                {photoFiles.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {photoFiles.map((file) => (
                      <li
                        key={`${file.name}-${file.lastModified}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-mist px-2.5 py-1.5 text-[10.5px]"
                      >
                        <span className="min-w-0 truncate font-semibold text-ink">{file.name}</span>
                        <button
                          type="button"
                          aria-label={`Bỏ ${file.name}`}
                          onClick={() => setPhotoFiles((current) => current.filter((item) => item !== file))}
                          className="text-muted transition-colors hover:text-red-600"
                        >
                          <Trash2 size={13} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {uploadMutation.error ? (
                  <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-red-700">
                    {describeWorkshopError(uploadMutation.error, 'Không tải được ảnh hiện trạng.')}
                  </p>
                ) : null}
                {photoFiles.length > 0 ? (
                  <Button
                    size="sm"
                    className="mt-2 w-full"
                    disabled={uploadMutation.isPending}
                    onClick={() => uploadMutation.mutate({ jobCardId: created.id, files: photoFiles })}
                  >
                    {uploadMutation.isPending ? 'Đang tải ảnh…' : `Tải ${photoFiles.length} ảnh lên`}
                  </Button>
                ) : null}
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                <Link to={`/staff/service/job-cards/${created.id}`} className="inline-flex">
                  <Button>Mở Job Card</Button>
                </Link>
                <Button
                  variant="outline"
                  onClick={() => {
                    setCreated(null);
                    setSelectedId(null);
                    setSearch('');
                    setPhotoFiles([]);
                    setImages([]);
                    setPhotoError(null);
                  }}
                >
                  Tiếp nhận xe khác
                </Button>
                <Link to="/staff/service/appointments" className="inline-flex">
                  <Button variant="ghost">Về lịch hẹn</Button>
                </Link>
              </div>
            </div>
          ) : !selected ? (
            <p className="px-4 py-12 text-center text-[12px] text-muted">
              Chọn một lịch hẹn đang chờ để ghi nhận số km, mức xăng và triệu chứng ban đầu.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-3 p-4">
                <div className="rounded-xl bg-mist p-3 text-[11.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10.5px] text-muted">{selected.vin}</span>
                    <Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>
                  </div>
                  <p className="mt-1 font-bold text-ink">
                    {vehicleQuery.data
                      ? [vehicleQuery.data.brand, vehicleQuery.data.model, vehicleQuery.data.variant]
                          .filter(Boolean)
                          .join(' ') || 'Xe trong hồ sơ'
                      : vehicleQuery.isPending
                        ? 'Đang tra cứu xe…'
                        : 'Chưa tra cứu được hồ sơ xe'}
                  </p>
                  <p className="text-[11px] text-muted">
                    {selected.licensePlate ?? vehicleQuery.data?.licensePlate ?? 'Chưa biển số'}
                    {vehicleQuery.data?.currentMileage != null
                      ? ` · Đồng hồ ${vehicleQuery.data.currentMileage} km`
                      : ''}
                    {' · '}
                    {SERVICE_LABEL[selected.serviceType] ?? selected.serviceType}
                  </p>
                  <p className="mt-1 text-[10.5px] text-muted">
                    {selected.customerName ?? `Khách ${selected.customerId.slice(0, 8)}`} · Hẹn {formatTime(selected.appointmentDate)}{' '}
                    {formatDate(selected.appointmentDate)}
                  </p>
                </div>

                {vehicleQuery.isError ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                    {describeWorkshopError(vehicleQuery.error, 'Không tra cứu được VIN trong hồ sơ xưởng.')}
                  </p>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Cố vấn dịch vụ" required hint="BE ghi nhận theo tài khoản đang đăng nhập">
                    <Select
                      value={form.advisorId}
                      onChange={(event) => setForm({ ...form, advisorId: event.target.value })}
                    >
                      {advisors.map((item) => (
                        <option key={item.id} value={item.backendId}>
                          {item.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Quản đốc xưởng" required>
                    <Select
                      value={form.foremanId}
                      onChange={(event) => setForm({ ...form, foremanId: event.target.value })}
                    >
                      {foremen.map((item) => (
                        <option key={item.id} value={item.backendId}>
                          {item.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Số km tiếp nhận" required hint="Đồng hồ tại thời điểm nhận xe">
                    <Input
                      value={form.odometer}
                      onChange={(event) => setForm({ ...form, odometer: event.target.value })}
                      inputMode="numeric"
                      placeholder="32400"
                    />
                  </Field>
                  <Field label="Mức nhiên liệu" required>
                    <Select
                      value={form.fuel}
                      onChange={(event) => setForm({ ...form, fuel: event.target.value as StaffFuelLevel })}
                    >
                      {FUEL_LEVELS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field
                    label="Triệu chứng ban đầu"
                    required
                    className="sm:col-span-2"
                    hint="Ghi hiện tượng khách phản ánh hoặc quan sát khi nhận xe (tối thiểu 3 ký tự)."
                  >
                    <Textarea
                      value={form.symptoms}
                      onChange={(event) => setForm({ ...form, symptoms: event.target.value })}
                      placeholder="Ví dụ: ồn gầm trước khi qua đường xấu, đèn báo động cơ sáng…"
                    />
                  </Field>
                </div>

                {selected.serviceType === 'RECALL' ? (
                  <p className="rounded-lg bg-mist px-3 py-2 text-[10.5px] text-muted">
                    Lịch triệu hồi sẽ được tạo Job Card loại <span className="font-bold">RECALL_SERVICE</span>; BE tự
                    gắn task triệu hồi nếu chiến dịch còn hiệu lực.
                  </p>
                ) : null}

                {createMutation.error ? (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
                    {describeWorkshopError(createMutation.error, 'Không tạo được Job Card, vui lòng thử lại.')}
                  </p>
                ) : null}
              </div>

              <div className="mt-auto border-t border-line p-3">
                <Button className="w-full" onClick={submit} disabled={!canSubmit || createMutation.isPending}>
                  <ClipboardCheck size={15} />
                  {createMutation.isPending ? 'Đang tạo Job Card…' : 'Tạo Job Card'}
                </Button>
                <p className="mt-2 text-center text-[10.5px] text-muted">
                  BE gắn Job Card với lịch hẹn: bấm lại sẽ mở đúng phiếu cũ; lịch tự chuyển “Đã đến” sau khi tạo.
                </p>
              </div>
            </>
          )}
        </Card>
      </div>

      <p className="flex flex-col gap-1 text-[10.5px] text-muted">
        <span>
          Tạo Job Card xong BE tự đặt lịch hẹn sang “Đã đến” và gắn appointment_id, nên bấm lại không tạo trùng.
        </span>
        <span>Ảnh hiện trạng tải ngay sau khi tạo Job Card (tối đa 10 ảnh); BE lưu MinIO và trả URL để xem lại.</span>
        <span>Cố vấn lấy theo tài khoản đang đăng nhập ở BE; quản đốc chọn từ danh sách FOREMAN_QC đang hoạt động.</span>
      </p>
    </div>
  );
}
