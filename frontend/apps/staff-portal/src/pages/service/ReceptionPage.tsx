import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  History,
  ImagePlus,
  Pencil,
  Play,
  Plus,
  RefreshCcw,
  Search,
  TriangleAlert,
  Undo2,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  addStaffReceptionItem,
  ApiError,
  cancelStaffReception,
  cancelStaffReceptionItem,
  checkInStaffReception,
  createStaffJobCardFromReception,
  createStaffJobTask,
  createStaffWalkInReception,
  describeWorkshopError,
  getStaffReception,
  getStaffReceptionHistory,
  getStaffVehicle,
  listStaffAppointments,
  listStaffReceptions,
  lookupStaffReceptionAppointments,
  receiveStaffReception,
  returnStaffReceptionToWaiting,
  startStaffReceptionChecking,
  updateStaffJobCard,
  updateStaffReceptionItemDiagnosis,
  updateStaffReceptionVehicle,
  uploadStaffReceptionImages,
  type CreateStaffWalkInReceptionPayload,
  type ReceiveStaffReceptionPayload,
  type StaffAppointmentStatus,
  type StaffFuelLevel,
  type StaffReception,
  type StaffReceptionAppointmentLookup,
  type StaffReceptionDiagnosisStatus,
  type StaffReceptionItem,
  type StaffReceptionItemType,
  type StaffReceptionLookupParams,
  type StaffReceptionStatus,
  type UpdateStaffReceptionVehiclePayload,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  CardHead,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
  formatDateTime,
  type Tone,
} from '@mekong/ui';
import { cn } from '@mekong/ui';
import { CustomerPicker } from '../../shared/components/customer-picker';
import {
  REQUEST_MODE_OPTIONS,
  deriveLane,
  encodeDiagnosisBrief,
  encodeFlowMeta,
  parseBookingMode,
  type FlowMeta,
  type RequestMode,
} from '../../features/service/workflow/reception-flow';

const RECEPTION_STATUS: Record<StaffReceptionStatus, { label: string; tone: Tone }> = {
  CHECKING: { label: 'Đang kiểm tra', tone: 'brand' },
  WAITING: { label: 'Chờ khoang', tone: 'warn' },
  RECEIVED: { label: 'Đã tiếp nhận', tone: 'success' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },
};

const APPROVAL_LABEL: Record<string, { label: string; tone: Tone }> = {
  PENDING_APPROVAL: { label: 'Chờ khách duyệt', tone: 'warn' },
  ACCEPTED: { label: 'Khách đồng ý', tone: 'success' },
  REJECTED: { label: 'Khách từ chối', tone: 'danger' },
  CANCELLED: { label: 'Đã huỷ', tone: 'neutral' },
};

const DIAGNOSIS_OPTIONS: { value: StaffReceptionDiagnosisStatus; label: string }[] = [
  { value: 'NOT_STARTED', label: 'Chưa kiểm tra' },
  { value: 'IN_PROGRESS', label: 'Đang kiểm tra' },
  { value: 'COMPLETED', label: 'Đã có kết quả' },
];

const ITEM_TYPES: { value: StaffReceptionItemType; label: string }[] = [
  { value: 'REPAIR', label: 'Sửa chữa' },
  { value: 'DIAGNOSTIC', label: 'Kiểm tra / chẩn đoán' },
  { value: 'PARTS', label: 'Phụ tùng' },
  { value: 'OUT_OF_SCOPE', label: 'Ngoài phạm vi báo giá' },
  { value: 'OPERATION', label: 'Thao tác dịch vụ' },
  { value: 'MAINTENANCE_PACKAGE', label: 'Gói bảo dưỡng' },
];

const ITEM_TYPE_LABEL = Object.fromEntries(ITEM_TYPES.map((item) => [item.value, item.label]));

const FUEL_LEVELS: { value: StaffFuelLevel; label: string }[] = [
  { value: 'FULL', label: 'Đầy' },
  { value: 'THREE_QUARTER', label: '3/4' },
  { value: 'HALF', label: '1/2' },
  { value: 'QUARTER', label: '1/4' },
  { value: 'EMPTY', label: 'Cạn' },
];

const EXTERIOR_PRESETS = [
  'Thân xe nguyên vẹn',
  'Trầy xước nhẹ',
  'Móp / bể',
  'Kính nứt',
  'Lốp mòn',
  'Đèn và còi hoạt động tốt',
];

const EVENT_LABEL: Record<string, string> = {
  CREATED: 'Tạo phiếu tiếp nhận',
  CHECKING_STARTED: 'Bắt đầu kiểm tra',
  RECEIVED: 'Chốt tiếp nhận',
  CANCELLED: 'Huỷ tiếp nhận',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

const CHECK_IN_STATUSES = new Set<StaffAppointmentStatus>(['PENDING_CONFIRMATION', 'CONFIRMED', 'ARRIVED']);

const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  PENDING_CONFIRMATION: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  ARRIVED: 'Đã đến',
};

interface CheckInTarget {
  appointmentId: string;
  code?: string | null;
  vin: string;
  status: StaffAppointmentStatus;
  customerName?: string | null;
  scheduledTime?: string | null;
}

interface DiagnosisDraft {
  status: StaffReceptionDiagnosisStatus;
  note: string;
}

const EMPTY_WALK_IN: CreateStaffWalkInReceptionPayload & { vin: string; licensePlate: string; customerId: string } = {
  customerId: '',
  vin: '',
  licensePlate: '',
  customerName: '',
  customerPhone: '',
  brand: '',
  model: '',
  modelCode: '',
  productionYear: undefined,
  currentMileage: undefined,
  note: '',
};

const EMPTY_ITEM = {
  itemType: 'REPAIR' as StaffReceptionItemType,
  itemCode: '',
  name: '',
  description: '',
};

const EMPTY_RECEIVE = {
  handedOverBy: '',
  odometer: '',
  fuel: 'HALF' as StaffFuelLevel,
  checklist: [] as string[],
  extraChecklist: '',
  interiorNote: '',
  additionalDamageNote: '',
  safetyWarningFlag: false,
  safetyNote: '',
  customerAcknowledged: false,
};

const EMPTY_VEHICLE = {
  licensePlate: '',
  brand: '',
  model: '',
  variant: '',
  color: '',
  modelCode: '',
  productionYear: '',
  currentMileage: '',
  customerName: '',
  customerPhone: '',
};

const LIST_PAGE_SIZE = 8;
const LIST_STATUS_OPTIONS: { value: '' | StaffReceptionStatus; label: string }[] = [
  { value: '', label: 'Mọi trạng thái' },
  { value: 'WAITING', label: 'Chờ khoang' },
  { value: 'CHECKING', label: 'Đang kiểm tra' },
  { value: 'RECEIVED', label: 'Đã tiếp nhận' },
  { value: 'CANCELLED', label: 'Đã huỷ' },
];

function existingJobCardId(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const body = error.details as { code?: unknown; details?: { jobCardId?: unknown } } | undefined;
  if (body?.code !== 'OPEN_JOB_CARD_EXISTS') return null;
  return typeof body.details?.jobCardId === 'string' ? body.details.jobCardId : null;
}

interface OpenConflict {
  receptionId: string;
  receptionNumber?: string;
  jobCardId?: string;
}

function openConflictFromError(error: unknown): OpenConflict | null {
  if (!(error instanceof ApiError)) return null;
  const body = error.details as {
    code?: unknown;
    details?: { receptionId?: unknown; receptionNumber?: unknown; jobCardId?: unknown };
  } | undefined;
  if (body?.code !== 'OPEN_RECEPTION_EXISTS' || typeof body.details?.receptionId !== 'string') return null;
  return {
    receptionId: body.details.receptionId,
    receptionNumber: typeof body.details.receptionNumber === 'string' ? body.details.receptionNumber : undefined,
    jobCardId: typeof body.details.jobCardId === 'string' ? body.details.jobCardId : undefined,
  };
}

export function ReceptionPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const deepLinkAppointmentId = searchParams.get('appointmentId');
  const deepLinkReceptionId = searchParams.get('receptionId');

  const [receptionId, setReceptionId] = useState<string | null>(deepLinkReceptionId);
  const [listFilter, setListFilter] = useState<{ status: '' | StaffReceptionStatus; date: string; vin: string }>({
    status: '',
    date: '',
    vin: '',
  });
  const [listPage, setListPage] = useState(1);
  const [listVinDraft, setListVinDraft] = useState('');
  const [tab, setTab] = useState<'appointment' | 'walkin'>('appointment');
  const [lookupMode, setLookupMode] = useState<keyof StaffReceptionLookupParams>('appointmentCode');
  const [lookupValue, setLookupValue] = useState('');
  const [lookupParams, setLookupParams] = useState<StaffReceptionLookupParams | null>(null);
  const [walkIn, setWalkIn] = useState(EMPTY_WALK_IN);
  const [checkInTarget, setCheckInTarget] = useState<CheckInTarget | null>(null);
  const [checkInNote, setCheckInNote] = useState('');
  const [itemForm, setItemForm] = useState(EMPTY_ITEM);
  const [diagnosisDrafts, setDiagnosisDrafts] = useState<Record<string, DiagnosisDraft>>({});
  const [cancelItemTarget, setCancelItemTarget] = useState<StaffReceptionItem | null>(null);
  const [cancelItemReason, setCancelItemReason] = useState('');
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveForm, setReceiveForm] = useState(EMPTY_RECEIVE);
  const [cancelReceptionOpen, setCancelReceptionOpen] = useState(false);
  const [cancelReceptionReason, setCancelReceptionReason] = useState('');
  const [vehicleOpen, setVehicleOpen] = useState(false);
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [openConflict, setOpenConflict] = useState<OpenConflict | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [handoffOpen, setHandoffOpen] = useState(false);
  const [handoffForm, setHandoffForm] = useState<{
    requestMode: RequestMode;
    promisedAt: string;
    advisorNote: string;
    keyReceived: boolean;
    needInspection: boolean;
  }>({
    requestMode: 'INSPECT_THEN_REPAIR',
    promisedAt: '',
    advisorNote: '',
    keyReceived: true,
    needInspection: true,
  });

  const flashMessage = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 4000);
  };

  const deepLinkQuery = useQuery({
    queryKey: ['staff-appointments'],
    queryFn: () => listStaffAppointments(),
    enabled: Boolean(deepLinkAppointmentId) && !receptionId,
    retry: false,
  });

  const deepLinkAppointment = deepLinkAppointmentId
    ? (deepLinkQuery.data ?? []).find((row) => row.id === deepLinkAppointmentId) ?? null
    : null;

  const lookupQuery = useQuery({
    queryKey: ['staff-reception-lookup', lookupParams],
    queryFn: () => lookupStaffReceptionAppointments(lookupParams!),
    enabled: Boolean(lookupParams),
    retry: false,
  });

  const receptionQuery = useQuery({
    queryKey: ['staff-reception', receptionId],
    queryFn: () => getStaffReception(receptionId!),
    enabled: Boolean(receptionId),
    retry: false,
  });
  const reception = receptionQuery.data ?? null;

  // Cần serviceType của lịch hẹn để chọn làn xử lý (bảo dưỡng / triệu hồi / sửa chữa chung).
  const receptionAppointmentQuery = useQuery({
    queryKey: ['staff-appointments'],
    queryFn: () => listStaffAppointments(),
    enabled: Boolean(reception?.appointmentId),
    retry: false,
    staleTime: 60_000,
  });
  const receptionAppointment = reception?.appointmentId
    ? (receptionAppointmentQuery.data ?? []).find((row) => row.id === reception.appointmentId) ?? null
    : null;
  const receptionServiceType = receptionAppointment?.serviceType ?? 'GENERAL_REPAIR';

  const listQuery = useQuery({
    queryKey: ['staff-receptions', listFilter, listPage],
    queryFn: () =>
      listStaffReceptions({
        ...(listFilter.status ? { status: listFilter.status } : {}),
        ...(listFilter.date ? { date: listFilter.date } : {}),
        ...(listFilter.vin.trim() ? { vin: listFilter.vin.trim().toUpperCase() } : {}),
        page: listPage,
        size: LIST_PAGE_SIZE,
      }),
    enabled: !receptionId,
    retry: false,
    staleTime: 20_000,
  });
  const receptionRows = listQuery.data?.data ?? [];
  const listTotal = listQuery.data?.totalElements ?? 0;
  const listPageCount = Math.max(1, Math.ceil(listTotal / LIST_PAGE_SIZE));

  const historyQuery = useQuery({
    queryKey: ['staff-reception-history', receptionId],
    queryFn: () => getStaffReceptionHistory(receptionId!),
    enabled: Boolean(receptionId),
    retry: false,
  });

  const vehicleProfileQuery = useQuery({
    queryKey: ['staff-vehicle', reception?.vin],
    queryFn: () => getStaffVehicle(reception!.vin),
    enabled: vehicleOpen && Boolean(reception?.vin),
    retry: false,
  });

  const vehiclePrefillRef = useRef<string | null>(null);
  useEffect(() => {
    if (!vehicleOpen) {
      vehiclePrefillRef.current = null;
      return;
    }
    const profile = vehicleProfileQuery.data;
    if (!profile || vehiclePrefillRef.current === profile.vin) return;
    vehiclePrefillRef.current = profile.vin;
    setVehicleForm({
      licensePlate: profile.licensePlate ?? '',
      brand: profile.brand ?? '',
      model: profile.model ?? '',
      variant: profile.variant ?? '',
      color: profile.color ?? '',
      modelCode: profile.modelCode ?? '',
      productionYear: profile.productionYear ? String(profile.productionYear) : '',
      currentMileage: profile.currentMileage ? String(profile.currentMileage) : '',
      customerName: profile.customerName ?? '',
      customerPhone: profile.customerPhone ?? '',
    });
  }, [vehicleOpen, vehicleProfileQuery.data]);

  const applyReception = (next: StaffReception) => {
    queryClient.setQueryData(['staff-reception', next.id], next);
    queryClient.invalidateQueries({ queryKey: ['staff-reception-history', next.id] });
  };

  const onMutationError = (fallback: string) => (error: unknown) => {
    setActionError(describeWorkshopError(error, fallback));
  };

  const openReception = (next: StaffReception) => {
    setReceptionId(next.id);
    navigate(`/staff/service/reception?receptionId=${next.id}`, { replace: true });
  };

  const backToIntake = () => {
    setReceptionId(null);
    setDiagnosisDrafts({});
    setPhotoFiles([]);
    queryClient.removeQueries({ queryKey: ['staff-reception'] });
    navigate('/staff/service/reception', { replace: true });
  };

  const checkInMutation = useMutation({
    mutationFn: (input: { appointmentId: string; note?: string }) => checkInStaffReception(input),
    onMutate: () => {
      setActionError('');
      setOpenConflict(null);
    },
    onSuccess: (next) => {
      setCheckInTarget(null);
      setLookupParams(null);
      setLookupValue('');
      queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      openReception(next);
      flashMessage(`Đã tạo phiếu tiếp nhận ${next.receptionCode}.`);
    },
    onError: (error) => {
      setActionError(describeWorkshopError(error, 'Không check-in được lịch hẹn.'));
      setOpenConflict(openConflictFromError(error));
    },
  });

  const walkInMutation = useMutation({
    mutationFn: (payload: CreateStaffWalkInReceptionPayload) => createStaffWalkInReception(payload),
    onMutate: () => {
      setActionError('');
      setOpenConflict(null);
    },
    onSuccess: (next) => {
      setWalkIn(EMPTY_WALK_IN);
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      openReception(next);
      flashMessage(`Đã tạo phiếu tiếp nhận ${next.receptionCode} cho khách vãng lai.`);
    },
    onError: (error) => {
      setActionError(describeWorkshopError(error, 'Không tạo được phiếu tiếp nhận.'));
      setOpenConflict(openConflictFromError(error));
    },
  });

  const addItemMutation = useMutation({
    mutationFn: (payload: typeof EMPTY_ITEM) =>
      addStaffReceptionItem(receptionId!, {
        itemType: payload.itemType,
        ...(payload.itemCode.trim() ? { itemCode: payload.itemCode.trim() } : {}),
        ...(payload.name.trim() ? { name: payload.name.trim() } : {}),
        ...(payload.description.trim() ? { description: payload.description.trim() } : {}),
      }),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      setItemForm(EMPTY_ITEM);
      flashMessage('Đã thêm hạng mục vào phiếu tiếp nhận.');
    },
    onError: onMutationError('Không thêm được hạng mục.'),
  });

  const diagnosisMutation = useMutation({
    mutationFn: (input: { itemId: string; status: StaffReceptionDiagnosisStatus; note?: string }) =>
      updateStaffReceptionItemDiagnosis(receptionId!, input.itemId, {
        status: input.status,
        ...(input.note ? { note: input.note } : {}),
      }),
    onMutate: () => setActionError(''),
    onSuccess: (next, variables) => {
      applyReception(next);
      setDiagnosisDrafts((current) => {
        const copy = { ...current };
        delete copy[variables.itemId];
        return copy;
      });
    },
    onError: onMutationError('Không cập nhật được chẩn đoán.'),
  });

  const cancelItemMutation = useMutation({
    mutationFn: (input: { itemId: string; reason: string }) =>
      cancelStaffReceptionItem(receptionId!, input.itemId, input.reason),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      setCancelItemTarget(null);
      flashMessage('Đã huỷ hạng mục.');
    },
    onError: onMutationError('Không huỷ được hạng mục.'),
  });

  const startCheckingMutation = useMutation({
    mutationFn: () => startStaffReceptionChecking(receptionId!),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      flashMessage('Đã chuyển phiếu sang kiểm tra.');
    },
    onError: onMutationError('Không bắt đầu kiểm tra được (có thể xưởng vẫn hết khoang).'),
  });

  const receiveMutation = useMutation({
    mutationFn: (payload: ReceiveStaffReceptionPayload) => receiveStaffReception(receptionId!, payload),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      setReceiveOpen(false);
      setReceiveForm(EMPTY_RECEIVE);
      queryClient.invalidateQueries({ queryKey: ['staff-appointments'] });
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      flashMessage(`Đã chốt tiếp nhận ${next.receptionCode}.`);
    },
    onError: onMutationError('Không chốt được tiếp nhận.'),
  });

  const returnWaitingMutation = useMutation({
    mutationFn: () => returnStaffReceptionToWaiting(receptionId!),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      flashMessage(`Đã trả phiếu ${next.receptionCode} về chờ khoang.`);
    },
    onError: onMutationError('Không trả phiếu về chờ khoang được.'),
  });

  // "Bàn giao xưởng": tạo Job Card + chốt hình thức/hẹn trả/ghi chú bàn giao + mở việc kiểm tra khi cần.
  // BE chưa có requestMode/promisedAt và trạng thái INSPECTING nên FE mang các giá trị này trong marker
  // [WORKSHOP-FLOW] của initialSymptoms (đã ghi rõ trong tài liệu bàn giao BE).
  const handoffMutation = useMutation({
    mutationFn: async () => {
      const card = await createStaffJobCardFromReception(receptionId!, {});
      const mode = handoffForm.requestMode;
      const lane = deriveLane(receptionServiceType, mode);
      const meta: FlowMeta = {
        requestMode: mode,
        lane,
        promisedAt: handoffForm.promisedAt,
        advisorNote: handoffForm.advisorNote.trim(),
        keyReceived: handoffForm.keyReceived,
        handedOffAt: new Date().toISOString(),
      };
      await updateStaffJobCard(card.id, {
        initialSymptoms: encodeFlowMeta(card.initialSymptoms, meta),
      });
      if (handoffForm.needInspection) {
        const symptoms =
          (reception?.items ?? [])
            .map((item) => item.name ?? item.itemCode ?? item.itemType)
            .filter(Boolean)
            .join(', ') ||
          reception?.checkInNote ||
          '';
        await createStaffJobTask(card.id, {
          taskName: 'Kiểm tra, chẩn đoán theo yêu cầu khách hàng',
          standardLaborHours: 0,
          hourlyRate: 0,
          taskType: 'DIAGNOSIS',
          approvalStatus: 'NOT_REQUIRED',
          sourceType: 'ADVISOR_ADDED',
          notes: encodeDiagnosisBrief({
            requestMode: mode,
            symptoms,
            checks: ['Đọc lỗi OBD', 'Chạy thử theo triệu chứng', 'Nâng gầm / kiểm tra trực quan'],
            note: handoffForm.advisorNote.trim(),
          }),
        });
      }
      return card;
    },
    onMutate: () => setActionError(''),
    onSuccess: (jobCard) => {
      setHandoffOpen(false);
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      queryClient.invalidateQueries({ queryKey: ['staff-job-cards'] });
      flashMessage(
        handoffForm.needInspection
          ? `Đã mở Job Card ${jobCard.jobCardNumber} và tạo việc kiểm tra cho xưởng.`
          : `Đã mở Job Card ${jobCard.jobCardNumber} — vào chốt hạng mục và báo giá.`,
      );
      navigate(`/staff/service/job-cards/${jobCard.id}`);
    },
    onError: (error) => {
      const openId = existingJobCardId(error);
      if (openId) {
        queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
        setHandoffOpen(false);
        flashMessage('Xe đã có Job Card đang mở — chuyển tới lệnh đó.');
        navigate(`/staff/service/job-cards/${openId}`);
        return;
      }
      setActionError(describeWorkshopError(error, 'Không bàn giao được — kiểm tra lại rồi thử lại.'));
    },
  });

  const openHandoff = () => {
    const mode: RequestMode =
      parseBookingMode(reception?.checkInNote) ??
      ((reception?.items.length ?? 0) > 0 ? 'REPAIR_ON_REQUEST' : 'INSPECT_THEN_REPAIR');
    const lane = deriveLane(receptionServiceType, mode);
    setHandoffForm({
      requestMode: mode,
      promisedAt: '',
      advisorNote: '',
      keyReceived: true,
      needInspection: lane !== 'FAST_LANE',
    });
    handoffMutation.reset();
    setHandoffOpen(true);
  };

  const cancelReceptionMutation = useMutation({
    mutationFn: (reason: string) => cancelStaffReception(receptionId!, reason),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      setCancelReceptionOpen(false);
      setCancelReceptionReason('');
      queryClient.invalidateQueries({ queryKey: ['staff-receptions'] });
      flashMessage(`Đã huỷ phiếu ${next.receptionCode}.`);
    },
    onError: onMutationError('Không huỷ được phiếu tiếp nhận.'),
  });

  const vehicleMutation = useMutation({
    mutationFn: (payload: UpdateStaffReceptionVehiclePayload) => updateStaffReceptionVehicle(receptionId!, payload),
    onMutate: () => setActionError(''),
    onSuccess: (next) => {
      applyReception(next);
      queryClient.invalidateQueries({ queryKey: ['staff-vehicle', next.vin] });
      setVehicleOpen(false);
      flashMessage('Đã cập nhật hồ sơ xe.');
    },
    onError: onMutationError('Không cập nhật được hồ sơ xe.'),
  });

  const photoMutation = useMutation({
    mutationFn: (files: File[]) => uploadStaffReceptionImages(receptionId!, files),
    onMutate: () => {
      setActionError('');
      setPhotoError(null);
    },
    onSuccess: (photos) => {
      setPhotoFiles([]);
      queryClient.invalidateQueries({ queryKey: ['staff-reception', receptionId] });
      flashMessage(`Đã tải ${photos.length} ảnh hiện trạng.`);
    },
    onError: onMutationError('Không tải được ảnh hiện trạng.'),
  });

  const lookupRows = lookupQuery.data ?? [];

  const submitLookup = () => {
    const value = lookupValue.trim();
    if (!value) return;
    const params: StaffReceptionLookupParams =
      lookupMode === 'appointmentCode'
        ? { appointmentCode: value }
        : lookupMode === 'phone'
          ? { phone: value }
          : lookupMode === 'vin'
            ? { vin: value.toUpperCase() }
            : { licensePlate: value };
    setLookupParams(params);
  };

  const canSubmitWalkIn = UUID_RE.test(walkIn.customerId.trim()) && VIN_RE.test(walkIn.vin.trim().toUpperCase()) && Boolean(walkIn.licensePlate.trim());

  const submitWalkIn = () => {
    if (!canSubmitWalkIn) return;
    walkInMutation.mutate({
      customerId: walkIn.customerId.trim(),
      vin: walkIn.vin.trim().toUpperCase(),
      licensePlate: walkIn.licensePlate.trim().toUpperCase(),
      ...(walkIn.customerName?.trim() ? { customerName: walkIn.customerName.trim() } : {}),
      ...(walkIn.customerPhone?.trim() ? { customerPhone: walkIn.customerPhone.trim() } : {}),
      ...(walkIn.brand?.trim() ? { brand: walkIn.brand.trim() } : {}),
      ...(walkIn.model?.trim() ? { model: walkIn.model.trim() } : {}),
      ...(walkIn.modelCode?.trim() ? { modelCode: walkIn.modelCode.trim() } : {}),
      ...(walkIn.productionYear ? { productionYear: Number(walkIn.productionYear) } : {}),
      ...(walkIn.currentMileage ? { currentMileage: Number(walkIn.currentMileage) } : {}),
      ...(walkIn.note?.trim() ? { note: walkIn.note.trim() } : {}),
    });
  };

  const receiveExtraEntries = useMemo(
    () =>
      receiveForm.extraChecklist
        .split(/[\n,;]+/)
        .map((value) => value.trim())
        .filter(Boolean),
    [receiveForm.extraChecklist],
  );

  const receiveChecklist = useMemo(
    () => Array.from(new Set([...receiveForm.checklist, ...receiveExtraEntries])),
    [receiveForm.checklist, receiveExtraEntries],
  );

  const canReceive =
    receiveForm.handedOverBy.trim().length > 0 &&
    receiveForm.odometer.trim().length > 0 &&
    Number(receiveForm.odometer) >= 0 &&
    receiveChecklist.length > 0 &&
    (!receiveForm.safetyWarningFlag || receiveForm.safetyNote.trim().length > 0) &&
    receiveForm.customerAcknowledged;

  const submitReceive = () => {
    if (!canReceive) return;
    receiveMutation.mutate({
      handedOverBy: receiveForm.handedOverBy.trim(),
      odometerAtReception: Number(receiveForm.odometer),
      fuelLevel: receiveForm.fuel,
      exteriorChecklist: receiveChecklist,
      ...(receiveForm.interiorNote.trim() ? { interiorNote: receiveForm.interiorNote.trim() } : {}),
      ...(receiveForm.additionalDamageNote.trim()
        ? { additionalDamageNote: receiveForm.additionalDamageNote.trim() }
        : {}),
      safetyWarningFlag: receiveForm.safetyWarningFlag,
      ...(receiveForm.safetyNote.trim() ? { safetyNote: receiveForm.safetyNote.trim() } : {}),
      customerAcknowledged: receiveForm.customerAcknowledged,
    });
  };

  const canSubmitVehicle = Boolean(vehicleForm.licensePlate.trim());

  const submitVehicle = () => {
    if (!canSubmitVehicle) return;
    vehicleMutation.mutate({
      licensePlate: vehicleForm.licensePlate.trim().toUpperCase(),
      ...(vehicleForm.brand.trim() ? { brand: vehicleForm.brand.trim() } : {}),
      ...(vehicleForm.model.trim() ? { model: vehicleForm.model.trim() } : {}),
      ...(vehicleForm.variant.trim() ? { variant: vehicleForm.variant.trim() } : {}),
      ...(vehicleForm.color.trim() ? { color: vehicleForm.color.trim() } : {}),
      ...(vehicleForm.modelCode.trim() ? { modelCode: vehicleForm.modelCode.trim() } : {}),
      ...(vehicleForm.productionYear ? { productionYear: Number(vehicleForm.productionYear) } : {}),
      ...(vehicleForm.currentMileage ? { currentMileage: Number(vehicleForm.currentMileage) } : {}),
      ...(vehicleForm.customerName.trim() ? { customerName: vehicleForm.customerName.trim() } : {}),
      ...(vehicleForm.customerPhone.trim() ? { customerPhone: vehicleForm.customerPhone.trim() } : {}),
    });
  };

  const onPickPhotos = (files: FileList | null) => {
    setPhotoError(null);
    if (!files || files.length === 0) return;
    const picked = Array.from(files);
    const existing = reception?.photos.length ?? 0;
    if (existing + picked.length > 10) {
      setPhotoError('Mỗi phiếu tiếp nhận tối đa 10 ảnh.');
      return;
    }
    const invalid = picked.find(
      (file) => !['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024,
    );
    if (invalid) {
      setPhotoError(`Ảnh ${invalid.name} không hợp lệ (chỉ JPEG/PNG, tối đa 5 MB).`);
      return;
    }
    setPhotoFiles(picked);
  };

  const draftOf = (item: StaffReceptionItem): DiagnosisDraft =>
    diagnosisDrafts[item.id] ?? { status: item.diagnosisStatus, note: item.diagnosisNote ?? '' };

  const setDraft = (itemId: string, patch: Partial<DiagnosisDraft>) =>
    setDiagnosisDrafts((current) => ({
      ...current,
      [itemId]: { ...(current[itemId] ?? { status: 'NOT_STARTED', note: '' }), ...patch },
    }));

  // Việc cố vấn phải làm ở bước tiếp nhận — suy ra từ dữ liệu phiếu để hiển thị tiến trình.
  const advisorSteps = useMemo(() => {
    if (!reception) return [];
    const received = reception.status === 'RECEIVED' || Boolean(reception.receivedAt);
    return [
      {
        id: 'verify',
        label: 'Xác minh xe & khách',
        hint: 'Đối chiếu VIN, biển số, tên khách; sửa hồ sơ xe nếu sai.',
        detail: `VIN ${reception.vin}`,
        done: Boolean(reception.vin),
        optional: false,
      },
      {
        id: 'photos',
        label: 'Chụp ảnh hiện trạng',
        hint: 'Ngoại thất, nội thất, đồng hồ km trước khi xe vào xưởng.',
        detail: `${reception.photos.length}/10 ảnh`,
        done: reception.photos.length > 0,
        optional: false,
      },
      {
        id: 'items',
        label: 'Ghi yêu cầu của khách',
        hint: 'Hạng mục khách dặn hoặc chẩn đoán sơ bộ — dùng để lập báo giá sau.',
        detail: `${reception.items.length} hạng mục`,
        done: reception.items.length > 0,
        optional: true,
      },
      {
        id: 'receive',
        label: 'Ghi hiện trạng, giấy tờ & khách ký',
        hint: 'Người bàn giao, số km, nhiên liệu, checklist ngoại thất và chữ ký khách.',
        detail: received ? 'Đã chốt tiếp nhận' : 'Chưa chốt — mở form để nhập',
        done: received,
        optional: false,
      },
      {
        id: 'handoff',
        label: 'Bàn giao xưởng',
        hint: 'Chốt hình thức xử lý, hẹn trả, ghi chú và mở việc kiểm tra nếu cần.',
        detail: received ? 'Chờ bàn giao Job Card' : 'Mở sau khi chốt tiếp nhận',
        done: false,
        optional: false,
      },
    ];
  }, [reception]);

  const openReceive = () => {
    setReceiveForm(EMPTY_RECEIVE);
    receiveMutation.reset();
    setReceiveOpen(true);
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const header = (
    <PageHeader
      eyebrow="Xưởng dịch vụ · Tiếp nhận xe"
      title={reception ? reception.receptionCode : 'Tiếp nhận xe'}
      sub={
        reception
          ? `VIN ${reception.vin} · ${RECEPTION_STATUS[reception.status].label}`
          : 'Check-in lịch hẹn hoặc tạo phiếu cho khách vãng lai.'
      }
      actions={
        reception ? (
          <Button variant="outline" onClick={backToIntake}>
            <ArrowLeft size={15} /> Danh sách / tra cứu
          </Button>
        ) : (
          <Link
            to="/staff/service/appointments"
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[12px] font-bold text-ink hover:bg-mist"
          >
            <ArrowLeft size={14} /> Lịch hẹn
          </Link>
        )
      }
    />
  );

  return (
    <div className="flex flex-col gap-5">
      {header}

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      {actionError ? (
        <div className="flex flex-wrap items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">{actionError}</span>
          {openConflict ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const target = openConflict.receptionId;
                setOpenConflict(null);
                setActionError('');
                setReceptionId(target);
                navigate(`/staff/service/reception?receptionId=${target}`, { replace: true });
              }}
            >
              Mở phiếu đang có{openConflict.receptionNumber ? ` · ${openConflict.receptionNumber}` : ''}
            </Button>
          ) : null}
          {openConflict?.jobCardId ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const target = openConflict.jobCardId;
                setOpenConflict(null);
                setActionError('');
                navigate(`/staff/service/job-cards/${target}`);
              }}
            >
              Tới Job Card đang mở
            </Button>
          ) : null}
        </div>
      ) : null}

      {!reception ? (
        <>
          {deepLinkAppointmentId ? (
            <Card>
              <CardHead
                title="Lịch hẹn được chọn từ trang Lịch hẹn"
                sub="Check-in sẽ tạo phiếu tiếp nhận và chuyển lịch hẹn sang Đã đến."
              />
              <div className="p-4">
                {deepLinkQuery.isPending ? (
                  <p className="text-[12px] text-muted">Đang tải lịch hẹn…</p>
                ) : deepLinkQuery.isError ? (
                  <p className="text-[12px] font-semibold text-red-600">
                    {describeWorkshopError(deepLinkQuery.error, 'Không tải được lịch hẹn.')}
                  </p>
                ) : !deepLinkAppointment ? (
                  <p className="text-[12px] text-muted">Không tìm thấy lịch hẹn này (có thể đã bị xoá).</p>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-extrabold text-ink">
                        {deepLinkAppointment.appointmentCode ?? deepLinkAppointment.id.slice(0, 8)} ·{' '}
                        {formatDateTime(deepLinkAppointment.appointmentDate)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-muted">
                        VIN {deepLinkAppointment.vin}
                        {deepLinkAppointment.licensePlate ? ` · ${deepLinkAppointment.licensePlate}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {deepLinkAppointment.customerName ?? 'Chưa có tên khách'}
                        {deepLinkAppointment.customerPhone ? ` · ${deepLinkAppointment.customerPhone}` : ''} ·{' '}
                        {APPOINTMENT_STATUS_LABEL[deepLinkAppointment.status] ?? deepLinkAppointment.status}
                      </p>
                    </div>
                    {CHECK_IN_STATUSES.has(deepLinkAppointment.status) ? (
                      <Button
                        onClick={() => {
                          setCheckInNote('');
                          setCheckInTarget({
                            appointmentId: deepLinkAppointment.id,
                            code: deepLinkAppointment.appointmentCode,
                            vin: deepLinkAppointment.vin,
                            status: deepLinkAppointment.status,
                            customerName: deepLinkAppointment.customerName,
                            scheduledTime: deepLinkAppointment.appointmentDate,
                          });
                        }}
                      >
                        <ClipboardCheck size={15} /> Check-in
                      </Button>
                    ) : (
                      <Badge tone="neutral">Lịch không thể tiếp nhận</Badge>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHead
              title="Phiếu tiếp nhận"
              sub={`${listTotal} phiếu · mới nhất trước`}
              action={
                <Button size="sm" variant="ghost" onClick={() => listQuery.refetch()} disabled={listQuery.isFetching}>
                  <RefreshCcw size={13} className={listQuery.isFetching ? 'animate-spin' : undefined} /> Làm mới
                </Button>
              }
            />
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <div className="w-40">
                <Select
                  value={listFilter.status}
                  onChange={(event) => {
                    setListPage(1);
                    setListFilter((current) => ({ ...current, status: event.target.value as '' | StaffReceptionStatus }));
                  }}
                >
                  {LIST_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-40">
                <Input
                  type="date"
                  value={listFilter.date}
                  onChange={(event) => {
                    setListPage(1);
                    setListFilter((current) => ({ ...current, date: event.target.value }));
                  }}
                />
              </div>
              <div className="flex min-w-52 flex-1 items-center gap-2">
                <Input
                  value={listVinDraft}
                  placeholder="VIN…"
                  className="font-mono"
                  onChange={(event) => setListVinDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    setListPage(1);
                    setListFilter((current) => ({ ...current, vin: listVinDraft }));
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setListPage(1);
                    setListFilter((current) => ({ ...current, vin: listVinDraft }));
                  }}
                >
                  <Search size={13} /> Tìm
                </Button>
                {listFilter.status || listFilter.date || listFilter.vin ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setListVinDraft('');
                      setListPage(1);
                      setListFilter({ status: '', date: '', vin: '' });
                    }}
                  >
                    Bỏ lọc
                  </Button>
                ) : null}
              </div>
            </div>
            {listQuery.isPending ? (
              <p className="px-4 py-8 text-center text-[11.5px] text-muted">Đang tải danh sách phiếu…</p>
            ) : listQuery.isError ? (
              <p className="flex flex-col items-center gap-2 px-4 py-8 text-center text-[11.5px] text-red-600">
                {describeWorkshopError(listQuery.error, 'Không tải được danh sách phiếu tiếp nhận.')}
                <Button size="sm" variant="outline" onClick={() => listQuery.refetch()}>
                  Thử lại
                </Button>
              </p>
            ) : receptionRows.length === 0 ? (
              <p className="px-4 py-8 text-center text-[11.5px] text-muted">
                Không có phiếu phù hợp bộ lọc. Xoá bộ lọc hoặc check-in lịch hẹn bên dưới.
              </p>
            ) : (
              <ul className="divide-y divide-line/70">
                {receptionRows.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[12.5px] font-extrabold text-ink">
                        <span className="font-mono">{row.receptionNumber}</span>
                        <Badge tone={RECEPTION_STATUS[row.status].tone}>{RECEPTION_STATUS[row.status].label}</Badge>
                        <span className="text-[10px] font-semibold text-muted">
                          {row.type === 'WALK_IN' ? 'Khách vãng lai' : 'Từ lịch hẹn'}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                        VIN {row.vin}
                        {row.licensePlate ? ` · ${row.licensePlate}` : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {row.customerName ?? 'Chưa có tên khách'}
                        {row.customerPhone ? ` · ${row.customerPhone}` : ''} · {row.itemCount} hạng mục ·{' '}
                        {formatDateTime(row.createdAt)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setReceptionId(row.id);
                        navigate(`/staff/service/reception?receptionId=${row.id}`, { replace: true });
                      }}
                    >
                      Mở phiếu
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {listPageCount > 1 ? (
              <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[11px] text-muted">
                <span>
                  Trang {listPage}/{listPageCount}
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={listPage <= 1} onClick={() => setListPage((page) => page - 1)}>
                    Trước
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={listPage >= listPageCount}
                    onClick={() => setListPage((page) => page + 1)}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            ) : null}
          </Card>

          <Card>
            <div className="flex gap-1 border-b border-line px-4 pt-3">
              {(
                [
                  { id: 'appointment', label: 'Khách có lịch hẹn' },
                  { id: 'walkin', label: 'Khách vãng lai' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    '-mb-px border-b-2 px-3 pb-2.5 text-[12.5px] font-bold transition-colors',
                    tab === item.id
                      ? 'border-brand-500 text-ink'
                      : 'border-transparent text-muted hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'appointment' ? (
              <div className="grid gap-4 p-4 lg:grid-cols-[320px_1fr]">
                <div className="flex flex-col gap-2">
                  <Field label="Tra cứu theo">
                    <Select
                      value={lookupMode}
                      onChange={(event) => {
                        setLookupMode(event.target.value as keyof StaffReceptionLookupParams);
                        setLookupParams(null);
                      }}
                    >
                      <option value="appointmentCode">Mã lịch hẹn</option>
                      <option value="phone">Số điện thoại khách</option>
                      <option value="licensePlate">Biển số xe</option>
                      <option value="vin">Số VIN</option>
                    </Select>
                  </Field>
                  <Field
                    label="Giá trị"
                    hint={
                      lookupMode === 'appointmentCode'
                        ? 'Ví dụ APT-20261208-AB12CD'
                        : lookupMode === 'phone'
                          ? 'Ví dụ 0909123456'
                          : lookupMode === 'vin'
                            ? '17 ký tự, không có I/O/Q'
                            : 'Ví dụ 60A-123.45'
                    }
                  >
                    <Input
                      value={lookupValue}
                      onChange={(event) => setLookupValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') submitLookup();
                      }}
                      maxLength={lookupMode === 'vin' ? 17 : undefined}
                      className={lookupMode === 'vin' ? 'font-mono uppercase' : undefined}
                      placeholder={
                        lookupMode === 'licensePlate' ? '60A-123.45' : lookupMode === 'vin' ? '17 ký tự VIN' : ''
                      }
                    />
                  </Field>
                  <Button onClick={submitLookup} disabled={!lookupValue.trim() || lookupQuery.isFetching}>
                    <Search size={14} /> {lookupQuery.isFetching ? 'Đang tra…' : 'Tra lịch có thể tiếp nhận'}
                  </Button>
                  <p className="text-[10.5px] leading-relaxed text-muted">
                    BE chỉ trả lịch đang Chờ xác nhận / Đã xác nhận / Đã đến. Mỗi VIN chỉ mở một phiếu tiếp nhận tại
                    một thời điểm.
                  </p>
                </div>

                <div className="min-h-[180px]">
                  {!lookupParams ? (
                    <p className="rounded-xl bg-mist px-4 py-8 text-center text-[12px] text-muted">
                      Nhập tiêu chí và bấm tra cứu để xem lịch có thể tiếp nhận.
                    </p>
                  ) : lookupQuery.isPending ? (
                    <p className="rounded-xl bg-mist px-4 py-8 text-center text-[12px] text-muted">Đang tra cứu…</p>
                  ) : lookupQuery.isError ? (
                    <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] font-semibold text-red-700">
                      {describeWorkshopError(lookupQuery.error, 'Không tra cứu được lịch hẹn.')}
                    </p>
                  ) : lookupRows.length === 0 ? (
                    <p className="rounded-xl bg-mist px-4 py-8 text-center text-[12px] text-muted">
                      Không có lịch phù hợp. Kiểm tra lại tiêu chí hoặc dùng tab khách vãng lai.
                    </p>
                  ) : (
                    <ul className="grid gap-2">
                      {lookupRows.map((row: StaffReceptionAppointmentLookup) => (
                        <li
                          key={row.appointmentId}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-extrabold text-ink">
                              {row.appointmentCode ?? '—'} · {formatDateTime(row.scheduledTime)}
                            </p>
                            <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                              VIN {row.vin}
                              {row.licensePlate ? ` · ${row.licensePlate}` : ''}
                            </p>
                            <p className="text-[11px] text-muted">
                              {row.customerName ?? 'Chưa có tên khách'}
                              {row.customerPhone ? ` · ${row.customerPhone}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone={row.status === 'ARRIVED' ? 'success' : row.status === 'CONFIRMED' ? 'brand' : 'warn'}>
                              {APPOINTMENT_STATUS_LABEL[row.status] ?? row.status}
                            </Badge>
                            <Button
                              size="sm"
                              onClick={() => {
                                setCheckInNote('');
                                setCheckInTarget({
                                  appointmentId: row.appointmentId,
                                  code: row.appointmentCode,
                                  vin: row.vin,
                                  status: row.status,
                                  customerName: row.customerName,
                                  scheduledTime: row.scheduledTime,
                                });
                              }}
                            >
                              <ClipboardCheck size={13} /> Check-in
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                <CustomerPicker
                  label="Khách hàng"
                  required
                  className="sm:col-span-2"
                  hint="Tìm theo SĐT/tên, tạo khách mới nếu lần đầu. Tên và SĐT bên dưới tự điền theo khách đã chọn."
                  value={{
                    customerId: walkIn.customerId,
                    fullName: walkIn.customerName,
                    phone: walkIn.customerPhone,
                  }}
                  onChange={(customer) =>
                    setWalkIn({
                      ...walkIn,
                      customerId: customer.customerId,
                      customerName: customer.fullName ?? '',
                      customerPhone: customer.phone ?? '',
                    })
                  }
                />
                <Field label="VIN" required hint="17 ký tự; nếu chưa có hồ sơ, BE tự tạo từ thông tin bên dưới.">
                  <Input
                    value={walkIn.vin}
                    onChange={(event) => setWalkIn({ ...walkIn, vin: event.target.value.toUpperCase() })}
                    maxLength={17}
                    className="font-mono"
                  />
                </Field>
                <Field label="Biển số" required>
                  <Input
                    value={walkIn.licensePlate}
                    onChange={(event) => setWalkIn({ ...walkIn, licensePlate: event.target.value.toUpperCase() })}
                    placeholder="60A-123.45"
                  />
                </Field>
                <Field label="Tên khách">
                  <Input
                    value={walkIn.customerName ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, customerName: event.target.value })}
                  />
                </Field>
                <Field label="Số điện thoại">
                  <Input
                    value={walkIn.customerPhone ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, customerPhone: event.target.value })}
                  />
                </Field>
                <Field label="Hãng">
                  <Input
                    value={walkIn.brand ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, brand: event.target.value })}
                    placeholder="Toyota"
                  />
                </Field>
                <Field label="Dòng xe">
                  <Input
                    value={walkIn.model ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, model: event.target.value })}
                    placeholder="Corolla Cross"
                  />
                </Field>
                <Field label="Mã model">
                  <Input
                    value={walkIn.modelCode ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, modelCode: event.target.value })}
                    placeholder="COROLLA-CROSS"
                    className="font-mono"
                  />
                </Field>
                <Field label="Năm sản xuất">
                  <Input
                    value={walkIn.productionYear ?? ''}
                    onChange={(event) =>
                      setWalkIn({
                        ...walkIn,
                        productionYear: event.target.value ? Number(event.target.value) : undefined,
                      })
                    }
                    inputMode="numeric"
                  />
                </Field>
                <Field label="Số km hiện tại">
                  <Input
                    value={walkIn.currentMileage ?? ''}
                    onChange={(event) =>
                      setWalkIn({
                        ...walkIn,
                        currentMileage: event.target.value ? Number(event.target.value) : undefined,
                      })
                    }
                    inputMode="numeric"
                  />
                </Field>
                <Field label="Ghi chú tiếp nhận" className="sm:col-span-2">
                  <Textarea
                    value={walkIn.note ?? ''}
                    onChange={(event) => setWalkIn({ ...walkIn, note: event.target.value })}
                    placeholder="Hiện tượng khách mô tả, yêu cầu đặc biệt…"
                  />
                </Field>
                <div className="flex justify-end sm:col-span-2">
                  <Button
                    onClick={submitWalkIn}
                    disabled={!canSubmitWalkIn || walkInMutation.isPending}
                  >
                    <Plus size={14} /> {walkInMutation.isPending ? 'Đang tạo…' : 'Tạo phiếu tiếp nhận'}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </>
      ) : receptionQuery.isError ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <TriangleAlert size={18} className="text-red-600" />
          <p className="text-[13px] font-extrabold text-ink">Không tải được phiếu tiếp nhận</p>
          <p className="text-[11.5px] text-muted">
            {describeWorkshopError(receptionQuery.error, 'Kiểm tra workshop-service rồi thử lại.')}
          </p>
          <Button size="sm" onClick={() => receptionQuery.refetch()}>
            <RefreshCcw size={13} /> Thử lại
          </Button>
        </Card>
      ) : receptionQuery.isPending ? (
        <Card className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
          <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
          Đang tải phiếu tiếp nhận…
        </Card>
      ) : reception ? (
        <>
          <Card>
            <CardHead
              title="Cố vấn cần làm ở tiếp nhận"
              sub="Đi theo 5 bước. Chỉ chốt tiếp nhận khi đã ghi hiện trạng và khách đã ký biên bản."
              action={
                <Badge tone={RECEPTION_STATUS[reception.status].tone}>
                  {RECEPTION_STATUS[reception.status].label}
                </Badge>
              }
            />
            {reception.status === 'CANCELLED' ? (
              <div className="grid gap-3 p-4">
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[11.5px] font-semibold leading-relaxed text-red-700">
                  Phiếu đã bị huỷ{reception.cancelledBy ? ` bởi ${reception.cancelledBy}` : ''}
                  {reception.cancellationReason ? ` · Lý do: ${reception.cancellationReason}` : ''}. Không thể thao tác
                  tiếp trên phiếu này. Nếu xe vẫn đến, tạo phiếu tiếp nhận mới từ lịch hẹn hoặc khách vãng lai.
                </div>
                <div>
                  <Button size="sm" onClick={backToIntake}>
                    <ArrowLeft size={13} /> Về danh sách để tạo phiếu mới
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                <ol className="grid gap-1.5">
                  {advisorSteps.map((step, index) => (
                    <li
                      key={step.id}
                      className={cn(
                        'flex flex-wrap gap-2.5 rounded-xl border p-2.5',
                        step.done ? 'border-emerald-200 bg-emerald-50/50' : 'border-line bg-white',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-extrabold',
                          step.done ? 'bg-emerald-500 text-white' : 'bg-mist text-muted',
                        )}
                      >
                        {step.done ? '✓' : index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-bold text-ink">
                          {step.label}
                          {step.optional ? (
                            <span className="rounded bg-mist px-1.5 py-0.5 text-[9px] font-bold text-muted">
                              khuyến nghị
                            </span>
                          ) : null}
                        </p>
                        <p className="text-[10.5px] leading-relaxed text-muted">{step.hint}</p>
                        <p className={cn('text-[10px] font-semibold', step.done ? 'text-emerald-700' : 'text-ink-3')}>
                          {step.detail}
                        </p>
                      </div>
                      <div className="ml-auto shrink-0 self-center">
                        {step.id === 'verify' && (reception.status === 'CHECKING' || reception.status === 'WAITING') ? (
                          <Button size="sm" variant="ghost" onClick={() => setVehicleOpen(true)}>
                            <Pencil size={12} /> Sửa
                          </Button>
                        ) : null}
                        {step.id === 'photos' ? (
                          <Button size="sm" variant="ghost" onClick={() => scrollToSection('reception-photos')}>
                            <ImagePlus size={12} /> Tải ảnh
                          </Button>
                        ) : null}
                        {step.id === 'items' && (reception.status === 'CHECKING' || reception.status === 'WAITING') ? (
                          <Button size="sm" variant="ghost" onClick={() => scrollToSection('reception-items')}>
                            <Plus size={12} /> Thêm
                          </Button>
                        ) : null}
                        {step.id === 'receive' && reception.status === 'CHECKING' ? (
                          <Button size="sm" variant="ghost" onClick={openReceive}>
                            <ClipboardCheck size={12} /> Mở form
                          </Button>
                        ) : null}
                        {step.id === 'handoff' && reception.status === 'RECEIVED' ? (
                          <Button size="sm" variant="ghost" onClick={openHandoff}>
                            <Wrench size={12} /> Bàn giao
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="flex flex-col gap-2 rounded-xl border border-line bg-mist/40 p-3">
                  <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">Việc tiếp theo</p>
                  {reception.status === 'WAITING' ? (
                    <Button
                      size="sm"
                      onClick={() => startCheckingMutation.mutate()}
                      disabled={startCheckingMutation.isPending}
                    >
                      <Play size={13} /> {startCheckingMutation.isPending ? 'Đang mở…' : 'Bắt đầu kiểm tra'}
                    </Button>
                  ) : null}
                  {reception.status === 'CHECKING' ? (
                    <Button size="sm" onClick={openReceive} disabled={receiveMutation.isPending}>
                      <ClipboardCheck size={13} /> {receiveMutation.isPending ? 'Đang chốt…' : 'Chốt tiếp nhận'}
                    </Button>
                  ) : null}
                  {reception.status === 'RECEIVED' ? (
                    <Button size="sm" onClick={openHandoff} disabled={handoffMutation.isPending}>
                      <Wrench size={13} /> {handoffMutation.isPending ? 'Đang bàn giao…' : 'Bàn giao xưởng'}
                    </Button>
                  ) : null}
                  {reception.status === 'CHECKING' || reception.status === 'WAITING' ? (
                    <>
                      <Button size="sm" variant="outline" onClick={() => setVehicleOpen(true)}>
                        <Pencil size={13} /> Sửa hồ sơ xe
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => scrollToSection('reception-photos')}>
                        <ImagePlus size={13} /> Tải ảnh hiện trạng
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => scrollToSection('reception-items')}>
                        <Plus size={13} /> Thêm hạng mục yêu cầu
                      </Button>
                    </>
                  ) : null}
                  {reception.status === 'CHECKING' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => returnWaitingMutation.mutate()}
                      disabled={returnWaitingMutation.isPending}
                    >
                      <Undo2 size={13} /> {returnWaitingMutation.isPending ? 'Đang trả…' : 'Trả về chờ khoang'}
                    </Button>
                  ) : null}
                  {reception.status === 'CHECKING' || reception.status === 'WAITING' ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setCancelReceptionReason('');
                        cancelReceptionMutation.reset();
                        setCancelReceptionOpen(true);
                      }}
                    >
                      <XCircle size={13} /> Huỷ phiếu
                    </Button>
                  ) : null}
                  <p className="mt-1 text-[10px] leading-relaxed text-muted">
                    Bàn giao xong hệ thống tự mở Job Card để cố vấn chốt hạng mục và báo giá.
                  </p>
                </div>
              </div>
            )}
          </Card>

          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Trạng thái', value: RECEPTION_STATUS[reception.status].label },
              { label: 'Loại phiếu', value: reception.receptionType === 'WALK_IN' ? 'Khách vãng lai' : 'Từ lịch hẹn' },
              { label: 'Hạng mục', value: String(reception.items.length) },
              { label: 'Checklist ngoại thất', value: `${reception.exteriorChecklist.length} mục` },
              { label: 'Ảnh hiện trạng', value: String(reception.photos.length) },
            ].map((item) => (
              <Card key={item.label} className="p-4">
                <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">{item.label}</p>
                <p className="mt-1 text-[15px] font-extrabold text-ink">{item.value}</p>
              </Card>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge tone={RECEPTION_STATUS[reception.status].tone} className="px-3 py-1.5 text-[11px]">
              {RECEPTION_STATUS[reception.status].label}
            </Badge>
            {reception.safetyWarningFlag ? (
              <Badge tone="danger" className="px-3 py-1.5 text-[11px]">
                Cảnh báo an toàn
              </Badge>
            ) : null}
            {reception.customerAcknowledged ? (
              <Badge tone="success" className="px-3 py-1.5 text-[11px]">
                Khách đã ký nhận
              </Badge>
            ) : null}
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
            <div className="flex flex-col gap-4">
              <Card>
                <CardHead title="Hồ sơ xe & phiếu" sub={`Tạo bởi ${reception.createdBy ?? '—'} · ${formatDateTime(reception.createdAt)}`} />
                <div className="grid grid-cols-2 gap-2 p-4 text-[11.5px]">
                  {[
                    ['VIN', reception.vin],
                    ['Loại phiếu', reception.receptionType === 'WALK_IN' ? 'Khách vãng lai' : 'Từ lịch hẹn'],
                    ['Mã lịch hẹn', reception.appointmentId ? reception.appointmentId.slice(0, 8) : '—'],
                    ['Khách (UUID)', reception.customerId ?? '—'],
                    ['Người bàn giao', reception.handedOverBy ?? '—'],
                    ['Số km tiếp nhận', reception.odometerAtReception != null ? `${reception.odometerAtReception} km` : '—'],
                    ['Mức nhiên liệu', reception.fuelLevel ?? '—'],
                    ['Khách ký nhận', reception.customerAcknowledgedAt ? formatDateTime(reception.customerAcknowledgedAt) : '—'],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-line p-2.5">
                      <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                      <p className="mt-0.5 font-bold break-all text-ink">{value}</p>
                    </div>
                  ))}
                </div>
                {reception.checkInNote ? (
                  <p className="mx-4 mb-4 rounded-xl bg-mist p-3 text-[11.5px] text-ink-3">{reception.checkInNote}</p>
                ) : null}
                {reception.exteriorChecklist.length ? (
                  <div className="mx-4 mb-4 rounded-xl border border-line p-3">
                    <p className="text-[10px] tracking-wide text-muted uppercase">
                      Checklist ngoại thất ({reception.exteriorChecklist.length} mục)
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {reception.exteriorChecklist.map((entry) => (
                        <Badge key={entry} tone="neutral">
                          {entry}
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}
                {reception.interiorNote || reception.additionalDamageNote || reception.safetyNote ? (
                  <div className="mx-4 mb-4 grid gap-2 text-[11.5px] text-ink-3">
                    {reception.interiorNote ? <p>Nội thất: {reception.interiorNote}</p> : null}
                    {reception.additionalDamageNote ? <p>Hư hỏng thêm: {reception.additionalDamageNote}</p> : null}
                    {reception.safetyNote ? <p>Cảnh báo an toàn: {reception.safetyNote}</p> : null}
                  </div>
                ) : null}
                {reception.cancellationReason ? (
                  <p className="mx-4 mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[11.5px] font-semibold text-red-700">
                    Huỷ bởi {reception.cancelledBy ?? '—'} · {reception.cancellationReason}
                  </p>
                ) : null}
              </Card>

              <div id="reception-items" className="scroll-mt-4">
              <Card>
                <CardHead
                  title="Hạng mục yêu cầu"
                  sub="Cố vấn ghi nhận kết quả kiểm tra; hạng mục là đầu vào để lập báo giá."
                />
                <div className="p-4">
                  {reception.items.length === 0 ? (
                    <p className="rounded-xl bg-mist px-4 py-6 text-center text-[11.5px] text-muted">
                      Chưa có hạng mục. Thêm bên dưới hoặc tạo từ gói/thao tác khi đặt lịch.
                    </p>
                  ) : (
                    <ul className="grid gap-2">
                      {reception.items.map((item) => {
                        const draft = draftOf(item);
                        // BE tự đánh REJECTED cho hạng mục OUT_OF_SCOPE ngay khi tạo (không phải khách từ chối).
                        // PENDING_APPROVAL là mặc định BE gán cho mọi hạng mục nhưng chưa có màn khách duyệt
                        // nên không hiển thị để tránh hiểu nhầm là đang chờ thao tác.
                        const approval =
                          item.itemType === 'OUT_OF_SCOPE'
                            ? { label: 'Ngoài phạm vi', tone: 'neutral' as Tone }
                            : APPROVAL_LABEL[item.approvalStatus] ?? {
                                label: item.approvalStatus,
                                tone: 'neutral' as Tone,
                              };
                        const showApproval = item.itemType === 'OUT_OF_SCOPE' || item.approvalStatus !== 'PENDING_APPROVAL';
                        const lockDiagnosis =
                          reception.status !== 'CHECKING' && reception.status !== 'RECEIVED';
                        return (
                          <li key={item.id} className="rounded-xl border border-line p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[12px] font-extrabold text-ink">
                                  {item.name ?? item.itemCode ?? 'Hạng mục'}
                                  <span className="ml-1.5 text-[10px] font-semibold text-muted uppercase">
                                    {ITEM_TYPE_LABEL[item.itemType] ?? item.itemType}
                                  </span>
                                </p>
                                {item.itemCode ? (
                                  <p className="font-mono text-[10px] text-muted">{item.itemCode}</p>
                                ) : null}
                                {item.description ? (
                                  <p className="mt-1 text-[11px] text-ink-3">{item.description}</p>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {showApproval ? <Badge tone={approval.tone}>{approval.label}</Badge> : null}
                                {(reception.status === 'CHECKING' || reception.status === 'WAITING') &&
                                item.approvalStatus !== 'CANCELLED' ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setCancelItemReason('');
                                      cancelItemMutation.reset();
                                      setCancelItemTarget(item);
                                    }}
                                  >
                                    <XCircle size={12} /> Huỷ
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                            <div className="mt-2 grid gap-2 sm:grid-cols-[160px_1fr_auto] sm:items-end">
                              <Field label="Trạng thái chẩn đoán">
                                <Select
                                  value={draft.status}
                                  disabled={lockDiagnosis}
                                  onChange={(event) =>
                                    setDraft(item.id, {
                                      status: event.target.value as StaffReceptionDiagnosisStatus,
                                    })
                                  }
                                >
                                  {DIAGNOSIS_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                              <Field label="Ghi chú chẩn đoán">
                                <Input
                                  value={draft.note}
                                  disabled={lockDiagnosis}
                                  onChange={(event) => setDraft(item.id, { note: event.target.value })}
                                  placeholder="Kết quả kiểm tra…"
                                />
                              </Field>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={
                                  lockDiagnosis ||
                                  (draft.status === item.diagnosisStatus && draft.note === (item.diagnosisNote ?? '')) ||
                                  diagnosisMutation.isPending
                                }
                                onClick={() =>
                                  diagnosisMutation.mutate({
                                    itemId: item.id,
                                    status: draft.status,
                                    note: draft.note.trim() || undefined,
                                  })
                                }
                              >
                                Lưu
                              </Button>
                            </div>
                            {item.approvalReason && item.itemType !== 'OUT_OF_SCOPE' ? (
                              <p className="mt-1.5 text-[10.5px] text-muted">Lý do duyệt: {item.approvalReason}</p>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {reception.status === 'CHECKING' || reception.status === 'WAITING' ? (
                    <div className="mt-3 rounded-xl border border-dashed border-line p-3">
                      <p className="text-[11px] font-extrabold text-ink">Thêm hạng mục</p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <Field label="Loại">
                          <Select
                            value={itemForm.itemType}
                            onChange={(event) =>
                              setItemForm({ ...itemForm, itemType: event.target.value as StaffReceptionItemType })
                            }
                          >
                            {ITEM_TYPES.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Mã (tuỳ chọn)">
                          <Input
                            value={itemForm.itemCode}
                            onChange={(event) => setItemForm({ ...itemForm, itemCode: event.target.value })}
                            className="font-mono"
                          />
                        </Field>
                        <Field label="Tên hạng mục">
                          <Input
                            value={itemForm.name}
                            onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })}
                            placeholder="Thay má phanh trước…"
                          />
                        </Field>
                        <Field label="Mô tả">
                          <Input
                            value={itemForm.description}
                            onChange={(event) => setItemForm({ ...itemForm, description: event.target.value })}
                          />
                        </Field>
                      </div>
                      <div className="mt-2 flex justify-end">
                        <Button
                          size="sm"
                          disabled={
                            (!itemForm.name.trim() && !itemForm.itemCode.trim()) || addItemMutation.isPending
                          }
                          onClick={() =>
                            addItemMutation.mutate({
                              ...itemForm,
                              itemCode: itemForm.itemCode.trim(),
                              name: itemForm.name.trim(),
                              description: itemForm.description.trim(),
                            })
                          }
                        >
                          <Plus size={13} /> {addItemMutation.isPending ? 'Đang thêm…' : 'Thêm hạng mục'}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </Card>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <div id="reception-photos" className="scroll-mt-4">
              <Card>
                <CardHead title="Ảnh hiện trạng" sub={`${reception.photos.length}/10 ảnh · JPEG/PNG ≤5 MB`} />
                <div className="p-4">
                  {reception.photos.length ? (
                    <div className="grid grid-cols-3 gap-2">
                      {reception.photos.map((photo) => (
                        <a
                          key={photo.id}
                          href={photo.photoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block aspect-square overflow-hidden rounded-xl border border-line bg-mist"
                        >
                          <img
                            src={photo.photoUrl}
                            alt="Ảnh hiện trạng"
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-xl bg-mist px-4 py-6 text-center text-[11.5px] text-muted">
                      Chưa có ảnh hiện trạng.
                    </p>
                  )}
                  {reception.status === 'CHECKING' || reception.status === 'WAITING' ? (
                    <div className="mt-3 grid gap-2">
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => onPickPhotos(event.target.files)}
                        className="text-[11px] file:mr-2 file:rounded-full file:border-0 file:bg-mist file:px-3 file:py-1.5 file:text-[11px] file:font-bold file:text-ink"
                      />
                      {photoFiles.length ? (
                        <p className="text-[10.5px] text-muted">Đã chọn {photoFiles.length} ảnh.</p>
                      ) : null}
                      {photoError ? (
                        <p className="text-[10.5px] font-semibold text-red-600">{photoError}</p>
                      ) : null}
                      <Button
                        size="sm"
                        disabled={photoFiles.length === 0 || photoMutation.isPending}
                        onClick={() => photoMutation.mutate(photoFiles)}
                      >
                        <ImagePlus size={13} /> {photoMutation.isPending ? 'Đang tải…' : 'Tải ảnh lên'}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </Card>
              </div>

              <Card>
                <CardHead title="Lịch sử phiếu" sub="BE ghi audit cho từng bước và người thao tác." />
                <div className="p-4">
                  {historyQuery.isPending ? (
                    <p className="text-[11.5px] text-muted">Đang tải…</p>
                  ) : historyQuery.isError ? (
                    <p className="text-[11.5px] text-red-600">Không tải được lịch sử.</p>
                  ) : (historyQuery.data ?? []).length === 0 ? (
                    <p className="text-[11.5px] text-muted">Chưa có bản ghi.</p>
                  ) : (
                    <ul className="grid gap-2.5">
                      {(historyQuery.data ?? []).map((entry) => (
                        <li key={entry.id}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1 text-[11.5px] font-bold text-ink">
                              <History size={11} className="text-muted" />
                              {EVENT_LABEL[entry.eventType] ?? entry.eventType}
                            </span>
                            <span className="text-[10.5px] text-muted">{formatDateTime(entry.changedAt)}</span>
                          </div>
                          <p className="text-[10.5px] text-muted">
                            {entry.previousStatus && entry.newStatus && entry.previousStatus !== entry.newStatus
                              ? `${entry.previousStatus} → ${entry.newStatus}`
                              : entry.newStatus ?? ''}
                            {entry.actorRole ? ` · ${entry.actorRole}` : ''}
                          </p>
                          {entry.reason ? <p className="text-[10.5px] text-muted">Lý do: {entry.reason}</p> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Card>

              <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-muted">
                <Camera size={12} className="mt-0.5 shrink-0" />
                Danh sách phiếu phía trên lấy từ workshop-service (lọc theo trạng thái/ngày/VIN). Check-in lại đúng
                lịch hẹn đã đi (idempotent) cũng trả về phiếu đang mở. Mỗi VIN chỉ mở một phiếu tại một thời điểm.
              </p>
            </div>
          </div>
        </>
      ) : null}

      <Modal
        open={Boolean(checkInTarget)}
        onClose={() => setCheckInTarget(null)}
        title="Check-in lịch hẹn"
        footer={
          <>
            <Button variant="outline" onClick={() => setCheckInTarget(null)}>
              Đóng
            </Button>
            <Button
              disabled={
                checkInMutation.isPending ||
                (checkInTarget?.status === 'PENDING_CONFIRMATION' && !checkInNote.trim())
              }
              onClick={() =>
                checkInTarget &&
                checkInMutation.mutate({
                  appointmentId: checkInTarget.appointmentId,
                  ...(checkInNote.trim() ? { note: checkInNote.trim() } : {}),
                })
              }
            >
              <ClipboardCheck size={14} /> {checkInMutation.isPending ? 'Đang tạo phiếu…' : 'Tạo phiếu tiếp nhận'}
            </Button>
          </>
        }
      >
        {checkInTarget ? (
          <>
            <p className="text-[12px] text-ink-3">
              Lịch <span className="font-semibold">{checkInTarget.code ?? checkInTarget.appointmentId.slice(0, 8)}</span>{' '}
              · VIN <span className="font-mono">{checkInTarget.vin}</span>
              {checkInTarget.scheduledTime ? ` · ${formatDateTime(checkInTarget.scheduledTime)}` : ''}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              Trạng thái: {APPOINTMENT_STATUS_LABEL[checkInTarget.status] ?? checkInTarget.status}. Check-in chuyển lịch
              sang Đã đến và mở phiếu tiếp nhận.
            </p>
            <Field
              label="Ghi chú check-in"
              required={checkInTarget.status === 'PENDING_CONFIRMATION'}
              className="mt-3"
              hint={
                checkInTarget.status === 'PENDING_CONFIRMATION'
                  ? 'Lịch chưa xác nhận: BE bắt buộc ghi chú khi tiếp nhận.'
                  : 'Tuỳ chọn — lưu vào lịch sử lịch hẹn và phiếu.'
              }
            >
              <Textarea
                value={checkInNote}
                onChange={(event) => setCheckInNote(event.target.value)}
                placeholder="Khách đến sớm, đã xác nhận qua điện thoại…"
              />
            </Field>
          </>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(cancelItemTarget)}
        onClose={() => setCancelItemTarget(null)}
        title="Huỷ hạng mục"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelItemTarget(null)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              disabled={!cancelItemReason.trim() || cancelItemMutation.isPending}
              onClick={() =>
                cancelItemTarget &&
                cancelItemMutation.mutate({ itemId: cancelItemTarget.id, reason: cancelItemReason.trim() })
              }
            >
              <XCircle size={14} /> {cancelItemMutation.isPending ? 'Đang huỷ…' : 'Xác nhận huỷ'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Huỷ hạng mục{' '}
          <span className="font-semibold">
            {cancelItemTarget?.name ?? cancelItemTarget?.itemCode ?? cancelItemTarget?.id.slice(0, 8)}
          </span>
          ? Hạng mục đã huỷ không thể khôi phục.
        </p>
        <Field label="Lý do" required className="mt-3">
          <Textarea
            value={cancelItemReason}
            onChange={(event) => setCancelItemReason(event.target.value)}
            placeholder="Khách không đồng ý, trùng hạng mục khác…"
          />
        </Field>
      </Modal>

      <Modal
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        title="Chốt tiếp nhận xe"
        footer={
          <>
            <Button variant="outline" onClick={() => setReceiveOpen(false)}>
              Đóng
            </Button>
            <Button disabled={!canReceive || receiveMutation.isPending} onClick={submitReceive}>
              <CheckCircle2 size={14} /> {receiveMutation.isPending ? 'Đang chốt…' : 'Chốt tiếp nhận'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Người bàn giao xe" required>
            <Input
              value={receiveForm.handedOverBy}
              onChange={(event) => setReceiveForm({ ...receiveForm, handedOverBy: event.target.value })}
              placeholder="Tên khách/tài xế bàn giao"
            />
          </Field>
          <Field label="Số km tiếp nhận" required>
            <Input
              value={receiveForm.odometer}
              onChange={(event) => setReceiveForm({ ...receiveForm, odometer: event.target.value })}
              inputMode="numeric"
              placeholder="45000"
            />
          </Field>
          <Field label="Mức nhiên liệu" required>
            <Select
              value={receiveForm.fuel}
              onChange={(event) => setReceiveForm({ ...receiveForm, fuel: event.target.value as StaffFuelLevel })}
            >
              {FUEL_LEVELS.map((level) => (
                <option key={level.value} value={level.value}>
                  {level.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Khách đã đồng ý/ký nhận" required hint="Bắt buộc — nếu khách không ký, huỷ phiếu kèm lý do.">
            <label className="flex h-10 items-center gap-2 rounded-lg border border-line px-3 text-[12px] font-semibold text-ink">
              <input
                type="checkbox"
                checked={receiveForm.customerAcknowledged}
                onChange={(event) =>
                  setReceiveForm({ ...receiveForm, customerAcknowledged: event.target.checked })
                }
              />
              Khách đã ký biên bản tiếp nhận
            </label>
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-[11px] font-bold text-ink">
              Checklist ngoại thất <span className="text-red-600">*</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EXTERIOR_PRESETS.map((preset) => {
                const active = receiveForm.checklist.includes(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setReceiveForm((current) => ({
                        ...current,
                        checklist: active
                          ? current.checklist.filter((entry) => entry !== preset)
                          : [...current.checklist, preset],
                      }))
                    }
                    className={cn(
                      'rounded-full border px-3 py-1.5 text-[11.5px] font-semibold transition-colors',
                      active
                        ? 'border-brand-500 bg-brand-50 text-brand-700'
                        : 'border-line text-muted hover:text-ink',
                    )}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <Field
              label="Mục khác"
              className="mt-2"
              hint="Mỗi dòng hoặc mỗi dấu phẩy một mục."
            >
              <Input
                value={receiveForm.extraChecklist}
                onChange={(event) => setReceiveForm({ ...receiveForm, extraChecklist: event.target.value })}
                placeholder="Vết xước cản trước bên phải…"
              />
            </Field>
            {receiveExtraEntries.length ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {receiveExtraEntries.map((entry) => (
                  <Badge key={entry} tone="brand">
                    {entry}
                  </Badge>
                ))}
              </div>
            ) : null}
            <p
              className={cn(
                'mt-1.5 text-[10.5px] font-semibold',
                receiveChecklist.length ? 'text-emerald-700' : 'text-amber-700',
              )}
            >
              {receiveChecklist.length
                ? `Sẽ lưu ${receiveChecklist.length} mục: ${receiveForm.checklist.length} từ checklist, ${receiveExtraEntries.length} mục khác.`
                : 'Chưa có mục nào — chọn ít nhất một nút hoặc ghi vào «Mục khác».'}
            </p>
          </div>
          <Field label="Ghi chú nội thất" className="sm:col-span-2">
            <Textarea
              value={receiveForm.interiorNote}
              onChange={(event) => setReceiveForm({ ...receiveForm, interiorNote: event.target.value })}
            />
          </Field>
          <Field label="Hư hỏng phát hiện thêm" className="sm:col-span-2">
            <Textarea
              value={receiveForm.additionalDamageNote}
              onChange={(event) => setReceiveForm({ ...receiveForm, additionalDamageNote: event.target.value })}
            />
          </Field>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 text-[12px] font-semibold text-ink">
              <input
                type="checkbox"
                checked={receiveForm.safetyWarningFlag}
                onChange={(event) =>
                  setReceiveForm({ ...receiveForm, safetyWarningFlag: event.target.checked })
                }
              />
              Có cảnh báo an toàn (phanh, lốp, rò rỉ…)
            </label>
            {receiveForm.safetyWarningFlag ? (
              <Field label="Ghi chú cảnh báo an toàn" required className="mt-2">
                <Textarea
                  value={receiveForm.safetyNote}
                  onChange={(event) => setReceiveForm({ ...receiveForm, safetyNote: event.target.value })}
                />
              </Field>
            ) : null}
          </div>
        </div>
        {!canReceive ? (
          <p className="mt-2 text-[10.5px] font-semibold text-amber-700">
            Cần đủ người bàn giao, số km, ít nhất một mục checklist và xác nhận của khách.
          </p>
        ) : null}
      </Modal>

      <Modal
        open={cancelReceptionOpen}
        onClose={() => setCancelReceptionOpen(false)}
        title="Huỷ phiếu tiếp nhận"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelReceptionOpen(false)}>
              Giữ lại
            </Button>
            <Button
              variant="danger"
              disabled={!cancelReceptionReason.trim() || cancelReceptionMutation.isPending}
              onClick={() => cancelReceptionMutation.mutate(cancelReceptionReason.trim())}
            >
              <XCircle size={14} /> {cancelReceptionMutation.isPending ? 'Đang huỷ…' : 'Xác nhận huỷ'}
            </Button>
          </>
        }
      >
        <p className="text-[12px] text-ink-3">
          Phiếu <span className="font-semibold">{reception?.receptionCode}</span> sẽ chuyển Đã huỷ và mọi hạng mục
          chưa huỷ cũng bị huỷ theo. Dùng khi khách không đồng ý ký nhận hoặc không thể tiếp nhận xe.
        </p>
        <Field label="Lý do" required className="mt-3">
          <Textarea
            value={cancelReceptionReason}
            onChange={(event) => setCancelReceptionReason(event.target.value)}
            placeholder="Khách không đồng ý biên bản, xe không đúng hồ sơ…"
          />
        </Field>
      </Modal>

      <Modal
        open={vehicleOpen}
        onClose={() => setVehicleOpen(false)}
        title="Cập nhật hồ sơ xe"
        footer={
          <>
            <Button variant="outline" onClick={() => setVehicleOpen(false)}>
              Đóng
            </Button>
            <Button disabled={!canSubmitVehicle || vehicleMutation.isPending} onClick={submitVehicle}>
              {vehicleMutation.isPending ? 'Đang lưu…' : 'Lưu hồ sơ'}
            </Button>
          </>
        }
      >
        {vehicleProfileQuery.isPending ? (
          <p className="text-[12px] text-muted">Đang tải hồ sơ xe…</p>
        ) : vehicleProfileQuery.isError ? (
          <p className="text-[12px] font-semibold text-red-600">
            {describeWorkshopError(vehicleProfileQuery.error, 'Không tải được hồ sơ xe.')}
          </p>
        ) : null}
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <Field label="Biển số" required>
            <Input
              value={vehicleForm.licensePlate}
              onChange={(event) => setVehicleForm({ ...vehicleForm, licensePlate: event.target.value.toUpperCase() })}
            />
          </Field>
          <Field label="Hãng">
            <Input
              value={vehicleForm.brand}
              onChange={(event) => setVehicleForm({ ...vehicleForm, brand: event.target.value })}
            />
          </Field>
          <Field label="Dòng xe">
            <Input
              value={vehicleForm.model}
              onChange={(event) => setVehicleForm({ ...vehicleForm, model: event.target.value })}
            />
          </Field>
          <Field label="Phiên bản">
            <Input
              value={vehicleForm.variant}
              onChange={(event) => setVehicleForm({ ...vehicleForm, variant: event.target.value })}
            />
          </Field>
          <Field label="Màu">
            <Input
              value={vehicleForm.color}
              onChange={(event) => setVehicleForm({ ...vehicleForm, color: event.target.value })}
            />
          </Field>
          <Field label="Mã model">
            <Input
              value={vehicleForm.modelCode}
              onChange={(event) => setVehicleForm({ ...vehicleForm, modelCode: event.target.value })}
              className="font-mono"
            />
          </Field>
          <Field label="Năm sản xuất">
            <Input
              value={vehicleForm.productionYear}
              onChange={(event) => setVehicleForm({ ...vehicleForm, productionYear: event.target.value })}
              inputMode="numeric"
            />
          </Field>
          <Field label="Số km hiện tại">
            <Input
              value={vehicleForm.currentMileage}
              onChange={(event) => setVehicleForm({ ...vehicleForm, currentMileage: event.target.value })}
              inputMode="numeric"
            />
          </Field>
          <Field label="Tên khách">
            <Input
              value={vehicleForm.customerName}
              onChange={(event) => setVehicleForm({ ...vehicleForm, customerName: event.target.value })}
            />
          </Field>
          <Field label="Số điện thoại">
            <Input
              value={vehicleForm.customerPhone}
              onChange={(event) => setVehicleForm({ ...vehicleForm, customerPhone: event.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={handoffOpen}
        onClose={() => setHandoffOpen(false)}
        title={`Bàn giao xưởng · ${reception?.receptionCode ?? ''}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setHandoffOpen(false)}>
              Đóng
            </Button>
            <Button
              onClick={() => handoffMutation.mutate()}
              disabled={handoffMutation.isPending || !handoffForm.promisedAt}
            >
              {handoffMutation.isPending ? 'Đang bàn giao…' : 'Mở Job Card & bàn giao'}
            </Button>
          </>
        }
      >
        <p className="text-[11.5px] leading-relaxed text-ink-3">
          Tạo Job Card từ phiếu tiếp nhận, chốt hình thức xử lý + giờ hẹn trả + ghi chú bàn giao, và mở việc kiểm tra
          cho xưởng nếu cần. Quản đốc dùng thông tin này để giao KTV/khoang.
        </p>
        <div className="mt-3 grid gap-3">
          <Field label="Hình thức khách chọn" required hint="Quyết định làn xử lý: báo giá ngay hay kiểm tra trước.">
            <Select
              value={handoffForm.requestMode}
              onChange={(event) => {
                const mode = event.target.value as RequestMode;
                const lane = deriveLane(receptionServiceType, mode);
                setHandoffForm((current) => ({
                  ...current,
                  requestMode: mode,
                  needInspection: lane !== 'FAST_LANE',
                }));
              }}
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
            hint="Bắt buộc để quản đốc xếp khoang/KTV. BE chưa lưu field này — FE giữ trong hồ sơ Job Card (xem tài liệu BE)."
          >
            <Input
              type="datetime-local"
              value={handoffForm.promisedAt}
              onChange={(event) => setHandoffForm((current) => ({ ...current, promisedAt: event.target.value }))}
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
          <label className="flex items-center gap-2 text-[12px] font-semibold text-ink">
            <input
              type="checkbox"
              checked={handoffForm.needInspection}
              onChange={(event) =>
                setHandoffForm((current) => ({ ...current, needInspection: event.target.checked }))
              }
            />
            Mở việc kiểm tra cho xưởng (làn kiểm tra trước khi báo giá)
          </label>
          {!handoffForm.promisedAt ? (
            <p className="text-[10.5px] font-semibold text-amber-700">
              Cần chốt giờ hẹn trả trước khi bàn giao.
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
