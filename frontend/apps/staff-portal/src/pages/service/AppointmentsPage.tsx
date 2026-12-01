import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  RefreshCcw,
  SearchX,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import { hasPermission, useAuth } from '@mekong/auth';
import {
  describeWorkshopError,
  createStaffAppointment,
  getStaffVehicle,
  listStaffAppointments,
  rescheduleStaffAppointment,
  updateStaffAppointmentStatus,
  type CreateStaffAppointmentPayload,
  type StaffAppointment,
  type StaffServiceType,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
  Textarea,
  TIME_SLOTS,
  TimeSlotPicker,
  slotStartTime,
} from '@mekong/ui';
import { formatDate, formatDateTime, formatTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';

type Filter = 'ALL' | 'BOOKED' | 'ARRIVED' | 'RESCHEDULED' | 'CANCELLED';

const SERVICE_TYPES: { value: StaffServiceType; label: string }[] = [
  { value: 'PERIODIC_MAINTENANCE', label: 'Bảo dưỡng định kỳ' },
  { value: 'RECALL', label: 'Xử lý triệu hồi' },
  { value: 'GENERAL_REPAIR', label: 'Sửa chữa chung' },
];

const SERVICE_TYPE_LABEL = Object.fromEntries(SERVICE_TYPES.map((item) => [item.value, item.label]));

const STATUS_ORDER: Record<string, number> = { BOOKED: 0, ARRIVED: 1, RESCHEDULED: 2, CANCELLED: 3 };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toDateValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function defaultDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return toDateValue(date);
}

const DEFAULT_SLOT = '09:00 – 09:30';

const EMPTY_FORM = {
  customerId: '',
  vin: '',
  plate: '',
  serviceType: 'PERIODIC_MAINTENANCE' as StaffServiceType,
  scheduleDate: defaultDate(),
  timeSlot: DEFAULT_SLOT,
  mileageMilestone: '',
  note: '',
};

function isToday(value: string): boolean {
  return new Date(value).toDateString() === new Date().toDateString();
}

export function AppointmentsPage() {
  const { user } = useAuth();
  const canManage = hasPermission(user?.roles ?? [], 'APPOINTMENT_MANAGE');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const appointmentsQuery = useQuery({
    queryKey: ['staff-appointments'],
    queryFn: () => listStaffAppointments(),
    retry: false,
  });

  const [filter, setFilter] = useState<Filter>('ALL');
  const [day, setDay] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [cancelTarget, setCancelTarget] = useState<StaffAppointment | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<StaffAppointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(defaultDate());
  const [rescheduleSlot, setRescheduleSlot] = useState(DEFAULT_SLOT);
  const [flash, setFlash] = useState<string | null>(null);

  const appointments = useMemo(() => appointmentsQuery.data ?? [], [appointmentsQuery.data]);
  const selected = selectedId ? appointments.find((row) => row.id === selectedId) ?? null : null;

  const normalizedVin = form.vin.trim().toUpperCase();
  const customerIdValid = UUID_RE.test(form.customerId.trim());
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', normalizedVin],
    queryFn: () => getStaffVehicle(normalizedVin),
    enabled: normalizedVin.length === 17,
    retry: false,
  });

  const autoCustomerRef = useRef<string | null>(null);

  useEffect(() => {
    const ownerId = vehicleQuery.data?.customerId;
    if (!ownerId) return;
    setForm((current) => {
      if (current.customerId && current.customerId !== autoCustomerRef.current) return current;
      autoCustomerRef.current = ownerId;
      return { ...current, customerId: ownerId };
    });
  }, [vehicleQuery.data?.customerId]);

  const sorted = useMemo(
    () =>
      [...appointments].sort(
        (a, b) =>
          (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
          new Date(a.appointmentDate).getTime() - new Date(b.appointmentDate).getTime(),
      ),
    [appointments],
  );

  const visible = useMemo(
    () =>
      sorted.filter((row) => {
        const matchStatus = filter === 'ALL' || row.status === filter;
        const matchDay = !day || row.appointmentDate.slice(0, 10) === day;
        const text =
          `${row.appointmentCode ?? ''} ${row.id} ${row.vin} ${row.licensePlate ?? ''} ${row.customerId} ${row.customerName ?? ''} ${row.customerPhone ?? ''} ${row.vehicleModel ?? ''} ${row.note ?? ''}`.toLowerCase();
        return matchStatus && matchDay && text.includes(search.toLowerCase());
      }),
    [sorted, filter, day, search],
  );

  const flashMessage = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3500);
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateStaffAppointmentPayload) => createStaffAppointment(payload),
    onSuccess: (appointment) => {
      queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      autoCustomerRef.current = null;
      flashMessage(
        `Đã tạo lịch ${appointment.appointmentCode ?? appointment.id} cho VIN ${appointment.vin}.`,
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (appointment: StaffAppointment) => updateStaffAppointmentStatus(appointment.id, 'CANCELLED'),
    onSuccess: (appointment) => {
      queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
      setCancelTarget(null);
      flashMessage(`Đã hủy ${appointment.appointmentCode ?? appointment.id}; slot đã được giải phóng.`);
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: (input: { id: string; appointmentDate: string }) =>
      rescheduleStaffAppointment(input.id, input.appointmentDate),
    onSuccess: (appointment) => {
      queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
      setRescheduleTarget(null);
      flashMessage(
        `Đã đổi ${appointment.appointmentCode ?? appointment.id} sang ${formatDateTime(appointment.appointmentDate)}.`,
      );
    },
  });

  const rescheduleAt =
    rescheduleDate && rescheduleSlot ? `${rescheduleDate}T${slotStartTime(rescheduleSlot)}:00` : '';
  const canReschedule = Boolean(rescheduleAt) && new Date(rescheduleAt).getTime() > Date.now();

  const openReschedule = (appointment: StaffAppointment) => {
    rescheduleMutation.reset();
    const isFuture = new Date(appointment.appointmentDate).getTime() > Date.now();
    const start = appointment.appointmentDate.slice(11, 16);
    const slot = TIME_SLOTS.find((item) => item.startsWith(start)) ?? DEFAULT_SLOT;
    setRescheduleDate(isFuture ? appointment.appointmentDate.slice(0, 10) : defaultDate());
    setRescheduleSlot(slot);
    setRescheduleTarget(appointment);
  };

  const submitReschedule = () => {
    if (!rescheduleTarget || !canReschedule) return;
    rescheduleMutation.mutate({ id: rescheduleTarget.id, appointmentDate: rescheduleAt });
  };

  const scheduledAt =
    form.scheduleDate && form.timeSlot
      ? `${form.scheduleDate}T${slotStartTime(form.timeSlot)}:00`
      : '';

  const canCreate =
    customerIdValid &&
    normalizedVin.length === 17 &&
    Boolean(scheduledAt) &&
    new Date(scheduledAt).getTime() > Date.now();

  const submitCreate = () => {
    if (!canCreate) return;
    createMutation.mutate({
      vin: normalizedVin,
      customerId: form.customerId.trim(),
      appointmentDate: scheduledAt,
      serviceType: form.serviceType,
      ...(form.plate.trim() || vehicleQuery.data?.licensePlate
        ? { licensePlate: form.plate.trim() || vehicleQuery.data?.licensePlate || undefined }
        : {}),
      ...(form.mileageMilestone ? { mileageMilestone: Number(form.mileageMilestone) } : {}),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
    });
  };

  const openCreate = () => {
    createMutation.reset();
    autoCustomerRef.current = null;
    setForm({ ...EMPTY_FORM, scheduleDate: defaultDate(), timeSlot: DEFAULT_SLOT });
    setCreateOpen(true);
  };

  const upcoming = appointments.filter((row) => row.status === 'BOOKED' || row.status === 'RESCHEDULED').length;
  const today = appointments.filter((row) => isToday(row.appointmentDate)).length;
  const cancelled = appointments.filter((row) => row.status === 'CANCELLED').length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Lịch hẹn"
        sub="Theo dõi lịch đặt trước, đặt lịch hộ khách và hủy khi cần."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {upcoming} lịch đang chờ
            </Badge>
            {canManage ? (
              <Button onClick={openCreate}>
                <CalendarPlus size={15} /> Đặt lịch mới
              </Button>
            ) : null}
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Sắp tới', value: upcoming, hint: 'Đã đặt + đổi lịch' },
          { label: 'Lịch hôm nay', value: today, hint: 'Tất cả trạng thái' },
          { label: 'Đã hủy', value: cancelled, hint: 'Slot đã giải phóng' },
        ].map((item) => (
          <Card key={item.label} className="flex items-center justify-between p-4">
            <div>
              <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">{item.label}</p>
              <p className="mt-1 text-[22px] font-extrabold text-ink tabular-nums">{item.value}</p>
              <p className="text-[11px] text-muted">{item.hint}</p>
            </div>
            <span className="grid size-9 place-items-center rounded-xl bg-mist text-muted">
              <Clock3 size={16} />
            </span>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Tìm mã lịch, VIN, biển số, khách…"
          className="w-full sm:w-80"
        />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: appointments.length },
            { id: 'BOOKED', label: 'Đã đặt' },
            { id: 'ARRIVED', label: 'Đã đến' },
            { id: 'RESCHEDULED', label: 'Đổi lịch' },
            { id: 'CANCELLED', label: 'Đã hủy' },
          ]}
        />
        <Input
          type="date"
          value={day}
          onChange={(event) => setDay(event.target.value)}
          className="w-auto"
          aria-label="Lọc theo ngày"
        />
        {day || filter !== 'ALL' || search ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDay('');
              setFilter('ALL');
              setSearch('');
            }}
          >
            Bỏ lọc
          </Button>
        ) : null}
      </div>

      {appointmentsQuery.isPending ? (
        <Card className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
          <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
          Đang tải lịch hẹn…
        </Card>
      ) : appointmentsQuery.isError ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-red-50 text-red-600">
            <TriangleAlert size={18} />
          </span>
          <p className="text-[13px] font-extrabold text-ink">Chưa tải được lịch hẹn</p>
          <p className="max-w-md text-[11.5px] text-muted">
            {describeWorkshopError(
              appointmentsQuery.error,
              'Kiểm tra workshop-service rồi thử lại.',
            )}
          </p>
          <Button size="sm" onClick={() => appointmentsQuery.refetch()}>
            <RefreshCcw size={13} className={appointmentsQuery.isFetching ? 'animate-spin' : ''} /> Thử lại
          </Button>
        </Card>
      ) : visible.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-mist text-muted">
            <SearchX size={18} />
          </span>
          <p className="text-[13px] font-extrabold text-ink">Không có lịch hẹn phù hợp</p>
          <p className="max-w-md text-[11.5px] text-muted">
            {appointments.length === 0
              ? 'Chưa có lịch hẹn nào trong hệ thống. Đặt lịch mới để bắt đầu.'
              : 'Thử bỏ lọc hoặc chọn ngày khác.'}
          </p>
          {canManage ? (
            <Button size="sm" variant="outline" onClick={openCreate}>
              <CalendarPlus size={13} /> Đặt lịch mới
            </Button>
          ) : null}
        </Card>
      ) : (
        <Card>
          <DataTable
            rows={visible}
            rowKey={(row) => row.id}
            onRowClick={(row) => setSelectedId(row.id)}
            columns={[
              {
                key: 'code',
                header: 'Mã lịch',
                render: (row) => (
                  <span className="font-mono text-[10.5px] text-muted">
                    {row.appointmentCode ?? row.id.slice(0, 8).toUpperCase()}
                  </span>
                ),
              },
              {
                key: 'time',
                header: 'Thời gian',
                render: (row) => (
                  <div>
                    <p className="font-bold text-ink tabular-nums">{formatTime(row.appointmentDate)}</p>
                    <p className="text-[11px] text-muted">{formatDate(row.appointmentDate)}</p>
                  </div>
                ),
              },
              {
                key: 'vehicle',
                header: 'Xe',
                render: (row) => (
                  <div>
                    <p className="font-mono text-[10.5px] text-ink">{row.vin}</p>
                    <p className="text-[11px] text-muted">
                      {row.vehicleModel ?? row.licensePlate ?? 'Chưa có thông tin xe'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'service',
                header: 'Dịch vụ',
                render: (row) => (
                  <span className="text-[11.5px]">{SERVICE_TYPE_LABEL[row.serviceType] ?? row.serviceType}</span>
                ),
              },
              {
                key: 'customer',
                header: 'Khách hàng',
                render: (row) => (
                  <div title={row.customerId}>
                    <p className="text-[11.5px] font-semibold text-ink">
                      {row.customerName ?? `Khách ${row.customerId.slice(0, 8)}`}
                    </p>
                    <p className="text-[10.5px] text-muted">{row.customerPhone ?? 'Chưa có SĐT'}</p>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => (
                  <Badge tone={statusOf(row.status).tone} className="whitespace-nowrap">
                    {statusOf(row.status).label}
                  </Badge>
                ),
              },
            ]}
          />
        </Card>
      )}

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `${selected.appointmentCode ?? selected.id.slice(0, 8)} · ${formatTime(selected.appointmentDate)}` : ''}
        sub={selected ? `${formatDate(selected.appointmentDate)} · VIN ${selected.vin}` : undefined}
        footer={
          selected ? (
            <div className="flex flex-wrap justify-end gap-2">
              {canManage && ['BOOKED', 'RESCHEDULED'].includes(selected.status) ? (
                <>
                  <Button variant="outline" onClick={() => openReschedule(selected)}>
                    <RefreshCcw size={14} /> Đổi lịch
                  </Button>
                  <Button
                    onClick={() => {
                      setSelectedId(null);
                      navigate(`/staff/service/reception?appointmentId=${selected.id}`);
                    }}
                  >
                    <ClipboardCheck size={14} /> Tiếp nhận xe
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      cancelMutation.reset();
                      setCancelTarget(selected);
                    }}
                  >
                    <XCircle size={14} /> Hủy lịch
                  </Button>
                </>
              ) : null}
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>
              <span className="text-[11px] text-muted">
                {selected.serviceAdvisorId ? `Cố vấn: ${selected.serviceAdvisorId.slice(0, 8)}` : 'Chưa gán cố vấn'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              {[
                ['Mã lịch', selected.appointmentCode ?? '—'],
                ['Thời gian', formatDateTime(selected.appointmentDate)],
                ['VIN', selected.vin],
                ['Dòng xe', selected.vehicleModel ?? '—'],
                ['Biển số', selected.licensePlate ?? '—'],
                ['Dịch vụ', SERVICE_TYPE_LABEL[selected.serviceType] ?? selected.serviceType],
                ['Mốc km', selected.mileageMilestone ? `${selected.mileageMilestone} km` : '—'],
                ['Giờ vào xưởng', selected.checkedInAt ? formatDateTime(selected.checkedInAt) : '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-line p-2.5">
                  <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                  <p className="mt-0.5 font-bold break-all text-ink">{value}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-line p-2.5 text-[11.5px]">
              <p className="text-[10px] tracking-wide text-muted uppercase">Khách hàng</p>
              <p className="mt-0.5 font-bold text-ink">
                {selected.customerName ?? 'Chưa có tên khách'}
                {selected.customerPhone ? ` · ${selected.customerPhone}` : ''}
              </p>
              <p className="mt-0.5 font-mono text-[10.5px] break-all text-muted select-all">{selected.customerId}</p>
              <p className="mt-1 text-[10.5px] text-muted">Dùng mã khách (UUID) khi đặt lịch hộ.</p>
            </div>

            {selected.note ? (
              <div className="rounded-xl bg-mist p-3 text-[11.5px] text-ink-3">{selected.note}</div>
            ) : null}
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Hủy lịch hẹn"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              disabled={cancelMutation.isPending}
              onClick={() => cancelTarget && cancelMutation.mutate(cancelTarget)}
            >
              <XCircle size={14} /> {cancelMutation.isPending ? 'Đang hủy…' : 'Xác nhận hủy'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Hủy lịch <span className="font-semibold">{cancelTarget?.appointmentCode ?? cancelTarget?.id}</span> của VIN{' '}
          <span className="font-mono font-semibold">{cancelTarget?.vin}</span>? Slot sẽ được giải phóng cho khách khác.
        </p>
        {cancelMutation.error ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
            {describeWorkshopError(cancelMutation.error, 'Không hủy được lịch, vui lòng thử lại.')}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Đổi giờ hẹn"
        footer={
          <>
            <Button variant="outline" onClick={() => setRescheduleTarget(null)}>
              Giữ nguyên
            </Button>
            <Button onClick={submitReschedule} disabled={!canReschedule || rescheduleMutation.isPending}>
              <RefreshCcw size={14} /> {rescheduleMutation.isPending ? 'Đang lưu…' : 'Lưu giờ mới'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Lịch <span className="font-semibold">{rescheduleTarget?.appointmentCode ?? rescheduleTarget?.id}</span> của VIN{' '}
          <span className="font-mono">{rescheduleTarget?.vin}</span> đang ở{' '}
          {rescheduleTarget ? formatDateTime(rescheduleTarget.appointmentDate) : ''}. Giữ nguyên mã lịch; chỉ đổi thời
          gian.
        </p>
        <div className="mt-3 grid gap-3">
          <Field label="Ngày mới" required className="sm:max-w-[220px]">
            <Input
              type="date"
              value={rescheduleDate}
              min={toDateValue(new Date())}
              onChange={(event) => setRescheduleDate(event.target.value)}
            />
          </Field>
          <Field label="Khung giờ" required hint="08:00–18:00, mỗi khung 30 phút — cùng bộ khung với đặt lịch.">
            <TimeSlotPicker value={rescheduleSlot} onChange={setRescheduleSlot} />
          </Field>
        </div>
        {!canReschedule ? (
          <p className="mt-2 text-[10.5px] font-semibold text-amber-700">Thời gian mới phải ở tương lai.</p>
        ) : null}
        {rescheduleMutation.error ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
            {describeWorkshopError(rescheduleMutation.error, 'Không đổi được giờ hẹn, vui lòng thử lại.')}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Đặt lịch mới"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button onClick={submitCreate} disabled={!canCreate || createMutation.isPending}>
              {createMutation.isPending ? 'Đang tạo…' : 'Đặt lịch'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Mã khách hàng (UUID)"
            required
            className="sm:col-span-2"
            hint="Tự điền khi tra VIN (BE trả customerId); vẫn có thể dán UUID thủ công nếu cần."
          >
            <Input
              value={form.customerId}
              onChange={(event) => setForm({ ...form, customerId: event.target.value })}
              placeholder="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
              className="font-mono text-[11px]"
            />
          </Field>
          {form.customerId && !customerIdValid ? (
            <p className="-mt-2 text-[10.5px] font-semibold text-red-600 sm:col-span-2">
              customerId phải là UUID hợp lệ.
            </p>
          ) : null}
          <Field label="VIN" required hint="17 ký tự, phải có trong hồ sơ xe của xưởng">
            <Input
              value={form.vin}
              onChange={(event) => {
                const vin = event.target.value.toUpperCase();
                setForm((current) => ({
                  ...current,
                  vin,
                  customerId:
                    current.customerId && current.customerId === autoCustomerRef.current
                      ? ''
                      : current.customerId,
                }));
              }}
              maxLength={17}
              placeholder="MR0KB3CD500123401"
              className="font-mono"
            />
          </Field>
          <Field label="Biển số">
            <Input
              value={form.plate}
              onChange={(event) => setForm({ ...form, plate: event.target.value.toUpperCase() })}
              placeholder="60A-123.45"
            />
          </Field>
          {normalizedVin.length === 17 ? (
            <div className="sm:col-span-2">
              {vehicleQuery.isPending ? (
                <p className="rounded-lg bg-mist px-3 py-2 text-[11px] text-muted">Đang tra cứu VIN…</p>
              ) : vehicleQuery.isError ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                  {describeWorkshopError(vehicleQuery.error, 'VIN chưa có trong hồ sơ xe của xưởng.')}
                </p>
              ) : vehicleQuery.data ? (
                <div className="rounded-lg bg-mist px-3 py-2 text-[11px] text-muted">
                  <p>
                    {[vehicleQuery.data.brand, vehicleQuery.data.model, vehicleQuery.data.variant]
                      .filter(Boolean)
                      .join(' ') || 'Xe trong hồ sơ'}
                    {vehicleQuery.data.licensePlate ? ` · ${vehicleQuery.data.licensePlate}` : ''}
                    {vehicleQuery.data.currentMileage ? ` · ${vehicleQuery.data.currentMileage} km` : ''}
                  </p>
                  <p className="mt-0.5">
                    Chủ xe: {vehicleQuery.data.customerName ?? '—'}
                    {vehicleQuery.data.customerPhone ? ` · ${vehicleQuery.data.customerPhone}` : ''}
                    {vehicleQuery.data.customerId ? ' · đã điền mã khách' : ''}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
          <Field label="Dịch vụ" required>
            <Select
              value={form.serviceType}
              onChange={(event) =>
                setForm({ ...form, serviceType: event.target.value as StaffServiceType })
              }
            >
              {SERVICE_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Mốc km (tuỳ chọn)">
            <Input
              value={form.mileageMilestone}
              onChange={(event) => setForm({ ...form, mileageMilestone: event.target.value })}
              inputMode="numeric"
              placeholder="10000"
            />
          </Field>
          <Field label="Ngày hẹn" required className="sm:col-span-2" hint="Múi giờ Việt Nam">
            <Input
              type="date"
              value={form.scheduleDate}
              min={toDateValue(new Date())}
              onChange={(event) => setForm({ ...form, scheduleDate: event.target.value })}
              className="max-w-[220px]"
            />
          </Field>
          <Field
            label="Khung giờ"
            required
            className="sm:col-span-2"
            hint="Giờ làm việc 08:00–18:00, mỗi khung 30 phút — cùng bộ khung với trang đặt lịch của khách."
          >
            <TimeSlotPicker
              value={form.timeSlot}
              onChange={(slot) => setForm({ ...form, timeSlot: slot })}
            />
          </Field>
          {scheduledAt && new Date(scheduledAt).getTime() <= Date.now() ? (
            <p className="-mt-2 text-[10.5px] font-semibold text-red-600 sm:col-span-2">
              Thời gian hẹn phải ở tương lai.
            </p>
          ) : null}
          <Field label="Ghi chú" className="sm:col-span-2">
            <Textarea
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              placeholder="Yêu cầu của khách, hiện tượng cần kiểm tra…"
            />
          </Field>
        </div>
        {createMutation.error ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
            {describeWorkshopError(createMutation.error, 'Không tạo được lịch hẹn, vui lòng thử lại.')}
          </p>
        ) : null}
      </Modal>

      <p className={cn('flex flex-col gap-1 text-[10.5px] text-muted')}>
        <span>Danh sách lịch đã join tên/SĐT khách và model xe từ BE; ARRIVED do BE tự đặt khi tạo Job Card từ lịch.</span>
        <span>Đổi giờ dùng PATCH /appointments/&#123;id&#125;/schedule (BE đã có); nút Đổi lịch sẽ nối ở đợt FE tiếp theo.</span>
      </p>
    </div>
  );
}
