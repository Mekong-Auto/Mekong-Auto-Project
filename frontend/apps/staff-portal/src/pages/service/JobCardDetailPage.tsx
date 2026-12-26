import { DropdownSelect as Select } from '../../shared/components/dropdown-select';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Image as ImageIcon,
  ListChecks,
  PackageSearch,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Star,
  Wrench,
} from 'lucide-react';
import {
  ApiError,
  assignStaffJobTask,
  cancelStaffJobCard,
  cancelStaffJobCardTask,
  checkStaffRecallByVin,
  checkoutStaffJobCard,
  createStaffJobTask,
  decideStaffJobTaskApproval,
  describeWorkshopError,
  dispatchStaffJobCard,
  getStaffJobCard,
  getStaffReception,
  getStaffServiceBays,
  getStaffVehicle,
  getStaffVehicleServiceHistory,
  listStaffCsat,
  listStaffJobCardBackorders,
  listStaffJobCardChangeLogs,
  listStaffJobTasks,
  listStaffQuotations,
  listStaffReceptions,
  listStaffServiceOperations,
  listStaffTechnicians,
  listStaffWarrantyClaims,
  sendStaffQuotation,
  updateStaffJobCard,
  updateStaffJobCardInspectionSelection,
  updateStaffJobCardStatus,
  updateStaffJobCardTask,
  type StaffFuelLevel,
  type StaffJobTask,
  type StaffQuotation,
  type StaffServiceBay,
  type StaffSkippedTask,
  type StaffTechnician,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Drawer, EmptyState, Field, Input, Modal, PageHeader, Textarea } from '@mekong/ui';
import { useAuth } from '@mekong/auth';
import { Can } from '../../app/guards';
import { formatCompact, formatDate, formatDateTime, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { cn } from '@mekong/ui';
import {
  FUEL_LABELS,
  SERVICE_TYPE_LABELS,
  laborOfTasks,
  quotationPartsOf,
} from '../../features/service/quotation/quotation-utils';
import { QuotationComposer } from '../../features/service/quotation/QuotationComposer';
import { QuotationDetailContent } from '../../features/service/quotation/QuotationDetailContent';
import { InspectionFlowCard } from '../../features/service/components/InspectionFlowCard';
import { TechnicianTaskNotes } from '../../features/service/components/TechnicianTaskNotes';
import { WarrantyRecallPanel } from '../../features/service/components/WarrantyRecallPanel';
import { PolicyJobCardPanel } from '../../features/service/components/PolicyJobCardPanel';
import { SearchableSelect, type PickerOption } from '../../features/service/components/SearchableSelect';
import { DatePicker } from '../../shared/components/date-picker';
import {
  activeInspectionPackages,
  inspectionGroupsFor,
  inspectionPackageOf,
  parseInspectionSelection,
} from '../../features/service/workflow/inspection';
import { useInspectionCatalog } from '../../features/service/workflow/useInspectionCatalog';
import {
  FLOW_LANE_META,
  REQUEST_MODE_LABEL,
  REQUEST_MODE_OPTIONS,
  deriveLane,
  diagnosisNotes,
  diagnosisStateOf,
  diagnosisTasksOf,
  encodeDiagnosisBrief,
  encodeFlowMeta,
  flowStages,
  handoffChecklist,
  isDiagnosisTask,
  parseFindingLines,
  parseFlowMeta,
  promisedAtOf,
  quotationSendGuard,
  stageIndex,
  suggestRequestMode,
  tasksNeedingCatalogPrice,
  type FlowMeta,
  type RequestMode,
} from '../../features/service/workflow/reception-flow';
import { describeJobCardChangeLog } from '../../features/service/workflow/job-card-change-log';
import { hasWorkshopReportAccess } from '../../features/service/workflow/analytics-helpers';
import { branchTasksOf, isRecallTask, isZeroCostTask, VERIFY_BRANCH_LABEL } from '../../features/service/workflow/warranty-recall';
import { hasStaffRole, isTechnicianRole } from '../../shared/lib/roles';

/** BE chặn sửa/huỷ Job Card ở các trạng thái này (JobCardService.updateDetails/cancel). */
const LOCKED_STATUSES = ['COMPLETED', 'CLOSED', 'CANCELLED', 'PAYMENT_PENDING', 'INSPECTION_COMPLETED'];
/** BE JobTaskService.EDITABLE_JOB_CARD_STATUSES — cố vấn/quản đốc chỉ được thêm/sửa/huỷ task ở các trạng thái này. */
const ADVISOR_TASK_MUTABLE_STATUSES = ['INTAKE', 'INSPECTING', 'CUSTOMER_APPROVED', 'IN_PROGRESS', 'WAITING_PARTS'];
/** BE JobTaskService.update — KTV chỉ được sửa notes khi Job Card ở các trạng thái này. */
const TECHNICIAN_NOTES_EDITABLE_STATUSES = ['INTAKE', 'INSPECTING', 'IN_PROGRESS', 'WAITING_PARTS'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Chuẩn hóa ISO datetime có offset (+07:00 / Z) sang LocalDateTime không offset khớp JobCardUpdateRequest.java. */
function toLocalDateTimeValue(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?)/);
  return match ? match[1] : trimmed;
}

const FUEL_OPTIONS: { value: StaffFuelLevel; label: string }[] = [
  { value: 'FULL', label: 'Đầy' },
  { value: 'THREE_QUARTER', label: '3/4' },
  { value: 'HALF', label: '1/2' },
  { value: 'QUARTER', label: '1/4' },
  { value: 'EMPTY', label: 'Cạn' },
];

const BACKORDER_STATUS_LABEL: Record<string, string> = {
  ORDERED_FACTORY: 'Đã đặt nhà máy',
  PENDING: 'Chờ đặt',
  IN_TRANSIT: 'Đang về',
  PARTIAL: 'Về một phần',
  RECEIVED: 'Đã về đủ',
  CANCELLED: 'Đã huỷ',
};

/** BE trả message tiếng Việt trong body; ưu tiên message đó, sau đó mới tới bảng mã lỗi chung. */
function jobCardErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const body = error.details as { code?: unknown; message?: unknown } | undefined;
    const code = typeof body?.code === 'string' ? body.code : '';
    if (code && !['DATA_CONFLICT', 'INVALID_REQUEST', 'RESOURCE_NOT_FOUND'].includes(code)
      && typeof body?.message === 'string' && body.message.trim()) {
      return body.message;
    }
  }
  return describeWorkshopError(error, fallback);
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function bayPickerOption(bay: StaffServiceBay, selectedValue: string): PickerOption {
  const busy = bay.status === 'BUSY';
  return {
    value: String(bay.id),
    label: `Khoang ${bay.bayNumber}`,
    sublabel: busy ? 'Đang có xe trong khoang' : 'Sẵn sàng tiếp nhận xe',
    status: busy ? 'busy' : 'available',
    statusLabel: busy ? 'Đang bận' : 'Sẵn sàng',
    disabled: busy && String(bay.id) !== selectedValue,
    keywords: `khoang bay ${bay.bayNumber}`,
  };
}

function technicianPickerOption(technician: StaffTechnician, selectedValue: string): PickerOption {
  const status =
    technician.status === 'AVAILABLE'
      ? 'available'
      : technician.status === 'BUSY'
        ? 'busy'
        : 'inactive';
  return {
    value: technician.id,
    label: technician.fullName,
    sublabel: 'Kỹ thuật viên',
    leading: initialsOf(technician.fullName),
    status,
    statusLabel:
      status === 'available' ? 'Sẵn sàng' : status === 'busy' ? 'Đang bận' : 'Ngừng hoạt động',
    disabled: technician.status !== 'AVAILABLE' && technician.id !== selectedValue,
    keywords: `ky thuat vien ktv ${technician.fullName}`,
  };
}

export function JobCardDetailPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { catalog: inspectionCatalog } = useInspectionCatalog();
  const { user } = useAuth();
  const hasAnyRole = (allowed: string[]) => allowed.some((role) => hasStaffRole(user?.roles, role));
  const canQuote = user?.permissions.includes('QUOTE_CREATE') ?? false;
  const canAssign = user?.permissions.includes('JOB_CARD_ASSIGN') ?? false;
  const canUpdate = user?.permissions.includes('JOB_CARD_UPDATE') ?? false;
  const canHandover = user?.permissions.includes('HANDOVER_MANAGE') ?? false;
  const canOpenBackordersModule = user?.permissions.includes('BACKORDER_CREATE') ?? false;
  const canViewVehicleLifecycle = hasWorkshopReportAccess(user?.roles);
  const isTechnician = isTechnicianRole(user?.roles);
  // BE chỉ cho SERVICE_ADVISOR (không phải mọi role quản lý phiếu) quyết định hạng mục thay khách.
  const isServiceAdvisor = hasStaffRole(user?.roles, 'SERVICE_ADVISOR');
  // BE SecurityConfig giới hạn PATCH /job-cards/*, /inspection-selection, POST /tasks cho SERVICE_ADVISOR & FOREMAN_QC.
  const canManageCard =
    canUpdate &&
    !isTechnician &&
    ((user?.roles?.length ?? 0) === 0 || hasAnyRole(['SERVICE_ADVISOR', 'FOREMAN_QC']));
  const canViewReceptions =
    (user?.roles?.length ?? 0) === 0 || hasAnyRole(['SERVICE_ADVISOR', 'FOREMAN_QC']);
  const canViewQuotations =
    (user?.roles?.length ?? 0) === 0 ||
    hasAnyRole(['SERVICE_ADVISOR', 'FOREMAN_QC', 'WARRANTY_SPECIALIST']);
  const canViewServiceHistory =
    (user?.roles?.length ?? 0) === 0 ||
    hasAnyRole(['ADMIN', 'SYSTEM_ADMIN', 'SERVICE_ADVISOR', 'FOREMAN_QC', 'TECHNICIAN', 'WARRANTY_SPECIALIST']);
  const canViewBackorders =
    (user?.roles?.length ?? 0) === 0 ||
    hasAnyRole(['SERVICE_ADVISOR', 'FOREMAN_QC', 'WARRANTY_SPECIALIST']);
  const canCheckRecall =
    (user?.roles?.length ?? 0) === 0 ||
    hasAnyRole(['ADMIN', 'SYSTEM_ADMIN', 'SERVICE_ADVISOR', 'FOREMAN_QC', 'WARRANTY_SPECIALIST']);
  const canViewCsat = hasAnyRole(['SERVICE_ADVISOR', 'FOREMAN_QC']);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<StaffQuotation | null>(null);
  const [selectedQuotationId, setSelectedQuotationId] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [taskError, setTaskError] = useState('');
  const [taskForm, setTaskForm] = useState({
    operationCode: '',
    taskName: '',
    standardLaborHours: '',
    hourlyRate: '',
    sourceSalesItemId: '',
  });
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ intakeOdometer: '', fuelLevel: 'HALF' as StaffFuelLevel, initialSymptoms: '' });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [taskEdit, setTaskEdit] = useState<StaffJobTask | null>(null);
  const [taskEditForm, setTaskEditForm] = useState({
    taskName: '',
    standardLaborHours: '',
    notes: '',
    operationCode: '',
    sourceSalesItemId: '',
  });
  const [taskCancel, setTaskCancel] = useState<StaffJobTask | null>(null);
  const [taskCancelReason, setTaskCancelReason] = useState('');
  const [taskApproval, setTaskApproval] = useState<StaffJobTask | null>(null);
  const [taskApprovalDecision, setTaskApprovalDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [taskApprovalReason, setTaskApprovalReason] = useState('');
  const [taskApprovalError, setTaskApprovalError] = useState('');
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [handoffForm, setHandoffForm] = useState({
    requestMode: 'INSPECT_THEN_REPAIR' as RequestMode,
    promisedAt: '',
    advisorNote: '',
    keyReceived: true,
  });
  const [findingsDraft, setFindingsDraft] = useState('');
  const [findingsError, setFindingsError] = useState('');
  const [packageChangeOpen, setPackageChangeOpen] = useState(false);
  const [packageDraft, setPackageDraft] = useState<{ packageCode: string; systems: string[] }>({
    packageCode: '',
    systems: [],
  });
  const [packageChangeError, setPackageChangeError] = useState('');
  // null = bám theo bước đang hoạt động; số = người dùng đang xem một bước khác.
  const [stageView, setStageView] = useState<number | null>(null);
  const [activityTab, setActivityTab] = useState<'logs' | 'history'>('logs');
  // Mặc định giao khoang/KTV cho cả xe; bảng phân công từng hạng mục chỉ mở khi cần chia việc (ngoại lệ).
  const [perTaskAssignOpen, setPerTaskAssignOpen] = useState(false);
  const [dispatchForm, setDispatchForm] = useState({
    bayId: '',
    leadTechnicianId: '',
    helperTechnicianId: '',
  });
  const [dispatchError, setDispatchError] = useState('');
  const [dispatchSkipped, setDispatchSkipped] = useState<StaffSkippedTask[]>([]);
  const [taskAssignDrafts, setTaskAssignDrafts] = useState<
    Record<string, { technicianId: string; bayId: string }>
  >({});
  const [taskAssignErrors, setTaskAssignErrors] = useState<Record<string, string>>({});
  const [pendingAssignTaskId, setPendingAssignTaskId] = useState<string | null>(null);

  const jobQuery = useQuery({
    queryKey: ['staff-job-card', id],
    queryFn: () => getStaffJobCard(id),
    enabled: Boolean(id),
  });
  // Job Card mở trước khi FE chép ảnh: tạm hiển thị ảnh hiện trạng của phiếu tiếp nhận cùng VIN.
  const receptionPhotoFallbackQuery = useQuery({
    queryKey: ['staff-receptions', 'photo-fallback', jobQuery.data?.vin],
    queryFn: async () => {
      const list = await listStaffReceptions({ vin: jobQuery.data!.vin, page: 1, size: 10 });
      for (const entry of list.data ?? []) {
        if (entry.status === 'CANCELLED') continue;
        const detail = await getStaffReception(entry.id);
        if (detail.photos.length > 0) return detail.photos.map((photo) => photo.photoUrl);
      }
      return [];
    },
    enabled:
      canViewReceptions &&
      Boolean(jobQuery.data?.vin) &&
      (jobQuery.data?.intakePhotos ?? []).length === 0,
    retry: false,
    staleTime: 60_000,
  });
  const receptionDetailQuery = useQuery({
    queryKey: ['staff-reception-detail-for-job', jobQuery.data?.receptionId],
    queryFn: () => getStaffReception(jobQuery.data!.receptionId as string),
    enabled: canViewReceptions && Boolean(jobQuery.data?.receptionId),
    retry: false,
    staleTime: 60_000,
  });
  const tasksQuery = useQuery({
    queryKey: ['staff-job-tasks', id],
    queryFn: () => listStaffJobTasks(id),
    enabled: Boolean(id),
  });
  const quotationsQuery = useQuery({
    queryKey: ['staff-quotations', id],
    queryFn: () => listStaffQuotations(id),
    enabled: canViewQuotations && Boolean(id),
  });
  const vin = jobQuery.data?.vin;
  const verifyServiceType =
    jobQuery.data?.serviceType === 'RECALL_SERVICE' || jobQuery.data?.serviceType === 'WARRANTY_CLAIM';
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin as string),
    enabled: Boolean(vin),
    retry: false,
  });
  const recallCheckQuery = useQuery({
    queryKey: ['staff-recall-check', vin],
    queryFn: () => checkStaffRecallByVin(vin as string),
    enabled: canCheckRecall && Boolean(verifyServiceType && vin && vin.length === 17),
    retry: false,
    staleTime: 60_000,
  });
  const warrantyClaimsQuery = useQuery({
    queryKey: ['staff-warranty-claims', vin],
    queryFn: () => listStaffWarrantyClaims({ vin: vin as string }),
    enabled: Boolean(verifyServiceType && vin),
    retry: false,
    staleTime: 30_000,
  });
  const historyQuery = useQuery({
    queryKey: ['staff-service-history', vin],
    queryFn: () => getStaffVehicleServiceHistory(vin as string),
    enabled: canViewServiceHistory && Boolean(vin),
    retry: false,
  });
  const model = vehicleQuery.data?.model ?? undefined;
  const operationsQuery = useQuery({
    queryKey: ['staff-service-operations', model ?? 'ALL'],
    queryFn: () => listStaffServiceOperations(model ? { model } : {}),
    enabled: canManageCard && Boolean(id),
  });
  const techniciansQuery = useQuery({
    queryKey: ['staff-technicians', id],
    queryFn: () => listStaffTechnicians(id),
    enabled: canAssign && Boolean(id),
    retry: false,
    staleTime: 60_000,
  });
  const baysQuery = useQuery({
    queryKey: ['staff-service-bays', id],
    queryFn: () => getStaffServiceBays(id),
    enabled: canAssign && Boolean(id),
    retry: false,
    staleTime: 60_000,
  });
  const logsQuery = useQuery({
    queryKey: ['staff-job-card-logs', id],
    queryFn: () => listStaffJobCardChangeLogs(id),
    enabled: Boolean(id),
    retry: false,
    staleTime: 15_000,
  });
  const backordersQuery = useQuery({
    queryKey: ['staff-job-backorders', id],
    queryFn: () => listStaffJobCardBackorders(id),
    enabled: canViewBackorders && Boolean(id),
    retry: false,
  });
  const csatQuery = useQuery({
    queryKey: ['staff-csat'],
    queryFn: () => listStaffCsat(),
    enabled: Boolean(id) && canViewCsat,
    retry: false,
    staleTime: 60_000,
  });

  const tasks = tasksQuery.data ?? [];
  const quotations = useMemo(() => {
    const sorted = [...(quotationsQuery.data ?? [])].sort((a, b) => b.quotationVersion - a.quotationVersion);
    // Bản nháp chỉ cố vấn thấy; quản đốc/KTV chỉ thấy báo giá đã gửi khách.
    return canQuote ? sorted : sorted.filter((item) => item.status !== 'DRAFT');
  }, [quotationsQuery.data, canQuote]);
  const currentQuotation = quotations.find((item) => item.current) ?? null;
  const selectedQuotation = quotations.find((item) => item.id === selectedQuotationId) ?? null;
  const labor = laborOfTasks(tasks);
  const finishedCount = tasks.filter((task) => task.status === 'FINISHED').length;
  const defaultRate = tasks[0]?.hourlyRate && tasks[0].hourlyRate > 0 ? tasks[0].hourlyRate : null;
  // BE chặn phân công hạng mục đang chờ khách duyệt (JOB_TASK_APPROVAL_REQUIRED) — loại từ đầu
  // để không gán dở dang rồi mới gặp 409 giữa danh sách.
  const taskIsAssignable = (task: StaffJobTask) =>
    (task.status === 'PENDING' || task.status === 'DISPATCHED') &&
    (task.approvalStatus == null || task.approvalStatus === 'NOT_REQUIRED' || task.approvalStatus === 'APPROVED');
  const diagnosisSignature = diagnosisTasksOf(tasks)
    .map((task) => `${task.id}:${task.status}:${task.notes ?? ''}`)
    .join('|');

  // Kết quả kiểm tra nằm trong ghi chú hạng mục DIAGNOSIS; đồng bộ lại khi BE trả bản mới
  // (KTV/quản đốc cập nhật) để cố vấn lập báo giá trên đúng dữ liệu.
  useEffect(() => {
    setFindingsDraft(diagnosisNotes(tasksQuery.data ?? []));
    setFindingsError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagnosisSignature]);

  // Đổi Job Card qua URL (:id) thì đặt lại toàn bộ form/modal/lỗi nội bộ tránh rò state cũ.
  useEffect(() => {
    setComposerOpen(false);
    setEditingQuotation(null);
    setSelectedQuotationId(null);
    setFlash(null);
    setTaskError('');
    setTaskForm({
      operationCode: '',
      taskName: '',
      standardLaborHours: '',
      hourlyRate: '',
      sourceSalesItemId: '',
    });
    setEditOpen(false);
    setCancelOpen(false);
    setCancelReason('');
    setTaskEdit(null);
    setTaskCancel(null);
    setTaskCancelReason('');
    setTaskApproval(null);
    setTaskApprovalReason('');
    setTaskApprovalError('');
    setHandoffOpen(false);
    setFindingsError('');
    setPackageChangeOpen(false);
    setPackageChangeError('');
    setStageView(null);
    setPerTaskAssignOpen(false);
    setDispatchForm({ bayId: '', leadTechnicianId: '', helperTechnicianId: '' });
    setDispatchError('');
    setDispatchSkipped([]);
    setTaskAssignDrafts({});
    setTaskAssignErrors({});
    setPendingAssignTaskId(null);
  }, [id]);

  // Trạng thái Job Card đổi (thao tác, đồng bộ) thì quay về bám bước đang hoạt động.
  useEffect(() => {
    setStageView(null);
  }, [jobQuery.data?.status]);

  const handledInspectionHashRef = useRef<string | null>(null);
  const inspectionScrollTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (inspectionScrollTimerRef.current !== null) {
        window.clearTimeout(inspectionScrollTimerRef.current);
      }
    },
    [],
  );

  // Hỗ trợ deep-link #inspection-flow từ DashboardPage/TasksPage: mở đúng bước Kiểm tra và cuộn tới neo đúng 1 lần.
  useEffect(() => {
    if (location.hash !== '#inspection-flow') {
      handledInspectionHashRef.current = null;
      return;
    }
    if (!jobQuery.data) return;
    const hashKey = `${id}:${location.hash}`;
    if (handledInspectionHashRef.current === hashKey) return;
    handledInspectionHashRef.current = hashKey;
    const currentJob = jobQuery.data;
    const parsedFlow = parseFlowMeta(currentJob.initialSymptoms);
    const mode: RequestMode =
      parsedFlow.meta.requestMode ??
      suggestRequestMode(currentJob.serviceType, parsedFlow.body, (tasksQuery.data?.length ?? 0) > 0);
    const currentLane = parsedFlow.meta.lane ?? deriveLane(currentJob.serviceType, mode);
    const currentStages = flowStages(currentLane, {
      customerPayExtras: parsedFlow.meta.customerPayExtras === true,
    });
    const inspectIdx = currentStages.findIndex((stage) => stage.id === 'INSPECTING');
    if (inspectIdx >= 0) {
      setStageView(inspectIdx);
    }
    if (inspectionScrollTimerRef.current !== null) {
      window.clearTimeout(inspectionScrollTimerRef.current);
    }
    inspectionScrollTimerRef.current = window.setTimeout(() => {
      inspectionScrollTimerRef.current = null;
      document.getElementById('inspection-flow')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }, 50);
  }, [location.hash, id, jobQuery.data, tasksQuery.data?.length]);

  const flashTimerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    },
    [],
  );
  const notify = (message: string) => {
    setFlash(message);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash(null), 3200);
  };

  const refreshQuotations = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-quotations', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', id] });
  };

  const sendMutation = useMutation({
    mutationFn: async (quotation: StaffQuotation) => {
      // Cổng FE: chặn gửi báo giá khi hạng mục còn 0 giờ/0đ (BE sẽ tính tiền công = 0).
      const guard = quotationSendGuard(tasksQuery.data ?? []);
      if (guard.blockers.length > 0) {
        throw new Error(guard.blockers[0]);
      }
      const sent = await sendStaffQuotation(quotation.id);
      if (jobQuery.data?.status === 'INTAKE') {
        await updateStaffJobCardStatus(id, 'QUOTED');
      }
      return sent;
    },
    onSuccess: (sent) => {
      refreshQuotations();
      notify(`Đã gửi báo giá v${sent.quotationVersion} cho khách — chờ khách duyệt trên cổng khách hàng.`);
    },
    onError: (error) => {
      notify(
        error instanceof ApiError
          ? describeWorkshopError(error, 'Không gửi được báo giá. Tải lại trang rồi thử lại.')
          : error instanceof Error
            ? error.message
            : 'Không gửi được báo giá. Tải lại trang rồi thử lại.',
      );
    },
  });

  const invalidateAssignments = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-technicians', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-service-bays', id] });
  };

  const dispatchMutation = useMutation({
    mutationFn: (payload: {
      bayId: number;
      leadTechnicianId: string;
      helperTechnicianId?: string;
    }) => dispatchStaffJobCard(id, payload),
    onSuccess: (result) => {
      setDispatchError('');
      setDispatchSkipped(result.skippedTasks ?? []);
      setDispatchForm({ bayId: '', leadTechnicianId: '', helperTechnicianId: '' });
      invalidateAssignments();
      const team = [result.leadTechnicianName, result.helperTechnicianName].filter(Boolean).join(' + ');
      if (result.dispatchedTaskCount > 0 && (result.skippedTasks ?? []).length === 0) {
        notify(
          `Đã phân công ${result.dispatchedTaskCount} hạng mục cho ${team || 'KTV'}${result.bayNumber ? ` · Khoang ${result.bayNumber}` : ''}.`,
        );
      } else if (result.dispatchedTaskCount > 0) {
        notify(
          `Đã phân công ${result.dispatchedTaskCount} hạng mục cho ${team || 'KTV'}${result.bayNumber ? ` · Khoang ${result.bayNumber}` : ''}, nhưng còn ${result.skippedTasks.length} hạng mục bị bỏ qua — xem chi tiết bên dưới.`,
        );
      } else {
        notify(`Chưa có hạng mục nào được phân công — ${result.skippedTasks.length} hạng mục bị bỏ qua.`);
      }
    },
    onError: (error) => {
      setDispatchSkipped([]);
      setDispatchError(
        describeWorkshopError(error, 'Không phân công được cả xe. Kiểm tra khoang/KTV đang bận rồi thử lại.'),
      );
      void queryClient.invalidateQueries({ queryKey: ['staff-technicians', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-service-bays', id] });
    },
  });

  const assignTaskMutation = useMutation({
    mutationFn: (input: { taskId: string; technicianId: string; bayId: number }) =>
      assignStaffJobTask(id, input.taskId, {
        technicianId: input.technicianId,
        bayId: input.bayId,
      }),
    onSuccess: (task, input) => {
      setPendingAssignTaskId(null);
      setTaskAssignErrors((current) => {
        const next = { ...current };
        delete next[input.taskId];
        return next;
      });
      setTaskAssignDrafts((current) => {
        const next = { ...current };
        delete next[input.taskId];
        return next;
      });
      invalidateAssignments();
      notify(`Đã phân công "${task.taskName}" cho ${task.technicianName ?? 'KTV'}${task.bayNumber ? ` · ${task.bayNumber}` : ''}.`);
    },
    onError: (error, input) => {
      setPendingAssignTaskId(null);
      // Giữ form đang chọn để người dùng sửa; hiển thị lỗi nghiệp vụ và làm mới tình trạng KTV/khoang.
      setTaskAssignErrors((current) => ({
        ...current,
        [input.taskId]: describeWorkshopError(
          error,
          'Không phân công được hạng mục. Kiểm tra KTV/khoang đang bận.',
        ),
      }));
      void queryClient.invalidateQueries({ queryKey: ['staff-technicians', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-service-bays', id] });
    },
  });

  const taskMutation = useMutation({
    mutationFn: () => {
      const salesItemId = taskForm.sourceSalesItemId.trim();
      return createStaffJobTask(id, {
        taskName: taskForm.taskName.trim(),
        standardLaborHours: Number(taskForm.standardLaborHours),
        hourlyRate: Number(taskForm.hourlyRate),
        ...(taskForm.operationCode ? { operationCode: taskForm.operationCode } : {}),
        ...(salesItemId ? { sourceSalesItemId: salesItemId } : {}),
      });
    },
    onSuccess: () => {
      setTaskForm({ operationCode: '', taskName: '', standardLaborHours: '', hourlyRate: '', sourceSalesItemId: '' });
      setTaskError('');
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      notify('Đã ghi nhận hạng mục — có thể tạo báo giá từ hạng mục này.');
    },
    onError: (error) => {
      setTaskError(describeWorkshopError(error, 'Không thêm được hạng mục. Kiểm tra lại giờ công và đơn giá.'));
    },
  });

  const submitTask = () => {
    setTaskError('');
    const hours = Number(taskForm.standardLaborHours);
    const rate = Number(taskForm.hourlyRate);
    const salesItemId = taskForm.sourceSalesItemId.trim();
    if (taskForm.taskName.trim().length < 2) {
      setTaskError('Nhập tên hạng mục (ít nhất 2 ký tự).');
      return;
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setTaskError('Giờ công phải lớn hơn 0.');
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setTaskError('Đơn giá giờ công phải lớn hơn 0.');
      return;
    }
    if (salesItemId && !UUID_RE.test(salesItemId)) {
      setTaskError('sourceSalesItemId phải là UUID hợp lệ (hoặc để trống với hạng mục thường).');
      return;
    }
    taskMutation.mutate();
  };

  const refreshJobCard = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card-logs', id] });
  };

  const handleTaskNotesSaved = (updatedTask: StaffJobTask) => {
    queryClient.setQueryData<StaffJobTask[]>(['staff-job-tasks', id], (current) =>
      current ? current.map((item) => (item.id === updatedTask.id ? updatedTask : item)) : current,
    );
    void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-technician-tasks'] });
    refreshJobCard();
    notify(`Đã lưu ghi chú cho "${updatedTask.taskName}".`);
  };

  const editMutation = useMutation({
    mutationFn: () => {
      // Giữ khối marker luồng (hình thức/hẹn trả/bàn giao) khi cố vấn sửa triệu chứng gốc.
      const meta = parseFlowMeta(jobQuery.data?.initialSymptoms).meta;
      return updateStaffJobCard(id, {
        ...(editForm.intakeOdometer.trim() ? { intakeOdometer: Number(editForm.intakeOdometer) } : {}),
        fuelLevel: editForm.fuelLevel,
        initialSymptoms: encodeFlowMeta(editForm.initialSymptoms.trim(), meta),
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['staff-job-card', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['staff-job-card-logs', id] });
      setEditOpen(false);
      notify('Đã cập nhật thông tin tiếp nhận của Job Card.');
    },
    onError: (error) => {
      notify(jobCardErrorMessage(error, 'Không cập nhật được thông tin tiếp nhận.'));
    },
  });

  const submitEdit = () => {
    if (!editForm.initialSymptoms.trim()) {
      notify('Triệu chứng khách khai không được để trống.');
      return;
    }
    if (editForm.intakeOdometer.trim() && !Number.isFinite(Number(editForm.intakeOdometer))) {
      notify('Số km tiếp nhận không hợp lệ.');
      return;
    }
    editMutation.mutate();
  };

  const cancelMutation = useMutation({
    mutationFn: () => cancelStaffJobCard(id, cancelReason.trim() || undefined),
    onSuccess: () => {
      setCancelOpen(false);
      setCancelReason('');
      refreshJobCard();
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-quotations', id] });
      notify('Đã huỷ lệnh sửa chữa.');
    },
    onError: (error) => {
      notify(jobCardErrorMessage(error, 'Không huỷ được lệnh sửa chữa.'));
    },
  });

  const openTaskEdit = (task: StaffJobTask) => {
    setTaskEdit(task);
    setTaskEditForm({
      taskName: task.taskName,
      standardLaborHours: String(task.standardLaborHours),
      notes: task.notes ?? '',
      operationCode: task.operationCode ?? '',
      sourceSalesItemId: task.sourceSalesItemId ?? '',
    });
  };

  const taskUpdateMutation = useMutation({
    mutationFn: () => {
      const salesItemId = taskEditForm.sourceSalesItemId.trim();
      const salesLink = salesItemId ? { sourceSalesItemId: salesItemId } : {};
      return updateStaffJobCardTask(
        id,
        taskEdit!.id,
        taskEditForm.operationCode
          ? { operationCode: taskEditForm.operationCode, notes: taskEditForm.notes.trim(), ...salesLink }
          : {
              taskName: taskEditForm.taskName.trim(),
              standardLaborHours: Number(taskEditForm.standardLaborHours),
              notes: taskEditForm.notes.trim(),
              ...salesLink,
            },
      );
    },
    onSuccess: () => {
      setTaskEdit(null);
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      refreshJobCard();
      notify('Đã cập nhật hạng mục.');
    },
    onError: (error) => {
      setTaskError(jobCardErrorMessage(error, 'Không cập nhật được hạng mục.'));
    },
  });

  const submitTaskEdit = () => {
    setTaskError('');
    const salesItemId = taskEditForm.sourceSalesItemId.trim();
    if (salesItemId && !UUID_RE.test(salesItemId)) {
      setTaskError('sourceSalesItemId phải là UUID hợp lệ.');
      return;
    }
    if (taskEditForm.operationCode) {
      taskUpdateMutation.mutate();
      return;
    }
    if (taskEditForm.taskName.trim().length < 2) {
      setTaskError('Tên hạng mục phải có ít nhất 2 ký tự.');
      return;
    }
    const hours = Number(taskEditForm.standardLaborHours);
    if (!Number.isFinite(hours) || hours < 0) {
      setTaskError('Giờ công phải là số không âm.');
      return;
    }
    taskUpdateMutation.mutate();
  };

  const taskCancelMutation = useMutation({
    mutationFn: () => cancelStaffJobCardTask(id, taskCancel!.id, taskCancelReason.trim()),
    onSuccess: () => {
      setTaskCancel(null);
      setTaskCancelReason('');
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      refreshJobCard();
      notify('Đã huỷ hạng mục.');
    },
    onError: (error) => {
      notify(jobCardErrorMessage(error, 'Không huỷ được hạng mục.'));
    },
  });

  const taskApprovalMutation = useMutation({
    mutationFn: () =>
      decideStaffJobTaskApproval(id, taskApproval!.id, {
        status: taskApprovalDecision,
        ...(taskApprovalDecision === 'REJECTED' ? { reason: taskApprovalReason.trim() } : {}),
      }),
    onSuccess: (updated) => {
      const approved = taskApprovalDecision === 'APPROVED';
      setTaskApproval(null);
      setTaskApprovalReason('');
      setTaskApprovalError('');
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-quotations', id] });
      refreshJobCard();
      notify(`Đã ${approved ? 'duyệt' : 'từ chối'} hạng mục "${updated.taskName}" thay khách.`);
    },
    onError: (error) => {
      setTaskApprovalError(
        jobCardErrorMessage(
          error,
          taskApprovalDecision === 'APPROVED'
            ? 'Không duyệt được hạng mục thay khách.'
            : 'Không từ chối được hạng mục thay khách.',
        ),
      );
    },
  });

  const openTaskApproval = (task: StaffJobTask, decision: 'APPROVED' | 'REJECTED') => {
    setTaskApproval(task);
    setTaskApprovalDecision(decision);
    setTaskApprovalReason('');
    setTaskApprovalError('');
  };

  /* ----- Luồng cố vấn sau tiếp nhận: bàn giao, kiểm tra, chuẩn hoá giá, ghi nhận duyệt ----- */

  const saveHandoffMutation = useMutation({
    mutationFn: () => {
      const current = jobQuery.data;
      if (!current) throw new Error('Job Card chưa tải xong.');
      const mode = handoffForm.requestMode;
      const meta: FlowMeta = {
        ...parseFlowMeta(current.initialSymptoms).meta,
        requestMode: mode,
        lane: deriveLane(current.serviceType, mode),
        advisorNote: handoffForm.advisorNote.trim(),
        keyReceived: handoffForm.keyReceived,
        handedOffAt: new Date().toISOString(),
      };
      return updateStaffJobCard(id, {
        initialSymptoms: encodeFlowMeta(current.initialSymptoms, meta),
        promisedAt: toLocalDateTimeValue(handoffForm.promisedAt),
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['staff-job-card', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['staff-job-card-logs', id] });
      setHandoffOpen(false);
      notify('Đã lưu hình thức xử lý, hẹn trả và ghi chú bàn giao.');
    },
    onError: (error) => notify(jobCardErrorMessage(error, 'Không lưu được thông tin bàn giao.')),
  });

  const createDiagnosisMutation = useMutation({
    mutationFn: () => {
      const current = jobQuery.data;
      if (!current) throw new Error('Job Card chưa tải xong.');
      const parsed = parseFlowMeta(current.initialSymptoms);
      const mode = parsed.meta.requestMode ?? suggestRequestMode(current.serviceType, parsed.body, true);
      return createStaffJobTask(id, {
        taskName: 'Kiểm tra, chẩn đoán theo yêu cầu khách hàng',
        standardLaborHours: 0,
        hourlyRate: 0,
        taskType: 'DIAGNOSIS',
        approvalStatus: 'NOT_REQUIRED',
        sourceType: 'ADVISOR_ADDED',
        notes: encodeDiagnosisBrief({
          requestMode: mode,
          symptoms: parsed.body,
          checks: ['Đọc lỗi OBD', 'Chạy thử theo triệu chứng', 'Nâng gầm / kiểm tra trực quan'],
          note: parsed.meta.advisorNote,
        }),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      refreshJobCard();
      notify('Đã tạo việc kiểm tra — quản đốc giao KTV, kết quả nhập ở ô "Kết quả kiểm tra".');
    },
    onError: (error) => notify(jobCardErrorMessage(error, 'Không tạo được hạng mục kiểm tra.')),
  });

  const normalizeLaborMutation = useMutation({
    mutationFn: async () => {
      const targets = tasksNeedingCatalogPrice(tasksQuery.data ?? []);
      let done = 0;
      for (const task of targets) {
        if (!task.operationCode) continue;
        await updateStaffJobCardTask(id, task.id, { operationCode: task.operationCode });
        done += 1;
      }
      return { done, total: targets.length };
    },
    onSuccess: ({ done, total }) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      refreshJobCard();
      notify(`Đã đồng bộ giờ công/đơn giá cho ${done}/${total} hạng mục theo danh mục thao tác.`);
    },
    onError: (error) =>
      notify(jobCardErrorMessage(error, 'Đồng bộ giá bị dừng giữa chừng — kiểm tra lại danh mục thao tác.')),
  });

  const saveFindingsMutation = useMutation({
    mutationFn: () => {
      const text = findingsDraft.trim();
      if (!text) throw new Error('Nhập kết quả kiểm tra trước khi lưu.');
      const diagnosis = diagnosisTasksOf(tasksQuery.data ?? []);
      if (isTechnician && diagnosis.length === 0) {
        throw new Error('Chưa có việc kiểm tra được giao để lưu kết quả.');
      }
      if (diagnosis.length > 0) {
        const target = diagnosis[0];
        if (target.status === 'FINISHED') {
          throw new Error('Hạng mục kiểm tra đã hoàn thành — tạo hạng mục kiểm tra mới rồi nhập kết quả.');
        }
        return updateStaffJobCardTask(id, target.id, { notes: text });
      }
      return createStaffJobTask(id, {
        taskName: 'Kết quả kiểm tra xe',
        standardLaborHours: 0,
        hourlyRate: 0,
        taskType: 'DIAGNOSIS',
        approvalStatus: 'NOT_REQUIRED',
        sourceType: 'ADVISOR_ADDED',
        notes: text,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      refreshJobCard();
      notify('Đã lưu kết quả kiểm tra để lập báo giá.');
    },
    onError: (error) => {
      setFindingsError(
        error instanceof ApiError
          ? jobCardErrorMessage(error, 'Không lưu được kết quả kiểm tra.')
          : error instanceof Error
            ? error.message
            : 'Không lưu được kết quả kiểm tra.',
      );
    },
  });

  const createFromFindingsMutation = useMutation({
    mutationFn: async () => {
      if (isTechnician) throw new Error('Chỉ cố vấn/quản đốc được tạo hạng mục từ kết quả kiểm tra.');
      const findings = parseFindingLines(findingsDraft);
      if (findings.length === 0) throw new Error('Mỗi dòng cần tên hạng mục (ít nhất 2 ký tự).');
      const fallbackRate =
        (tasksQuery.data ?? []).find((task) => task.hourlyRate > 0)?.hourlyRate ?? 0;
      let created = 0;
      for (const finding of findings) {
        const rate = finding.rate ?? fallbackRate;
        if (!rate) {
          throw new Error(`Chưa có đơn giá cho "${finding.name}" — nhập đơn giá trong dòng phát hiện.`);
        }
        await createStaffJobTask(id, {
          taskName: finding.name.slice(0, 128),
          standardLaborHours: finding.hours ?? 1,
          hourlyRate: rate,
          taskType: 'REPAIR',
          approvalStatus: 'NOT_REQUIRED',
          // Dòng nhập tự do chưa gắn dòng báo cáo BE nên dùng nguồn cố vấn thêm.
          sourceType: 'ADVISOR_ADDED',
          approvalOrigin: 'EXTRA_WORK',
          notes: `Từ kết quả kiểm tra: ${finding.raw}`,
        });
        created += 1;
      }
      return created;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      refreshJobCard();
      notify(`Đã tạo ${created} hạng mục từ kết quả kiểm tra — rà soát giờ công rồi lập báo giá.`);
    },
    onError: (error) => {
      setFindingsError(
        error instanceof Error ? error.message : 'Không tạo được hạng mục từ kết quả kiểm tra.',
      );
    },
  });

  const recordApprovalMutation = useMutation({
    mutationFn: () => updateStaffJobCardStatus(id, 'CUSTOMER_APPROVED'),
    onSuccess: (updated) => {
      queryClient.setQueryData(['staff-job-card', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-quotations', id] });
      refreshJobCard();
      notify('Đã ghi nhận khách duyệt — hồ sơ sang quản đốc phân công KTV/khoang.');
    },
    onError: (error) => notify(jobCardErrorMessage(error, 'Không chuyển được sang Khách đã duyệt.')),
  });

  const waitingPartsStatusMutation = useMutation({
    mutationFn: (nextStatus: 'WAITING_PARTS' | 'IN_PROGRESS') => updateStaffJobCardStatus(id, nextStatus),
    onSuccess: (updated) => {
      queryClient.setQueryData(['staff-job-card', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-service-bays'] });
      refreshJobCard();
      notify(
        updated.status === 'WAITING_PARTS'
          ? 'Đã chuyển lệnh sửa chữa sang Chờ phụ tùng (WAITING_PARTS).'
          : 'Đã mở lại lệnh sửa chữa về Đang thi công (IN_PROGRESS).',
      );
    },
    onError: (error) => notify(jobCardErrorMessage(error, 'Không chuyển được trạng thái chờ phụ tùng.')),
  });

  // Gói bảo dưỡng đã chọn khi đặt lịch: cố vấn chốt phạm vi gói thay cho bước khách duyệt báo giá.
  // BE hiện bắt buộc đi qua QUOTED nên phiếu còn INTAKE sẽ chuyển tiếp trước.
  const confirmPackageMutation = useMutation({
    mutationFn: async () => {
      if (job.status === 'INTAKE') {
        await updateStaffJobCardStatus(id, 'QUOTED');
      }
      return updateStaffJobCardStatus(id, 'CUSTOMER_APPROVED');
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['staff-job-card', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-quotations', id] });
      refreshJobCard();
      notify(`Đã xác nhận gói ${packageName} — hồ sơ sang quản đốc phân công KTV/khoang.`);
    },
    onError: (error) => notify(jobCardErrorMessage(error, 'Không xác nhận được gói bảo dưỡng.')),
  });

  // Bảo hành/triệu hồi không đi qua báo giá khách: cố vấn xác nhận chính sách rồi chuyển quản đốc.
  // BE hiện vẫn bắt qua chuỗi QUOTED → CUSTOMER_APPROVED nên chuyển tiếp hai bước.
  const confirmVerifyMutation = useMutation({
    mutationFn: async () => {
      if (job.status === 'INTAKE') {
        await updateStaffJobCardStatus(id, 'QUOTED');
      }
      return updateStaffJobCardStatus(id, 'CUSTOMER_APPROVED');
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['staff-job-card', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-quotations', id] });
      refreshJobCard();
      notify('Đã xác nhận chính sách — hồ sơ sang quản đốc phân công KTV/khoang.');
    },
    onError: (error) => notify(jobCardErrorMessage(error, 'Không chuyển được sang bước phân công.')),
  });

  // resolution ghi thẳng vào Job Card BE; các quyết định khách/phí override chưa có cột vẫn ở marker.
  const patchFlowMeta = async (patch: Partial<FlowMeta>) => {
    const current = jobQuery.data;
    if (!current) throw new Error('Job Card chưa tải xong.');
    const parsed = parseFlowMeta(current.initialSymptoms);
    const updated = await updateStaffJobCard(id, {
      initialSymptoms: encodeFlowMeta(current.initialSymptoms, { ...parsed.meta, ...patch }),
      ...(patch.resolution && current.inspectionPackageCode
        ? { resolution: patch.resolution }
        : {}),
    });
    queryClient.setQueryData(['staff-job-card', id], updated);
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card-logs', id] });
  };

  const completeInspection = async () => {
    try {
      // BE tự kiểm tra báo cáo đã nghiệm thu/đủ hạng mục, phí và hạng mục sửa trước khi cho checkout.
      await checkoutStaffJobCard(id);
      await queryClient.invalidateQueries({ queryKey: ['staff-job-card', id] });
      await queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      notify('Đã hoàn tất kiểm tra — phiếu chuyển sang Hoàn tất kiểm tra.');
    } catch (error) {
      throw new Error(
        jobCardErrorMessage(error, 'Không chuyển được Job Card sang Hoàn tất kiểm tra.'),
      );
    }
  };

  // Đổi gói kiểm tra nguyên tử qua BE: tự huỷ/mở lại việc chẩn đoán, reset báo cáo và tính lại phí.
  const changeInspectionPackageMutation = useMutation({
    mutationFn: async () => {
      const current = jobQuery.data;
      if (!current) throw new Error('Job Card chưa tải xong.');
      const nextPkg = inspectionPackageOf(packageDraft.packageCode, inspectionCatalog);
      if (!nextPkg) throw new Error('Chọn gói kiểm tra mới.');
      const nextGroups = inspectionGroupsFor(nextPkg, packageDraft.systems, inspectionCatalog);
      if (nextGroups.length === 0) throw new Error('Chọn ít nhất một hệ thống cần kiểm tra.');

      const updated = await updateStaffJobCardInspectionSelection(id, {
        inspectionPackageCode: nextPkg.code,
        systemCodes: nextGroups.map((group) => group.code),
      });

      // Dọn marker cũ của các trường chưa có cột BE để không hiển thị dữ liệu gói trước.
      let finalCard = updated;
      try {
        const parsed = parseFlowMeta(updated.initialSymptoms);
        finalCard = await updateStaffJobCard(id, {
          initialSymptoms: encodeFlowMeta(updated.initialSymptoms, {
            ...parsed.meta,
            inspectionPackage: undefined,
            inspectionSystems: undefined,
            inspectionFee: undefined,
            foremanAccepted: false,
            foremanAcceptedAt: undefined,
            repairChoices: undefined,
            repairTasksAt: undefined,
            deferredRepair: undefined,
            resolutionNote: undefined,
            feeOverrideReason: undefined,
          }),
        });
      } catch {
        // Đổi gói đã thành công ở BE; lỗi dọn marker không được báo đổi gói thất bại.
      }
      return {
        updated: finalCard,
        name: nextPkg.name,
        count: updated.inspectionSystemCodes?.length ?? nextGroups.length,
      };
    },
    onSuccess: ({ updated, name, count }) => {
      queryClient.setQueryData(['staff-job-card', id], updated);
      void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['staff-job-card-logs', id] });
      void queryClient.invalidateQueries({ queryKey: ['staff-inspection-report', id] });
      setPackageChangeOpen(false);
      setPackageChangeError('');
      notify(`Đã đổi sang gói ${name} — mở lại ${count} việc kiểm tra cho xưởng.`);
    },
    onError: (error) => {
      setPackageChangeError(jobCardErrorMessage(error, 'Không đổi được gói kiểm tra.'));
    },
  });

  if (jobQuery.isPending) {
    return (
      <Card className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
        <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
        Đang tải Job Card…
      </Card>
    );
  }

  if (jobQuery.isError || !jobQuery.data) {
    return (
      <Card>
        <EmptyState
          title="Không tìm thấy lệnh sửa chữa"
          sub={describeWorkshopError(jobQuery.error, 'Lệnh có thể đã bị đóng hoặc bạn không có quyền xem.')}
          action={
            <Link to="/staff/service/job-cards">
              <Button variant="outline">Về danh sách</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  const job = jobQuery.data;
  const vehicle = vehicleQuery.data;
  const cancelled = job.status === 'CANCELLED';
  const receptionPhotos = receptionPhotoFallbackQuery.data ?? [];
  const photos = (job.intakePhotos ?? []).length > 0 ? (job.intakePhotos ?? []) : receptionPhotos;
  const photosFromReception = (job.intakePhotos ?? []).length === 0 && receptionPhotos.length > 0;
  const history = historyQuery.data ?? [];
  const editable = !LOCKED_STATUSES.includes(job.status);
  const isPolicyJobCard =
    ['WARRANTY_ONLY', 'RECALL_ONLY', 'MIXED'].includes(job.billingMode ?? '') ||
    job.serviceType === 'WARRANTY_CLAIM' ||
    job.serviceType === 'RECALL_SERVICE' ||
    Boolean(job.recallCampaignId) ||
    job.warrantyClaimId != null ||
    tasks.some(
      (task) =>
        task.billingParty === 'WARRANTY' ||
        task.billingParty === 'RECALL' ||
        isZeroCostTask(task),
    );
  const changeLogs = logsQuery.data ?? [];
  const backorders = backordersQuery.data ?? [];
  const myCsat = (csatQuery.data ?? []).find((item) => item.jobCardId === id) ?? null;

  // Luồng cố vấn: hình thức xử lý + làn + bước hiện tại suy ra từ marker/hạng mục.
  const flow = parseFlowMeta(job.initialSymptoms);
  const flowMeta = flow.meta;
  const requestMode: RequestMode =
    flowMeta.requestMode ?? suggestRequestMode(job.serviceType, flow.body, tasks.length > 0);
  const lane = flowMeta.lane ?? deriveLane(job.serviceType, requestMode);
  const laneMeta = FLOW_LANE_META[lane];
  const customerPayExtras = flowMeta.customerPayExtras === true;
  const verifyOnly = lane === 'VERIFY_FIRST' && !customerPayExtras;

  // Gói bảo dưỡng khách chọn khi đặt lịch: phần trong gói coi như khách đã duyệt phạm vi/giá,
  // chỉ hạng mục phát sinh ngoài gói mới phải chờ khách duyệt báo giá riêng.
  const packagePreapproved = flowMeta.packagePreapproved === true;
  const packageExtras = flowMeta.packageExtras ?? 0;
  const packageName = flowMeta.packageName?.trim() || 'Gói bảo dưỡng';
  // Task gói bảo dưỡng do BE tạo cũng đang PENDING_APPROVAL — chỉ task phát sinh mới chặn duyệt theo gói.
  const packageHasPendingTasks = tasks.some(
    (task) =>
      task.approvalStatus === 'PENDING_APPROVAL' && !(task.taskType === 'MAINTENANCE' && !task.operationCode),
  );
  const packageOnlyApproved = packagePreapproved && packageExtras === 0 && !packageHasPendingTasks;

  const assignmentOpen =
    canAssign &&
    ['INTAKE', 'INSPECTING', 'CUSTOMER_APPROVED', 'IN_PROGRESS', 'WAITING_PARTS'].includes(job.status);
  // Mọi hạng mục còn chờ phân đã chung 1 khoang + 1 KTV = đã phân công cho cả xe,
  // không bày lại dropdown phân công ở từng hạng mục.
  const assignableTasks = tasks.filter(taskIsAssignable);
  const wholeCardTeam =
    assignableTasks.length > 0 &&
    assignableTasks.every(
      (task) =>
        Boolean(task.technicianId) &&
        task.bayId != null &&
        task.technicianId === assignableTasks[0].technicianId &&
        task.bayId === assignableTasks[0].bayId,
    )
      ? {
          technicianId: assignableTasks[0].technicianId as string,
          technicianName: assignableTasks[0].technicianName ?? null,
          bayId: assignableTasks[0].bayId as number,
          bayNumber: assignableTasks[0].bayNumber ?? null,
        }
      : null;
  const diagnosisState = diagnosisStateOf(tasks);
  const stages = flowStages(lane, { customerPayExtras }).map((stage) =>
    packageOnlyApproved && stage.id === 'CUSTOMER_APPROVED' ? { ...stage, label: 'Duyệt theo gói' } : stage,
  );
  const activeStep = stageIndex({
    status: job.status,
    lane,
    diagnosisState,
    customerPayExtras,
    verifyStarted: Boolean(flowMeta.verifyBranch),
  });
  const flowCompleted = activeStep >= stages.length;
  const effectiveStage =
    stageView ?? Math.min(Math.max(activeStep, 0), Math.max(stages.length - 1, 0));
  const stageId = stages[effectiveStage]?.id ?? 'INTAKE';
  const currentQuotationPending = Boolean(
    currentQuotation &&
      ['SENT_TO_CUSTOMER', 'PARTIALLY_APPROVED'].includes(String(currentQuotation.status ?? '')),
  );
  const canMutateAdvisorTasks =
    canManageCard &&
    ADVISOR_TASK_MUTABLE_STATUSES.includes(job.status) &&
    !currentQuotationPending;
  const canEditTechnicianNotes = TECHNICIAN_NOTES_EDITABLE_STATUSES.includes(job.status);
  const dispatchLocked =
    !assignmentOpen || flowCompleted || currentQuotationPending || job.status === 'QUOTED';
  const waitingPartsNeedsDispatch =
    job.status === 'WAITING_PARTS' &&
    !job.bayNumber &&
    (job.technicianNames?.length ?? 0) === 0 &&
    !job.startTime;
  const showStage = (...ids: string[]) => ids.includes(stageId);
  const promisedAt = promisedAtOf(job, flowMeta);
  const inspectionFromBody = parseInspectionSelection(flow.body);
  const symptomsText = inspectionFromBody.isInspection ? inspectionFromBody.body : flow.body;
  const checks = handoffChecklist({ job, symptoms: symptomsText, meta: flowMeta, tasks, lane });
  const passedChecks = checks.filter((check) => check.ok).length;
  const guard = quotationSendGuard(tasks);
  const verifyTasks = flowMeta.verifyBranch ? branchTasksOf(tasks, flowMeta.verifyBranch) : [];
  const normalizeTargets = tasksNeedingCatalogPrice(tasks);
  // Chỉ ghi nhận "khách đã duyệt" khi báo giá hiện hành thực sự được duyệt (tránh chuyển sớm).
  const approvalReady =
    Boolean(currentQuotation) &&
    ['APPROVED', 'PARTIALLY_APPROVED'].includes(String(currentQuotation?.status ?? ''));
  // Phiếu gói bảo dưỡng không phát sinh: cố vấn chốt phạm vi gói thay cho duyệt báo giá.
  const packageApprobable =
    packageOnlyApproved && canManageCard && (job.status === 'INTAKE' || job.status === 'QUOTED') && !approvalReady;
  const verifyApprovable =
    lane === 'VERIFY_FIRST' &&
    !customerPayExtras &&
    canManageCard &&
    (job.status === 'INTAKE' || job.status === 'QUOTED') &&
    Boolean(flowMeta.verifyBranch) &&
    verifyTasks.length > 0;

  // Gói/hệ thống ưu tiên dữ liệu BE (Job Card + Reception), chỉ fallback marker/token của hồ sơ cũ.
  const inspectionFromNote = parseInspectionSelection(job.initialSymptoms);
  const receptionDetail = receptionDetailQuery.data;
  const inspectionPackageCode =
    job.inspectionPackageCode ||
    receptionDetail?.inspectionPackageCode ||
    flowMeta.inspectionPackage ||
    inspectionFromNote.packageCode ||
    '';
  const inspectionSystems =
    job.inspectionSystemCodes?.length
      ? job.inspectionSystemCodes
      : receptionDetail?.inspectionSystemCodes?.length
        ? receptionDetail.inspectionSystemCodes
        : flowMeta.inspectionSystems?.length
          ? flowMeta.inspectionSystems
          : inspectionFromNote.systems;
  const inspectionPkg = inspectionPackageOf(inspectionPackageCode, inspectionCatalog);
  const effectiveResolution = (job.resolution as FlowMeta['resolution']) ?? flowMeta.resolution;
  const inspectionOnly = effectiveResolution === 'INSPECTION_ONLY';
  const receptionHasPrediagRecord = Boolean(
    receptionDetail &&
      (receptionDetail.diagnosedAt ||
        receptionDetail.preliminarySymptoms ||
        receptionDetail.preliminaryFindings ||
        receptionDetail.preliminaryChecks?.length),
  );
  const prediagSymptoms = receptionHasPrediagRecord
    ? (receptionDetail?.preliminarySymptoms ?? '')
    : (flowMeta.prediagSymptoms ?? '');
  const prediagFindings = receptionHasPrediagRecord
    ? (receptionDetail?.preliminaryFindings ?? '')
    : (flowMeta.prediagFindings ?? '');
  const prediagChecks = receptionHasPrediagRecord
    ? (receptionDetail?.preliminaryChecks ?? [])
    : (flowMeta.prediagChecks ?? []);
  const effectiveFlowMeta: FlowMeta = {
    ...flowMeta,
    ...(effectiveResolution ? { resolution: effectiveResolution } : {}),
    ...(job.inspectionPackageCode ? { inspectionPackage: job.inspectionPackageCode } : {}),
    ...(job.inspectionFeePayable != null ? { inspectionFee: job.inspectionFeePayable } : {}),
  };
  const canChangeInspectionPackage =
    editable &&
    canManageCard &&
    Boolean(inspectionPkg) &&
    (job.status === 'INTAKE' || job.status === 'INSPECTING') &&
    (effectiveResolution ?? 'PENDING') === 'PENDING';
  const packageDraftPkg = inspectionPackageOf(packageDraft.packageCode, inspectionCatalog);
  const packageDraftSystemsRequired = packageDraftPkg?.systemSelection === 'CHOOSE_MULTIPLE';
  const showPrediagCard =
    showStage('INSPECTING') &&
    !inspectionPkg &&
    Boolean(prediagSymptoms || prediagFindings || prediagChecks.length);
  const showFindingsCard =
    showStage('INSPECTING') &&
    !inspectionPkg &&
    laneMeta.needsInspection &&
    (job.status === 'INTAKE' || job.status === 'INSPECTING' || job.status === 'QUOTED');
  // Checklist bàn giao thuộc nhóm bước QC → bàn giao, không chiếm cột phụ ở các bước trước.
  const showHandoverChecklist = showStage('QC', 'PAYMENT_PENDING', 'HANDOVER');
  // Hiển thị hạng mục cả ở bước kiểm tra để KTV/cố vấn/quản đốc thấy việc chẩn đoán và hạng mục phát sinh.
  const showTaskCard = showStage('INSPECTING', 'VERIFY', 'QUOTED', 'CUSTOMER_APPROVED', 'IN_PROGRESS', 'QC');
  const showBackordersCard =
    canViewBackorders && (backordersQuery.isPending || backordersQuery.isError || backorders.length > 0);

  return (
    <div className="flex flex-col gap-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex w-fit items-center gap-1 text-[11.5px] font-bold text-muted hover:text-ink"
      >
        <ArrowLeft size={13} /> Quay lại
      </button>

      <PageHeader
        eyebrow={`${job.jobCardNumber} · VIN ${job.vin}`}
        title={vehicle ? `${vehicle.model ?? 'Xe'}${vehicle.licensePlate ? ` · ${vehicle.licensePlate}` : ''}` : 'Lệnh sửa chữa'}
        sub={`${job.advisorName ? `Cố vấn: ${job.advisorName}` : 'Chưa gán cố vấn'} · tiếp nhận ${formatDateTime(job.createdAt)}`}
        actions={
          <>
            <Badge tone={statusOf(job.status).tone} className="px-3 py-1.5 text-[11px]">
              {statusOf(job.status).label}
            </Badge>
            {job.status === 'QUOTED' && approvalReady && canManageCard ? (
              <Button onClick={() => recordApprovalMutation.mutate()} disabled={recordApprovalMutation.isPending}>
                <ShieldCheck size={14} />{' '}
                {recordApprovalMutation.isPending ? 'Đang chuyển…' : 'Ghi nhận khách đã duyệt'}
              </Button>
            ) : null}
            {packageApprobable ? (
              <Button onClick={() => confirmPackageMutation.mutate()} disabled={confirmPackageMutation.isPending}>
                <ShieldCheck size={14} />{' '}
                {confirmPackageMutation.isPending ? 'Đang chuyển…' : 'Xác nhận gói · chuyển thi công'}
              </Button>
            ) : null}
            {verifyApprovable ? (
              <Button onClick={() => confirmVerifyMutation.mutate()} disabled={confirmVerifyMutation.isPending}>
                <ShieldCheck size={14} />{' '}
                {confirmVerifyMutation.isPending ? 'Đang chuyển…' : 'Xác nhận chính sách · chuyển thi công'}
              </Button>
            ) : null}
            {!inspectionOnly && !verifyOnly && !(job.status === 'QUOTED' && approvalReady && canManageCard) && (job.status === 'INTAKE' || job.status === 'INSPECTING' || job.status === 'QUOTED') ? (
              <Can permission="QUOTE_CREATE">
                <Button onClick={() => setComposerOpen(true)} disabled={tasks.length === 0} title={tasks.length === 0 ? 'Cần ghi nhận hạng mục trước khi báo giá' : undefined}>
                  <FileText size={14} /> Tạo báo giá
                </Button>
              </Can>
            ) : null}
            {!inspectionOnly && !verifyOnly && job.status === 'IN_PROGRESS' && canManageCard ? (
              <Can permission="QUOTE_CREATE">
                <Button
                  variant="outline"
                  onClick={() => setComposerOpen(true)}
                  disabled={tasks.length === 0}
                  title="Gửi khách duyệt ngay hạng mục phát sinh trong lúc thi công"
                >
                  <FileText size={14} /> Báo giá phát sinh
                </Button>
              </Can>
            ) : null}
            {inspectionOnly ? (
              <Badge tone={flowMeta.deferredRepair ? 'warn' : 'success'}>
                {flowMeta.deferredRepair ? 'Khách hẹn sửa sau' : 'Khách chỉ kiểm tra'}
              </Badge>
            ) : null}
            {lane === 'VERIFY_FIRST' ? (
              <Badge tone={flowMeta.verifyBranch ? 'success' : 'warn'}>
                {flowMeta.verifyBranch
                  ? `${VERIFY_BRANCH_LABEL[flowMeta.verifyBranch]} · ${verifyTasks.length} việc 0đ`
                  : 'Chưa xác minh chính sách'}
              </Badge>
            ) : null}
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      {isTechnician ? (
        <div className="rounded-xl border border-brand-200 bg-brand-50/60 px-4 py-2.5 text-[11.5px] font-semibold text-brand-800">
          Bạn đang xem với vai trò kỹ thuật viên — nhập kết quả kiểm tra và ghi chú cho hạng mục được giao; thao tác
          cố vấn/quản đốc đã được ẩn.
        </div>
      ) : null}

      <Card>
        <CardHead
          title="Tiến trình lệnh sửa chữa"
          sub={laneMeta.summary}
          action={<Badge tone={laneMeta.tone}>{laneMeta.label}</Badge>}
        />
        <div className="flex flex-col gap-3 px-4 py-3">
          <div>
            <ol className="grid auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:flex xl:overflow-x-auto xl:pb-1">
              {stages.map((stage, index) => {
                const done = flowCompleted || index < activeStep;
                const current = !flowCompleted && index === activeStep;
                const viewing = index === effectiveStage;
                return (
                  <li key={stage.id} className="xl:min-w-[128px] xl:flex-1">
                    <button
                      type="button"
                      onClick={() => setStageView(index)}
                      className={cn(
                        'flex min-h-[58px] h-full w-full flex-col gap-1 rounded-xl border p-2.5 text-left transition-colors',
                        viewing
                          ? 'border-brand-500 bg-brand-50/60'
                          : 'border-line bg-white hover:border-ink/30',
                      )}
                    >
                      <span className="flex items-center gap-2 text-[11.5px] font-extrabold text-ink">
                        <span
                          className={cn(
                            'grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-extrabold',
                            done ? 'bg-emerald-500 text-white' : current ? 'bg-ink text-white' : 'bg-mist text-muted',
                          )}
                        >
                          {done ? '✓' : index + 1}
                        </span>
                        <span className="min-w-0 leading-snug">{stage.label}</span>
                      </span>
                      <span className={cn('text-[10px] font-semibold', done ? 'text-emerald-700' : current ? 'text-ink' : 'text-muted')}>
                        {current ? 'Đang ở bước này' : done ? 'Đã xong' : 'Chưa tới'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {cancelled ? (
              <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700">
                Lệnh sửa chữa đã bị huỷ — chỉ xem lại hồ sơ.
              </p>
            ) : null}
            {job.status === 'WAITING_PARTS' ? (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                Phiếu đang ở trạng thái Chờ phụ tùng (WAITING_PARTS). Khi hàng về đủ,{' '}
                {waitingPartsNeedsDispatch
                  ? 'cần phân công khoang/KTV ở khối Điều phối bên dưới trước khi bấm Mở lại thi công (tránh 409 DISPATCH_REQUIRED).'
                  : 'chuyển về Đang thi công (IN_PROGRESS) trước khi đồng bộ phụ kiện trước bàn giao hoặc tiếp tục thi công.'}
              </p>
            ) : null}
            {flowCompleted ? (
              <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800">
                {job.status === 'CLOSED' ? 'Hồ sơ đã đóng — toàn bộ bước đã hoàn tất.' : 'Xe đã bàn giao — toàn bộ bước đã hoàn tất.'}
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
              <span>
                Hình thức: <strong className="text-ink">{REQUEST_MODE_LABEL[requestMode]}</strong>
              </span>
              <span>
                Hẹn trả:{' '}
                <strong className="text-ink">{promisedAt ? formatDateTime(promisedAt) : 'chưa chốt'}</strong>
              </span>
              <span>
                Kiểm tra:{' '}
                <strong className="text-ink">
                  {!laneMeta.needsInspection
                    ? 'không cần trước báo giá'
                    : lane === 'VERIFY_FIRST'
                      ? flowMeta.verifyBranch
                        ? `${VERIFY_BRANCH_LABEL[flowMeta.verifyBranch]} · ${verifyTasks.length} việc 0đ`
                        : 'chưa xác minh chính sách'
                      : diagnosisState === 'DONE'
                        ? 'đã có kết quả'
                        : diagnosisState === 'WAITING'
                          ? 'đang chờ KTV'
                          : 'chưa tạo việc'}
                </strong>
              </span>
              {lane === 'VERIFY_FIRST' ? (
                <span>
                  Chính sách:{' '}
                  <strong className="text-ink">
                    {customerPayExtras ? 'có phát sinh khách tự trả' : 'toàn bộ 0đ theo chính sách'}
                  </strong>
                </span>
              ) : null}
              {packagePreapproved ? (
                <span>
                  Gói bảo dưỡng:{' '}
                  <strong className="text-ink">
                    {packageName}
                    {packageExtras > 0 ? ` · ${packageExtras} phát sinh ngoài gói` : ' · không phát sinh'}
                  </strong>
                </span>
              ) : null}
            </div>
            {flowMeta.advisorNote || flowMeta.keyReceived ? (
              <p className="mt-2 rounded-lg bg-mist px-3 py-2 text-[11px] leading-relaxed text-ink-3">
                Bàn giao: {flowMeta.advisorNote?.trim() || '—'}
                {flowMeta.keyReceived ? ' · đã nhận chìa khóa/giấy tờ xe' : ''}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5 border-t border-line/70 pt-3 sm:flex-row sm:items-center sm:gap-3">
            <p className="shrink-0 text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">Thao tác</p>
            <div className="flex flex-wrap items-stretch gap-1.5">
            {canManageCard && editable ? (
              <Button
                size="sm"
                variant="outline"
                className="justify-start"
                onClick={() => {
                  setEditForm({
                    intakeOdometer: job.intakeOdometer != null ? String(job.intakeOdometer) : '',
                    fuelLevel: (job.fuelLevel as StaffFuelLevel | null) ?? 'HALF',
                    initialSymptoms: symptomsText,
                  });
                  editMutation.reset();
                  setEditOpen(true);
                }}
              >
                <Pencil size={13} /> Sửa tiếp nhận
              </Button>
            ) : null}
            {canManageCard && editable ? (
              <Button
                size="sm"
                variant="outline"
                className="justify-start"
                onClick={() => {
                  setHandoffForm({
                    requestMode,
                    promisedAt: toLocalDateTimeValue(job.promisedAt ?? flowMeta.promisedAt ?? ''),
                    advisorNote: flowMeta.advisorNote ?? '',
                    keyReceived: flowMeta.keyReceived ?? true,
                  });
                  saveHandoffMutation.reset();
                  setHandoffOpen(true);
                }}
              >
                <CalendarClock size={13} /> Sửa bàn giao / hẹn trả
              </Button>
            ) : null}
            {canChangeInspectionPackage && inspectionPkg ? (
              <Button
                size="sm"
                variant="outline"
                className="justify-start"
                onClick={() => {
                  setPackageDraft({ packageCode: inspectionPkg.code, systems: inspectionSystems });
                  setPackageChangeError('');
                  setPackageChangeOpen(true);
                }}
              >
                <ClipboardCheck size={13} /> Đổi gói kiểm tra
              </Button>
            ) : null}
            {canMutateAdvisorTasks && lane !== 'VERIFY_FIRST' && !inspectionPkg && laneMeta.needsInspection && diagnosisState === 'NONE' ? (
              <Button
                size="sm"
                className="justify-start"
                onClick={() => createDiagnosisMutation.mutate()}
                disabled={createDiagnosisMutation.isPending}
              >
                <ClipboardCheck size={13} />{' '}
                {createDiagnosisMutation.isPending ? 'Đang tạo…' : 'Tạo việc kiểm tra cho KTV'}
              </Button>
            ) : null}
            {canMutateAdvisorTasks && normalizeTargets.length > 0 ? (
              <Button
                size="sm"
                variant="outline"
                className="justify-start"
                onClick={() => normalizeLaborMutation.mutate()}
                disabled={normalizeLaborMutation.isPending}
              >
                <ListChecks size={13} />{' '}
                {normalizeLaborMutation.isPending
                  ? 'Đang đồng bộ…'
                  : `Đồng bộ giá ${normalizeTargets.length} hạng mục`}
              </Button>
            ) : null}
            {canManageCard && (job.status === 'CUSTOMER_APPROVED' || job.status === 'IN_PROGRESS') ? (
              <Button
                size="sm"
                variant="outline"
                className="justify-start"
                disabled={waitingPartsStatusMutation.isPending}
                onClick={() => waitingPartsStatusMutation.mutate('WAITING_PARTS')}
              >
                <PackageSearch size={13} />{' '}
                {waitingPartsStatusMutation.isPending ? 'Đang chuyển…' : 'Chuyển chờ phụ tùng'}
              </Button>
            ) : null}
            {canManageCard && job.status === 'WAITING_PARTS' ? (
              <Button
                size="sm"
                className="justify-start"
                disabled={waitingPartsStatusMutation.isPending}
                onClick={() => waitingPartsStatusMutation.mutate('IN_PROGRESS')}
              >
                <Wrench size={13} />{' '}
                {waitingPartsStatusMutation.isPending ? 'Đang chuyển…' : 'Mở lại thi công'}
              </Button>
            ) : null}
            {canManageCard && editable ? (
              <Button
                size="sm"
                variant="ghost"
                className="justify-start text-red-600 hover:bg-red-50"
                onClick={() => {
                  setCancelReason('');
                  cancelMutation.reset();
                  setCancelOpen(true);
                }}
              >
                <Ban size={13} /> Huỷ lệnh
              </Button>
            ) : null}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* Cột chính: công việc theo bước đang mở + lịch sử/nhật ký */}
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
          <div className="order-1 grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2 xl:order-none">
          {showStage('INTAKE') ? (
            <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:col-span-2">
              <Card>
                <CardHead title="Tình trạng tiếp nhận" sub="Do cố vấn ghi lúc nhận xe" />
                <dl className="flex flex-col gap-2.5 px-4 py-3 text-[11.5px]">
                  {[
                    ['Số km', job.intakeOdometer != null ? `${job.intakeOdometer.toLocaleString('vi-VN')} km` : '—'],
                    ['Mức xăng', job.fuelLevel ? FUEL_LABELS[job.fuelLevel] ?? job.fuelLevel : '—'],
                    ['Hẹn trả khách', promisedAt ? formatDateTime(promisedAt) : '—'],
                    ['Hình thức', SERVICE_TYPE_LABELS[job.serviceType] ?? job.serviceType],
                    ['Khách chọn', REQUEST_MODE_LABEL[requestMode]],
                    ['Quản đốc', job.foremanId ? 'Đã gán' : 'Chưa gán'],
                    ['KTV', job.technicianNames && job.technicianNames.length > 0 ? job.technicianNames.join(', ') : 'Chưa gán'],
                    ['Khoang', job.bayNumber ?? 'Chưa phân'],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3">
                      <dt className="text-muted">{label}</dt>
                      <dd className="text-right font-bold text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="border-t border-line px-4 py-3">
                  <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">Triệu chứng khách khai</p>
                  <p className="mt-1.5 whitespace-pre-line text-[11.5px] leading-relaxed text-ink">
                    {symptomsText.trim() || 'Không ghi nhận triệu chứng.'}
                  </p>
                </div>
              </Card>

              <Card>
                <CardHead
                  title="Ảnh hiện trạng"
                  sub={`${photos.length} ảnh${photosFromReception ? ' · từ phiếu tiếp nhận' : ''}`}
                  action={<ImageIcon size={14} className="text-muted" />}
                />
                {photos.length === 0 ? (
                  <p className="px-4 py-5 text-center text-[11.5px] text-muted">Chưa có ảnh hiện trạng.</p>
                ) : (
                  <div className="grid max-h-80 grid-cols-3 gap-1.5 overflow-y-auto px-4 py-3">
                    {photos.map((url) => (
                      <a key={url} href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border border-line">
                        <img src={url} alt="Ảnh hiện trạng" className="aspect-square w-full object-cover" />
                      </a>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          ) : null}

          {showStage('INTAKE') && !laneMeta.needsInspection ? (
            <Card className="min-w-0 xl:col-span-2">
              <CardHead title="Bước tiếp theo" sub="Xe không cần kiểm tra trước khi báo giá" />
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <p className="text-[11.5px] leading-relaxed text-ink-3">
                  {packageOnlyApproved
                    ? `Gói ${packageName} khách đã chọn khi đặt lịch — bấm «Xác nhận gói · chuyển thi công» để chuyển quản đốc phân công, không phải chờ khách duyệt lại.`
                    : 'Ghi hạng mục công việc rồi lập báo giá gửi khách duyệt.'}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setStageView(stages.findIndex((item) => item.id === 'QUOTED'))}
                >
                  Sang bước Báo giá
                </Button>
              </div>
            </Card>
          ) : null}

          {showStage('QUOTED') ? (
            <div className="flex min-w-0 flex-col gap-2 xl:col-span-2">
              {job.status === 'QUOTED' && approvalReady ? (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                  Báo giá đã được khách duyệt — bấm «Ghi nhận khách đã duyệt» ở góc trên để chuyển quản đốc phân công.
                </p>
              ) : job.status === 'QUOTED' && packageOnlyApproved ? (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
                  Gói {packageName} khách đã chọn khi đặt lịch — phạm vi và giá đã duyệt theo gói, không chờ khách duyệt báo
                  giá. Bấm «Xác nhận gói · chuyển thi công» ở góc trên để chuyển quản đốc phân công.
                </p>
              ) : job.status === 'QUOTED' ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                  Đang chờ khách duyệt báo giá trên cổng khách hàng. Khi khách duyệt, bấm «Ghi nhận khách đã duyệt».
                </p>
              ) : null}
              {packagePreapproved && packageExtras > 0 ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] font-semibold text-amber-800">
                  Gói {packageName} có {packageExtras} hạng mục phát sinh ngoài gói — phần phát sinh vẫn phải khách duyệt
                  báo giá trước khi thi công.
                </p>
              ) : null}
              {guard.blockers.length > 0 ? (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                  Chưa gửi được báo giá: {guard.blockers[0]}
                </p>
              ) : null}
              {guard.warnings.length > 0 ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10.5px] font-semibold text-amber-800">
                  {guard.warnings[0]}
                </p>
              ) : null}
            </div>
          ) : null}

          {showStage('CUSTOMER_APPROVED') ? (
            <p className="min-w-0 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800 xl:col-span-2">
              {lane === 'VERIFY_FIRST'
                ? `Đã xác nhận ${flowMeta.verifyBranch ? VERIFY_BRANCH_LABEL[flowMeta.verifyBranch] : 'chính sách'} — ${wholeCardTeam ? 'các hạng mục đã có khoang/KTV, ' : 'phân khoang/KTV cho cả xe ở panel phía dưới, '}sau đó kéo lệnh sang Thi công ở Điều phối khoang.`
                : packageOnlyApproved
                  ? `Đã xác nhận theo gói ${packageName} — ${wholeCardTeam ? 'các hạng mục đã có khoang/KTV, ' : 'phân khoang/KTV cho cả xe ở panel phía dưới, '}sau đó kéo lệnh sang Thi công ở Điều phối khoang.`
                  : `Khách đã duyệt — ${wholeCardTeam ? 'các hạng mục đã có khoang/KTV, ' : 'phân khoang/KTV cho cả xe ở panel phía dưới, '}sau đó kéo lệnh sang Thi công ở Điều phối khoang.`}
            </p>
          ) : null}

          {canAssign && ['INSPECTING', 'QUOTED', 'CUSTOMER_APPROVED', 'IN_PROGRESS'].includes(stageId) ? (
            <Card className="min-w-0 xl:col-span-2">
              <CardHead
                title="Phân công xe · 1 khoang · 1–2 KTV"
                sub="Quản đốc giao khoang và KTV cho cả xe trước khi KTV kiểm tra hoặc thi công."
                action={
                  <p className="text-[10.5px] font-semibold text-ink-3">
                    Hiện tại: Khoang {job.bayNumber ?? '—'} ·{' '}
                    {job.technicianNames && job.technicianNames.length > 0
                      ? job.technicianNames.join(' + ')
                      : 'Chưa gán KTV'}
                  </p>
                }
              />
              <div className="px-4 py-3">
                <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] 2xl:items-end">
                  <SearchableSelect
                    id="dispatch-bay"
                    className="w-full"
                    label="Khoang chính"
                    required
                    value={dispatchForm.bayId}
                    disabled={dispatchLocked || dispatchMutation.isPending}
                    placeholder="Chọn khoang…"
                    searchPlaceholder="Tìm số khoang…"
                    emptyText="Không có khoang phù hợp."
                    options={(baysQuery.data ?? [])
                      .filter((bay) => bay.active)
                      .map((bay) => bayPickerOption(bay, dispatchForm.bayId))}
                    onChange={(bayId) => {
                      setDispatchError('');
                      setDispatchForm((current) => ({ ...current, bayId }));
                    }}
                  />
                  <SearchableSelect
                    id="dispatch-lead-technician"
                    className="w-full"
                    label="KTV chính"
                    required
                    value={dispatchForm.leadTechnicianId}
                    disabled={dispatchLocked || dispatchMutation.isPending}
                    placeholder="Chọn kỹ thuật viên…"
                    searchPlaceholder="Tìm kỹ thuật viên…"
                    emptyText="Không tìm thấy kỹ thuật viên phù hợp."
                    showStatusFilter
                    options={(techniciansQuery.data ?? []).map((technician) =>
                      technicianPickerOption(technician, dispatchForm.leadTechnicianId),
                    )}
                    onChange={(leadTechnicianId) => {
                      setDispatchError('');
                      setDispatchForm((current) => ({
                        ...current,
                        leadTechnicianId,
                        helperTechnicianId:
                          current.helperTechnicianId === leadTechnicianId
                            ? ''
                            : current.helperTechnicianId,
                      }));
                    }}
                  />
                  <SearchableSelect
                    id="dispatch-helper-technician"
                    className="w-full"
                    label="KTV phụ (tuỳ chọn)"
                    value={dispatchForm.helperTechnicianId}
                    disabled={dispatchLocked || dispatchMutation.isPending}
                    placeholder="Không có thợ phụ"
                    searchPlaceholder="Tìm kỹ thuật viên…"
                    emptyText="Không tìm thấy kỹ thuật viên phù hợp."
                    showStatusFilter
                    options={[
                      {
                        value: '',
                        label: 'Không có thợ phụ',
                        sublabel: 'Chỉ phân công KTV chính',
                        status: 'neutral',
                      },
                      ...(techniciansQuery.data ?? [])
                        .filter((technician) => technician.id !== dispatchForm.leadTechnicianId)
                        .map((technician) =>
                          technicianPickerOption(technician, dispatchForm.helperTechnicianId),
                        ),
                    ]}
                    onChange={(helperTechnicianId) => {
                      setDispatchError('');
                      setDispatchForm((current) => ({ ...current, helperTechnicianId }));
                    }}
                  />
                  <Button
                    className="w-full 2xl:w-auto"
                    disabled={
                      dispatchLocked ||
                      dispatchMutation.isPending ||
                      !dispatchForm.bayId ||
                      !dispatchForm.leadTechnicianId ||
                      (Boolean(dispatchForm.helperTechnicianId) &&
                        dispatchForm.helperTechnicianId === dispatchForm.leadTechnicianId)
                    }
                    onClick={() => {
                      setDispatchError('');
                      if (!dispatchForm.bayId) {
                        setDispatchError('Cần chọn khoang dịch vụ trước khi phân công.');
                        return;
                      }
                      if (!dispatchForm.leadTechnicianId) {
                        setDispatchError('Cần chọn kỹ thuật viên chính.');
                        return;
                      }
                      if (
                        dispatchForm.helperTechnicianId &&
                        dispatchForm.helperTechnicianId === dispatchForm.leadTechnicianId
                      ) {
                        setDispatchError('Kỹ thuật viên phụ phải khác kỹ thuật viên chính.');
                        return;
                      }
                      dispatchMutation.mutate({
                        bayId: Number(dispatchForm.bayId),
                        leadTechnicianId: dispatchForm.leadTechnicianId,
                        ...(dispatchForm.helperTechnicianId
                          ? { helperTechnicianId: dispatchForm.helperTechnicianId }
                          : {}),
                      });
                    }}
                  >
                    <Wrench size={12} /> {dispatchMutation.isPending ? 'Đang phân công…' : 'Phân công cả xe'}
                  </Button>
                </div>
                {dispatchError ? (
                  <p className="mt-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-red-700">
                    {dispatchError}
                  </p>
                ) : null}
                {dispatchSkipped.length > 0 ? (
                  <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10.5px] text-amber-900">
                    <p className="font-bold">
                      {dispatchSkipped.length} hạng mục bị bỏ qua (chưa được phân công):
                    </p>
                    <ul className="mt-1 list-disc pl-4">
                      {dispatchSkipped.map((task) => (
                        <li key={task.taskId}>
                          {task.taskName} —{' '}
                          {task.approvalStatus === 'PENDING_APPROVAL'
                            ? 'chờ khách duyệt'
                            : task.approvalStatus === 'REJECTED'
                              ? 'khách đã từ chối'
                              : task.approvalStatus === 'WARRANTY_CLAIM_NOT_APPROVED'
                                ? 'hồ sơ bảo hành chưa được duyệt'
                                : task.approvalStatus || 'không đủ điều kiện'}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-amber-800">
                  {currentQuotationPending || job.status === 'QUOTED'
                    ? 'Báo giá đang chờ khách duyệt nên BE khoá phân công — khách duyệt xong mới giao khoang/KTV.'
                    : wholeCardTeam
                      ? `Các hạng mục chờ phân đã chung tổ ${wholeCardTeam.technicianName ?? 'KTV'} · Khoang ${wholeCardTeam.bayNumber ?? wholeCardTeam.bayId} — không cần phân lại từng hạng mục.`
                      : 'Phân công cả xe sẽ giao mọi hạng mục đủ điều kiện (không còn chờ khách duyệt/từ chối) cho đúng 1 khoang và 1–2 KTV; hạng mục bị bỏ qua sẽ được liệt kê rõ sau khi BE trả kết quả.'}
                </p>
                {assignmentOpen && !wholeCardTeam && assignableTasks.length > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => setPerTaskAssignOpen((open) => !open)}
                    title="Dùng khi cần giao khác khoang/KTV cho từng hạng mục"
                  >
                    {perTaskAssignOpen ? 'Ẩn phân công từng hạng mục' : 'Chia việc từng hạng mục'}
                  </Button>
                ) : null}
              </div>
            </Card>
          ) : null}

          {lane === 'VERIFY_FIRST' && showStage('INTAKE', 'VERIFY', 'QUOTED', 'CUSTOMER_APPROVED') ? (
            <div className="min-w-0 xl:col-span-2">
            <WarrantyRecallPanel
              key={id}
              jobCardId={id}
              tasks={tasks}
              meta={flowMeta}
              vehicle={vehicle}
              recallCampaigns={recallCheckQuery.data?.campaigns ?? []}
              claims={warrantyClaimsQuery.data ?? []}
              recallLoading={recallCheckQuery.isPending}
              claimsLoading={warrantyClaimsQuery.isPending}
              symptoms={symptomsText}
              disabled={!editable || !canAssign}
              onReload={() => {
                void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
                void queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims', vin] });
                refreshJobCard();
              }}
              onNotify={notify}
              onPatchMeta={patchFlowMeta}
            />
            </div>
          ) : null}

          {isPolicyJobCard ? (
            <div className="min-w-0 xl:col-span-2">
              <PolicyJobCardPanel
                key={id}
                jobCardId={id}
                jobStatus={job.status}
                serviceType={job.serviceType}
                billingMode={job.billingMode}
                recallCampaignId={job.recallCampaignId}
                warrantyClaimId={job.warrantyClaimId}
                onReload={refreshJobCard}
                onNotify={notify}
              />
            </div>
          ) : null}

          {showStage('INSPECTING') && inspectionPkg ? (
            <div id="inspection-flow" className="min-w-0 scroll-mt-24 xl:col-span-2">
            <InspectionFlowCard
              key={id}
              jobCardId={id}
              status={job.status}
              packageCode={inspectionPkg.code}
              systems={inspectionSystems}
              tasks={tasks}
              meta={effectiveFlowMeta}
              disabled={!editable}
              viewerRoles={user?.roles}
              onReload={() => {
                void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
                refreshJobCard();
              }}
              onNotify={notify}
              onPatchMeta={patchFlowMeta}
              onCompleteInspection={completeInspection}
              onOpenQuotation={() => setComposerOpen(true)}
            />
            </div>
          ) : null}

          {showPrediagCard || showFindingsCard ? (
            <div
              id="inspection-flow"
              className={cn(
                'grid min-w-0 scroll-mt-24 gap-4 xl:col-span-2',
                showPrediagCard && showFindingsCard && '2xl:grid-cols-2',
              )}
            >
          {showPrediagCard ? (
            <Card className="min-w-0">
              <CardHead
                title="Chẩn đoán sơ bộ từ quầy tiếp nhận"
                sub="Cố vấn ghi trước khi bàn giao — KTV đối chiếu và ghi kết quả kiểm tra thực tế bên dưới"
                action={<Badge tone="neutral">Ghi tại tiếp nhận</Badge>}
              />
              <div className="grid gap-1.5 px-4 py-3 text-[11.5px] leading-relaxed text-ink-3">
                {prediagSymptoms ? (
                  <p>
                    <span className="font-bold text-ink">Triệu chứng khách khai:</span> {prediagSymptoms}
                  </p>
                ) : null}
                {prediagChecks.length ? (
                  <p>
                    <span className="font-bold text-ink">Hạng mục cần kiểm tra:</span>{' '}
                    {prediagChecks.join(', ')}
                  </p>
                ) : null}
                {prediagFindings ? (
                  <p>
                    <span className="font-bold text-ink">Đánh giá sơ bộ:</span> {prediagFindings}
                  </p>
                ) : null}
              </div>
            </Card>
          ) : null}

          {showFindingsCard ? (
            <Card className="min-w-0">
              <CardHead
                title="Kết quả kiểm tra của xưởng"
                sub="KTV báo / quản đốc nhập — mỗi dòng một phát hiện; có thể ghi Tên | giờ công | đơn giá"
                action={
                  <Badge tone={diagnosisState === 'DONE' ? 'success' : diagnosisState === 'WAITING' ? 'brand' : 'warn'}>
                    {diagnosisState === 'DONE' ? 'Đã có kết quả' : diagnosisState === 'WAITING' ? 'Đang kiểm tra' : 'Chưa tạo việc'}
                  </Badge>
                }
              />
              <div className="px-4 py-3">
                <Textarea
                  value={findingsDraft}
                  onChange={(event) => setFindingsDraft(event.target.value)}
                  disabled={
                    job.status === 'QUOTED' ||
                    saveFindingsMutation.isPending ||
                    (!canManageCard && !(isTechnician && diagnosisState === 'WAITING'))
                  }
                  placeholder={'Má phanh trước mòn | 1.5 | 200000\nĐĩa phanh xước nhẹ | 1'}
                />
                {findingsError ? (
                  <p className="mt-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                    {findingsError}
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  {canManageCard || (isTechnician && diagnosisState === 'WAITING') ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={job.status === 'QUOTED' || saveFindingsMutation.isPending}
                      onClick={() => {
                        setFindingsError('');
                        saveFindingsMutation.mutate();
                      }}
                    >
                      <FileText size={12} /> {saveFindingsMutation.isPending ? 'Đang lưu…' : 'Lưu kết quả'}
                    </Button>
                  ) : null}
                  {canManageCard ? (
                    <Button
                      size="sm"
                      disabled={job.status === 'QUOTED' || !canMutateAdvisorTasks || createFromFindingsMutation.isPending}
                      onClick={() => {
                        setFindingsError('');
                        createFromFindingsMutation.mutate();
                      }}
                    >
                      <Plus size={12} />{' '}
                      {createFromFindingsMutation.isPending ? 'Đang tạo…' : 'Tạo hạng mục từ kết quả'}
                    </Button>
                  ) : null}
                </div>
                <p className="mt-1.5 text-[10.5px] text-muted">
                  {isTechnician
                    ? 'Nhập kết quả kiểm tra thực tế rồi bấm «Lưu kết quả». Cố vấn/quản đốc sẽ tạo hạng mục sửa và lập báo giá.'
                    : 'Mỗi dòng thành một hạng mục REPAIR (mặc định 1 giờ nếu không ghi). Sau khi gửi báo giá, BE khóa sửa hạng mục — nhập đủ kết quả trước khi gửi khách.'}
                </p>
              </div>
            </Card>
          ) : null}

            </div>
          ) : null}

          {showStage('INSPECTING') && !inspectionPkg && !showPrediagCard && !showFindingsCard ? (
            <div id="inspection-flow" className="scroll-mt-24 xl:col-span-2" aria-hidden="true" />
          ) : null}

          {showTaskCard ? (
          <Card className="min-w-0 xl:col-span-2">
            <CardHead
              title="Hạng mục công việc"
              sub={`${finishedCount}/${tasks.length} hoàn thành · nguồn tính tiền công`}
              action={<Badge tone="neutral">{formatVND(labor)}</Badge>}
            />
            {tasks.length === 0 ? (
              <p className="px-4 py-5 text-center text-[11.5px] text-amber-700">
                Chưa có hạng mục. Quản đốc cần ghi nhận kết quả kiểm tra xe trước khi cố vấn báo giá.
              </p>
            ) : (
              <div className="divide-y divide-line/70">
                {tasks.map((task) => (
                  <div key={task.id} className="px-4 py-3">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-mist text-muted">
                        <Wrench size={13} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                          <div className="min-w-[180px] flex-1">
                            <p className="truncate text-[12.5px] font-bold text-ink">{task.taskName}</p>
                            <p className="text-[11px] text-muted">
                              {task.technicianName ?? 'Chưa gán KTV'}
                              {task.bayNumber ? ` · Khoang ${task.bayNumber}` : ''} · {task.standardLaborHours} h ×{' '}
                              {formatVND(task.hourlyRate)}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <span className="shrink-0 text-[11.5px] font-bold tabular-nums text-ink">
                        {formatVND(task.standardLaborHours * task.hourlyRate)}
                      </span>
                      <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                      {isDiagnosisTask(task) ? <Badge tone="neutral">Chẩn đoán</Badge> : null}
                      {isZeroCostTask(task) ? (
                        <Badge tone="success">{isRecallTask(task) ? 'Triệu hồi 0đ' : 'Bảo hành 0đ'}</Badge>
                      ) : null}
                      {task.sourceSalesItemId ? (
                        <span title={`sourceSalesItemId: ${task.sourceSalesItemId}`}>
                          <Badge tone="brand">
                            Phụ kiện Sales · {task.sourceSalesItemId.slice(0, 8)}
                          </Badge>
                        </span>
                      ) : null}
                      {task.approvalStatus === 'PENDING_APPROVAL' ? (
                        <Badge tone="warn">Chờ khách duyệt</Badge>
                      ) : null}
                      {task.approvalStatus === 'APPROVED' ? (
                        <Badge tone="success">Đã duyệt hạng mục</Badge>
                      ) : null}
                      {task.approvalStatus === 'REJECTED' ? (
                        <Badge tone="danger">Từ chối hạng mục</Badge>
                      ) : null}
                      {!isDiagnosisTask(task) && !isZeroCostTask(task) && Number(task.standardLaborHours) <= 0 ? (
                        <Badge tone="danger">Thiếu giờ công</Badge>
                      ) : null}
                      {isServiceAdvisor &&
                      editable &&
                      task.approvalStatus === 'PENDING_APPROVAL' &&
                      task.status !== 'FINISHED' &&
                      task.status !== 'CANCELLED' ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            title="Duyệt hạng mục thay khách"
                            onClick={() => openTaskApproval(task, 'APPROVED')}
                          >
                            <CheckCircle2 size={12} /> Duyệt thay khách
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            title="Từ chối hạng mục thay khách"
                            onClick={() => openTaskApproval(task, 'REJECTED')}
                          >
                            <Ban size={12} /> Từ chối
                          </Button>
                        </>
                      ) : null}
                      {canMutateAdvisorTasks && task.status !== 'FINISHED' && task.status !== 'CANCELLED' ? (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Sửa hạng mục"
                            onClick={() => {
                              setTaskError('');
                              openTaskEdit(task);
                            }}
                          >
                            <Pencil size={12} />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Huỷ hạng mục"
                            onClick={() => {
                              setTaskCancelReason('');
                              setTaskCancel(task);
                            }}
                          >
                            <Ban size={12} />
                          </Button>
                        </div>
                      ) : null}
                          </div>
                        </div>
                    {task.approvalStatus &&
                    task.approvalStatus !== 'NOT_REQUIRED' &&
                    (task.approvalReason || task.decidedAt || task.decisionSource) ? (
                      <p className="mt-1 text-[10.5px] text-muted">
                        {task.decisionSource === 'STAFF_ON_BEHALF'
                          ? 'Cố vấn quyết định thay khách'
                          : task.decisionSource === 'CUSTOMER_PORTAL'
                            ? 'Khách quyết định trên cổng khách hàng'
                            : 'Quyết định hạng mục'}
                        {task.decidedAt ? ` · ${formatDateTime(task.decidedAt)}` : ''}
                        {task.approvalReason ? ` · Lý do: ${task.approvalReason}` : ''}
                      </p>
                    ) : null}
                    {isTechnician ? (
                      <TechnicianTaskNotes
                        jobCardId={id}
                        taskId={task.id}
                        notes={task.notes}
                        disabled={!canEditTechnicianNotes || task.status === 'FINISHED' || task.status === 'CANCELLED'}
                        onSaved={handleTaskNotesSaved}
                      />
                    ) : task.notes?.trim() ? (
                      <p className="mt-1.5 whitespace-pre-line text-[10.5px] leading-relaxed text-muted">
                        {task.notes.trim()}
                      </p>
                    ) : null}
                    {assignmentOpen && perTaskAssignOpen && !wholeCardTeam && taskIsAssignable(task) ? (
                      <div className="mt-2">
                        <div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-[minmax(0,220px)_minmax(0,180px)_auto]">
                          <SearchableSelect
                            className="w-full"
                            size="sm"
                            ariaLabel={`Kỹ thuật viên — ${task.taskName}`}
                            value={
                              taskAssignDrafts[task.id]?.technicianId ?? task.technicianId ?? ''
                            }
                            disabled={pendingAssignTaskId === task.id}
                            placeholder="Chọn kỹ thuật viên…"
                            searchPlaceholder="Tìm kỹ thuật viên…"
                            emptyText="Không tìm thấy kỹ thuật viên phù hợp."
                            showStatusFilter
                            options={(techniciansQuery.data ?? []).map((technician) =>
                              technicianPickerOption(
                                technician,
                                taskAssignDrafts[task.id]?.technicianId ?? task.technicianId ?? '',
                              ),
                            )}
                            onChange={(technicianId) => {
                              setTaskAssignErrors((current) => {
                                const next = { ...current };
                                delete next[task.id];
                                return next;
                              });
                              setTaskAssignDrafts((current) => ({
                                ...current,
                                [task.id]: {
                                  technicianId,
                                  bayId:
                                    current[task.id]?.bayId ??
                                    (task.bayId != null ? String(task.bayId) : ''),
                                },
                              }));
                            }}
                          />
                          <SearchableSelect
                            className="w-full"
                            size="sm"
                            ariaLabel={`Khoang — ${task.taskName}`}
                            value={
                              taskAssignDrafts[task.id]?.bayId ??
                              (task.bayId != null ? String(task.bayId) : '')
                            }
                            disabled={pendingAssignTaskId === task.id}
                            placeholder="Chọn khoang…"
                            searchPlaceholder="Tìm số khoang…"
                            emptyText="Không có khoang phù hợp."
                            options={(baysQuery.data ?? [])
                              .filter((bay) => bay.active)
                              .map((bay) =>
                                bayPickerOption(
                                  bay,
                                  taskAssignDrafts[task.id]?.bayId ??
                                    (task.bayId != null ? String(task.bayId) : ''),
                                ),
                              )}
                            onChange={(bayId) => {
                              setTaskAssignErrors((current) => {
                                const next = { ...current };
                                delete next[task.id];
                                return next;
                              });
                              setTaskAssignDrafts((current) => ({
                                ...current,
                                [task.id]: {
                                  technicianId:
                                    current[task.id]?.technicianId ?? task.technicianId ?? '',
                                  bayId,
                                },
                              }));
                            }}
                          />
                          <Button
                            size="sm"
                            className="w-full sm:w-auto"
                            disabled={
                              pendingAssignTaskId === task.id ||
                              !(taskAssignDrafts[task.id]?.technicianId ?? task.technicianId) ||
                              !(taskAssignDrafts[task.id]?.bayId ?? (task.bayId != null ? String(task.bayId) : ''))
                            }
                            onClick={() => {
                              const technicianId =
                                taskAssignDrafts[task.id]?.technicianId ?? task.technicianId ?? '';
                              const bayIdRaw =
                                taskAssignDrafts[task.id]?.bayId ??
                                (task.bayId != null ? String(task.bayId) : '');
                              const bayId = Number(bayIdRaw);
                              if (pendingAssignTaskId === task.id) return;
                              if (!technicianId || !bayIdRaw || !Number.isFinite(bayId)) {
                                setTaskAssignErrors((current) => ({
                                  ...current,
                                  [task.id]: 'Cần chọn đủ kỹ thuật viên và khoang trước khi phân công.',
                                }));
                                return;
                              }
                              setPendingAssignTaskId(task.id);
                              assignTaskMutation.mutate({ taskId: task.id, technicianId, bayId });
                            }}
                          >
                            {pendingAssignTaskId === task.id ? 'Đang lưu…' : 'Lưu phân công'}
                          </Button>
                        </div>
                        {taskAssignErrors[task.id] ? (
                          <p className="mt-1.5 text-[10.5px] font-semibold text-red-600">
                            {taskAssignErrors[task.id]}
                          </p>
                        ) : null}
                        {techniciansQuery.isError || baysQuery.isError ? (
                          <p className="mt-1.5 text-[10.5px] text-red-600">Không tải được KTV/khoang.</p>
                        ) : null}
                      </div>
                    ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[11.5px]">
              <span className="font-bold text-ink">Tổng tiền công</span>
              <span className="font-extrabold tabular-nums text-ink">{formatVND(labor)}</span>
            </div>
          </Card>
          ) : null}

          {canMutateAdvisorTasks && showStage('INTAKE', 'INSPECTING', 'QUOTED', 'CUSTOMER_APPROVED', 'IN_PROGRESS') ? (
            <Card className="min-w-0 xl:col-span-2">
              <CardHead title="Ghi nhận hạng mục" sub="Chọn từ danh mục thao tác để đúng giờ công/đơn giá; gắn sourceSalesItemId khi là phụ kiện lắp trước giao từ Sales" />
              <div className="grid gap-2 px-4 py-3 sm:grid-cols-2 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_110px_150px_auto]">
                <Field label="Danh mục thao tác">
                  <Select
                    value={taskForm.operationCode}
                    onChange={(event) => {
                      const code = event.target.value;
                      const operation = (operationsQuery.data ?? []).find((item) => item.operationCode === code);
                      setTaskForm((current) =>
                        operation
                          ? {
                              ...current,
                              operationCode: code,
                              taskName: operation.name,
                              standardLaborHours: String(operation.standardLaborHours),
                              hourlyRate: String(operation.defaultHourlyRate),
                            }
                          : { ...current, operationCode: '' },
                      );
                    }}
                  >
                    <option value="">— Tự nhập hạng mục —</option>
                    {(operationsQuery.data ?? []).map((operation) => (
                      <option key={operation.operationCode} value={operation.operationCode}>
                        {operation.operationCode} · {operation.name}
                        {operation.model ? ` (${operation.model})` : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Hạng mục">
                  <Input
                    value={taskForm.taskName}
                    placeholder="VD: Thay dầu động cơ"
                    onChange={(event) => setTaskForm((current) => ({ ...current, taskName: event.target.value }))}
                  />
                </Field>
                <Field label="Giờ công">
                  <Input
                    inputMode="decimal"
                    value={taskForm.standardLaborHours}
                    placeholder="1.5"
                    onChange={(event) => setTaskForm((current) => ({ ...current, standardLaborHours: event.target.value }))}
                  />
                </Field>
                <Field label="Đơn giá/giờ">
                  <Input
                    inputMode="numeric"
                    value={taskForm.hourlyRate}
                    placeholder={defaultRate ? String(defaultRate) : 'Nhập đơn giá/giờ'}
                    onChange={(event) => setTaskForm((current) => ({ ...current, hourlyRate: event.target.value }))}
                  />
                </Field>
                <div className="flex items-end sm:col-span-2 2xl:col-span-1">
                  <Button className="w-full 2xl:w-auto" onClick={submitTask} disabled={taskMutation.isPending}>
                    {taskMutation.isPending ? 'Đang lưu…' : 'Thêm'}
                  </Button>
                </div>
                <Field
                  label="Mã hạng mục phụ kiện Sales — sourceSalesItemId (tuỳ chọn)"
                  hint="Bắt buộc truyền đúng salesItemId khi tạo task lắp phụ kiện trước bàn giao; để trống cho hạng mục thường."
                  className="sm:col-span-2 2xl:col-span-5"
                >
                  <Input
                    value={taskForm.sourceSalesItemId}
                    placeholder="UUID salesItemId từ yêu cầu phụ kiện Sales (để trống nếu là hạng mục thường)"
                    className="font-mono"
                    onChange={(event) =>
                      setTaskForm((current) => ({ ...current, sourceSalesItemId: event.target.value }))
                    }
                  />
                </Field>
              </div>
              <p className="px-4 pb-3 text-[10.5px] text-muted">
                {taskForm.operationCode
                  ? 'Hạng mục theo danh mục: BE tự dùng tên/giờ/giá của thao tác khi lưu.'
                  : model
                    ? `Đang gợi ý thao tác chung + thao tác riêng của ${model}.`
                    : 'Chưa xác định được dòng xe — chỉ hiện thao tác chung.'}
              </p>
              {taskError ? (
                <p className="mx-4 mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                  {taskError}
                </p>
              ) : null}
            </Card>
          ) : null}

          {showStage('QUOTED', 'CUSTOMER_APPROVED', 'PAYMENT_PENDING') ? (
          <Card className="min-w-0 xl:col-span-2">
            <CardHead
              title="Báo giá dịch vụ"
              sub={`${quotations.length} phiên bản · bản hiện hành ${currentQuotation ? `v${currentQuotation.quotationVersion}` : '—'}`}
              action={
                currentQuotation?.status === 'DRAFT' ? (
                  <Can permission="QUOTE_CREATE">
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingQuotation(currentQuotation);
                          setComposerOpen(true);
                        }}
                      >
                        <Pencil size={12} /> Sửa
                      </Button>
                      <Button size="sm" onClick={() => sendMutation.mutate(currentQuotation)} disabled={sendMutation.isPending}>
                        <Send size={12} /> {sendMutation.isPending ? 'Đang gửi…' : 'Gửi khách'}
                      </Button>
                    </div>
                  </Can>
                ) : null
              }
            />
            {quotations.length === 0 ? (
              <p className="px-4 py-5 text-center text-[11.5px] text-muted">
                Chưa có báo giá nào cho Job Card này.
              </p>
            ) : (
              <div className="divide-y divide-line/70">
                {quotations.map((quotation) => (
                  <button
                    key={quotation.id}
                    type="button"
                    onClick={() => setSelectedQuotationId(quotation.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-mist"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[12.5px] font-bold text-ink">Phiên bản v{quotation.quotationVersion}</span>
                        {quotation.current ? (
                          <span className="rounded-full bg-mist px-1.5 py-0.5 text-[9.5px] font-bold text-muted">hiện hành</span>
                        ) : null}
                        <Badge tone={statusOf(quotation.status).tone}>{statusOf(quotation.status).label}</Badge>
                        {quotation.partsReservedAt ? <Badge tone="success">Đã giữ phụ tùng</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-muted">
                        Tạo {quotation.createdAt ? formatDateTime(quotation.createdAt) : '—'} ·{' '}
                        {quotation.sentAt ? `gửi ${formatDateTime(quotation.sentAt)}` : 'chưa gửi'} ·{' '}
                        {quotationPartsOf(quotation).length} phụ tùng
                      </p>
                    </div>
                    <span className="shrink-0 text-[12px] font-extrabold tabular-nums text-ink">
                      {formatVND(quotation.grandTotal)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
          ) : null}

          {showStage('PAYMENT_PENDING', 'HANDOVER') ||
          ['QC_PASSED', 'PAYMENT_PENDING', 'COMPLETED', 'CLOSED'].includes(job.status) ? (
            <Card className="min-w-0 xl:col-span-2">
              <CardHead
                title="Quyết toán & bàn giao xe"
                sub={
                  job.status === 'QC_PASSED' || job.status === 'PAYMENT_PENDING'
                    ? 'Lập hóa đơn quyết toán và bàn giao xe tại màn Quyết toán & bàn giao'
                    : 'Xe đã hoàn tất và giao khách'
                }
              />
              <div className="flex flex-col gap-2 px-4 py-3 text-[11.5px] leading-relaxed text-ink-3">
                {job.status === 'QC_PASSED' ? (
                  <p>
                    Xe đã đạt QC. Bước tiếp theo là lập hóa đơn quyết toán (BE trả hóa đơn thực tế và chuyển Job Card
                    sang PAYMENT_PENDING), sau đó xác nhận thu tiền và bàn giao xe.
                  </p>
                ) : job.status === 'PAYMENT_PENDING' ? (
                  <p>
                    Hóa đơn quyết toán đã lập — Job Card đang chờ xác nhận thanh toán và bàn giao xe. Không dùng
                    PATCH trạng thái thay cho luồng checkout/handover.
                  </p>
                ) : job.status === 'COMPLETED' ? (
                  <p>Xe đã bàn giao (COMPLETED). Các thao tác sửa/xếp lịch đã bị khóa; chỉ còn đóng hồ sơ nếu cần.</p>
                ) : job.status === 'CLOSED' ? (
                  <p>Hồ sơ đã đóng (CLOSED) — chỉ xem lại lịch sử.</p>
                ) : (
                  <p>
                    Phiếu bàn giao xưởng được in tại phiếu tiếp nhận (màn Tiếp nhận xe → bước Bàn giao xưởng). Đánh
                    giá của khách hiển thị ở cột phải sau khi khách gửi.
                  </p>
                )}
                {['QC_PASSED', 'PAYMENT_PENDING'].includes(job.status) ? (
                  canHandover ? (
                    <div>
                      <Link
                        to={`/staff/service/handover?jobCardId=${encodeURIComponent(job.id)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-[11.5px] font-bold text-white hover:bg-ink/90"
                      >
                        <Wrench size={13} />{' '}
                        {job.status === 'QC_PASSED' ? 'Mở quyết toán & bàn giao' : 'Mở bàn giao xe'}
                      </Link>
                    </div>
                  ) : !isTechnician ? (
                    <p className="text-amber-700">
                      Cần quyền HANDOVER_MANAGE để mở màn Quyết toán & bàn giao cho Job Card này.
                    </p>
                  ) : null
                ) : null}
              </div>
            </Card>
          ) : null}
        </div>
      <div className="order-3 min-w-0 xl:order-none">
        <Card className="min-w-0">
          <CardHead
            title={activityTab === 'logs' ? 'Nhật ký thay đổi' : 'Lịch sử dịch vụ'}
            sub={
              activityTab === 'logs'
                ? logsQuery.isError
                  ? 'Không tải được nhật ký'
                  : `${changeLogs.length} mục`
                : vin
                  ? `VIN ${vin}`
                  : ''
            }
            action={
              <div className="inline-flex rounded-lg border border-line bg-mist/60 p-0.5 text-[10.5px] font-bold">
                <button
                  type="button"
                  onClick={() => setActivityTab('logs')}
                  className={cn(
                    'rounded-md px-2.5 py-1 transition-colors',
                    activityTab === 'logs' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  Nhật ký ({changeLogs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivityTab('history')}
                  className={cn(
                    'rounded-md px-2.5 py-1 transition-colors',
                    activityTab === 'history' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  Lịch sử ({history.length})
                </button>
              </div>
            }
          />
          {activityTab === 'logs' ? (
            <div className="max-h-[260px] divide-y divide-line/70 overflow-y-auto">
              {logsQuery.isPending ? (
                <p className="px-4 py-8 text-center text-[11.5px] text-muted">Đang tải nhật ký…</p>
              ) : changeLogs.length === 0 ? (
                <p className="px-4 py-8 text-center text-[11.5px] text-muted">Chưa có thay đổi nào được ghi.</p>
              ) : (
                changeLogs.map((entry) => {
                  const display = describeJobCardChangeLog(entry);
                  const taskName = entry.jobTaskId
                    ? tasks.find((task) => task.id === entry.jobTaskId)?.taskName
                    : undefined;
                  return (
                    <div key={entry.id} className="px-4 py-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink">{display.actionLabel}</span>
                        <span className="shrink-0 text-[10px] text-muted">{formatDateTime(entry.changedAt)}</span>
                      </div>
                      {taskName ? <p className="mt-0.5 text-muted">Hạng mục: {taskName}</p> : null}
                      {display.fieldLabel ? (
                        <p className="mt-0.5 break-words text-muted">
                          {display.fieldLabel}:{' '}
                          <span className="line-through">{display.oldValue}</span> →{' '}
                          <span className="font-semibold text-ink">{display.newValue}</span>
                        </p>
                      ) : display.detail ? (
                        <p className="mt-0.5 break-words text-muted">{display.detail}</p>
                      ) : null}
                      {display.fieldLabel && display.detail ? (
                        <p className="mt-0.5 break-words text-[10px] text-muted">{display.detail}</p>
                      ) : null}
                      <p className="mt-0.5 text-[10px] text-muted">bởi {display.actorLabel}</p>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="max-h-[260px] divide-y divide-line/70 overflow-y-auto">
              {history.length === 0 ? (
                <p className="px-4 py-8 text-center text-[11.5px] text-muted">
                  Chưa có lần sửa chữa nào trước đó.
                </p>
              ) : (
                history.map((item) => (
                  <Link
                    key={item.jobCardId}
                    to={`/staff/service/job-cards/${item.jobCardId}`}
                    className="block px-4 py-2.5 text-[11.5px] transition-colors hover:bg-mist"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-bold text-brand-600">{item.jobCardNumber}</span>
                      <span className="text-[10.5px] text-muted">
                        {item.completedAt ? formatDateTime(item.completedAt) : statusOf(item.status).label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-muted">
                      {item.intakeOdometer != null ? `${item.intakeOdometer.toLocaleString('vi-VN')} km · ` : ''}
                      {item.services.length > 0 ? item.services.join(', ') : 'Không ghi hạng mục'}
                    </p>
                    {item.totalAmount != null ? (
                      <p className="mt-0.5 font-semibold tabular-nums text-ink">{formatVND(item.totalAmount)}</p>
                    ) : null}
                  </Link>
                ))
              )}
            </div>
          )}
        </Card>
      </div>
        </div>

        {/* Cột phụ gọn: hồ sơ xe, checklist bàn giao và cảnh báo đang có; cả cột dính theo khi cuộn ở màn rộng */}
        <aside className="order-2 flex min-w-0 flex-col gap-4 xl:sticky xl:top-[76px] xl:order-none xl:self-start">
          <Card>
            <CardHead
              title="Xe & khách hàng"
              sub={job.vin}
              action={
                canViewVehicleLifecycle ? (
                  <Link
                    to={`/staff/service/vehicle-lifecycle?vin=${encodeURIComponent(job.vin)}`}
                    className="text-[11px] font-bold text-brand-600 hover:underline"
                  >
                    VIN 360° →
                  </Link>
                ) : undefined
              }
            />
            <dl className="flex flex-col gap-2.5 px-4 py-3 text-[11.5px]">
              {[
                ['Dòng xe', vehicle?.model ?? '—'],
                ['Biển số', vehicle?.licensePlate ?? '—'],
                ['Năm SX', vehicle?.productionYear ? String(vehicle.productionYear) : '—'],
                ['Km hiện tại', vehicle?.currentMileage != null ? `${vehicle.currentMileage.toLocaleString('vi-VN')} km` : '—'],
                ['Khách hàng', vehicle?.customerName ?? '—'],
                ['Điện thoại', vehicle?.customerPhone ?? '—'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-muted">{label}</dt>
                  <dd className="truncate text-right font-bold text-ink" title={value}>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>

          {showHandoverChecklist ? (
            <Card className="min-w-0">
              <CardHead
                title="Checklist bàn giao quản đốc"
                sub={`${passedChecks}/${checks.length} mục đạt`}
                action={<ClipboardCheck size={14} className="text-muted" />}
              />
              <div className="px-4 pt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-mist">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${checks.length > 0 ? Math.round((passedChecks / checks.length) * 100) : 0}%` }}
                  />
                </div>
              </div>
              <ul className="flex max-h-[260px] flex-col gap-2.5 overflow-y-auto px-4 py-3">
                {checks.map((check) => (
                  <li key={check.id} className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={cn(
                        'mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[8px] font-extrabold',
                        check.ok ? 'bg-emerald-500 text-white' : 'border border-amber-300 bg-amber-50 text-amber-700',
                      )}
                    >
                      {check.ok ? '✓' : '!'}
                    </span>
                    <span className="min-w-0">
                      <span className={cn('block break-words text-[11.5px] font-bold', check.ok ? 'text-ink' : 'text-amber-800')}>
                        {check.label}
                      </span>
                      {check.detail || (!check.ok && check.hint) ? (
                        <span className="mt-0.5 block break-words text-[10.5px] leading-snug text-muted">
                          {[check.detail, !check.ok ? check.hint : ''].filter(Boolean).join(' · ')}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {showBackordersCard ? (
            <Card>
              <CardHead
                title="Phụ tùng chờ về"
                sub={backordersQuery.isError ? 'Không tải được backorder' : `${backorders.length} đơn backorder`}
                action={<PackageSearch size={14} className="text-muted" />}
              />
              <div className="max-h-72 divide-y divide-line/70 overflow-y-auto">
                {backordersQuery.isPending ? (
                  <p className="px-4 py-4 text-center text-[11.5px] text-muted">Đang tải backorder…</p>
                ) : backorders.length === 0 ? (
                  <p className="px-4 py-4 text-center text-[11.5px] text-muted">Không có phụ tùng nào đang chờ về.</p>
                ) : (
                  backorders.map((order) => (
                    <div key={order.poId} className="px-4 py-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-ink">{order.poNumber}</span>
                        <Badge tone={order.orderStatus === 'RECEIVED' ? 'success' : 'warn'}>
                          {BACKORDER_STATUS_LABEL[order.orderStatus] ?? order.orderStatus}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-muted">
                        {order.totalQuantityOrdered != null
                          ? `Còn thiếu ${Math.max(0, order.totalQuantityOrdered - (order.totalQuantityReceived ?? 0))}`
                          : `${order.items?.length ?? 0} dòng`}
                        {order.expectedDeliveryDate ? ` · dự kiến về ${formatDate(order.expectedDeliveryDate)}` : ''}
                      </p>
                      {(order.items ?? []).slice(0, 3).map((item) => (
                        <p key={item.poItemId} className="mt-0.5 truncate text-muted">
                          · {item.partNumber} {item.partName ? `— ${item.partName}` : ''} × {item.quantityOrdered}
                        </p>
                      ))}
                    </div>
                  ))
                )}
              </div>
              {canOpenBackordersModule ? (
                <div className="border-t border-line px-4 py-2.5">
                  <Link
                    to="/staff/parts/backorders"
                    className="text-[11px] font-bold text-brand-600 hover:underline"
                  >
                    Mở module Phụ tùng để tạo theo dõi backorder
                  </Link>
                </div>
              ) : null}
            </Card>
          ) : null}

          {job.status === 'COMPLETED' || job.status === 'CLOSED' ? (
            <Card className="min-w-0">
              <CardHead
                title="Đánh giá của khách"
                sub={myCsat ? `Gửi ${formatDateTime(myCsat.createdAt)}` : 'CSAT sau bàn giao'}
                action={<Star size={14} className="text-muted" />}
              />
              {!canViewCsat || csatQuery.isError ? (
                <p className="px-4 py-4 text-center text-[11.5px] text-muted">
                  Chỉ cố vấn/quản đốc xem được đánh giá.
                </p>
              ) : csatQuery.isPending ? (
                <p className="px-4 py-4 text-center text-[11.5px] text-muted">Đang tải đánh giá…</p>
              ) : myCsat ? (
                <div className="px-4 py-3 text-[11.5px]">
                  <p className="text-[15px] tracking-wide text-amber-500">
                    {'★'.repeat(myCsat.rating)}
                    <span className="text-line">{'★'.repeat(5 - myCsat.rating)}</span>
                  </p>
                  <p className="mt-1 leading-relaxed text-ink-3">
                    {myCsat.comment?.trim() || 'Khách không để lại nhận xét.'}
                  </p>
                  <p className="mt-1 text-[10px] text-muted">bởi {myCsat.submittedBy ?? 'khách hàng'}</p>
                </div>
              ) : (
                <p className="px-4 py-4 text-center text-[11.5px] text-muted">Khách chưa đánh giá.</p>
              )}
            </Card>
          ) : null}
        </aside>
      </div>

      <QuotationComposer
        open={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setEditingQuotation(null);
        }}
        jobCardOptions={[{ id: job.id, label: `${job.jobCardNumber} · ${job.vin}` }]}
        initialJobCardId={job.id}
        initialQuotation={editingQuotation}
        hasApprovedQuotation={
          quotationsQuery.data?.some(
            (item) => item.status === 'APPROVED' || item.status === 'PARTIALLY_APPROVED',
          ) ?? false
        }
        onCreated={(quotation) => {
          refreshQuotations();
          const edited = Boolean(editingQuotation);
          setEditingQuotation(null);
          notify(
            edited
              ? `Đã lưu báo giá v${quotation.quotationVersion} (${formatCompact(quotation.grandTotal)}). Bản nháp cũ đã thay thế.`
              : `Đã tạo báo giá v${quotation.quotationVersion} (${formatCompact(quotation.grandTotal)}). Gửi khách khi đã kiểm tra xong.`,
          );
        }}
      />

      <Drawer
        open={Boolean(selectedQuotation)}
        onClose={() => setSelectedQuotationId(null)}
        title={selectedQuotation ? `Báo giá v${selectedQuotation.quotationVersion} · ${job.jobCardNumber}` : ''}
        sub={selectedQuotation ? statusOf(selectedQuotation.status).label : undefined}
        footer={
          selectedQuotation?.status === 'DRAFT' ? (
            <Can permission="QUOTE_CREATE">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setEditingQuotation(selectedQuotation);
                    setSelectedQuotationId(null);
                    setComposerOpen(true);
                  }}
                >
                  <Pencil size={15} /> Chỉnh sửa nháp
                </Button>
                <Button
                  className="flex-1"
                  onClick={() => sendMutation.mutate(selectedQuotation)}
                  disabled={sendMutation.isPending}
                >
                  <Send size={15} /> {sendMutation.isPending ? 'Đang gửi…' : 'Gửi khách duyệt'}
                </Button>
              </div>
            </Can>
          ) : null
        }
      >
        {selectedQuotation ? <QuotationDetailContent quotation={selectedQuotation} tasks={tasks} /> : null}
      </Drawer>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Sửa thông tin tiếp nhận"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Đóng
            </Button>
            <Button onClick={submitEdit} disabled={editMutation.isPending}>
              {editMutation.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Số km tiếp nhận">
            <Input
              inputMode="numeric"
              value={editForm.intakeOdometer}
              onChange={(event) => setEditForm((current) => ({ ...current, intakeOdometer: event.target.value }))}
            />
          </Field>
          <Field label="Mức nhiên liệu">
            <Select
              value={editForm.fuelLevel}
              onChange={(event) =>
                setEditForm((current) => ({ ...current, fuelLevel: event.target.value as StaffFuelLevel }))
              }
            >
              {FUEL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Triệu chứng khách khai" className="sm:col-span-2">
            <Textarea
              value={editForm.initialSymptoms}
              onChange={(event) => setEditForm((current) => ({ ...current, initialSymptoms: event.target.value }))}
            />
          </Field>
        </div>
        <p className="mt-2 text-[10.5px] text-muted">
          Mỗi thay đổi được BE ghi vào nhật ký Job Card. Không sửa được khi lệnh đã kết thúc hoặc chờ thanh toán.
        </p>
      </Modal>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Huỷ lệnh sửa chữa"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Giữ lệnh
            </Button>
            <Button variant="danger" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}>
              {cancelMutation.isPending ? 'Đang huỷ…' : 'Xác nhận huỷ lệnh'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] leading-relaxed text-ink-3">
          BE sẽ giải phóng KTV/khoang và gỡ giữ phụ tùng của lệnh. Chỉ huỷ được khi chưa có hạng mục hoàn thành.
        </p>
        <Field label="Lý do huỷ (không bắt buộc)" className="mt-3">
          <Textarea value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={Boolean(taskEdit)}
        onClose={() => setTaskEdit(null)}
        title={taskEdit ? `Sửa hạng mục · ${taskEdit.taskName}` : 'Sửa hạng mục'}
        footer={
          <>
            <Button variant="outline" onClick={() => setTaskEdit(null)}>
              Đóng
            </Button>
            <Button onClick={submitTaskEdit} disabled={taskUpdateMutation.isPending}>
              {taskUpdateMutation.isPending ? 'Đang lưu…' : 'Lưu hạng mục'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field
            label="Thuộc danh mục thao tác"
            hint="Chọn để BE tự điền tên/giờ công/đơn giá chuẩn (hết cảnh 0 giờ/0đ)."
          >
            <Select
              value={taskEditForm.operationCode}
              onChange={(event) => {
                const code = event.target.value;
                const operation = (operationsQuery.data ?? []).find((item) => item.operationCode === code);
                setTaskEditForm((current) =>
                  operation
                    ? {
                        ...current,
                        operationCode: code,
                        taskName: operation.name,
                        standardLaborHours: String(operation.standardLaborHours),
                      }
                    : { ...current, operationCode: '' },
                );
              }}
            >
              <option value="">— Tự nhập tay —</option>
              {(operationsQuery.data ?? []).map((operation) => (
                <option key={operation.operationCode} value={operation.operationCode}>
                  {operation.operationCode} · {operation.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tên hạng mục">
            <Input
              value={taskEditForm.taskName}
              disabled={Boolean(taskEditForm.operationCode)}
              onChange={(event) => setTaskEditForm((current) => ({ ...current, taskName: event.target.value }))}
            />
          </Field>
          <Field label="Giờ công chuẩn">
            <Input
              inputMode="decimal"
              value={taskEditForm.standardLaborHours}
              disabled={Boolean(taskEditForm.operationCode)}
              onChange={(event) =>
                setTaskEditForm((current) => ({ ...current, standardLaborHours: event.target.value }))
              }
            />
          </Field>
          <Field label="Ghi chú">
            <Textarea
              value={taskEditForm.notes}
              onChange={(event) => setTaskEditForm((current) => ({ ...current, notes: event.target.value }))}
            />
          </Field>
          <Field
            label="Mã hạng mục phụ kiện Sales — sourceSalesItemId (tuỳ chọn)"
            hint="Chỉ dùng để liên kết task lắp phụ kiện từ Sales (không dùng sourceRequestItemId)."
          >
            <Input
              value={taskEditForm.sourceSalesItemId}
              placeholder="UUID salesItemId"
              className="font-mono"
              onChange={(event) =>
                setTaskEditForm((current) => ({ ...current, sourceSalesItemId: event.target.value }))
              }
            />
          </Field>
        </div>
        {taskError ? (
          <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            {taskError}
          </p>
        ) : null}
        <p className="mt-2 text-[10.5px] text-muted">
          Không sửa được hạng mục đã hoàn thành hoặc đã huỷ; giá giờ công giữ nguyên.
        </p>
      </Modal>

      <Modal
        open={Boolean(taskCancel)}
        onClose={() => setTaskCancel(null)}
        title={taskCancel ? `Huỷ hạng mục · ${taskCancel.taskName}` : 'Huỷ hạng mục'}
        footer={
          <>
            <Button variant="outline" onClick={() => setTaskCancel(null)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              onClick={() => taskCancelMutation.mutate()}
              disabled={!taskCancelReason.trim() || taskCancelMutation.isPending}
            >
              {taskCancelMutation.isPending ? 'Đang huỷ…' : 'Xác nhận huỷ'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Hạng mục bị huỷ không tính vào tiền công và giải phóng KTV/khoang đang gán.
        </p>
        <Field label="Lý do huỷ (bắt buộc)" className="mt-3">
          <Textarea value={taskCancelReason} onChange={(event) => setTaskCancelReason(event.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={Boolean(taskApproval)}
        onClose={() => {
          if (taskApprovalMutation.isPending) return;
          setTaskApproval(null);
          setTaskApprovalReason('');
          setTaskApprovalError('');
        }}
        title={
          taskApproval
            ? `${taskApprovalDecision === 'APPROVED' ? 'Duyệt thay khách' : 'Từ chối'} · ${taskApproval.taskName}`
            : ''
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={taskApprovalMutation.isPending}
              onClick={() => {
                setTaskApproval(null);
                setTaskApprovalReason('');
                setTaskApprovalError('');
              }}
            >
              Hủy
            </Button>
            <Button
              onClick={() => taskApprovalMutation.mutate()}
              disabled={
                taskApprovalMutation.isPending ||
                (taskApprovalDecision === 'REJECTED' && !taskApprovalReason.trim())
              }
            >
              {taskApprovalMutation.isPending
                ? 'Đang lưu…'
                : taskApprovalDecision === 'APPROVED'
                  ? 'Xác nhận duyệt thay khách'
                  : 'Xác nhận từ chối'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <p className="rounded-xl bg-mist px-3 py-2 text-[11px] leading-relaxed text-ink-3">
            {taskApprovalDecision === 'APPROVED'
              ? 'Hạng mục sẽ được ghi nhận APPROVED với nguồn quyết định STAFF_ON_BEHALF và tính vào báo giá.'
              : 'Hạng mục sẽ được ghi nhận REJECTED với nguồn quyết định STAFF_ON_BEHALF và bị loại khỏi báo giá.'}{' '}
            Nếu báo giá hiện hành đã gửi khách và khách có tài khoản cổng khách hàng, BE từ chối thao tác này
            (CUSTOMER_ACTION_REQUIRED) — khi đó khách cần tự duyệt/từ chối trên cổng.
          </p>
          {taskApprovalDecision === 'REJECTED' ? (
            <Field label="Lý do từ chối" required hint="BE bắt buộc có lý do khi từ chối hạng mục.">
              <Textarea
                value={taskApprovalReason}
                onChange={(event) => setTaskApprovalReason(event.target.value)}
                placeholder="Ví dụ: Khách đồng ý bỏ hạng mục thay lọc gió theo tư vấn tại quầy…"
              />
            </Field>
          ) : null}
          {taskApprovalError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
              {taskApprovalError}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        title={`Bàn giao xưởng · ${job.jobCardNumber}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setHandoffOpen(false)}>
              Đóng
            </Button>
            <Button
              onClick={() => saveHandoffMutation.mutate()}
              disabled={saveHandoffMutation.isPending || !handoffForm.promisedAt}
            >
              {saveHandoffMutation.isPending ? 'Đang lưu…' : 'Lưu bàn giao'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label="Hình thức khách chọn" required hint="Quyết định làn xử lý: báo giá ngay hay kiểm tra trước.">
            <Select
              value={handoffForm.requestMode}
              onChange={(event) =>
                setHandoffForm((current) => ({ ...current, requestMode: event.target.value as RequestMode }))
              }
            >
              {REQUEST_MODE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <p className="rounded-lg bg-mist px-3 py-2 text-[11px] leading-relaxed text-ink-3">
            {REQUEST_MODE_OPTIONS.find((option) => option.value === handoffForm.requestMode)?.hint}
          </p>
          <Field
            label="Hẹn trả khách"
            required
            hint="Bắt buộc để quản đốc xếp khoang/KTV. Hẹn trả được lưu thẳng vào Job Card qua PATCH promisedAt."
          >
            <DatePicker
              mode="datetime"
              value={handoffForm.promisedAt}
              onChange={(value) => setHandoffForm((current) => ({ ...current, promisedAt: value }))}
              ariaLabel="Hẹn trả khách"
            />
          </Field>
          <Field label="Ghi chú bàn giao">
            <Textarea
              value={handoffForm.advisorNote}
              onChange={(event) => setHandoffForm((current) => ({ ...current, advisorNote: event.target.value }))}
              placeholder="Chìa khóa, giấy tờ xe, không rửa xe, khách lấy gấp, chỉ định kiểm tra…"
            />
          </Field>
          <label className="flex items-center gap-2 text-[12px] font-semibold text-ink">
            <input
              type="checkbox"
              checked={handoffForm.keyReceived}
              onChange={(event) => setHandoffForm((current) => ({ ...current, keyReceived: event.target.checked }))}
            />
            Đã nhận chìa khóa / giấy tờ xe
          </label>
          {!handoffForm.promisedAt ? (
            <p className="text-[10.5px] font-semibold text-amber-700">
              Cần chốt giờ hẹn trả trước khi lưu bàn giao.
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={packageChangeOpen}
        onClose={() => setPackageChangeOpen(false)}
        title="Đổi gói kiểm tra tại quầy"
        footer={
          <>
            <Button variant="outline" onClick={() => setPackageChangeOpen(false)}>
              Đóng
            </Button>
            <Button
              onClick={() => changeInspectionPackageMutation.mutate()}
              disabled={
                changeInspectionPackageMutation.isPending ||
                !packageDraftPkg ||
                (packageDraftSystemsRequired && packageDraft.systems.length === 0)
              }
            >
              {changeInspectionPackageMutation.isPending ? 'Đang đổi…' : 'Xác nhận đổi gói'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <p className="rounded-lg bg-mist px-3 py-2 text-[11px] leading-relaxed text-ink-3">
            Đổi gói sẽ huỷ/mở lại việc kiểm tra chẩn đoán chưa bắt đầu, đặt lại báo cáo kiểm tra và tính lại phí theo
            gói mới. Không đổi được nếu báo cáo đã được nghiệm thu hoặc đã có hạng mục sửa chữa bắt đầu/chờ thực hiện.
          </p>
          <Field label="Gói kiểm tra" required>
            <Select
              value={packageDraft.packageCode}
              onChange={(event) =>
                setPackageDraft({ packageCode: event.target.value, systems: [] })
              }
            >
              <option value="">Chọn gói…</option>
              {activeInspectionPackages(inspectionCatalog).map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name} · {item.price.toLocaleString('vi-VN')} đ · {item.durationMinutes} phút
                </option>
              ))}
            </Select>
          </Field>
          {packageDraftPkg ? (
            <div className="rounded-lg border border-line px-3 py-2 text-[11px] text-ink-3">
              <p className="font-semibold text-ink">{packageDraftPkg.summary}</p>
              <p className="mt-0.5">
                {packageDraftPkg.durationMinutes} phút · {packageDraftPkg.deepScan ? 'có đọc lỗi/đo dữ liệu' : 'quan sát, đo cơ bản'}
              </p>
            </div>
          ) : null}
          {packageDraftSystemsRequired ? (
            <div>
              <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">
                Hệ thống cần kiểm tra (chọn ít nhất một)
              </p>
              <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                {inspectionCatalog.groups.map((group) => {
                  const checked = packageDraft.systems.includes(group.code);
                  return (
                    <label key={group.code} className="flex items-center gap-2 text-[11.5px] font-semibold text-ink">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setPackageDraft((current) => ({
                            ...current,
                            systems: checked
                              ? current.systems.filter((code) => code !== group.code)
                              : [...current.systems, group.code],
                          }))
                        }
                      />
                      {group.name}
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
          {packageChangeError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
              {packageChangeError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
