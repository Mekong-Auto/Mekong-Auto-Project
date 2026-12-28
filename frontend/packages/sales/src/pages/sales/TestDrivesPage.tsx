import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import {
  CalendarCheck,
  CalendarDays,
  CarFront,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Phone,
  Plus,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
  StatCard,
  Textarea,
} from '@mekong/ui';
import { formatDate, formatTime } from '@mekong/ui';
import {
  classifyTestDriveLicenseImageUrl,
  getTestDriveLicenseImage,
} from '../../features/sales/services/test-drives';
import { SalesApiError } from '../../features/sales/services/sales-api';
import {
  useAssignTestDriveStaff,
  useCreateTestDrive,
  useTestDrives,
  usePatchTestDrive,
  useUploadTestDriveLicenseImage,
  useUpdateTestDriveFeedback,
  useUpdateTestDriveStatus,
} from '../../features/sales/hooks/use-lead-workflows';
import { useLeadAssignees, useLeadMetrics } from '../../features/sales/hooks/use-leads';
import type {
  CreateTestDriveRequest,
  LeadListFilters,
  LeadResponse,
  LicenseImageUploadResponse,
  TestDriveResponse,
  TestDriveStatus,
} from '../../features/sales/types';
import {
  parseTestDriveDateAndTime,
} from '../../features/sales/lib/test-drive-date-time';
import { TestDriveManagerDashboard } from './TestDriveManagerDashboard';
import { TestDriveRequestsView } from './TestDriveRequestsView';

type Filter = 'ALL' | 'NO_FEEDBACK' | TestDriveStatus;
type CalendarScale = 'DAY' | 'WEEK' | 'MONTH';
type DisplayMode = 'CALENDAR' | 'LIST';
type TestDriveForm = Pick<CreateTestDriveRequest, 'leadId' | 'vin'> & {
  appointmentDate: string;
  appointmentTime: string;
};

const LEAD_FILTERS: LeadListFilters = {
  page: 1,
  pageSize: 100,
  q: '',
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

const STATUS_LABEL: Record<
  TestDriveStatus,
  { label: string; tone: 'neutral' | 'brand' | 'success' | 'warn' | 'danger' }
> = {
  SCHEDULED: { label: 'Đã lên lịch', tone: 'brand' },
  COMPLETED: { label: 'Đã hoàn thành', tone: 'success' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },
};

const HOUR_START = 8;
const HOUR_END = 18;
const BUSINESS_HOURS_ERROR = 'Giờ lái thử phải nằm trong giờ làm việc 08:00–17:59.';
const SLOT_HEIGHT = 68;
const TEST_DRIVE_SLOT_MINUTES = 60;
const TEST_DRIVE_TIME_SLOTS = Array.from(
  { length: ((HOUR_END - HOUR_START) * 60) / TEST_DRIVE_SLOT_MINUTES },
  (_, index) => {
    const minutes = HOUR_START * 60 + index * TEST_DRIVE_SLOT_MINUTES;
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  },
);
const EMPTY_TEST_DRIVES: TestDriveResponse[] = [];
const EMPTY_LEADS: LeadResponse[] = [];
const VIN_PATTERN = /^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$/;

const localDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const localTimeKey = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

function isWithinBusinessHours(date: Date): boolean {
  const minutes = date.getHours() * 60 + date.getMinutes();
  return minutes >= HOUR_START * 60 && minutes < HOUR_END * 60;
}

function nextAvailableAppointment(now = new Date()) {
  const next = new Date(now);
  next.setSeconds(0, 0);
  next.setMinutes(
    next.getMinutes() + TEST_DRIVE_SLOT_MINUTES - (next.getMinutes() % TEST_DRIVE_SLOT_MINUTES),
  );
  if (next.getHours() < HOUR_START) {
    next.setHours(HOUR_START, 0, 0, 0);
  } else if (next.getHours() >= HOUR_END) {
    next.setDate(next.getDate() + 1);
    next.setHours(HOUR_START, 0, 0, 0);
  }
  return {
    appointmentDate: localDateKey(next),
    appointmentTime: `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`,
  };
}

const initialForm = (leadId = ''): TestDriveForm => ({
  leadId,
  vin: '',
  ...nextAvailableAppointment(),
});

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, amount: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
};
const sameDay = (first: Date, second: Date) => localDateKey(first) === localDateKey(second);
const rowDate = (row: TestDriveResponse) => new Date(row.appointmentDate);
const rowDateKey = (row: TestDriveResponse) => localDateKey(rowDate(row));
const rowTime = (row: TestDriveResponse) => formatTime(row.appointmentDate);
const rowCustomerName = (row: TestDriveResponse) =>
  row.customer?.fullName ?? `Lead ${row.leadId.slice(0, 8)}`;
const rowCustomerPhone = (row: TestDriveResponse) => row.customer?.phone ?? 'Chưa có số điện thoại';
const rowCode = (row: TestDriveResponse) => row.id.slice(0, 8).toUpperCase();

const getWeekDates = (date: Date) => {
  const mondayOffset = (date.getDay() + 6) % 7;
  const monday = addDays(startOfDay(date), -mondayOffset);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
};

const getMonthDates = (date: Date) => {
  const firstDay = new Date(date.getFullYear(), date.getMonth(), 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = addDays(firstDay, -mondayOffset);
  return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
};

const formatDateRange = (dates: Date[]) => {
  if (dates.length === 1) {
    return dates[0].toLocaleDateString('vi-VN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (first.getMonth() === last.getMonth()) {
    return `${first.getDate()} – ${last.getDate()} tháng ${last.getMonth() + 1}, ${last.getFullYear()}`;
  }
  return `${first.toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' })} – ${last.toLocaleDateString(
    'vi-VN',
    { day: 'numeric', month: 'numeric', year: 'numeric' },
  )}`;
};

const leadName = (lead: LeadResponse) =>
  lead.customer?.fullName?.trim() || lead.contactFullName?.trim() || 'Chưa có tên khách hàng';
const leadPhone = (lead: LeadResponse) =>
  lead.customer?.phone?.trim() || lead.contactPhone?.trim() || '';

function configuredTestDriveSlotMinutes(rows: TestDriveResponse[]): number {
  const latestScheduled = rows
    .filter((row) => row.status === 'SCHEDULED')
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt))[0];
  if (!latestScheduled) return TEST_DRIVE_SLOT_MINUTES;

  const duration = Date.parse(latestScheduled.endAt) - Date.parse(latestScheduled.appointmentDate);
  return Number.isFinite(duration) && duration > 0
    ? Math.max(TEST_DRIVE_SLOT_MINUTES, Math.ceil(duration / 60_000))
    : TEST_DRIVE_SLOT_MINUTES;
}

function hasTestDriveConflict(
  rows: TestDriveResponse[],
  start: Date,
  vin: string,
  salesStaffId: string | null | undefined,
  durationMinutes: number,
  excludedAppointmentId?: string,
): boolean {
  const normalizedVin = vin.trim().toUpperCase();
  const end = start.getTime() + durationMinutes * 60_000;

  return rows.some((row) => {
    if (row.id === excludedAppointmentId) return false;
    if (row.status !== 'SCHEDULED') return false;
    if (
      (!normalizedVin || row.vin.toUpperCase() !== normalizedVin) &&
      (!salesStaffId || row.salesStaffId !== salesStaffId)
    ) {
      return false;
    }

    const existingStart = Date.parse(row.appointmentDate);
    const parsedEnd = Date.parse(row.endAt);
    const existingEnd =
      Number.isFinite(parsedEnd) && parsedEnd > existingStart
        ? parsedEnd
        : existingStart + durationMinutes * 60_000;
    return start.getTime() < existingEnd && end > existingStart;
  });
}

function firstAvailableTestDriveTime(
  date: string,
  rows: TestDriveResponse[],
  vin: string,
  salesStaffId: string | null | undefined,
  durationMinutes: number,
  excludedAppointmentId?: string,
): string {
  return (
    TEST_DRIVE_TIME_SLOTS.find((time) => {
      const start = parseTestDriveDateAndTime(date, time);
      return (
        start !== null &&
        start > new Date() &&
        !hasTestDriveConflict(rows, start, vin, salesStaffId, durationMinutes, excludedAppointmentId)
      );
    }) ?? ''
  );
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function reassignErrorMessage(error: unknown): string {
  if (!(error instanceof SalesApiError)) {
    return errorMessage(error, 'Không thể phân công lại nhân viên phụ trách.');
  }
  if (error.code === 'TEST_DRIVE_CONFLICT') {
    return 'Nhân viên đã có lịch trong khung giờ này. Vui lòng chọn người khác.';
  }
  if (error.code === 'TEST_DRIVE_ALREADY_STARTED') {
    return 'Lịch lái thử đã bắt đầu nên không thể phân công lại.';
  }
  if (
    error.code === 'TEST_DRIVE_CONCURRENT_CHANGE' ||
    error.code === 'TEST_DRIVE_NOT_EDITABLE' ||
    error.code === 'TEST_DRIVE_STATUS_INVALID' ||
    error.status === 422
  ) {
    return 'Lịch lái thử vừa đổi trạng thái hoặc không còn hợp lệ để phân công lại. Vui lòng tải lại.';
  }
  return testDriveErrorMessage(error, 'Không thể phân công lại nhân viên phụ trách.');
}

function testDriveErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof SalesApiError)) return errorMessage(error, fallback);

  const knownMessages: Record<string, string> = {
    TEST_DRIVE_CONFLICT: 'Xe hoặc nhân viên phụ trách đã có lịch trong khung giờ này. Vui lòng chọn giờ khác.',
    VEHICLE_NOT_FOUND: 'Không tìm thấy xe theo VIN đã nhập.',
    VEHICLE_NOT_AVAILABLE_FOR_TEST_DRIVE: 'Xe hiện không ở trạng thái sẵn sàng lái thử.',
    VEHICLE_SERVICE_UNAVAILABLE: 'Không thể xác nhận trạng thái xe lúc này.',
    LEAD_NOT_ELIGIBLE_FOR_TEST_DRIVE: 'Lead này không đủ điều kiện đặt lịch lái thử.',
    LEAD_UNASSIGNED: 'Lead chưa được phân công nhân viên phụ trách.',
    APPOINTMENT_IN_PAST: 'Khung giờ đã chọn không còn ở tương lai. Vui lòng chọn giờ khác.',
    TEST_DRIVE_CONCURRENT_CHANGE: 'Lịch vừa thay đổi. Vui lòng tải lại rồi chọn khung giờ khác.',
  };
  const message = (error.code && knownMessages[error.code]) || error.message || fallback;
  return error.code ? `${message} (Mã lỗi: ${error.code})` : message;
}

function isFilter(value: string): value is Filter {
  return (
    value === 'ALL' ||
    value === 'NO_FEEDBACK' ||
    value === 'SCHEDULED' ||
    value === 'COMPLETED' ||
    value === 'CANCELLED'
  );
}

export function TestDrivesPage() {
  const { session, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const apiReady = Boolean(session?.accessToken && !session.accessToken.startsWith('demo.'));
  const appointmentsQuery = useTestDrives(apiReady);
  const leadsQuery = useLeadMetrics(LEAD_FILTERS, apiReady);
  const assigneesQuery = useLeadAssignees(apiReady);
  const createMutation = useCreateTestDrive();
  const resetCreateMutation = createMutation.reset;
  const patchMutation = usePatchTestDrive();
  const resetPatchMutation = patchMutation.reset;
  const uploadMutation = useUploadTestDriveLicenseImage();
  const resetUploadMutation = uploadMutation.reset;
  const statusMutation = useUpdateTestDriveStatus();
  const feedbackMutation = useUpdateTestDriveFeedback();
  const assignMutation = useAssignTestDriveStaff();
  const reassignSubmittingRef = useRef(false);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('CALENDAR');
  const [calendarScale, setCalendarScale] = useState<CalendarScale>('WEEK');
  const [selectedDate, setSelectedDate] = useState(() => startOfDay(new Date()));
  const [managerStaffId, setManagerStaffId] = useState('');
  const [managerFromDate, setManagerFromDate] = useState('');
  const [managerToDate, setManagerToDate] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ vin: '', appointmentDate: '', appointmentTime: '' });
  const [editError, setEditError] = useState('');
  const [form, setForm] = useState<TestDriveForm>(() => initialForm(searchParams.get('leadId') ?? ''));
  const [formError, setFormError] = useState('');
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const licenseFileInputRef = useRef<HTMLInputElement>(null);
  const [licensePreviewUrl, setLicensePreviewUrl] = useState('');
  const [uploadedLicenseImage, setUploadedLicenseImage] = useState<{
    leadId: string;
    image: LicenseImageUploadResponse;
  } | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [reassignStaffId, setReassignStaffId] = useState('');
  const [reassignNotice, setReassignNotice] = useState('');
  const [reassignClientError, setReassignClientError] = useState('');
  const [activeTab, setActiveTab] = useState<'APPOINTMENTS' | 'REQUESTS'>(() =>
    searchParams.get('tab') === 'requests' ? 'REQUESTS' : 'APPOINTMENTS',
  );
  const routeLeadId = searchParams.get('leadId') ?? '';
  const isSalesManager = user?.roles.some((role) => role.replace(/^ROLE_/, '') === 'SALES_MANAGER') ?? false;
  const isManager =
    user?.roles.some((role) => ['SALES_MANAGER', 'GENERAL_MANAGER'].includes(role.replace(/^ROLE_/, ''))) ?? false;
  const canWriteAppointments =
    user?.roles.some((role) => ['CAR_SALES_STAFF', 'SALES_MANAGER'].includes(role.replace(/^ROLE_/, ''))) ?? false;

  const rows = appointmentsQuery.data?.items ?? EMPTY_TEST_DRIVES;
  const slotDurationMinutes = useMemo(() => configuredTestDriveSlotMinutes(rows), [rows]);
  const leads = leadsQuery.data?.items ?? EMPTY_LEADS;
  const eligibleLeads = useMemo(
    () => leads.filter((lead) => lead.assignedSalesStaffId && lead.status !== 'WON' && lead.status !== 'LOST'),
    [leads],
  );
  const leadsById = useMemo(() => new Map(leads.map((lead) => [lead.id, lead])), [leads]);
  const staffById = useMemo(
    () => new Map((assigneesQuery.data ?? []).map((staff) => [staff.id, staff.name])),
    [assigneesQuery.data],
  );
  const selectedRow = rows.find((row) => row.id === selectedRowId) ?? null;
  const invalidManagerDateRange = Boolean(managerFromDate && managerToDate && managerFromDate > managerToDate);
  const managerRows = useMemo(
    () =>
      rows.filter((row) => {
        const dateKey = rowDateKey(row);
        return (
          (!managerStaffId || row.salesStaffId === managerStaffId) &&
          (!managerFromDate || dateKey >= managerFromDate) &&
          (!managerToDate || dateKey <= managerToDate)
        );
      }),
    [managerFromDate, managerStaffId, managerToDate, rows],
  );
  const scopedRows = isManager ? (invalidManagerDateRange ? EMPTY_TEST_DRIVES : managerRows) : rows;

  useEffect(() => {
    if (!routeLeadId) return;
    setForm((current) =>
      current.leadId === routeLeadId ? current : { ...current, leadId: routeLeadId },
    );
    setLicenseFile(null);
    setUploadedLicenseImage(null);
    resetUploadMutation();
    if (licenseFileInputRef.current) licenseFileInputRef.current.value = '';
  }, [resetUploadMutation, routeLeadId]);

  useEffect(() => {
    if (editOpen && (!canWriteAppointments || selectedRow?.status !== 'SCHEDULED')) {
      setEditOpen(false);
      setEditError('');
      resetPatchMutation();
    }
  }, [canWriteAppointments, editOpen, resetPatchMutation, selectedRow?.status]);

  useEffect(() => {
    if (!licenseFile) {
      setLicensePreviewUrl('');
      return;
    }
    const previewUrl = URL.createObjectURL(licenseFile);
    setLicensePreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [licenseFile]);

  useEffect(() => {
    setFeedbackText(selectedRow?.feedbackNotes ?? '');
  }, [selectedRow?.feedbackNotes, selectedRow?.id]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('vi');
    return scopedRows.filter((row) => {
      const lead = leadsById.get(row.leadId);
      const ownerName = staffById.get(row.salesStaffId) ?? '';
      const matchesStatus =
        filter === 'ALL' ||
        (filter === 'NO_FEEDBACK'
          ? row.status === 'COMPLETED' && !row.feedbackNotes?.trim()
          : row.status === filter);
      return (
        matchesStatus &&
        (!normalizedQuery ||
          [
            row.id,
            row.leadId,
            row.customer?.fullName ?? '',
            row.customer?.phone ?? '',
            row.vin,
            lead?.leadCode ?? '',
            ownerName,
          ].some((value) => value.toLocaleLowerCase('vi').includes(normalizedQuery)))
      );
    });
  }, [filter, leadsById, query, scopedRows, staffById]);

  const calendarDates = useMemo(() => {
    if (calendarScale === 'DAY') return [selectedDate];
    if (calendarScale === 'MONTH') return getMonthDates(selectedDate);
    return getWeekDates(selectedDate);
  }, [calendarScale, selectedDate]);

  const todaysAppointments = rows.filter((row) => sameDay(rowDate(row), new Date()));
  const todayScheduled = todaysAppointments.filter((row) => row.status === 'SCHEDULED').length;
  const todayCompleted = todaysAppointments.filter((row) => row.status === 'COMPLETED').length;
  const todayCancelled = todaysAppointments.filter((row) => row.status === 'CANCELLED').length;
  const scheduledCount = rows.filter((row) => row.status === 'SCHEDULED').length;
  const completedCount = rows.filter((row) => row.status === 'COMPLETED').length;
  const cancelledCount = rows.filter((row) => row.status === 'CANCELLED').length;
  const selectedLead = eligibleLeads.find((lead) => lead.id === form.leadId);
  const selectedLeadEmail = selectedLead?.customer?.email ?? selectedLead?.contactEmail ?? '';
  const getAvailableTime = useCallback((date: string, leadId: string, vin: string) => {
    const staffId = eligibleLeads.find((lead) => lead.id === leadId)?.assignedSalesStaffId;
    return firstAvailableTestDriveTime(date, rows, vin, staffId, slotDurationMinutes);
  }, [eligibleLeads, rows, slotDurationMinutes]);
  const getEditAvailableTime = useCallback(
    (date: string, vin: string) =>
      firstAvailableTestDriveTime(
        date,
        rows,
        vin,
        selectedRow?.salesStaffId,
        slotDurationMinutes,
        selectedRow?.id,
      ),
    [rows, selectedRow?.id, selectedRow?.salesStaffId, slotDurationMinutes],
  );

  const moveCalendar = (direction: -1 | 1) => {
    if (calendarScale === 'DAY') {
      setSelectedDate((current) => addDays(current, direction));
    } else if (calendarScale === 'WEEK') {
      setSelectedDate((current) => addDays(current, direction * 7));
    } else {
      setSelectedDate((current) => new Date(current.getFullYear(), current.getMonth() + direction, 1));
    }
  };

  const clearLicenseFile = useCallback(() => {
    setLicenseFile(null);
    setUploadedLicenseImage(null);
    resetUploadMutation();
    resetCreateMutation();
    setFormError('');
    if (licenseFileInputRef.current) licenseFileInputRef.current.value = '';
  }, [resetCreateMutation, resetUploadMutation]);

  const openCreate = useCallback(() => {
    const nextForm = initialForm(searchParams.get('leadId') ?? '');
    setForm({
      ...nextForm,
      appointmentTime: getAvailableTime(nextForm.appointmentDate, nextForm.leadId, nextForm.vin),
    });
    clearLicenseFile();
    setCreateOpen(true);
  }, [clearLicenseFile, getAvailableTime, searchParams]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      if (canWriteAppointments) openCreate();
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('new');
      setSearchParams(nextParams, { replace: true });
    }
  }, [canWriteAppointments, openCreate, searchParams, setSearchParams]);

  const createAppointment = () => {
    const appointmentDate = parseTestDriveDateAndTime(form.appointmentDate, form.appointmentTime);
    if (!form.leadId) {
      setFormError('Vui lòng chọn Lead được phụ trách.');
      return;
    }
    if (!VIN_PATTERN.test(form.vin.trim().toUpperCase())) {
      setFormError('VIN chưa đúng định dạng 17 ký tự được hệ thống hỗ trợ.');
      return;
    }
    if (!appointmentDate || appointmentDate <= new Date()) {
      setFormError('Vui lòng chọn ngày và khung giờ hợp lệ trong tương lai.');
      return;
    }
    if (!isWithinBusinessHours(appointmentDate)) {
      setFormError(BUSINESS_HOURS_ERROR);
      return;
    }
    if (
      hasTestDriveConflict(
        rows,
        appointmentDate,
        form.vin,
        selectedLead?.assignedSalesStaffId,
        slotDurationMinutes,
      )
    ) {
      setFormError('Xe hoặc nhân viên phụ trách đã có lịch trong khung giờ này. Vui lòng chọn giờ khác.');
      return;
    }
    if (
      (!uploadedLicenseImage || uploadedLicenseImage.leadId !== form.leadId) &&
      !licenseFile
    ) {
      setFormError('Vui lòng chọn ảnh giấy phép lái xe.');
      return;
    }
    if (licenseFile && licenseFile.type && !['image/jpeg', 'image/png'].includes(licenseFile.type)) {
      setFormError('Ảnh giấy phép lái xe phải có định dạng JPEG hoặc PNG.');
      return;
    }

    setFormError('');
    const createWithImage = (licenseImageUrl: string) => {
      const request: CreateTestDriveRequest = {
        leadId: form.leadId,
        vin: form.vin.trim().toUpperCase(),
        appointmentDate: appointmentDate.toISOString(),
        licenseImageUrl,
      };
      createMutation.mutate(request, {
        onSuccess: (created) => {
          setSelectedDate(startOfDay(new Date(created.appointmentDate)));
          setDisplayMode('CALENDAR');
          setFilter('ALL');
          setCreateOpen(false);
          setLicenseFile(null);
          setUploadedLicenseImage(null);
          if (licenseFileInputRef.current) licenseFileInputRef.current.value = '';
        },
      });
    };

    if (uploadedLicenseImage?.leadId === form.leadId) {
      createWithImage(uploadedLicenseImage.image.licenseImageUrl);
      return;
    }
    if (!licenseFile) return;
    uploadMutation.mutate(
      { leadId: form.leadId, file: licenseFile },
      {
        onSuccess: (image) => {
          setUploadedLicenseImage({ leadId: form.leadId, image });
          createWithImage(image.licenseImageUrl);
        },
      },
    );
  };

  const updateStatus = (row: TestDriveResponse, status: TestDriveStatus) => {
    statusMutation.mutate({ id: row.id, status });
  };

  const closeEdit = () => {
    setEditOpen(false);
    setEditError('');
    resetPatchMutation();
  };

  const openEdit = (row: TestDriveResponse) => {
    const appointmentDate = new Date(row.appointmentDate);
    setEditForm({
      vin: row.vin,
      appointmentDate: localDateKey(appointmentDate),
      appointmentTime: localTimeKey(appointmentDate),
    });
    setEditError('');
    resetPatchMutation();
    setEditOpen(true);
  };

  const saveEdit = () => {
    if (!selectedRow) return;
    const appointmentDate = parseTestDriveDateAndTime(editForm.appointmentDate, editForm.appointmentTime);
    if (!VIN_PATTERN.test(editForm.vin.trim().toUpperCase())) {
      setEditError('VIN chưa đúng định dạng 17 ký tự được hệ thống hỗ trợ.');
      return;
    }
    if (!appointmentDate || appointmentDate <= new Date()) {
      setEditError('Vui lòng chọn ngày và giờ hợp lệ trong tương lai.');
      return;
    }
    if (!isWithinBusinessHours(appointmentDate)) {
      setEditError(BUSINESS_HOURS_ERROR);
      return;
    }
    if (
      hasTestDriveConflict(
        rows,
        appointmentDate,
        editForm.vin,
        selectedRow.salesStaffId,
        slotDurationMinutes,
        selectedRow.id,
      )
    ) {
      setEditError('Xe hoặc nhân viên phụ trách đã có lịch trong khung giờ này. Vui lòng chọn giờ khác.');
      return;
    }
    setEditError('');
    patchMutation.mutate(
      {
        id: selectedRow.id,
        request: {
          vin: editForm.vin.trim().toUpperCase(),
          appointmentDate: appointmentDate.toISOString(),
        },
      },
      { onSuccess: closeEdit },
    );
  };

  const saveFeedback = () => {
    if (!selectedRow) return;
    feedbackMutation.mutate({ id: selectedRow.id, feedbackNotes: feedbackText.trim() });
  };

  const openDetails = (row: TestDriveResponse) => {
    statusMutation.reset();
    feedbackMutation.reset();
    assignMutation.reset();
    reassignSubmittingRef.current = false;
    setFeedbackText(row.feedbackNotes ?? '');
    setReassignStaffId(row.salesStaffId);
    setReassignNotice('');
    setReassignClientError('');
    setSelectedRowId(row.id);
  };
  const closeDetails = () => {
    setSelectedRowId(null);
    statusMutation.reset();
    feedbackMutation.reset();
    assignMutation.reset();
    reassignSubmittingRef.current = false;
    setReassignStaffId('');
    setReassignNotice('');
    setReassignClientError('');
  };

  const canReassignSelectedRow = Boolean(
    isSalesManager &&
      selectedRow &&
      selectedRow.status === 'SCHEDULED' &&
      Date.parse(selectedRow.appointmentDate) > Date.now(),
  );

  const saveReassignment = () => {
    if (!selectedRow || assignMutation.isPending || reassignSubmittingRef.current) return;
    setReassignNotice('');
    setReassignClientError('');
    if (selectedRow.status !== 'SCHEDULED' || Date.parse(selectedRow.appointmentDate) <= Date.now()) {
      setReassignClientError('Lịch lái thử đã bắt đầu hoặc không còn ở trạng thái Đã lên lịch.');
      return;
    }
    if (!reassignStaffId || reassignStaffId === selectedRow.salesStaffId) {
      setReassignClientError('Vui lòng chọn nhân viên phụ trách mới.');
      return;
    }
    reassignSubmittingRef.current = true;
    assignMutation.mutate(
      { id: selectedRow.id, salesStaffId: reassignStaffId },
      {
        onSuccess: (updated) => {
          setReassignStaffId(updated.salesStaffId);
          setReassignNotice('Đã phân công lại nhân viên phụ trách.');
        },
        onError: (error) => {
          if (
            error instanceof SalesApiError &&
            ['TEST_DRIVE_ALREADY_STARTED', 'TEST_DRIVE_CONCURRENT_CHANGE', 'TEST_DRIVE_NOT_EDITABLE', 'TEST_DRIVE_STATUS_INVALID'].includes(
              error.code ?? '',
            )
          ) {
            void appointmentsQuery.refetch();
          }
        },
        onSettled: () => {
          reassignSubmittingRef.current = false;
        },
      },
    );
  };
  const createRequestPending = uploadMutation.isPending || createMutation.isPending;
  const closeCreate = () => {
    if (createRequestPending) return;
    setCreateOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title={isManager ? 'Quản lý lịch lái thử' : 'Lịch lái thử'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canWriteAppointments ? (
              <Segmented
                value={activeTab}
                onChange={(value) => setActiveTab(value as 'APPOINTMENTS' | 'REQUESTS')}
                items={[
                  { id: 'APPOINTMENTS', label: 'Lịch lái thử' },
                  { id: 'REQUESTS', label: 'Yêu cầu từ khách hàng' },
                ]}
              />
            ) : null}
            {canWriteAppointments && activeTab === 'APPOINTMENTS' ? (
              <Button onClick={openCreate} disabled={!apiReady}>
                <Plus size={15} /> Đăng ký lịch mới
              </Button>
            ) : null}
          </div>
        }
      />

      {!apiReady ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          Lịch lái thử cần phiên đăng nhập Sales API hợp lệ. Vui lòng đăng nhập bằng tài khoản nhân viên.
        </p>
      ) : null}

      {activeTab === 'REQUESTS' && canWriteAppointments ? (
        <TestDriveRequestsView
          apiReady={apiReady}
          isSalesManager={isSalesManager}
          canHandleRequests={canWriteAppointments}
          staff={assigneesQuery.data ?? []}
          leads={leads}
          appointments={rows}
        />
      ) : (
        <>
      {appointmentsQuery.isError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không tải được lịch lái thử: {errorMessage(appointmentsQuery.error, 'Lỗi không xác định.')}
          <button type="button" className="ml-2 font-bold underline" onClick={() => void appointmentsQuery.refetch()}>
            Thử lại
          </button>
        </p>
      ) : null}
      {statusMutation.isError && !selectedRow ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không cập nhật được lịch: {testDriveErrorMessage(statusMutation.error, 'Lỗi không xác định.')}
        </p>
      ) : null}
      {feedbackMutation.isError && !selectedRow ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không lưu được phản hồi: {testDriveErrorMessage(feedbackMutation.error, 'Lỗi không xác định.')}
        </p>
      ) : null}

      {isManager ? (
        <TestDriveManagerDashboard
          rows={scopedRows}
          staff={assigneesQuery.data ?? []}
          onSelectAppointment={openDetails}
        />
      ) : (
        <section aria-label="Tổng quan lịch lái thử hôm nay" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard
            label="Tổng lịch"
            value={rows.length}
            hint={`Hôm nay: ${todaysAppointments.length} lịch`}
            icon={<CalendarDays size={16} />}
          />
          <StatCard
            label="Đã lên lịch"
            value={scheduledCount}
            hint={`Hôm nay: ${todayScheduled} lịch`}
            tone="brand"
            icon={<Clock size={16} />}
          />
          <StatCard
            label="Đã hoàn thành"
            value={completedCount}
            hint={`Hôm nay: ${todayCompleted} lịch`}
            tone="success"
            icon={<Check size={16} />}
          />
          <StatCard
            label="Đã huỷ"
            value={cancelledCount}
            hint={`Hôm nay: ${todayCancelled} lịch`}
            tone="danger"
            icon={<X size={16} />}
          />
        </section>
      )}

      <Card className="overflow-hidden">
        {isManager ? (
          <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_180px_180px_auto] xl:items-end">
            <Field label="Nhân viên phụ trách">
              <Select value={managerStaffId} onChange={(event) => setManagerStaffId(event.target.value)}>
                <option value="">Toàn đội ngũ</option>
                {(assigneesQuery.data ?? []).map((staff) => (
                  <option key={staff.id} value={staff.id}>{staff.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Từ ngày">
              <Input
                type="date"
                value={managerFromDate}
                max={managerToDate || undefined}
                onChange={(event) => setManagerFromDate(event.target.value)}
              />
            </Field>
            <Field label="Đến ngày">
              <Input
                type="date"
                value={managerToDate}
                min={managerFromDate || undefined}
                onChange={(event) => setManagerToDate(event.target.value)}
              />
            </Field>
            <Button
              variant="ghost"
              onClick={() => {
                setManagerStaffId('');
                setManagerFromDate('');
                setManagerToDate('');
              }}
            >
              Xóa bộ lọc
            </Button>
            {assigneesQuery.isError ? (
              <p role="alert" className="text-[11px] text-red-700 sm:col-span-2 xl:col-span-4">
                Không tải được danh sách nhân viên: {errorMessage(assigneesQuery.error, 'Lỗi không xác định.')}
              </p>
            ) : null}
            {invalidManagerDateRange ? (
              <p role="alert" className="text-[11px] text-red-700 sm:col-span-2 xl:col-span-4">
                Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.
              </p>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-col gap-3 border-b border-line p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Tìm mã, khách hàng, số điện thoại, VIN…"
              className="w-full lg:w-80"
            />
            <div className="no-scrollbar max-w-full overflow-x-auto">
              <Segmented
                value={filter}
                onChange={(value) => {
                  if (isFilter(value)) setFilter(value);
                }}
                items={[
                  { id: 'ALL', label: 'Tất cả', count: scopedRows.length },
                  {
                    id: 'SCHEDULED',
                    label: 'Đã lên lịch',
                    count: scopedRows.filter((row) => row.status === 'SCHEDULED').length,
                  },
                  {
                    id: 'COMPLETED',
                    label: 'Đã hoàn thành',
                    count: scopedRows.filter((row) => row.status === 'COMPLETED').length,
                  },
                  {
                    id: 'CANCELLED',
                    label: 'Đã huỷ',
                    count: scopedRows.filter((row) => row.status === 'CANCELLED').length,
                  },
                  ...(isManager
                    ? [{
                        id: 'NO_FEEDBACK',
                        label: 'Thiếu phản hồi',
                        count: scopedRows.filter(
                          (row) => row.status === 'COMPLETED' && !row.feedbackNotes?.trim(),
                        ).length,
                      }]
                    : []),
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 xl:justify-end">
            <div className="inline-flex items-center gap-1 rounded-full border border-line bg-white p-1">
              <button
                type="button"
                aria-label="Xem lịch"
                aria-pressed={displayMode === 'CALENDAR'}
                onClick={() => setDisplayMode('CALENDAR')}
                className={`grid size-8 place-items-center rounded-full transition-colors ${
                  displayMode === 'CALENDAR' ? 'bg-ink text-white' : 'text-muted hover:bg-mist hover:text-ink'
                }`}
              >
                <CalendarDays size={15} />
              </button>
              <button
                type="button"
                aria-label="Xem danh sách"
                aria-pressed={displayMode === 'LIST'}
                onClick={() => setDisplayMode('LIST')}
                className={`grid size-8 place-items-center rounded-full transition-colors ${
                  displayMode === 'LIST' ? 'bg-ink text-white' : 'text-muted hover:bg-mist hover:text-ink'
                }`}
              >
                <List size={15} />
              </button>
            </div>
            {displayMode === 'CALENDAR' ? (
              <Segmented
                value={calendarScale}
                onChange={setCalendarScale}
                items={[
                  { id: 'DAY', label: 'Ngày' },
                  { id: 'WEEK', label: 'Tuần' },
                  { id: 'MONTH', label: 'Tháng' },
                ]}
              />
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Khoảng thời gian trước"
              onClick={() => moveCalendar(-1)}
              className="grid size-8 place-items-center rounded-full border border-line text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label="Khoảng thời gian tiếp theo"
              onClick={() => moveCalendar(1)}
              className="grid size-8 place-items-center rounded-full border border-line text-muted transition-colors hover:bg-mist hover:text-ink"
            >
              <ChevronRight size={16} />
            </button>
            <h2 className="ml-1 text-[13px] font-extrabold capitalize text-ink">
              {displayMode === 'LIST'
                ? selectedDate.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })
                : calendarScale === 'MONTH'
                  ? selectedDate.toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' })
                  : formatDateRange(calendarDates)}
            </h2>
          </div>
          <Button size="sm" variant="outline" onClick={() => setSelectedDate(startOfDay(new Date()))}>
            Hôm nay
          </Button>
        </div>

        {isManager && displayMode === 'CALENDAR' ? (
          <div className="flex flex-wrap gap-3 border-b border-line px-4 py-2 text-[10px] font-semibold text-muted">
            <span><i className="mr-1 inline-block size-2 rounded-sm bg-brand-500" />Đã lên lịch</span>
            <span><i className="mr-1 inline-block size-2 rounded-sm bg-emerald-500" />Đã hoàn thành</span>
            <span><i className="mr-1 inline-block size-2 rounded-sm bg-rose-400" />Đã hủy</span>
          </div>
        ) : null}

        {appointmentsQuery.isPending ? (
          <div className="p-8 text-center text-[12px] text-muted" role="status">
            Đang tải lịch lái thử…
          </div>
        ) : displayMode === 'LIST' ? (
          <DataTable
            rows={filtered}
            rowKey={(row) => row.id}
            onRowClick={openDetails}
            empty={
              <EmptyState
                icon={<CalendarCheck size={20} />}
                title="Không tìm thấy lịch lái thử"
                sub="Thử đổi bộ lọc hoặc tạo lịch hẹn mới."
              />
            }
            columns={[
              {
                key: 'id',
                header: 'Mã lịch',
                render: (row) => <span className="font-mono text-[11px] text-muted">{rowCode(row)}</span>,
              },
              {
                key: 'customer',
                header: 'Khách hàng',
                render: (row) => <span className="font-bold text-ink">{rowCustomerName(row)}</span>,
              },
              {
                key: 'phone',
                header: 'Số điện thoại',
                render: (row) => <span className="whitespace-nowrap text-muted">{rowCustomerPhone(row)}</span>,
              },
              {
                key: 'vin',
                header: 'VIN xe lái thử',
                render: (row) => <span className="font-mono text-[11px]">{row.vin}</span>,
              },
              {
                key: 'lead',
                header: 'Lead',
                render: (row) => (
                  <span className="font-mono text-[11px] text-muted">
                    {leadsById.get(row.leadId)?.leadCode ?? row.leadId.slice(0, 8)}
                  </span>
                ),
              },
              {
                key: 'time',
                header: 'Thời gian',
                render: (row) => (
                  <div className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                    <Clock size={13} className="text-muted" />
                    <span className="font-semibold text-ink">{rowTime(row)} – {formatTime(row.endAt)}</span>
                    <span className="text-muted">· {formatDate(row.appointmentDate)}</span>
                  </div>
                ),
              },
              {
                key: 'advisor',
                header: isManager ? 'Nhân viên phụ trách' : 'Tư vấn',
                render: (row) => (
                  <span className="text-muted">
                    {staffById.get(row.salesStaffId) ??
                      (row.salesStaffId === user?.id ? user.displayName : row.salesStaffId.slice(0, 8))}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => <Badge tone={STATUS_LABEL[row.status].tone}>{STATUS_LABEL[row.status].label}</Badge>,
              },
              {
                key: 'feedback',
                header: 'Phản hồi',
                render: (row) => (
                  <Badge tone={row.feedbackNotes?.trim() ? 'success' : 'warn'}>
                    {row.feedbackNotes?.trim() ? 'Đã có' : 'Chưa có'}
                  </Badge>
                ),
              },
              {
                key: 'action',
                header: 'Thao tác',
                align: 'right',
                render: (row) => (
                  <div className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={(event) => {
                        event.stopPropagation();
                        openDetails(row);
                      }}
                    >
                      Xem chi tiết
                    </Button>
                    {canWriteAppointments && row.status === 'SCHEDULED' ? (
                      <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={statusMutation.isPending}
                        onClick={(event) => {
                          event.stopPropagation();
                          updateStatus(row, 'COMPLETED');
                        }}
                      >
                        <Check size={13} /> Hoàn tất
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={statusMutation.isPending}
                        onClick={(event) => {
                          event.stopPropagation();
                          updateStatus(row, 'CANCELLED');
                        }}
                        aria-label={`Huỷ lịch ${rowCode(row)}`}
                      >
                        <X size={13} />
                      </Button>
                      </>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck size={20} />}
            title="Không có lịch lái thử trong khoảng thời gian này"
            sub="Thử đổi khoảng thời gian hoặc bộ lọc."
          />
        ) : calendarScale === 'MONTH' ? (
          <MonthCalendar
            dates={calendarDates}
            selectedDate={selectedDate}
            currentMonth={selectedDate.getMonth()}
            rows={filtered}
            showStaff={isManager}
            staffById={staffById}
            onSelectDate={setSelectedDate}
            onSelectRow={openDetails}
          />
        ) : (
          <DayWeekCalendar
            dates={calendarDates}
            rows={filtered}
            showStaff={isManager}
            staffById={staffById}
            onSelectRow={openDetails}
          />
        )}
      </Card>

      <Modal
        open={createOpen && canWriteAppointments}
        onClose={closeCreate}
        title="Đăng ký lịch lái thử"
        fitViewport
        footer={
          <>
            <Button variant="ghost" onClick={closeCreate} disabled={createRequestPending}>
              Huỷ
            </Button>
            <Button
              onClick={createAppointment}
              disabled={createMutation.isPending || uploadMutation.isPending || !apiReady}
            >
              <CalendarCheck size={14} />
              {uploadMutation.isPending
                ? 'Đang tải ảnh…'
                : createMutation.isPending
                  ? 'Đang lưu lịch…'
                  : 'Tạo lịch hẹn'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {formError ? (
            <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
              {formError}
            </p>
          ) : null}
          {createMutation.isError ? (
            <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
              {testDriveErrorMessage(createMutation.error, 'Không thể đặt lịch lái thử.')}
            </p>
          ) : null}
          {uploadMutation.isError ? (
            <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
              Không tải được ảnh GPLX: {testDriveErrorMessage(uploadMutation.error, 'Lỗi không xác định.')}
            </p>
          ) : null}
          {leadsQuery.isError ? (
            <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] text-red-700">
              Không tải được danh sách Lead: {errorMessage(leadsQuery.error, 'Lỗi không xác định.')}
            </p>
          ) : null}
          <section className="space-y-3">
            <h3 className="border-b border-line pb-2 text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
              1 · Thông tin liên hệ
            </h3>
            <Field label="Lead phụ trách" required>
              <Select
                value={form.leadId}
                onChange={(event) => {
                  const leadId = event.target.value;
                  setForm((current) => ({
                    ...current,
                    leadId,
                    appointmentTime: getAvailableTime(current.appointmentDate, leadId, current.vin),
                  }));
                  clearLicenseFile();
                  setFormError('');
                }}
                disabled={leadsQuery.isPending}
              >
                <option value="">Chọn Lead đang được phụ trách</option>
                {eligibleLeads.map((lead) => (
                  <option key={lead.id} value={lead.id}>
                    {leadName(lead)} · {leadPhone(lead) || 'Chưa có số điện thoại'} · {lead.leadCode}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Họ và tên">
                <Input
                  value={selectedLead ? leadName(selectedLead) : ''}
                  placeholder="Tự điền theo Lead"
                  readOnly
                  disabled={!selectedLead}
                />
              </Field>
              <Field label="Số điện thoại">
                <Input
                  value={selectedLead ? leadPhone(selectedLead) : ''}
                  placeholder="Tự điền theo Lead"
                  readOnly
                  disabled={!selectedLead}
                />
              </Field>
              <Field label="Email" className="sm:col-span-2">
                <Input
                  value={selectedLeadEmail}
                  placeholder="Lead chưa có email"
                  readOnly
                  disabled={!selectedLead}
                />
              </Field>
            </div>
          </section>

          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="border-b border-line pb-2 text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
              2 · Chọn xe và thời gian
            </h3>
            <Field
              label="VIN xe lái thử"
              required
              hint="Nhập VIN xe trong kho; hệ thống sẽ kiểm tra trạng thái xe và lịch trùng khi lưu."
            >
              <Input
                value={form.vin}
                onChange={(event) => {
                  const vin = event.target.value.toUpperCase();
                  setForm((current) => {
                    const currentAppointment = parseTestDriveDateAndTime(
                      current.appointmentDate,
                      current.appointmentTime,
                    );
                    const staffId = eligibleLeads.find(
                      (lead) => lead.id === current.leadId,
                    )?.assignedSalesStaffId;
                    const keepCurrentTime =
                      currentAppointment !== null &&
                      currentAppointment > new Date() &&
                      !hasTestDriveConflict(
                        rows,
                        currentAppointment,
                        vin,
                        staffId,
                        slotDurationMinutes,
                      );
                    return {
                      ...current,
                      vin,
                      appointmentTime: keepCurrentTime
                        ? current.appointmentTime
                        : getAvailableTime(current.appointmentDate, current.leadId, vin),
                    };
                  });
                  setFormError('');
                }}
                placeholder="Nhập VIN 17 ký tự"
                minLength={17}
                maxLength={17}
                pattern="(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}"
                autoComplete="off"
              />
            </Field>
            <Field label="Ngày lái thử" required>
              <Input
                type="date"
                min={localDateKey(new Date())}
                value={form.appointmentDate}
                onChange={(event) => {
                  const appointmentDate = event.target.value;
                  setForm((current) => ({
                    ...current,
                    appointmentDate,
                    appointmentTime: getAvailableTime(appointmentDate, current.leadId, current.vin),
                  }));
                  setFormError('');
                }}
              />
            </Field>
            <Field label="Giờ lái thử" required hint="Nhập giờ hoặc chọn một khung giờ gợi ý bên dưới.">
              <Input
                type="time"
                step={60}
                min="08:00"
                max="17:59"
                value={form.appointmentTime}
                onChange={(event) => {
                  setForm((current) => ({ ...current, appointmentTime: event.target.value }));
                  setFormError('');
                }}
              />
            </Field>
            <div className="space-y-2">
              <p className="text-[11.5px] font-bold text-ink">Khung giờ gợi ý</p>
              <div className="grid max-h-64 grid-cols-2 gap-3 overflow-y-auto pr-1">
                {TEST_DRIVE_TIME_SLOTS.map((time) => {
                  const candidate = parseTestDriveDateAndTime(form.appointmentDate, time);
                  const staffId = selectedLead?.assignedSalesStaffId;
                  const disabled =
                    !candidate ||
                    candidate <= new Date() ||
                    hasTestDriveConflict(rows, candidate, form.vin, staffId, slotDurationMinutes);
                  const endMinutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + slotDurationMinutes;
                  const label = `${time} – ${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
                  return (
                    <button
                      key={time}
                      type="button"
                      aria-pressed={form.appointmentTime === time}
                      disabled={disabled}
                      onClick={() => {
                        setForm((current) => ({ ...current, appointmentTime: time }));
                        setFormError('');
                      }}
                      className={`min-h-14 rounded-2xl border px-2 py-3 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        form.appointmentTime === time
                          ? 'border-brand-500 bg-brand-50 text-brand-700'
                          : 'border-line bg-white text-ink hover:border-brand-300'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted">
                Mỗi khung giờ kéo dài {slotDurationMinutes} phút. Hệ thống xác nhận xe và nhân viên còn trống khi lưu.
              </p>
            </div>
          </section>

          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="border-b border-line pb-2 text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
              3 · Giấy phép lái xe
            </h3>
            <Field label="Ảnh giấy phép lái xe" required>
              <input
                ref={licenseFileInputRef}
                type="file"
                accept="image/jpeg,image/png"
                aria-label="Ảnh giấy phép lái xe"
                className="sr-only"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0] ?? null;
                  setLicenseFile(file);
                  setUploadedLicenseImage(null);
                  uploadMutation.reset();
                  createMutation.reset();
                  setFormError('');
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => licenseFileInputRef.current?.click()}>
                  {licenseFile ? 'Thay ảnh' : 'Chọn ảnh'}
                </Button>
                {licenseFile ? (
                  <Button variant="ghost" size="sm" onClick={clearLicenseFile}>
                    Xóa ảnh
                  </Button>
                ) : null}
              </div>
              {licensePreviewUrl ? (
                <img
                  src={licensePreviewUrl}
                  alt="Xem trước ảnh giấy phép lái xe"
                  className="mt-2 max-h-36 rounded-xl border border-line object-contain"
                />
              ) : null}
              {uploadedLicenseImage?.leadId === form.leadId ? (
                <span role="status" className="mt-1 block text-[11px] font-semibold text-emerald-700">
                  <Upload size={12} className="mr-1 inline" />
                  Ảnh đã tải lên ({Math.ceil(uploadedLicenseImage.image.sizeBytes / 1024)} KB)
                </span>
              ) : licenseFile ? (
                <span className="mt-1 block truncate text-[11px] text-muted">{licenseFile.name}</span>
              ) : null}
            </Field>
          </section>
        </div>
      </Modal>

      <Modal
        open={editOpen && canWriteAppointments && Boolean(selectedRow && selectedRow.status === 'SCHEDULED')}
        onClose={closeEdit}
        title="Chỉnh lịch lái thử"
        fitViewport
        footer={
          <>
            <Button variant="ghost" onClick={closeEdit}>
              Hủy
            </Button>
            <Button onClick={saveEdit} disabled={patchMutation.isPending}>
              {patchMutation.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {editError ? (
            <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
              {editError}
            </p>
          ) : null}
          {patchMutation.isError ? (
            <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
              {testDriveErrorMessage(patchMutation.error, 'Không thể chỉnh sửa lịch lái thử.')}
            </p>
          ) : null}
          <Field label="VIN xe lái thử" required>
            <Input
              value={editForm.vin}
              onChange={(event) => setEditForm((current) => ({ ...current, vin: event.target.value.toUpperCase() }))}
              minLength={17}
              maxLength={17}
              pattern="(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}"
              autoComplete="off"
            />
          </Field>
          <Field label="Ngày lái thử" required>
            <Input
              type="date"
              min={localDateKey(new Date())}
              value={editForm.appointmentDate}
              onChange={(event) => {
                const appointmentDate = event.target.value;
                setEditForm((current) => ({
                  ...current,
                  appointmentDate,
                  appointmentTime: getEditAvailableTime(appointmentDate, current.vin),
                }));
                setEditError('');
              }}
            />
          </Field>
          <Field label="Giờ lái thử" required hint="Nhập giờ hoặc chọn một khung giờ gợi ý bên dưới.">
            <Input
              type="time"
              step={60}
              min="08:00"
              max="17:59"
              value={editForm.appointmentTime}
              onChange={(event) => {
                setEditForm((current) => ({ ...current, appointmentTime: event.target.value }));
                setEditError('');
              }}
            />
          </Field>
          <div className="space-y-2">
            <p className="text-[11.5px] font-bold text-ink">Khung giờ gợi ý</p>
            <div className="grid max-h-64 grid-cols-2 gap-3 overflow-y-auto pr-1">
              {TEST_DRIVE_TIME_SLOTS.map((time) => {
                const candidate = parseTestDriveDateAndTime(editForm.appointmentDate, time);
                const disabled =
                  !candidate ||
                  candidate <= new Date() ||
                  hasTestDriveConflict(
                    rows,
                    candidate,
                    editForm.vin,
                    selectedRow?.salesStaffId,
                    slotDurationMinutes,
                    selectedRow?.id,
                  );
                const endMinutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + slotDurationMinutes;
                const label = `${time} – ${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
                return (
                  <button
                    key={time}
                    type="button"
                    aria-pressed={editForm.appointmentTime === time}
                    disabled={disabled}
                    onClick={() => {
                      setEditForm((current) => ({ ...current, appointmentTime: time }));
                      setEditError('');
                    }}
                    className={`min-h-14 rounded-2xl border px-2 py-3 text-[13px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      editForm.appointmentTime === time
                        ? 'border-brand-500 bg-brand-50 text-brand-700'
                        : 'border-line bg-white text-ink hover:border-brand-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-muted">
              Mỗi khung giờ kéo dài {slotDurationMinutes} phút. Khung giờ đã có lịch hoặc nằm ngoài giờ làm việc sẽ bị khóa.
            </p>
          </div>
        </div>
      </Modal>

      <Drawer
        open={Boolean(selectedRow)}
        onClose={closeDetails}
        title={selectedRow ? `Lịch lái thử · ${rowCode(selectedRow)}` : ''}
        sub="Thông tin lịch hẹn được đồng bộ từ Sales API"
        footer={
          selectedRow?.status === 'SCHEDULED' && canWriteAppointments ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => openEdit(selectedRow)}>
                Chỉnh lịch
              </Button>
              <Button
                variant="ghost"
                disabled={statusMutation.isPending}
                onClick={() => updateStatus(selectedRow, 'CANCELLED')}
              >
                <X size={14} /> Huỷ lịch
              </Button>
              <Button
                disabled={statusMutation.isPending}
                onClick={() => updateStatus(selectedRow, 'COMPLETED')}
              >
                <Check size={14} /> Đánh dấu hoàn thành
              </Button>
            </div>
          ) : null
        }
      >
        {selectedRow ? (
          <div className="space-y-5">
            {statusMutation.isError ? (
              <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
                Không cập nhật được lịch: {testDriveErrorMessage(statusMutation.error, 'Lỗi không xác định.')}
              </p>
            ) : null}
            {feedbackMutation.isError ? (
              <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-700">
                Không lưu được phản hồi: {testDriveErrorMessage(feedbackMutation.error, 'Lỗi không xác định.')}
              </p>
            ) : null}
            <div className="flex items-center justify-between rounded-2xl bg-mist p-4">
              <div>
                <p className="text-[11px] font-bold text-muted">TRẠNG THÁI LỊCH</p>
                <div className="mt-2">
                  <Badge tone={STATUS_LABEL[selectedRow.status].tone}>{STATUS_LABEL[selectedRow.status].label}</Badge>
                </div>
              </div>
              <div className="grid size-11 place-items-center rounded-xl bg-white text-brand-600">
                <CarFront size={20} />
              </div>
            </div>
            <DetailItem icon={<UserRound size={15} />} label="Khách hàng" value={rowCustomerName(selectedRow)} />
            <DetailItem icon={<Phone size={15} />} label="Số điện thoại" value={rowCustomerPhone(selectedRow)} />
            <DetailItem icon={<CarFront size={15} />} label="VIN xe lái thử" value={selectedRow.vin} />
            <DetailItem
              icon={<CalendarDays size={15} />}
              label="Thời gian bắt đầu – kết thúc"
              value={`${formatDate(selectedRow.appointmentDate)} · ${rowTime(selectedRow)} – ${formatTime(selectedRow.endAt)}`}
            />
            <DetailItem
              icon={<UserRound size={15} />}
              label="Lead phụ trách"
              value={leadsById.get(selectedRow.leadId)?.leadCode ?? selectedRow.leadId}
            />
            <DetailItem
              icon={<UserRound size={15} />}
              label="Nhân viên tư vấn"
              value={
                staffById.get(selectedRow.salesStaffId) ??
                (selectedRow.salesStaffId === user?.id ? user.displayName : selectedRow.salesStaffId)
              }
            />
            {canReassignSelectedRow ? (
              <div className="space-y-2.5 rounded-xl border border-line bg-mist p-3.5">
                <p className="text-[11px] font-bold text-ink">Phân công lại nhân viên phụ trách</p>
                <Field label="Chọn nhân viên mới">
                  <Select
                    aria-label="Phân công lại nhân viên"
                    value={reassignStaffId}
                    disabled={assignMutation.isPending || assigneesQuery.isLoading}
                    onChange={(event) => {
                      setReassignStaffId(event.target.value);
                      setReassignNotice('');
                      setReassignClientError('');
                      assignMutation.reset();
                    }}
                  >
                    <option value="">Chọn nhân viên phụ trách</option>
                    {(assigneesQuery.data ?? []).map((staff) => (
                      <option key={staff.id} value={staff.id}>
                        {staff.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                {reassignClientError || assignMutation.isError ? (
                  <p role="alert" className="text-[12px] font-semibold text-red-700">
                    {reassignClientError || reassignErrorMessage(assignMutation.error)}
                  </p>
                ) : null}
                {reassignNotice ? (
                  <p role="status" className="text-[12px] font-semibold text-emerald-700">
                    {reassignNotice}
                  </p>
                ) : null}
                <Button
                  size="sm"
                  disabled={
                    assignMutation.isPending ||
                    !reassignStaffId ||
                    reassignStaffId === selectedRow.salesStaffId
                  }
                  onClick={saveReassignment}
                >
                  {assignMutation.isPending ? 'Đang lưu phân công…' : 'Phân công lại'}
                </Button>
              </div>
            ) : null}
            {isManager || (
              user?.roles.includes('CAR_SALES_STAFF') &&
              selectedRow.salesStaffId === user.id
            ) ? (
              <TestDriveLicenseImagePreview
                key={selectedRow.id}
                leadId={selectedRow.leadId}
                licenseImageUrl={selectedRow.licenseImageUrl}
                accessToken={session?.accessToken}
              />
            ) : null}
            {selectedRow.status === 'COMPLETED' ? (
              <div className="border-t border-line pt-4">
                {canWriteAppointments ? (
                  <>
                    <Field label="Phản hồi sau lái thử">
                      <Textarea
                        value={feedbackText}
                        onChange={(event) => setFeedbackText(event.target.value)}
                        maxLength={1000}
                        placeholder="Ghi nhận đánh giá và phản hồi của khách…"
                      />
                    </Field>
                    <Button
                      size="sm"
                      className="mt-2"
                      disabled={feedbackMutation.isPending}
                      onClick={saveFeedback}
                    >
                      {feedbackMutation.isPending ? 'Đang lưu…' : 'Lưu phản hồi'}
                    </Button>
                  </>
                ) : (
                  <DetailItem
                    icon={<UserRound size={15} />}
                    label="Phản hồi sau lái thử"
                    value={selectedRow.feedbackNotes?.trim() || 'Chưa ghi nhận phản hồi'}
                  />
                )}
              </div>
            ) : selectedRow.feedbackNotes ? (
              <div className="border-t border-line pt-4">
                <p className="text-[11px] font-bold text-muted">PHẢN HỒI</p>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{selectedRow.feedbackNotes}</p>
              </div>
            ) : null}
            <div className="border-t border-line pt-3 text-[11px] text-muted">
              Tạo lúc {selectedRow.createdAt ? formatDate(selectedRow.createdAt) : 'Không có dữ liệu'}
            </div>
          </div>
        ) : null}
      </Drawer>
        </>
      )}
    </div>
  );
}

function DetailItem({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-muted">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold text-muted">{label}</p>
        <p className="mt-0.5 break-all text-[13px] font-semibold text-ink">{value}</p>
      </div>
    </div>
  );
}

function TestDriveLicenseImagePreview({
  leadId,
  licenseImageUrl,
  accessToken,
}: {
  leadId: string;
  licenseImageUrl: string;
  accessToken?: string;
}) {
  const [previewUrl, setPreviewUrl] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setPreviewUrl('');
    setExternalUrl('');
    setError('');
    setLoading(false);
    if (!licenseImageUrl) return;
    const source = classifyTestDriveLicenseImageUrl(leadId, licenseImageUrl);
    if (source.kind === 'invalid') {
      setError('Đường dẫn ảnh giấy phép lái xe không hợp lệ.');
      return;
    }
    if (source.kind === 'external') {
      setExternalUrl(source.url);
      return;
    }
    if (!accessToken) {
      setError('Phiên đăng nhập không có token để xem ảnh GPLX.');
      return;
    }

    setLoading(true);
    getTestDriveLicenseImage(leadId, licenseImageUrl, accessToken)
      .then((image) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(image);
        setPreviewUrl(objectUrl);
      })
      .catch((cause: unknown) => {
        if (active) setError(errorMessage(cause, 'Không thể tải ảnh GPLX.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [accessToken, leadId, licenseImageUrl]);

  return (
    <div className="border-t border-line pt-4">
      <p className="text-[11px] font-bold text-muted">ẢNH GIẤY PHÉP LÁI XE</p>
      {loading ? <p className="mt-2 text-[12px] text-muted">Đang tải ảnh…</p> : null}
      {error ? <p role="alert" className="mt-2 text-[12px] text-red-700">{error}</p> : null}
      {previewUrl ? (
        <img
          src={previewUrl}
          alt="Ảnh giấy phép lái xe"
          className="mt-2 max-h-72 rounded-xl border border-line object-contain"
        />
      ) : null}
      {externalUrl ? (
        <p className="mt-2 text-[12px] text-muted">
          Ảnh được lưu bên ngoài Sales API.{' '}
          <a href={externalUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">
            Mở ảnh giấy phép lái xe
          </a>
        </p>
      ) : null}
      {!licenseImageUrl ? <p className="mt-2 text-[12px] text-muted">Chưa có ảnh GPLX.</p> : null}
    </div>
  );
}

function MonthCalendar({
  dates,
  selectedDate,
  currentMonth,
  rows,
  showStaff,
  staffById,
  onSelectDate,
  onSelectRow,
}: {
  dates: Date[];
  selectedDate: Date;
  currentMonth: number;
  rows: TestDriveResponse[];
  showStaff: boolean;
  staffById: Map<string, string>;
  onSelectDate: (date: Date) => void;
  onSelectRow: (row: TestDriveResponse) => void;
}) {
  const weekdays = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-7 border-b border-line bg-mist/40">
          {weekdays.map((day) => (
            <div key={day} className="px-3 py-2.5 text-center text-[10px] font-extrabold tracking-wide text-muted uppercase">
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {dates.map((date) => {
            const dateRows = rows.filter((row) => rowDateKey(row) === localDateKey(date));
            const isCurrentMonth = date.getMonth() === currentMonth;
            const isSelected = sameDay(date, selectedDate);
            return (
              <div
                key={localDateKey(date)}
                className={`min-h-[112px] border-r border-b border-line p-2 last:border-r-0 ${
                  isCurrentMonth ? 'bg-white' : 'bg-mist/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectDate(startOfDay(date))}
                  className={`grid size-7 place-items-center rounded-full text-[11px] font-bold ${
                    isSelected ? 'bg-brand-600 text-white' : isCurrentMonth ? 'text-ink hover:bg-mist' : 'text-muted/60'
                  }`}
                >
                  {date.getDate()}
                </button>
                <div className="mt-1.5 space-y-1">
                  {dateRows.slice(0, 3).map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => onSelectRow(row)}
                      className={`w-full truncate rounded-md border-l-2 px-1.5 py-1 text-left text-[10px] font-semibold ${
                        row.status === 'CANCELLED'
                          ? 'border-rose-400 bg-rose-50 text-rose-700'
                          : row.status === 'COMPLETED'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-brand-500 bg-brand-50 text-brand-700'
                      }`}
                    >
                      <span className="block truncate">{rowTime(row)} · {rowCustomerName(row)}</span>
                      <span className="block truncate font-mono text-[9px]">{row.vin}</span>
                      {showStaff ? (
                        <span className="block truncate text-[9px] opacity-75">
                          {staffById.get(row.salesStaffId) ?? `NV · ${row.salesStaffId.slice(0, 8)}`}
                        </span>
                      ) : null}
                    </button>
                  ))}
                  {dateRows.length > 3 ? <p className="px-1 text-[10px] font-bold text-muted">+{dateRows.length - 3} lịch khác</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DayWeekCalendar({
  dates,
  rows,
  showStaff,
  staffById,
  onSelectRow,
}: {
  dates: Date[];
  rows: TestDriveResponse[];
  showStaff: boolean;
  staffById: Map<string, string>;
  onSelectRow: (row: TestDriveResponse) => void;
}) {
  const weekdays = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const visibleRows = rows.filter((row) => {
    const appointment = rowDate(row);
    const minutes = appointment.getHours() * 60 + appointment.getMinutes();
    return (
      dates.some((date) => rowDateKey(row) === localDateKey(date)) &&
      minutes >= HOUR_START * 60 &&
      minutes < HOUR_END * 60
    );
  });

  return (
    <div className="thin-scrollbar overflow-x-auto">
      <div className="min-w-[760px]">
        <div
          className="grid border-b border-line bg-white"
          style={{ gridTemplateColumns: `64px repeat(${dates.length}, minmax(0, 1fr))` }}
        >
          <div className="border-r border-line" />
          {dates.map((date) => (
            <div key={localDateKey(date)} className="border-r border-line px-2 py-3 text-center last:border-r-0">
              <p className="text-[10px] font-bold text-muted">{weekdays[date.getDay()]}</p>
              <p className={`mt-1 text-[13px] font-extrabold ${sameDay(date, new Date()) ? 'text-brand-600' : 'text-ink'}`}>
                {date.getDate()}{' '}
                <span className="text-[10px] font-semibold text-muted">
                  {date.toLocaleDateString('vi-VN', { month: 'short' })}
                </span>
              </p>
            </div>
          ))}
        </div>
        <div className="grid" style={{ gridTemplateColumns: `64px repeat(${dates.length}, minmax(0, 1fr))` }}>
          <div className="border-r border-line bg-white">
            {Array.from({ length: HOUR_END - HOUR_START }, (_, index) => HOUR_START + index).map((hour) => (
              <div key={hour} className="h-[68px] border-b border-line px-2 pt-1.5 text-right text-[10px] font-semibold text-muted">
                {String(hour).padStart(2, '0')}:00
              </div>
            ))}
          </div>
          {dates.map((date) => {
            const dateRows = visibleRows.filter((row) => rowDateKey(row) === localDateKey(date));
            const columnLayouts = layoutAppointmentColumns(dateRows);
            return (
              <div key={localDateKey(date)} className="relative border-r border-line last:border-r-0">
                {Array.from({ length: HOUR_END - HOUR_START }, (_, index) => (
                  <div key={index} className="h-[68px] border-b border-line bg-white" />
                ))}
                {dateRows.map((row) => {
                  const layout = columnLayouts.get(row.id);
                  if (!layout) return null;
                  const appointment = rowDate(row);
                  const minutesFromStart =
                    appointment.getHours() * 60 + appointment.getMinutes() - HOUR_START * 60;
                  const top = (minutesFromStart / 60) * SLOT_HEIGHT + 3;
                  const end = new Date(row.endAt);
                  const dayEnd = new Date(appointment);
                  dayEnd.setHours(HOUR_END, 0, 0, 0);
                  const durationMinutes = Number.isFinite(end.getTime()) && end > appointment
                    ? (Math.min(end.getTime(), dayEnd.getTime()) - appointment.getTime()) / 60_000
                    : 60;
                  const height = Math.max(
                    18,
                    (Math.max(0, durationMinutes) / 60) * SLOT_HEIGHT - 6,
                  );
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => onSelectRow(row)}
                      title={`${rowTime(row)} · ${rowCustomerName(row)} · ${row.vin}`}
                      className={`absolute z-10 overflow-hidden rounded-lg border-l-[3px] p-1.5 text-left shadow-sm transition hover:brightness-[0.98] ${
                        row.status === 'CANCELLED'
                          ? 'border-rose-400 bg-rose-50 text-rose-800'
                          : row.status === 'COMPLETED'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                            : 'border-brand-500 bg-brand-50 text-brand-800'
                      }`}
                      style={{
                        top,
                        height,
                        left: `calc(${(layout.lane / layout.laneCount) * 100}% + 4px)`,
                        width: `calc(${100 / layout.laneCount}% - 8px)`,
                      }}
                    >
                      <span className="block truncate text-[10px] font-extrabold tabular-nums">
                        {rowTime(row)} · {rowCustomerName(row)}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[9px]">{row.vin}</span>
                      <span className="mt-0.5 block truncate text-[9px] opacity-75">
                        {showStaff
                          ? staffById.get(row.salesStaffId) ?? `NV · ${row.salesStaffId.slice(0, 8)}`
                          : STATUS_LABEL[row.status].label}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function layoutAppointmentColumns(rows: TestDriveResponse[]) {
  const intervals = rows
    .map((row) => {
      const start = Date.parse(row.appointmentDate);
      const endAt = Date.parse(row.endAt);
      const end = Number.isFinite(endAt) && endAt > start ? endAt : start + 60 * 60_000;
      return { id: row.id, start, end };
    })
    .filter((interval) => Number.isFinite(interval.start))
    .sort((first, second) => first.start - second.start || first.end - second.end);
  const layouts = new Map<string, { lane: number; laneCount: number }>();
  let group: typeof intervals = [];
  let groupEnd = Number.NEGATIVE_INFINITY;

  const placeGroup = () => {
    const laneEnds: number[] = [];
    const assignments: Array<{ id: string; lane: number }> = [];
    for (const interval of group) {
      let lane = laneEnds.findIndex((end) => end <= interval.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(interval.end);
      } else {
        laneEnds[lane] = interval.end;
      }
      assignments.push({ id: interval.id, lane });
    }
    for (const assignment of assignments) {
      layouts.set(assignment.id, { lane: assignment.lane, laneCount: laneEnds.length });
    }
  };

  for (const interval of intervals) {
    if (group.length && interval.start >= groupEnd) {
      placeGroup();
      group = [];
      groupEnd = Number.NEGATIVE_INFINITY;
    }
    group.push(interval);
    groupEnd = Math.max(groupEnd, interval.end);
  }
  if (group.length) placeGroup();
  return layouts;
}
