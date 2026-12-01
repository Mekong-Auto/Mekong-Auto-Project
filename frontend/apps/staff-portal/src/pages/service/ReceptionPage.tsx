import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, RefreshCcw, SearchX, TriangleAlert } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  createStaffJobCardFromAppointment,
  describeWorkshopError,
  getStaffVehicle,
  listStaffAppointments,
  type StaffAppointment,
  type StaffFuelLevel,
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

const ELIGIBLE_STATUS = new Set(['BOOKED', 'RESCHEDULED', 'ARRIVED']);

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
      setCreated(jobCard);
    },
  });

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
          <CardHead title="Lịch hẹn chờ tiếp nhận" sub="Đã đặt, đổi lịch hoặc đã đến — bấm để chọn." />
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
                    {SERVICE_LABEL[row.serviceType] ?? row.serviceType} · Khách {row.customerId.slice(0, 8)}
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
            <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={24} />
              </span>
              <p className="text-[17px] font-extrabold text-ink">Đã tạo Job Card {created.jobCardNumber}</p>
              <p className="max-w-sm text-[11.5px] text-muted">
                Xe {created.vin} đã được tiếp nhận ở trạng thái{' '}
                <span className="font-semibold text-ink">{statusOf(created.status).label}</span>. Hồ sơ sẵn sàng cho
                bước báo giá và điều phối.
              </p>
              <div className="mt-2 flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setCreated(null);
                    setSelectedId(null);
                    setSearch('');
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
                    Khách {selected.customerId.slice(0, 8)} · Hẹn {formatTime(selected.appointmentDate)}{' '}
                    {formatDate(selected.appointmentDate)}
                  </p>
                </div>

                {vehicleQuery.isError ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                    {describeWorkshopError(vehicleQuery.error, 'Không tra cứu được VIN trong hồ sơ xưởng.')}
                  </p>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Cố vấn dịch vụ" required>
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
                  BE chưa gắn Job Card với lịch hẹn nên chưa chặn tạo trùng — mỗi lịch chỉ bấm tạo một lần.
                </p>
              </div>
            </>
          )}
        </Card>
      </div>

      <p className="flex flex-col gap-1 text-[10.5px] text-muted">
        <span>
          BE chưa có cột `appointment_id` trên job_cards và không đổi trạng thái lịch hẹn sau khi tiếp nhận; FE chỉ ẩn
          lịch vừa tạo trong phiên, tải lại trang có thể tạo trùng.
        </span>
        <span>Ảnh/checklist hiện trạng chưa lưu được vì BE chưa có endpoint upload ảnh cho Job Card.</span>
        <span>Mã cố vấn/quản đốc dùng UUID seed demo (bbbb…/cccc…); khi có JWT, BE nên lấy từ token thay vì body.</span>
      </p>
    </div>
  );
}
