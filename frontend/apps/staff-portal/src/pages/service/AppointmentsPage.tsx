import { DropdownSelect as Select } from '../../shared/components/dropdown-select';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BellRing,
  CalendarPlus,
  CarFront,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  History,
  PhoneCall,
  RefreshCcw,
  SearchX,
  TriangleAlert,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { hasPermission, useAuth } from '@mekong/auth';
import {
  ApiError,
  describeWorkshopError,
  cancelStaffAppointment,
  checkStaffAppointmentAvailability,
  checkStaffAppointmentDayAvailability,
  confirmStaffAppointment,
  createStaffAppointment,
  createStaffCustomerVehicle,
  getStaffAppointmentHistory,
  getStaffVehicle,
  listStaffAppointments,
  listStaffMaintenancePackages,
  markStaffAppointmentArrived,
  markStaffAppointmentNoShow,
  remindStaffAppointment,
  rescheduleStaffAppointment,
  type CreateStaffAppointmentPayload,
  type StaffAppointment,
  type StaffAppointmentRequestMode,
  type StaffAppointmentStatus,
  type StaffReminderChannel,
  type StaffReminderResult,
  type StaffServiceType,
} from '@mekong/api-client';
import { Badge, Button, Card, DataTable, Drawer, Field, Input, Modal, PageHeader, SearchInput, Segmented, Textarea, TIME_SLOTS, TimeSlotPicker, slotStartTime } from '@mekong/ui';
import { formatDate, formatDateTime, formatTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { FilterBar } from '../../shared/components/filter-bar';
import { DatePicker } from '../../shared/components/date-picker';
import { CustomerPicker } from '../../shared/components/customer-picker';
import { PaginationBar, useClientPagination } from '../../shared/components/pagination';
import {
  activeInspectionPackages,
  describeInspectionDiscount,
  inspectionGroupsFor,
  inspectionPackageOf,
  inspectionPriceFor,
  inspectionScopeValid,
  inspectionSelectionLabel,
  inspectionSystemCount,
  parseInspectionSelection,
} from '../../features/service/workflow/inspection';
import { useInspectionCatalog } from '../../features/service/workflow/useInspectionCatalog';
import { cn } from '@mekong/ui';

type Filter = 'ALL' | 'NEEDS_REMINDER' | StaffAppointmentStatus;

type ServiceChoice =
  | 'PERIODIC_MAINTENANCE'
  | 'GENERAL_REPAIR'
  | 'INSPECTION_PACKAGE'
  | 'WARRANTY_CLAIM'
  | 'RECALL_SERVICE';

const SERVICE_TYPES: { value: ServiceChoice; label: string }[] = [
  { value: 'PERIODIC_MAINTENANCE', label: 'Bảo dưỡng định kỳ' },
  { value: 'GENERAL_REPAIR', label: 'Sửa chữa chung / theo yêu cầu' },
  { value: 'INSPECTION_PACKAGE', label: 'Kiểm tra theo gói' },
  { value: 'WARRANTY_CLAIM', label: 'Yêu cầu bảo hành' },
  { value: 'RECALL_SERVICE', label: 'Xử lý triệu hồi' },
];

const SERVICE_TYPE_LABEL: Record<StaffServiceType, string> = {
  PERIODIC_MAINTENANCE: 'Bảo dưỡng định kỳ',
  GENERAL_REPAIR: 'Sửa chữa chung',
  BODY_PAINT: 'Đồng sơn',
  INSPECTION_PACKAGE: 'Kiểm tra theo gói',
  WARRANTY_CLAIM: 'Yêu cầu bảo hành',
  RECALL_SERVICE: 'Xử lý triệu hồi',
  RECALL: 'Xử lý triệu hồi',
};

const REQUEST_MODE_LABEL: Record<StaffAppointmentRequestMode, string> = {
  INSPECTION: 'Kiểm tra – chẩn đoán',
  REPAIR_ON_REQUEST: 'Sửa chữa theo yêu cầu',
};

function requestModeOf(row: StaffAppointment): StaffAppointmentRequestMode | null {
  if (row.requestMode === 'INSPECTION' || row.requestMode === 'REPAIR_ON_REQUEST') return row.requestMode;
  const note = row.note?.toUpperCase() ?? '';
  if (note.includes('[CHỈ KIỂM TRA]')) return 'INSPECTION';
  if (note.includes('[SỬA CHỮA THEO YÊU CẦU]')) return 'REPAIR_ON_REQUEST';
  return null;
}

function serviceLabelOf(
  row: StaffAppointment,
  catalog: ReturnType<typeof useInspectionCatalog>['catalog'],
): string {
  if (row.inspectionPackageCode) {
    const pkg = inspectionPackageOf(row.inspectionPackageCode, catalog);
    if (!pkg) return `Kiểm tra theo gói ${row.inspectionPackageCode}`;
    const groups = inspectionGroupsFor(pkg, row.inspectionSystemCodes, catalog);
    return groups.length
      ? `${pkg.name} · ${groups.map((group) => group.name).join(', ')}`
      : pkg.name;
  }
  const legacyInspection = inspectionSelectionLabel(row.note, catalog);
  if (legacyInspection) return legacyInspection;
  if (row.serviceType === 'GENERAL_REPAIR') {
    const mode = requestModeOf(row);
    if (mode === 'REPAIR_ON_REQUEST') return REQUEST_MODE_LABEL.REPAIR_ON_REQUEST;
    if (mode === 'INSPECTION') return `Sửa chữa chung · ${REQUEST_MODE_LABEL.INSPECTION}`;
  }
  if (row.serviceType === 'INSPECTION_PACKAGE') return SERVICE_TYPE_LABEL.INSPECTION_PACKAGE;
  return SERVICE_TYPE_LABEL[row.serviceType as StaffServiceType] ?? row.serviceType;
}

function noteBodyOf(note: string | null | undefined): string {
  return parseInspectionSelection(note).body;
}

type ServiceFilter =
  | 'ALL'
  | 'PERIODIC_MAINTENANCE'
  | 'GENERAL_REPAIR'
  | 'INSPECTION'
  | 'REPAIR_ON_REQUEST'
  | 'INSPECTION_PACKAGE'
  | 'WARRANTY_CLAIM'
  | 'RECALL';

const SERVICE_FILTERS: { value: ServiceFilter; label: string }[] = [
  { value: 'ALL', label: 'Tất cả dịch vụ' },
  { value: 'PERIODIC_MAINTENANCE', label: 'Bảo dưỡng định kỳ' },
  { value: 'GENERAL_REPAIR', label: 'Sửa chữa chung' },
  { value: 'INSPECTION_PACKAGE', label: 'Kiểm tra theo gói' },
  { value: 'INSPECTION', label: REQUEST_MODE_LABEL.INSPECTION },
  { value: 'REPAIR_ON_REQUEST', label: REQUEST_MODE_LABEL.REPAIR_ON_REQUEST },
  { value: 'WARRANTY_CLAIM', label: 'Yêu cầu bảo hành' },
  { value: 'RECALL', label: 'Xử lý triệu hồi' },
];

function matchesServiceFilter(row: StaffAppointment, serviceFilter: ServiceFilter): boolean {
  if (serviceFilter === 'ALL') return true;
  const mode = requestModeOf(row);
  if (serviceFilter === 'INSPECTION') {
    return mode === 'INSPECTION' || row.serviceType === 'INSPECTION_PACKAGE';
  }
  if (serviceFilter === 'REPAIR_ON_REQUEST') return mode === 'REPAIR_ON_REQUEST';
  if (serviceFilter === 'RECALL') {
    return row.serviceType === 'RECALL' || row.serviceType === 'RECALL_SERVICE';
  }
  if (serviceFilter === 'GENERAL_REPAIR') return row.serviceType === 'GENERAL_REPAIR';
  return row.serviceType === serviceFilter;
}

const STATUS_ORDER: Record<StaffAppointmentStatus, number> = {
  PENDING_CONFIRMATION: 0,
  CONFIRMED: 1,
  ARRIVED: 2,
  NO_SHOW: 3,
  CANCELLED: 4,
};

const ITEM_TYPE_LABEL: Record<string, string> = {
  MAINTENANCE_PACKAGE: 'Gói bảo dưỡng',
  OPERATION: 'Thao tác',
};

const EVENT_LABEL: Record<string, string> = {
  CREATED: 'Tạo lịch',
  CONFIRMED: 'Xác nhận lịch',
  ARRIVED: 'Xe đến xưởng',
  ARRIVED_UNCONFIRMED: 'Đến khi lịch chưa xác nhận',
  REMINDED: 'Nhắc khách',
  RESCHEDULED: 'Đổi giờ hẹn',
  CANCELLED: 'Huỷ lịch',
  NO_SHOW: 'Khách không đến',
};

const AVAILABILITY_REASON: Record<string, string> = {
  SLOT_FULL: 'Khung giờ đã đủ công suất khoang — chọn giờ khác.',
  VEHICLE_ALREADY_BOOKED: 'Xe này đã có lịch trùng khung giờ — kiểm tra lịch cũ.',
  OUTSIDE_BUSINESS_HOURS: 'Ngoài giờ làm việc (T2–T7, 08:00–17:30; Chủ nhật nghỉ).',
  WORKSHOP_HOLIDAY: 'Ngày hẹn trùng lịch nghỉ của xưởng.',
  WORKSHOP_NOT_READY: 'Xưởng chưa sẵn sàng nhận lịch (không có khoang hoạt động).',
  MINIMUM_LEAD_TIME: 'Cần đặt trước tối thiểu 30 phút so với hiện tại.',
};

const REMINDER_WINDOW_MS = 60 * 60 * 1000;
const CLOCK_TICK_MS = 30 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SUPPORTED_MODEL_CODES = [
  'COROLLA-CROSS',
  'COROLLA-ALTIS',
  'HILUX',
  'CAMRY',
  'VIOS',
  'FORTUNER',
  'INNOVA-CROSS',
  'VELOZ-CROSS',
];

const REMINDER_CHANNEL_LABEL: Record<StaffReminderChannel, string> = {
  PHONE: 'Gọi điện',
  SMS: 'SMS',
  ZALO: 'Zalo',
};

const REMINDER_RESULT_LABEL: Record<StaffReminderResult, string> = {
  CONFIRMED: 'Khách xác nhận',
  NO_ANSWER: 'Không nghe máy',
  CALLBACK_LATER: 'Hẹn gọi lại',
  WRONG_NUMBER: 'Sai số',
};

function toDateValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function defaultDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return toDateValue(date);
}

function durationLabel(minutes?: number | null): string {
  if (!minutes) return '—';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} giờ` : '', rest ? `${rest} phút` : ''].filter(Boolean).join(' ') || '—';
}

const DEFAULT_SLOT = '09:00 – 09:30';

function addMinutesToTime(time: string, minutes: number): string {
  const [hour, minute] = time.split(':').map(Number);
  const total = hour * 60 + minute + minutes;
  const normalized = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
}

function slotLabelFromStart(start: string, intervalMinutes = 30): string {
  return `${start} – ${addMinutesToTime(start, intervalMinutes)}`;
}

function daySlotLabels(data: { slotIntervalMinutes: number | null; slots: { appointmentDate: string; status?: string }[] } | undefined): string[] {
  if (!data) return [];
  const interval = data.slotIntervalMinutes && data.slotIntervalMinutes > 0 ? data.slotIntervalMinutes : 30;
  const starts = Array.from(
    new Set(
      data.slots
        .filter((slot) => !slot.status || slot.status === 'AVAILABLE')
        .map((slot) => slot.appointmentDate.slice(11, 16)),
    ),
  );
  return starts.map((start, index) => {
    const next = starts[index + 1];
    return next
      ? `${start} – ${next}`
      : slotLabelFromStart(start, interval);
  });
}

function withSelectedSlot(slots: string[], selected: string): string[] {
  if (!selected || slots.includes(selected)) return slots;
  return [selected, ...slots];
}

const EMPTY_FORM = {
  customerId: '',
  customerName: '',
  customerPhone: '',
  vin: '',
  plate: '',
  serviceChoice: 'PERIODIC_MAINTENANCE' as ServiceChoice,
  requestMode: 'REPAIR_ON_REQUEST' as StaffAppointmentRequestMode,
  inspectionPackageCode: '',
  inspectionSystems: [] as string[],
  packageCode: '',
  scheduleDate: defaultDate(),
  timeSlot: DEFAULT_SLOT,
  mileageMilestone: '',
  note: '',
};

const EMPTY_VEHICLE_DRAFT = {
  licensePlate: '',
  brand: '',
  model: '',
  modelCode: 'COROLLA-CROSS',
  variant: '',
  color: '',
  productionYear: '',
  currentMileage: '',
};

function isToday(value: string): boolean {
  return new Date(value).toDateString() === new Date().toDateString();
}

type ReminderState = { minutesUntilStart: number; overdue: boolean };

/** BE tính reminderDue theo grace 60 phút và lần đổi giờ gần nhất; FE chỉ thu hẹp về hôm nay + 60 phút tới. */
function reminderState(row: StaffAppointment, now: number): ReminderState | null {
  if (row.status !== 'PENDING_CONFIRMATION' && row.status !== 'CONFIRMED') return null;
  if (row.reminderDue === false) return null;
  const start = new Date(row.appointmentDate).getTime();
  if (new Date(start).toDateString() !== new Date(now).toDateString()) return null;
  const diff = start - now;
  if (diff > REMINDER_WINDOW_MS) return null;
  return { minutesUntilStart: Math.round(diff / 60_000), overdue: diff <= 0 };
}

function reminderLabel(state: ReminderState): string {
  const minutes = Math.abs(state.minutesUntilStart);
  const amount = minutes < 1 ? 'dưới 1 phút' : `${minutes} phút`;
  return state.overdue ? `Trễ ${amount}` : `Còn ${amount}`;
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
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>('ALL');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  const [day, setDay] = useState('');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [cancelTarget, setCancelTarget] = useState<StaffAppointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [noShowTarget, setNoShowTarget] = useState<StaffAppointment | null>(null);
  const [noShowReason, setNoShowReason] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState<StaffAppointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(defaultDate());
  const [rescheduleSlot, setRescheduleSlot] = useState(DEFAULT_SLOT);
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const [remindTarget, setRemindTarget] = useState<StaffAppointment | null>(null);
  const [remindChannel, setRemindChannel] = useState<StaffReminderChannel>('PHONE');
  const [remindResult, setRemindResult] = useState<StaffReminderResult>('CONFIRMED');
  const [remindNote, setRemindNote] = useState('');
  const [vehicleDraftOpen, setVehicleDraftOpen] = useState(false);
  const [vehicleDraft, setVehicleDraft] = useState(EMPTY_VEHICLE_DRAFT);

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

  const packagesQuery = useQuery({
    queryKey: ['staff-maintenance-packages'],
    queryFn: () => listStaffMaintenancePackages(),
    enabled: createOpen,
    retry: false,
  });
  const { catalog: inspectionCatalog, isPending: catalogPending, isError: catalogError } =
    useInspectionCatalog();
  const availableInspectionPackages = useMemo(
    () => activeInspectionPackages(inspectionCatalog),
    [inspectionCatalog],
  );

  const autoCustomerRef = useRef<string | null>(null);

  useEffect(() => {
    const vehicle = vehicleQuery.data;
    if (!vehicle?.customerId) return;
    const ownerId = vehicle.customerId;
    setForm((current) => {
      if (current.customerId && current.customerId !== autoCustomerRef.current) return current;
      autoCustomerRef.current = ownerId;
      return {
        ...current,
        customerId: ownerId,
        customerName: vehicle.customerName ?? '',
        customerPhone: vehicle.customerPhone ?? '',
      };
    });
  }, [vehicleQuery.data]);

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
        const matchStatus =
          filter === 'ALL'
            ? true
            : filter === 'NEEDS_REMINDER'
              ? Boolean(reminderState(row, now))
              : row.status === filter;
        const matchDay = !day || row.appointmentDate.slice(0, 10) === day;
        const matchService = matchesServiceFilter(row, serviceFilter);
        const text =
          `${row.appointmentCode ?? ''} ${row.id} ${row.vin} ${row.licensePlate ?? ''} ${row.customerId} ${row.customerName ?? ''} ${row.customerPhone ?? ''} ${row.vehicleModel ?? ''} ${row.note ?? ''} ${row.requestMode ?? ''} ${row.inspectionPackageCode ?? ''} ${(row.inspectionSystemCodes ?? []).join(' ')}`.toLowerCase();
        return matchStatus && matchService && matchDay && text.includes(search.toLowerCase());
      }),
    [sorted, filter, serviceFilter, day, search, now],
  );

  const pagination = useClientPagination(visible, {
    resetKey: `${filter}|${serviceFilter}|${day}|${search}`,
  });

  const reminderRows = useMemo(
    () =>
      sorted.flatMap((row) => {
        const state = reminderState(row, now);
        return state ? [{ row, state }] : [];
      }),
    [sorted, now],
  );
  const reminderCount = reminderRows.length;
  const reminderOverdueCount = reminderRows.filter((item) => item.state.overdue).length;
  const reminderUpcomingCount = reminderCount - reminderOverdueCount;
  const reminderUnconfirmedCount = reminderRows.filter(
    (item) => item.row.status === 'PENDING_CONFIRMATION',
  ).length;

  const flashMessage = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3500);
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
    if (selectedId) queryClient.invalidateQueries({ queryKey: ['staff-appointment-history', selectedId] });
  };

  const historyQuery = useQuery({
    queryKey: ['staff-appointment-history', selectedId],
    queryFn: () => getStaffAppointmentHistory(selectedId!),
    enabled: Boolean(selectedId),
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateStaffAppointmentPayload) => createStaffAppointment(payload),
    onSuccess: (appointment) => {
      refresh();
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      setVehicleDraftOpen(false);
      setVehicleDraft(EMPTY_VEHICLE_DRAFT);
      autoCustomerRef.current = null;
      flashMessage(
        `Đã tạo & xác nhận lịch ${appointment.appointmentCode ?? appointment.id} cho VIN ${appointment.vin}.`,
      );
    },
  });

  const remindMutation = useMutation({
    mutationFn: (target: StaffAppointment) =>
      remindStaffAppointment(target.id, {
        channel: remindChannel,
        result: remindResult,
        ...(remindNote.trim() ? { note: remindNote.trim() } : {}),
      }),
    onSuccess: (updated) => {
      refresh();
      setRemindTarget(null);
      setRemindNote('');
      flashMessage(
        `Đã ghi nhận nhắc lịch ${formatTime(updated.appointmentDate)} · ${REMINDER_RESULT_LABEL[remindResult]}.`,
      );
    },
  });

  const openRemind = (target: StaffAppointment) => {
    remindMutation.reset();
    setRemindChannel('PHONE');
    setRemindResult('CONFIRMED');
    setRemindNote('');
    setRemindTarget(target);
  };

  const vehicleCreateMutation = useMutation({
    mutationFn: () =>
      createStaffCustomerVehicle({
        vin: normalizedVin,
        customerId: form.customerId.trim(),
        licensePlate: vehicleDraft.licensePlate.trim().toUpperCase(),
        brand: vehicleDraft.brand.trim(),
        model: vehicleDraft.model.trim(),
        modelCode: vehicleDraft.modelCode,
        productionYear: Number(vehicleDraft.productionYear),
        currentMileage: Number(vehicleDraft.currentMileage),
        ...(vehicleDraft.variant.trim() ? { variant: vehicleDraft.variant.trim() } : {}),
        ...(vehicleDraft.color.trim() ? { color: vehicleDraft.color.trim() } : {}),
        ...(form.customerName.trim() ? { customerName: form.customerName.trim() } : {}),
        ...(form.customerPhone.trim() ? { customerPhone: form.customerPhone.trim() } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff-vehicle', normalizedVin] });
      queryClient.invalidateQueries({ queryKey: ['staff-appointment-availability'] });
      queryClient.invalidateQueries({ queryKey: ['staff-appointment-day-availability'] });
      setVehicleDraftOpen(false);
      setVehicleDraft(EMPTY_VEHICLE_DRAFT);
      flashMessage(`Đã tạo hồ sơ xe ${normalizedVin}.`);
    },
  });

  const canCreateVehicle =
    customerIdValid &&
    vehicleDraft.licensePlate.trim().length > 0 &&
    vehicleDraft.brand.trim().length > 0 &&
    vehicleDraft.model.trim().length > 0 &&
    Number(vehicleDraft.productionYear) >= 1900 &&
    Number(vehicleDraft.currentMileage) >= 0;

  const confirmMutation = useMutation({
    mutationFn: (appointment: StaffAppointment) => confirmStaffAppointment(appointment.id),
    onSuccess: (appointment) => {
      refresh();
      flashMessage(`Đã xác nhận lịch ${appointment.appointmentCode ?? appointment.id}.`);
    },
  });

  const arrivedMutation = useMutation({
    mutationFn: (appointment: StaffAppointment) => markStaffAppointmentArrived(appointment.id),
    onSuccess: (appointment) => {
      refresh();
      flashMessage(`Đã ghi nhận xe ${appointment.vin} đến xưởng.`);
    },
  });

  const noShowMutation = useMutation({
    mutationFn: (input: { id: string; reason: string }) => markStaffAppointmentNoShow(input.id, input.reason),
    onSuccess: (appointment) => {
      refresh();
      setNoShowTarget(null);
      flashMessage(`Đã đánh dấu ${appointment.appointmentCode ?? appointment.id} là không đến.`);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (input: { id: string; reason?: string }) => cancelStaffAppointment(input.id, input.reason),
    onSuccess: (appointment) => {
      refresh();
      setCancelTarget(null);
      flashMessage(`Đã huỷ ${appointment.appointmentCode ?? appointment.id}; slot đã được giải phóng.`);
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: (input: { id: string; appointmentDate: string; reason?: string }) =>
      rescheduleStaffAppointment(input.id, input.appointmentDate, input.reason),
    onSuccess: (appointment) => {
      refresh();
      setRescheduleTarget(null);
      flashMessage(
        `Đã đổi ${appointment.appointmentCode ?? appointment.id} sang ${formatDateTime(appointment.appointmentDate)}.`,
      );
    },
  });

  const rescheduleAt =
    rescheduleDate && rescheduleSlot ? `${rescheduleDate}T${slotStartTime(rescheduleSlot)}:00` : '';
  const canReschedule = Boolean(rescheduleAt) && new Date(rescheduleAt).getTime() > Date.now();

  const rescheduleAvailability = useQuery({
    queryKey: [
      'staff-appointment-availability',
      rescheduleTarget?.vin ?? '',
      rescheduleTarget?.customerId ?? '',
      rescheduleAt,
    ],
    queryFn: () =>
      checkStaffAppointmentAvailability({
        vin: rescheduleTarget!.vin,
        customerId: rescheduleTarget!.customerId,
        appointmentDate: rescheduleAt,
      }),
    enabled: Boolean(rescheduleTarget) && canReschedule,
    retry: false,
  });

  const rescheduleDayAvailability = useQuery({
    queryKey: [
      'staff-appointment-day-availability',
      'reschedule',
      rescheduleTarget?.vin ?? '',
      rescheduleTarget?.customerId ?? '',
      rescheduleDate,
    ],
    queryFn: () =>
      checkStaffAppointmentDayAvailability({
        vin: rescheduleTarget!.vin,
        customerId: rescheduleTarget!.customerId,
        date: rescheduleDate,
      }),
    enabled: Boolean(rescheduleTarget) && Boolean(rescheduleDate),
    retry: false,
  });

  const rescheduleDaySlots = useMemo(
    () => withSelectedSlot(daySlotLabels(rescheduleDayAvailability.data), rescheduleSlot),
    [rescheduleDayAvailability.data, rescheduleSlot],
  );
  const rescheduleSlotOptions = rescheduleDayAvailability.data
    ? rescheduleDaySlots
    : withSelectedSlot(TIME_SLOTS, rescheduleSlot);

  useEffect(() => {
    if (!rescheduleTarget || !rescheduleDayAvailability.data) return;
    const open = daySlotLabels(rescheduleDayAvailability.data);
    const match = open.find((slot) => slotStartTime(slot) === slotStartTime(rescheduleSlot));
    if (match && match !== rescheduleSlot) setRescheduleSlot(match);
  }, [rescheduleDayAvailability.data, rescheduleTarget, rescheduleSlot]);

  const openReschedule = (appointment: StaffAppointment) => {
    rescheduleMutation.reset();
    const isFuture = new Date(appointment.appointmentDate).getTime() > Date.now();
    const start = appointment.appointmentDate.slice(11, 16);
    setRescheduleDate(isFuture ? appointment.appointmentDate.slice(0, 10) : defaultDate());
    setRescheduleSlot(isFuture ? slotLabelFromStart(start) : DEFAULT_SLOT);
    setRescheduleReason('');
    setRescheduleTarget(appointment);
  };

  const submitReschedule = () => {
    if (!rescheduleTarget || !canReschedule) return;
    rescheduleMutation.mutate({
      id: rescheduleTarget.id,
      appointmentDate: rescheduleAt,
      reason: rescheduleReason,
    });
  };

  const scheduledAt =
    form.scheduleDate && form.timeSlot
      ? `${form.scheduleDate}T${slotStartTime(form.timeSlot)}:00`
      : '';

  const createItems =
    form.serviceChoice === 'PERIODIC_MAINTENANCE' && form.packageCode
      ? [{ type: 'MAINTENANCE_PACKAGE', code: form.packageCode }]
      : undefined;

  const createAvailability = useQuery({
    queryKey: [
      'staff-appointment-availability',
      normalizedVin,
      form.customerId.trim(),
      scheduledAt,
      form.packageCode,
    ],
    queryFn: () =>
      checkStaffAppointmentAvailability({
        vin: normalizedVin,
        customerId: form.customerId.trim(),
        appointmentDate: scheduledAt,
        ...(createItems ? { items: createItems } : {}),
      }),
    enabled:
      createOpen &&
      customerIdValid &&
      normalizedVin.length === 17 &&
      Boolean(scheduledAt) &&
      new Date(scheduledAt).getTime() > Date.now(),
    retry: false,
  });

  const createDayAvailability = useQuery({
    queryKey: [
      'staff-appointment-day-availability',
      normalizedVin,
      form.customerId.trim(),
      form.scheduleDate,
      form.packageCode,
    ],
    queryFn: () =>
      checkStaffAppointmentDayAvailability({
        vin: normalizedVin,
        ...(form.customerId.trim() ? { customerId: form.customerId.trim() } : {}),
        date: form.scheduleDate,
        ...(createItems ? { items: createItems } : {}),
      }),
    enabled:
      createOpen && customerIdValid && normalizedVin.length === 17 && Boolean(form.scheduleDate),
    retry: false,
  });

  const dayOpenSlots = useMemo(
    () => daySlotLabels(createDayAvailability.data),
    [createDayAvailability.data],
  );
  const createSlotOptions = createDayAvailability.data
    ? withSelectedSlot(dayOpenSlots, form.timeSlot)
    : withSelectedSlot(TIME_SLOTS, form.timeSlot);

  useEffect(() => {
    if (!createOpen || !createDayAvailability.data || dayOpenSlots.length === 0) return;
    setForm((current) => {
      if (dayOpenSlots.includes(current.timeSlot)) return current;
      const sameStart = dayOpenSlots.find(
        (slot) => slotStartTime(slot) === slotStartTime(current.timeSlot),
      );
      if (sameStart) return { ...current, timeSlot: sameStart };
      if (!current.timeSlot || current.timeSlot === DEFAULT_SLOT) {
        return { ...current, timeSlot: dayOpenSlots[0] };
      }
      return current;
    });
  }, [createOpen, createDayAvailability.data, dayOpenSlots]);

  const createSlotBlocked =
    createAvailability.data?.status === 'FULL' || createAvailability.data?.status === 'UNAVAILABLE';

  // "Kiểm tra theo gói": khách chọn gói + hệ thống cần kiểm tra; có sửa chữa hay
  // không chỉ quyết định sau khi có kết quả kiểm tra (không hỏi lúc đặt lịch).
  const isInspectionPackage = form.serviceChoice === 'INSPECTION_PACKAGE';
  const selectedInspectionPackage = inspectionPackageOf(form.inspectionPackageCode, inspectionCatalog);
  const inspectionSystemsRequired =
    isInspectionPackage && selectedInspectionPackage?.systemSelection === 'CHOOSE_MULTIPLE';
  const inspectionSelectedCodes = useMemo(
    () =>
      selectedInspectionPackage && form.inspectionSystems.length > 0
        ? form.inspectionSystems.filter((code) => inspectionCatalog.groupByCode.has(code))
        : [],
    [form.inspectionSystems, inspectionCatalog, selectedInspectionPackage],
  );
  const inspectionSystemCountValue = selectedInspectionPackage
    ? inspectionSystemCount(selectedInspectionPackage, form.inspectionSystems, inspectionCatalog)
    : 0;
  const inspectionSystemsPayload = useMemo(() => {
    if (!selectedInspectionPackage) return [];
    if (selectedInspectionPackage.systemSelection === 'ALL') {
      return inspectionCatalog.groups.map((group) => group.code);
    }
    return inspectionSelectedCodes;
  }, [inspectionCatalog.groups, inspectionSelectedCodes, selectedInspectionPackage]);
  const inspectionReady =
    !isInspectionPackage ||
    Boolean(
      selectedInspectionPackage &&
        inspectionScopeValid(selectedInspectionPackage, inspectionSystemCountValue) &&
        inspectionSystemsPayload.length > 0,
    );

  const canCreate =
    customerIdValid &&
    normalizedVin.length === 17 &&
    Boolean(scheduledAt) &&
    new Date(scheduledAt).getTime() > Date.now() &&
    !createSlotBlocked &&
    inspectionReady;

  const submitCreate = () => {
    if (!canCreate) return;
    const noteText = form.note.trim();
    const serviceType: StaffServiceType = form.serviceChoice;
    createMutation.mutate({
      vin: normalizedVin,
      customerId: form.customerId.trim(),
      appointmentDate: scheduledAt,
      serviceType,
      ...(form.plate.trim() || vehicleQuery.data?.licensePlate
        ? { licensePlate: form.plate.trim() || vehicleQuery.data?.licensePlate || undefined }
        : {}),
      ...(form.mileageMilestone ? { mileageMilestone: Number(form.mileageMilestone) } : {}),
      ...(noteText ? { note: noteText } : {}),
      ...(createItems ? { items: createItems } : {}),
      ...(serviceType === 'GENERAL_REPAIR' ? { requestMode: form.requestMode } : {}),
      ...(isInspectionPackage && selectedInspectionPackage
        ? {
            inspectionPackageCode: selectedInspectionPackage.code,
            systemCodes: inspectionSystemsPayload,
          }
        : {}),
    });
  };

  const openCreate = () => {
    createMutation.reset();
    vehicleCreateMutation.reset();
    autoCustomerRef.current = null;
    setVehicleDraftOpen(false);
    setVehicleDraft(EMPTY_VEHICLE_DRAFT);
    setForm({ ...EMPTY_FORM, scheduleDate: defaultDate(), timeSlot: DEFAULT_SLOT });
    setCreateOpen(true);
  };

  const noShowAllowed = noShowTarget
    ? now >=
      new Date(noShowTarget.appointmentDate).getTime() +
        (noShowTarget.noShowGraceMinutes ?? 15) * 60_000
    : false;

  const pending = appointments.filter((row) => row.status === 'PENDING_CONFIRMATION').length;
  const confirmed = appointments.filter((row) => row.status === 'CONFIRMED').length;
  const arrivedToday = appointments.filter((row) => row.status === 'ARRIVED' && isToday(row.appointmentDate)).length;

  const canActOnReception = Boolean(
    selected && ['PENDING_CONFIRMATION', 'CONFIRMED', 'ARRIVED'].includes(selected.status),
  );
  const canScheduleOrCancel = Boolean(
    selected && ['PENDING_CONFIRMATION', 'CONFIRMED'].includes(selected.status),
  );
  const lastReminderText = selected?.lastRemindedAt
    ? `${formatDateTime(selected.lastRemindedAt)}${
        selected.lastRemindedBy ? ` · ${selected.lastRemindedBy}` : ''
      }${selected.lastReminderResult ? ` · ${REMINDER_RESULT_LABEL[selected.lastReminderResult as StaffReminderResult] ?? selected.lastReminderResult}` : ''}`
    : null;

  const availabilityBanner = (
    query: typeof createAvailability,
    capacityLabel: string,
  ) => {
    if (query.isPending) {
      return (
        <p className="rounded-lg bg-mist px-3 py-2 text-[11px] text-muted">
          Đang kiểm tra khung giờ…
        </p>
      );
    }
    if (query.isError) {
      return (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
          {describeWorkshopError(query.error, 'Không kiểm tra được khung giờ.')}
        </p>
      );
    }
    if (!query.data) return null;
    const data = query.data;
    const reasonText = data.reason ? AVAILABILITY_REASON[data.reason] ?? data.reason : null;
    if (data.status === 'AVAILABLE') {
      return (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          {capacityLabel} còn trống ({data.capacity - data.occupiedCapacity}/{data.capacity} khoang) · dự kiến{' '}
          {durationLabel(data.estimatedDurationMinutes)}.
        </p>
      );
    }
    return (
      <p
        className={cn(
          'rounded-lg border px-3 py-2 text-[11px] font-semibold',
          data.status === 'FULL'
            ? 'border-amber-200 bg-amber-50 text-amber-800'
            : 'border-red-200 bg-red-50 text-red-700',
        )}
      >
        {reasonText ?? (data.status === 'FULL' ? 'Khung giờ đã đủ công suất.' : 'Khung giờ không khả dụng.')}
      </p>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Lịch hẹn"
        sub="Khách tự đặt sẽ chờ xác nhận; cố vấn duyệt, đổi giờ, đánh dấu đến hoặc không đến."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {pending} lịch chờ xác nhận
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

      {reminderCount > 0 ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-red-500 text-white">
                <BellRing size={14} />
              </span>
              <div>
                <p className="text-[13px] font-extrabold text-red-800">
                  {reminderCount} lịch cần nhắc khách hôm nay
                </p>
                <p className="mt-0.5 text-[11px] text-red-700">
                  {reminderUpcomingCount} lịch sắp đến giờ (trong 60 phút), {reminderOverdueCount} lịch đã
                  qua giờ hẹn mà chưa thấy xe
                  {reminderUnconfirmedCount > 0
                    ? ` · trong đó ${reminderUnconfirmedCount} lịch chưa xác nhận`
                    : ''}
                  .
                </p>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={() => setFilter('NEEDS_REMINDER')}>
              Xem {reminderCount} lịch
            </Button>
          </div>
          <ul className="mt-3 grid gap-1.5">
            {reminderRows.slice(0, 3).map(({ row, state }) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10.5px] font-extrabold whitespace-nowrap tabular-nums',
                      state.overdue ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800',
                    )}
                  >
                    {reminderLabel(state)}
                  </span>
                  <span className="text-[11.5px] font-bold text-ink tabular-nums">
                    {formatTime(row.appointmentDate)}
                  </span>
                  <span className="truncate text-[11.5px] text-ink-3">
                    {row.customerName ?? `Khách ${row.customerId.slice(0, 8)}`} · {row.vin}
                  </span>
                  {row.status === 'PENDING_CONFIRMATION' ? (
                    <Badge tone="warn">Chưa xác nhận</Badge>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  {row.customerPhone ? (
                    <a
                      href={`tel:${row.customerPhone}`}
                      className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-bold text-ink tabular-nums hover:border-ink/30"
                    >
                      <PhoneCall size={12} /> {row.customerPhone}
                    </a>
                  ) : null}
                  <Button size="sm" variant="outline" onClick={() => openRemind(row)}>
                    <BellRing size={12} /> Ghi nhắc
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedId(row.id)}>
                    Mở lịch
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {reminderCount > 3 ? (
            <p className="mt-2 text-[10.5px] font-semibold text-red-700">
              … và {reminderCount - 3} lịch khác trong tab “Cần nhắc”.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'Chờ xác nhận', value: pending, hint: 'Lịch khách tự đặt' },
          { label: 'Đã xác nhận', value: confirmed, hint: 'Chờ xe đến / tiếp nhận' },
          { label: 'Đã đến hôm nay', value: arrivedToday, hint: 'Xe đã vào xưởng' },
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

      <FilterBar className="gap-2.5">
        <div className="flex w-full flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Tìm mã lịch, VIN, biển số, khách…"
            className="w-full min-w-44 flex-1 sm:max-w-80"
          />
          <div className="w-44">
            <Select
              value={serviceFilter}
              onChange={(event) => setServiceFilter(event.target.value as ServiceFilter)}
              aria-label="Lọc theo dịch vụ"
            >
              {SERVICE_FILTERS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-40">
            <DatePicker
              value={day}
              onChange={setDay}
              ariaLabel="Lọc theo ngày"
              clearable
            />
          </div>
          {day || filter !== 'ALL' || serviceFilter !== 'ALL' || search ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDay('');
                setFilter('ALL');
                setServiceFilter('ALL');
                setSearch('');
              }}
            >
              Bỏ lọc
            </Button>
          ) : null}
        </div>
        <div className="flex w-full items-center gap-2 border-t border-line/70 pt-2">
          <Segmented
            value={filter}
            onChange={setFilter}
            items={[
              { id: 'ALL', label: 'Tất cả', count: appointments.length },
              { id: 'NEEDS_REMINDER', label: 'Cần nhắc', count: reminderCount || undefined, tone: 'danger' },
              { id: 'PENDING_CONFIRMATION', label: 'Chờ xác nhận' },
              { id: 'CONFIRMED', label: 'Đã xác nhận' },
              { id: 'ARRIVED', label: 'Đã đến' },
              { id: 'NO_SHOW', label: 'Không đến' },
              { id: 'CANCELLED', label: 'Đã huỷ' },
            ]}
          />
        </div>
      </FilterBar>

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
            rows={pagination.pageItems}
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
                render: (row) => {
                  const state = reminderState(row, now);
                  return (
                    <div>
                      <p className="font-bold text-ink tabular-nums">{formatTime(row.appointmentDate)}</p>
                      <p className="text-[11px] text-muted">
                        {formatDate(row.appointmentDate)}
                        {row.estimatedDurationMinutes ? ` · ${durationLabel(row.estimatedDurationMinutes)}` : ''}
                      </p>
                      {row.lastRemindedAt ? (
                        <p className="mt-0.5 text-[10.5px] font-semibold text-emerald-700">
                          Đã nhắc {formatTime(row.lastRemindedAt)}
                          {row.reminderCount ? ` · ${row.reminderCount} lần` : ''}
                        </p>
                      ) : null}
                      {state ? (
                        <p
                          className={cn(
                            'mt-0.5 text-[10.5px] font-extrabold tabular-nums',
                            state.overdue ? 'text-red-600' : 'text-amber-700',
                          )}
                        >
                          {reminderLabel(state)}
                        </p>
                      ) : null}
                    </div>
                  );
                },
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
                header: 'Dịch vụ · Yêu cầu khách',
                render: (row) => (
                  <div className="max-w-[240px]">
                    <p className="text-[11.5px]">{serviceLabelOf(row, inspectionCatalog)}</p>
                    {noteBodyOf(row.note) ? (
                      <p
                        className="mt-0.5 line-clamp-2 text-[10.5px] text-muted"
                        title={noteBodyOf(row.note)}
                      >
                        “{noteBodyOf(row.note)}”
                      </p>
                    ) : null}
                  </div>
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
          <PaginationBar
            page={pagination.page}
            pageSize={pagination.pageSize}
            total={pagination.total}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            itemLabel="lịch hẹn"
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
              {canManage && selected.status === 'PENDING_CONFIRMATION' ? (
                <Button
                  onClick={() => confirmMutation.mutate(selected)}
                  disabled={confirmMutation.isPending}
                >
                  <UserCheck size={14} /> {confirmMutation.isPending ? 'Đang xác nhận…' : 'Xác nhận lịch'}
                </Button>
              ) : null}
              {canManage && ['PENDING_CONFIRMATION', 'CONFIRMED'].includes(selected.status) ? (
                <Button variant="outline" onClick={() => openRemind(selected)}>
                  <BellRing size={14} /> Ghi nhắc khách
                </Button>
              ) : null}
              {canManage && selected.status === 'CONFIRMED' ? (
                <Button
                  variant="outline"
                  onClick={() => arrivedMutation.mutate(selected)}
                  disabled={arrivedMutation.isPending}
                >
                  <UserCheck size={14} /> Xe đã đến
                </Button>
              ) : null}
              {canManage && selected.status === 'CONFIRMED' ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    noShowMutation.reset();
                    setNoShowReason('');
                    setNoShowTarget(selected);
                  }}
                >
                  <UserX size={14} /> Không đến
                </Button>
              ) : null}
              {canManage && canScheduleOrCancel ? (
                <Button variant="outline" onClick={() => openReschedule(selected)}>
                  <RefreshCcw size={14} /> Đổi lịch
                </Button>
              ) : null}
              {canManage && canActOnReception ? (
                <Button
                  onClick={() => {
                    setSelectedId(null);
                    navigate(`/staff/service/reception?appointmentId=${selected.id}`);
                  }}
                >
                  <ClipboardCheck size={14} /> Tiếp nhận xe
                </Button>
              ) : null}
              {canManage && canScheduleOrCancel ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    cancelMutation.reset();
                    setCancelReason('');
                    setCancelTarget(selected);
                  }}
                >
                  <XCircle size={14} /> Huỷ lịch
                </Button>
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

            {confirmMutation.error && confirmMutation.variables?.id === selected.id ? (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
                {describeWorkshopError(confirmMutation.error, 'Không xác nhận được lịch.')}
              </p>
            ) : null}
            {arrivedMutation.error && arrivedMutation.variables?.id === selected.id ? (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
                {describeWorkshopError(arrivedMutation.error, 'Không ghi nhận được xe đến.')}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-2 text-[11.5px]">
              {[
                ['Mã lịch', selected.appointmentCode ?? '—'],
                ['Thời gian', formatDateTime(selected.appointmentDate)],
                ['Thời lượng dự kiến', durationLabel(selected.estimatedDurationMinutes)],
                ['VIN', selected.vin],
                ['Dòng xe', selected.vehicleModel ?? '—'],
                ['Biển số', selected.licensePlate ?? '—'],
                ['Dịch vụ', serviceLabelOf(selected, inspectionCatalog)],
                ['Mốc km', selected.mileageMilestone ? `${selected.mileageMilestone} km` : '—'],
                ['Giờ vào xưởng', selected.checkedInAt ? formatDateTime(selected.checkedInAt) : '—'],
                ['Nhắc khách', lastReminderText ?? 'Chưa nhắc'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-line p-2.5">
                  <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                  <p className="mt-0.5 font-bold break-all text-ink">{value}</p>
                </div>
              ))}
            </div>

            {selected.lastRemindedAt ? (
              <p className="text-[10.5px] leading-relaxed text-muted">
                Lần nhắc gần nhất lưu trên BE{selected.reminderCount ? ` (${selected.reminderCount} lần)` : ''};
                trong 60 phút sau lần nhắc, nút ghi nhắc bị chặn để tránh trùng.
              </p>
            ) : null}

            {selected.items?.length ? (
              <div className="rounded-xl border border-line p-3">
                <p className="text-[10px] tracking-wide text-muted uppercase">Hạng mục khách chọn</p>
                <ul className="mt-1.5 grid gap-1">
                  {selected.items.map((item, index) => (
                    <li key={`${item.type}-${item.code ?? index}`} className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-ink">
                        {item.name ?? item.code ?? '—'}
                        <span className="ml-1.5 text-[10.5px] font-normal text-muted">
                          {ITEM_TYPE_LABEL[item.type] ?? item.type}
                        </span>
                      </span>
                      <span className="text-[10.5px] text-muted">{durationLabel(item.estimatedDurationMinutes)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="rounded-xl border border-line p-2.5 text-[11.5px]">
              <p className="text-[10px] tracking-wide text-muted uppercase">Khách hàng</p>
              <p className="mt-0.5 font-bold text-ink">
                {selected.customerName ?? 'Chưa có tên khách'}
                {selected.customerPhone ? ` · ${selected.customerPhone}` : ''}
              </p>
              <p className="mt-0.5 font-mono text-[10.5px] break-all text-muted select-all">{selected.customerId}</p>
            </div>

            <div className="rounded-xl bg-mist p-3">
              <p className="text-[10px] tracking-wide text-muted uppercase">Yêu cầu của khách</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-ink-3">
                {noteBodyOf(selected.note) || 'Khách không ghi chú thêm.'}
              </p>
            </div>

            <div className="rounded-xl border border-line p-3">
              <p className="flex items-center gap-1.5 text-[10px] tracking-wide text-muted uppercase">
                <History size={12} /> Lịch sử thay đổi
              </p>
              {historyQuery.isPending ? (
                <p className="mt-1.5 text-[11px] text-muted">Đang tải lịch sử…</p>
              ) : historyQuery.isError ? (
                <p className="mt-1.5 text-[11px] text-red-600">Không tải được lịch sử.</p>
              ) : (historyQuery.data ?? []).length === 0 ? (
                <p className="mt-1.5 text-[11px] text-muted">Chưa có bản ghi.</p>
              ) : (
                <ul className="mt-1.5 grid gap-2">
                  {(historyQuery.data ?? []).map((entry) => (
                    <li key={entry.id} className="text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {EVENT_LABEL[entry.eventType] ?? entry.eventType}
                          {entry.previousStatus && entry.newStatus && entry.previousStatus !== entry.newStatus
                            ? `: ${statusOf(entry.previousStatus).label} → ${statusOf(entry.newStatus).label}`
                            : ''}
                        </span>
                        <span className="shrink-0 text-[10.5px] text-muted">{formatDateTime(entry.changedAt)}</span>
                      </div>
                      {entry.previousScheduledTime &&
                      entry.newScheduledTime &&
                      entry.previousScheduledTime !== entry.newScheduledTime ? (
                        <p className="text-[10.5px] text-muted">
                          {formatDateTime(entry.previousScheduledTime)} → {formatDateTime(entry.newScheduledTime)}
                        </p>
                      ) : null}
                      {entry.reason ? <p className="text-[10.5px] text-muted">Lý do: {entry.reason}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Huỷ lịch hẹn"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              disabled={cancelMutation.isPending}
              onClick={() =>
                cancelTarget &&
                cancelMutation.mutate({ id: cancelTarget.id, reason: cancelReason.trim() || undefined })
              }
            >
              <XCircle size={14} /> {cancelMutation.isPending ? 'Đang huỷ…' : 'Xác nhận huỷ'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Huỷ lịch <span className="font-semibold">{cancelTarget?.appointmentCode ?? cancelTarget?.id}</span> của VIN{' '}
          <span className="font-mono font-semibold">{cancelTarget?.vin}</span>? Slot sẽ được giải phóng cho khách khác.
        </p>
        <Field label="Lý do (tuỳ chọn)" className="mt-3">
          <Textarea
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            placeholder="Khách bận, đổi sang tuần sau…"
          />
        </Field>
        {cancelMutation.error ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
            {describeWorkshopError(cancelMutation.error, 'Không huỷ được lịch, vui lòng thử lại.')}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(noShowTarget)}
        onClose={() => setNoShowTarget(null)}
        title="Đánh dấu khách không đến"
        footer={
          <>
            <Button variant="outline" onClick={() => setNoShowTarget(null)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              disabled={!noShowAllowed || !noShowReason.trim() || noShowMutation.isPending}
              onClick={() =>
                noShowTarget &&
                noShowMutation.mutate({ id: noShowTarget.id, reason: noShowReason.trim() })
              }
            >
              <UserX size={14} /> {noShowMutation.isPending ? 'Đang lưu…' : 'Xác nhận NO_SHOW'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Lịch <span className="font-semibold">{noShowTarget?.appointmentCode ?? noShowTarget?.id}</span> của VIN{' '}
          <span className="font-mono">{noShowTarget?.vin}</span>
          {noShowTarget ? ` lúc ${formatDateTime(noShowTarget.appointmentDate)}` : ''}. BE chỉ cho đánh dấu sau giờ hẹn
          ít nhất {noShowTarget?.noShowGraceMinutes ?? 15} phút.
        </p>
        {!noShowAllowed ? (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
            Chưa đủ {noShowTarget?.noShowGraceMinutes ?? 15} phút kể từ giờ hẹn — chưa thể đánh dấu không đến.
          </p>
        ) : null}
        <Field label="Lý do" required className="mt-3" hint="Bắt buộc — BE lưu vào lịch sử lịch hẹn.">
          <Textarea
            value={noShowReason}
            onChange={(event) => setNoShowReason(event.target.value)}
            placeholder="Khách không đến, không nghe máy sau 2 lần gọi…"
          />
        </Field>
        {noShowMutation.error ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
            {describeWorkshopError(noShowMutation.error, 'Không đánh dấu được, vui lòng thử lại.')}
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
            <DatePicker
              value={rescheduleDate}
              min={toDateValue(new Date())}
              onChange={setRescheduleDate}
              ariaLabel="Ngày mới"
            />
          </Field>
          <Field
            label="Khung giờ"
            required
            hint={
              rescheduleDayAvailability.isPending
                ? 'Đang tải khung giờ còn trống…'
                : 'Khung giờ lấy trực tiếp từ lịch trống của BE.'
            }
          >
            <TimeSlotPicker
              value={rescheduleSlot}
              onChange={setRescheduleSlot}
              slots={rescheduleSlotOptions}
            />
          </Field>
          <Field label="Lý do (tuỳ chọn)">
            <Input
              value={rescheduleReason}
              onChange={(event) => setRescheduleReason(event.target.value)}
              placeholder="Khách xin đổi giờ…"
            />
          </Field>
        </div>
        {!canReschedule ? (
          <p className="mt-2 text-[10.5px] font-semibold text-amber-700">Thời gian mới phải ở tương lai.</p>
        ) : (
          <div className="mt-2">{availabilityBanner(rescheduleAvailability, 'Khung giờ mới')}</div>
        )}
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
        width="lg"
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
        <div className="grid gap-4 sm:grid-cols-2">
          <CustomerPicker
            className="sm:col-span-2"
            hint="Tìm theo SĐT/tên hoặc tạo khách mới. Tự điền khi tra VIN ra chủ xe."
            value={{
              customerId: form.customerId,
              fullName: form.customerName,
              phone: form.customerPhone,
            }}
            onChange={(customer) =>
              setForm((current) => ({
                ...current,
                customerId: customer.customerId,
                customerName: customer.fullName ?? '',
                customerPhone: customer.phone ?? '',
              }))
            }
          />
          <Field label="VIN" required hint="17 ký tự, phải có trong hồ sơ xe của xưởng">
            <Input
              value={form.vin}
              onChange={(event) => {
                const vin = event.target.value.toUpperCase();
                setForm((current) => ({
                  ...current,
                  vin,
                  ...(current.customerId && current.customerId === autoCustomerRef.current
                    ? { customerId: '', customerName: '', customerPhone: '' }
                    : {}),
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
                <div className="grid gap-2">
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                    {describeWorkshopError(vehicleQuery.error, 'VIN chưa có trong hồ sơ xe của xưởng.')}
                  </p>
                  {customerIdValid ? (
                    <div className="rounded-xl border border-line p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11.5px] font-bold text-ink">
                          Chưa có hồ sơ xe cho VIN này
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            vehicleCreateMutation.reset();
                            setVehicleDraftOpen((current) => !current);
                          }}
                        >
                          <CarFront size={13} />
                          {vehicleDraftOpen ? 'Thu gọn' : 'Tạo hồ sơ xe'}
                        </Button>
                      </div>
                      {vehicleDraftOpen ? (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <Field label="Biển số" required>
                            <Input
                              value={vehicleDraft.licensePlate}
                              onChange={(event) =>
                                setVehicleDraft({
                                  ...vehicleDraft,
                                  licensePlate: event.target.value.toUpperCase(),
                                })
                              }
                              placeholder="60A-123.45"
                            />
                          </Field>
                          <Field label="Mã model" required>
                            <Select
                              value={vehicleDraft.modelCode}
                              onChange={(event) =>
                                setVehicleDraft({ ...vehicleDraft, modelCode: event.target.value })
                              }
                            >
                              {SUPPORTED_MODEL_CODES.map((code) => (
                                <option key={code} value={code}>
                                  {code}
                                </option>
                              ))}
                            </Select>
                          </Field>
                          <Field label="Hãng" required>
                            <Input
                              value={vehicleDraft.brand}
                              onChange={(event) =>
                                setVehicleDraft({ ...vehicleDraft, brand: event.target.value })
                              }
                              placeholder="Toyota"
                            />
                          </Field>
                          <Field label="Dòng xe" required>
                            <Input
                              value={vehicleDraft.model}
                              onChange={(event) =>
                                setVehicleDraft({ ...vehicleDraft, model: event.target.value })
                              }
                              placeholder="Corolla Cross"
                            />
                          </Field>
                          <Field label="Năm sản xuất" required>
                            <Input
                              value={vehicleDraft.productionYear}
                              onChange={(event) =>
                                setVehicleDraft({ ...vehicleDraft, productionYear: event.target.value })
                              }
                              inputMode="numeric"
                              placeholder="2022"
                            />
                          </Field>
                          <Field label="Số km hiện tại" required>
                            <Input
                              value={vehicleDraft.currentMileage}
                              onChange={(event) =>
                                setVehicleDraft({ ...vehicleDraft, currentMileage: event.target.value })
                              }
                              inputMode="numeric"
                              placeholder="25000"
                            />
                          </Field>
                          <Field label="Phiên bản (tuỳ chọn)">
                            <Input
                              value={vehicleDraft.variant}
                              onChange={(event) =>
                                setVehicleDraft({ ...vehicleDraft, variant: event.target.value })
                              }
                            />
                          </Field>
                          <Field label="Màu (tuỳ chọn)">
                            <Input
                              value={vehicleDraft.color}
                              onChange={(event) =>
                                setVehicleDraft({ ...vehicleDraft, color: event.target.value })
                              }
                            />
                          </Field>
                          <div className="flex items-center gap-2 sm:col-span-2">
                            <Button
                              size="sm"
                              onClick={() => vehicleCreateMutation.mutate()}
                              disabled={!canCreateVehicle || vehicleCreateMutation.isPending}
                            >
                              {vehicleCreateMutation.isPending ? 'Đang tạo…' : 'Lưu hồ sơ xe'}
                            </Button>
                            <p className="text-[10.5px] text-muted">
                              Gắn VIN vào khách đã chọn để đặt lịch hộ.
                            </p>
                          </div>
                          {vehicleCreateMutation.error ? (
                            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700 sm:col-span-2">
                              {vehicleCreateMutation.error instanceof ApiError &&
                              vehicleCreateMutation.error.status === 409 &&
                              /VIN/i.test(vehicleCreateMutation.error.message)
                                ? 'VIN này đã có hồ sơ xe ở khách khác hoặc hồ sơ cũ. Kiểm tra lại ô VIN thay vì tạo trùng.'
                                : describeWorkshopError(
                                    vehicleCreateMutation.error,
                                    'Không tạo được hồ sơ xe.',
                                  )}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-[10.5px] text-muted">
                      Chọn khách hàng trước, sau đó có thể tạo hồ sơ xe ngay tại đây.
                    </p>
                  )}
                </div>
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
              value={form.serviceChoice}
              onChange={(event) => {
                const nextChoice = event.target.value as ServiceChoice;
                setForm({
                  ...form,
                  serviceChoice: nextChoice,
                  packageCode: nextChoice === 'PERIODIC_MAINTENANCE' ? form.packageCode : '',
                  ...(nextChoice === 'INSPECTION_PACKAGE'
                    ? {}
                    : { inspectionPackageCode: '', inspectionSystems: [] }),
                });
              }}
            >
              {SERVICE_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </Field>
          {form.serviceChoice === 'GENERAL_REPAIR' ? (
            <Field
              label="Hình thức xử lý"
              required
              hint="BE bắt buộc requestMode cho dịch vụ sửa chữa chung."
            >
              <Select
                value={form.requestMode}
                onChange={(event) =>
                  setForm({
                    ...form,
                    requestMode: event.target.value as StaffAppointmentRequestMode,
                  })
                }
              >
                <option value="INSPECTION">{REQUEST_MODE_LABEL.INSPECTION}</option>
                <option value="REPAIR_ON_REQUEST">{REQUEST_MODE_LABEL.REPAIR_ON_REQUEST}</option>
              </Select>
            </Field>
          ) : null}
          {isInspectionPackage ? (
            <>
              <Field
                label="Gói kiểm tra"
                required
                hint="Gói quyết định phạm vi kiểm tra và phí kiểm tra; có sửa hay không sẽ chốt sau khi có kết quả."
              >
                <Select
                  value={form.inspectionPackageCode}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      inspectionPackageCode: event.target.value,
                      inspectionSystems: [],
                    })
                  }
                >
                  <option value="">
                    {catalogPending ? 'Đang tải gói kiểm tra…' : 'Chọn gói kiểm tra…'}
                  </option>
                  {availableInspectionPackages.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name} · {item.price.toLocaleString('vi-VN')} đ · {durationLabel(item.durationMinutes)}
                    </option>
                  ))}
                </Select>
              </Field>
              {catalogError ? (
                <p className="text-[10.5px] font-semibold text-amber-700 sm:col-span-2">
                  Không tải được danh mục gói kiểm tra từ BE.
                </p>
              ) : null}
              {selectedInspectionPackage ? (
                <div className="rounded-xl border border-line bg-mist/50 p-3 text-[11px] leading-relaxed text-ink-3 sm:col-span-2">
                  <p className="font-bold text-ink">
                    {selectedInspectionPackage.name} ·{' '}
                    {inspectionPriceFor(
                      selectedInspectionPackage,
                      Math.max(1, inspectionSystemCountValue),
                    ).toLocaleString('vi-VN')}{' '}
                    đ · {durationLabel(selectedInspectionPackage.durationMinutes)}
                    {selectedInspectionPackage.deepScan ? ' · có đọc lỗi/đo dữ liệu' : ''}
                  </p>
                  <p className="mt-0.5">{selectedInspectionPackage.summary}</p>
                  <p className="mt-1 text-[10.5px] font-semibold text-emerald-700">
                    Nếu khách đồng ý sửa sau khi kiểm tra:{' '}
                    {describeInspectionDiscount(selectedInspectionPackage.repairDiscount)}.
                  </p>
                </div>
              ) : null}
              {inspectionSystemsRequired ? (
                <div className="rounded-xl border border-line p-3 sm:col-span-2">
                  <p className="text-[11px] font-bold text-ink">
                    Hệ thống cần kiểm tra <span className="text-red-600">*</span>
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-muted">
                    Chọn tối thiểu {selectedInspectionPackage?.minSystems ?? 1} hệ thống khách quan tâm.
                  </p>
                  <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                    {inspectionCatalog.groups.map((group) => {
                      const checked = form.inspectionSystems.includes(group.code);
                      return (
                        <label
                          key={group.code}
                          className={cn(
                            'flex cursor-pointer items-start gap-2 rounded-lg border px-2 py-1.5 text-[11px] transition-colors',
                            checked ? 'border-ink bg-white font-bold text-ink' : 'border-line bg-white text-ink-3',
                          )}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={checked}
                            onChange={(event) =>
                              setForm({
                                ...form,
                                inspectionSystems: event.target.checked
                                  ? [...form.inspectionSystems, group.code]
                                  : form.inspectionSystems.filter((code) => code !== group.code),
                              })
                            }
                          />
                          <span className="min-w-0">
                            <span className="block">{group.name}</span>
                            <span className="block text-[9.5px] font-normal text-muted">{group.summary}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {form.inspectionSystems.length > 0 &&
                  form.inspectionSystems.length < (selectedInspectionPackage?.minSystems ?? 1) ? (
                    <p className="mt-2 text-[10.5px] font-semibold text-amber-700">
                      Cần chọn thêm{' '}
                      {(selectedInspectionPackage?.minSystems ?? 1) - form.inspectionSystems.length} hệ thống.
                    </p>
                  ) : null}
                </div>
              ) : selectedInspectionPackage?.systemSelection === 'ALL' ? (
                <p className="text-[10.5px] text-muted sm:col-span-2">
                  Gói kiểm tra toàn bộ {inspectionCatalog.groups.length} hệ thống đang hoạt động.
                </p>
              ) : null}
            </>
          ) : null}
          {form.serviceChoice === 'PERIODIC_MAINTENANCE' ? (
            <Field label="Gói bảo dưỡng (tuỳ chọn)" hint="Gói sẽ được chuyển sang phiếu tiếp nhận">
              <Select
                value={form.packageCode}
                onChange={(event) => setForm({ ...form, packageCode: event.target.value })}
              >
                <option value="">Không chọn gói</option>
                {(packagesQuery.data ?? [])
                  .filter((item) => item.active)
                  .sort((a, b) => a.mileageMilestone - b.mileageMilestone)
                  .map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name} · {item.mileageMilestone.toLocaleString('vi-VN')} km
                    </option>
                  ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Mốc km (tuỳ chọn)">
            <Input
              value={form.mileageMilestone}
              onChange={(event) => setForm({ ...form, mileageMilestone: event.target.value })}
              inputMode="numeric"
              placeholder="10000"
            />
          </Field>
          <Field label="Ngày hẹn" required className="sm:col-span-2" hint="Múi giờ Việt Nam">
            <DatePicker
              value={form.scheduleDate}
              min={toDateValue(new Date())}
              onChange={(value) => setForm({ ...form, scheduleDate: value })}
              ariaLabel="Ngày hẹn"
              className="max-w-[220px]"
            />
          </Field>
          {form.scheduleDate ? (
            <div className="-mt-1 flex flex-wrap items-center gap-1.5 sm:col-span-2">
              <span className="text-[10.5px] font-semibold text-muted">
                {createDayAvailability.isPending ? 'Đang xem chỗ trống cả ngày…' : 'Giờ còn trống hôm này:'}
              </span>
              {createDayAvailability.isError ? (
                <span className="text-[10.5px] font-semibold text-amber-700">
                  Không tải được gợi ý giờ.
                </span>
              ) : createDayAvailability.data && dayOpenSlots.length === 0 ? (
                <span className="text-[10.5px] font-semibold text-red-600">Ngày này đã kín lịch.</span>
              ) : (
                dayOpenSlots.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setForm({ ...form, timeSlot: slot })}
                    title={slot}
                    className={cn(
                      'rounded-lg border px-2 py-1 text-[10.5px] font-bold transition-colors',
                      form.timeSlot === slot
                        ? 'border-ink bg-ink text-white'
                        : 'border-line hover:border-ink/30',
                    )}
                  >
                    {slot.split(' – ')[0]}
                  </button>
                ))
              )}
            </div>
          ) : null}
          <Field
            label="Khung giờ"
            required
            className="sm:col-span-2"
            hint={
              createDayAvailability.data
                ? 'Khung giờ lấy trực tiếp từ lịch trống của BE.'
                : 'T2–T7, 08:00–17:30, mỗi khung 30 phút; Chủ nhật và ngày lễ nghỉ.'
            }
          >
            <TimeSlotPicker
              value={form.timeSlot}
              onChange={(slot) => setForm({ ...form, timeSlot: slot })}
              slots={createSlotOptions}
            />
          </Field>
          <div className="sm:col-span-2">{availabilityBanner(createAvailability, 'Khung giờ đã chọn')}</div>
          {scheduledAt && new Date(scheduledAt).getTime() <= Date.now() ? (
            <p className="-mt-2 text-[10.5px] font-semibold text-red-600 sm:col-span-2">
              Thời gian hẹn phải ở tương lai.
            </p>
          ) : null}
          <Field
            label="Triệu chứng / yêu cầu của khách"
            className="sm:col-span-2"
            hint="Ghi lời khách (hiện tượng, khi nào xuất hiện, đã sửa chưa) — không tự kết luận nguyên nhân."
          >
            <Textarea
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              placeholder="Ví dụ: tiếng kêu ở gầm khi qua đường xấu, thỉnh thoảng mới bị, khoảng 2 tuần nay…"
            />
          </Field>
        </div>
        {createMutation.error ? (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
            {describeWorkshopError(createMutation.error, 'Không tạo được lịch hẹn, vui lòng thử lại.')}
          </p>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(remindTarget)}
        onClose={() => setRemindTarget(null)}
        title="Ghi nhận nhắc khách"
        footer={
          <>
            <Button variant="outline" onClick={() => setRemindTarget(null)}>
              Hủy
            </Button>
            <Button
              onClick={() => remindTarget && remindMutation.mutate(remindTarget)}
              disabled={remindMutation.isPending}
            >
              {remindMutation.isPending ? 'Đang lưu…' : 'Lưu nhắc'}
            </Button>
          </>
        }
      >
        {remindTarget ? (
          <div className="grid gap-3">
            <div className="rounded-xl bg-mist px-3 py-2 text-[11.5px] text-ink-3">
              <p className="font-bold text-ink">
                {remindTarget.appointmentCode ?? remindTarget.id.slice(0, 8)} ·{' '}
                {formatDateTime(remindTarget.appointmentDate)}
              </p>
              <p className="mt-0.5">
                {remindTarget.customerName ?? 'Khách chưa có tên'}
                {remindTarget.customerPhone ? ` · ${remindTarget.customerPhone}` : ''}
              </p>
              {remindTarget.lastRemindedAt ? (
                <p className="mt-0.5 text-[10.5px]">
                  Lần gần nhất: {formatDateTime(remindTarget.lastRemindedAt)}
                  {remindTarget.lastReminderResult
                    ? ` · ${REMINDER_RESULT_LABEL[remindTarget.lastReminderResult as StaffReminderResult] ?? remindTarget.lastReminderResult}`
                    : ''}
                </p>
              ) : null}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Kênh liên hệ" required>
                <Select
                  value={remindChannel}
                  onChange={(event) => setRemindChannel(event.target.value as StaffReminderChannel)}
                >
                  {(Object.keys(REMINDER_CHANNEL_LABEL) as StaffReminderChannel[]).map((channel) => (
                    <option key={channel} value={channel}>
                      {REMINDER_CHANNEL_LABEL[channel]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Kết quả" required>
                <Select
                  value={remindResult}
                  onChange={(event) => setRemindResult(event.target.value as StaffReminderResult)}
                >
                  {(Object.keys(REMINDER_RESULT_LABEL) as StaffReminderResult[]).map((result) => (
                    <option key={result} value={result}>
                      {REMINDER_RESULT_LABEL[result]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Ghi chú (tuỳ chọn)">
              <Textarea
                value={remindNote}
                onChange={(event) => setRemindNote(event.target.value)}
                maxLength={1000}
                placeholder="Khách hẹn gọi lại sau 15 phút…"
              />
            </Field>
            {remindMutation.error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] font-semibold text-red-700">
                {describeWorkshopError(
                  remindMutation.error,
                  'Không ghi nhận được nhắc khách, vui lòng thử lại.',
                )}
              </p>
            ) : null}
            <p className="text-[10.5px] text-muted">
              BE chặn ghi nhắc trùng trong 60 phút kể từ lần trước để tránh spam khách.
            </p>
          </div>
        ) : null}
      </Modal>

      <p className={cn('flex flex-col gap-1 text-[10.5px] text-muted')}>
        <span>
          Lịch khách tự đặt vào Chờ xác nhận; cố vấn xác nhận trước khi tiếp nhận. Cố vấn đặt hộ được xác nhận ngay.
        </span>
        <span>
          Tiếp nhận xe dùng module Reception (check-in tạo phiếu tiếp nhận). NO_SHOW chỉ bấm được sau giờ hẹn
          theo cấu hình xưởng (mặc định 15 phút).
        </span>
        <span>
          Tab “Cần nhắc” dùng cờ reminderDue của BE (grace 60 phút sau lần nhắc, đổi giờ làm nhắc lại) và giới
          hạn hôm nay + 60 phút trước giờ hẹn; đồng hồ đếm tự cập nhật mỗi 30 giây.
        </span>
      </p>
    </div>
  );
}
