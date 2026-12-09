import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ClipboardList,
  FileText,
  History,
  Image as ImageIcon,
  PackageSearch,
  Pencil,
  Send,
  Star,
  Wrench,
} from 'lucide-react';
import {
  ApiError,
  assignStaffJobTask,
  cancelStaffJobCard,
  cancelStaffJobCardTask,
  createStaffJobTask,
  describeWorkshopError,
  getStaffJobCard,
  getStaffServiceBays,
  getStaffVehicle,
  getStaffVehicleServiceHistory,
  listStaffCsat,
  listStaffJobCardBackorders,
  listStaffJobCardChangeLogs,
  listStaffJobTasks,
  listStaffQuotations,
  listStaffServiceOperations,
  listStaffTechnicians,
  sendStaffQuotation,
  updateStaffJobCard,
  updateStaffJobCardStatus,
  updateStaffJobCardTask,
  type StaffFuelLevel,
  type StaffJobTask,
  type StaffQuotation,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Drawer, EmptyState, Field, Input, Modal, PageHeader, Select, Textarea } from '@mekong/ui';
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

const FLOW = ['INTAKE', 'QUOTED', 'CUSTOMER_APPROVED', 'IN_PROGRESS', 'QC_PENDING', 'QC_PASSED', 'PAYMENT_PENDING', 'COMPLETED', 'CLOSED'];

/** BE chặn sửa/huỷ Job Card ở các trạng thái này (JobCardService.updateDetails/cancel). */
const LOCKED_STATUSES = ['COMPLETED', 'CLOSED', 'CANCELLED', 'PAYMENT_PENDING'];

const FUEL_OPTIONS: { value: StaffFuelLevel; label: string }[] = [
  { value: 'FULL', label: 'Đầy' },
  { value: 'THREE_QUARTER', label: '3/4' },
  { value: 'HALF', label: '1/2' },
  { value: 'QUARTER', label: '1/4' },
  { value: 'EMPTY', label: 'Cạn' },
];

const CHANGE_LOG_LABEL: Record<string, string> = {
  CREATED_FROM_RECEPTION: 'Tạo từ phiếu tiếp nhận',
  CREATED_FROM_APPOINTMENT: 'Tạo từ lịch hẹn',
  RO_UPDATED: 'Cập nhật thông tin',
  RO_CANCELLED: 'Huỷ lệnh sửa chữa',
  TASK_CREATED: 'Thêm hạng mục',
  TASK_UPDATED: 'Sửa hạng mục',
  TASK_CANCELLED: 'Huỷ hạng mục',
  TASK_APPROVAL_UPDATED: 'Khách duyệt hạng mục',
  TASK_RESOURCE_RELEASED: 'Giải phóng KTV/khoang',
  DIAGNOSIS: 'Ghi chẩn đoán',
};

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

export function JobCardDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canQuote = user?.permissions.includes('QUOTE_CREATE') ?? false;
  const canAssign = user?.permissions.includes('JOB_CARD_ASSIGN') ?? false;
  const canUpdate = user?.permissions.includes('JOB_CARD_UPDATE') ?? false;
  const canViewCsat = user?.roles.some((role) => role === 'SERVICE_ADVISOR' || role === 'FOREMAN_QC') ?? false;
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
  });
  const [vehicleAssign, setVehicleAssign] = useState({ technicianId: '', bayId: '' });
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ intakeOdometer: '', fuelLevel: 'HALF' as StaffFuelLevel, initialSymptoms: '' });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [taskEdit, setTaskEdit] = useState<StaffJobTask | null>(null);
  const [taskEditForm, setTaskEditForm] = useState({ taskName: '', standardLaborHours: '', notes: '' });
  const [taskCancel, setTaskCancel] = useState<StaffJobTask | null>(null);
  const [taskCancelReason, setTaskCancelReason] = useState('');

  const jobQuery = useQuery({
    queryKey: ['staff-job-card', id],
    queryFn: () => getStaffJobCard(id),
    enabled: Boolean(id),
  });
  const tasksQuery = useQuery({
    queryKey: ['staff-job-tasks', id],
    queryFn: () => listStaffJobTasks(id),
    enabled: Boolean(id),
  });
  const quotationsQuery = useQuery({
    queryKey: ['staff-quotations', id],
    queryFn: () => listStaffQuotations(id),
    enabled: Boolean(id),
  });
  const vin = jobQuery.data?.vin;
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin as string),
    enabled: Boolean(vin),
    retry: false,
  });
  const historyQuery = useQuery({
    queryKey: ['staff-service-history', vin],
    queryFn: () => getStaffVehicleServiceHistory(vin as string),
    enabled: Boolean(vin),
    retry: false,
  });
  const model = vehicleQuery.data?.model ?? undefined;
  const operationsQuery = useQuery({
    queryKey: ['staff-service-operations', model ?? 'ALL'],
    queryFn: () => listStaffServiceOperations(model ? { model } : {}),
    enabled: Boolean(id),
  });
  const techniciansQuery = useQuery({
    queryKey: ['staff-technicians'],
    queryFn: () => listStaffTechnicians(),
    enabled: canAssign,
    retry: false,
    staleTime: 60_000,
  });
  const baysQuery = useQuery({
    queryKey: ['staff-service-bays'],
    queryFn: () => getStaffServiceBays(),
    enabled: canAssign,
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
    enabled: Boolean(id),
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
  const defaultRate = tasks[0]?.hourlyRate ?? 200000;
  const assignableTasks = tasks.filter((task) => task.status === 'PENDING' || task.status === 'DISPATCHED');

  const notify = (message: string) => {
    setFlash(message);
    setTimeout(() => setFlash(null), 3200);
  };

  const refreshQuotations = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-quotations', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', id] });
  };

  const sendMutation = useMutation({
    mutationFn: async (quotation: StaffQuotation) => {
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
      notify(describeWorkshopError(error, 'Không gửi được báo giá. Tải lại trang rồi thử lại.'));
    },
  });

  const invalidateAssignments = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-technicians'] });
    void queryClient.invalidateQueries({ queryKey: ['staff-service-bays'] });
  };

  const assignTaskMutation = useMutation({
    mutationFn: (input: { taskId: string; technicianId?: string; bayId?: number }) =>
      assignStaffJobTask(id, input.taskId, {
        ...(input.technicianId ? { technicianId: input.technicianId } : {}),
        ...(input.bayId ? { bayId: input.bayId } : {}),
      }),
    onSuccess: (task) => {
      invalidateAssignments();
      notify(`Đã phân công "${task.taskName}" cho ${task.technicianName ?? 'KTV'}${task.bayNumber ? ` · ${task.bayNumber}` : ''}.`);
    },
    onError: (error) => {
      notify(describeWorkshopError(error, 'Không phân công được hạng mục. Kiểm tra KTV/khoang đang bận.'));
    },
  });

  // Phân công cấp xe: 1 KTV chính + 1 khoang chính áp cho mọi hạng mục chưa bắt đầu.
  const assignVehicleMutation = useMutation({
    mutationFn: async (input: { technicianId: string; bayId?: number }) => {
      const targets = assignableTasks;
      let done = 0;
      for (const task of targets) {
        await assignStaffJobTask(id, task.id, {
          technicianId: input.technicianId,
          ...(input.bayId ? { bayId: input.bayId } : {}),
        });
        done += 1;
      }
      return { done, total: targets.length };
    },
    onSuccess: ({ done, total }) => {
      invalidateAssignments();
      notify(`Đã phân công ${done}/${total} hạng mục chưa bắt đầu cho cùng KTV/khoang.`);
    },
    onError: (error) => {
      invalidateAssignments();
      notify(describeWorkshopError(error, 'Phân công xe bị dừng giữa chừng — kiểm tra KTV/khoang rồi thử lại.'));
    },
  });

  const taskMutation = useMutation({
    mutationFn: () =>
      createStaffJobTask(id, {
        taskName: taskForm.taskName.trim(),
        standardLaborHours: Number(taskForm.standardLaborHours),
        hourlyRate: Number(taskForm.hourlyRate),
        ...(taskForm.operationCode ? { operationCode: taskForm.operationCode } : {}),
      }),
    onSuccess: () => {
      setTaskForm({ operationCode: '', taskName: '', standardLaborHours: '', hourlyRate: '' });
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
    taskMutation.mutate();
  };

  const refreshJobCard = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', id] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card-logs', id] });
  };

  const editMutation = useMutation({
    mutationFn: () =>
      updateStaffJobCard(id, {
        ...(editForm.intakeOdometer.trim() ? { intakeOdometer: Number(editForm.intakeOdometer) } : {}),
        fuelLevel: editForm.fuelLevel,
        initialSymptoms: editForm.initialSymptoms.trim(),
      }),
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
    });
  };

  const taskUpdateMutation = useMutation({
    mutationFn: () =>
      updateStaffJobCardTask(id, taskEdit!.id, {
        taskName: taskEditForm.taskName.trim(),
        standardLaborHours: Number(taskEditForm.standardLaborHours),
        notes: taskEditForm.notes.trim(),
      }),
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
  const activeStep = FLOW.indexOf(job.status);
  const cancelled = job.status === 'CANCELLED';
  const photos = job.intakePhotos ?? [];
  const history = historyQuery.data ?? [];
  const editable = !LOCKED_STATUSES.includes(job.status);
  const changeLogs = logsQuery.data ?? [];
  const backorders = backordersQuery.data ?? [];
  const myCsat = (csatQuery.data ?? []).find((item) => item.jobCardId === id) ?? null;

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
            {canUpdate && editable ? (
              <>
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditForm({
                      intakeOdometer: job.intakeOdometer != null ? String(job.intakeOdometer) : '',
                      fuelLevel: (job.fuelLevel as StaffFuelLevel | null) ?? 'HALF',
                      initialSymptoms: job.initialSymptoms ?? '',
                    });
                    editMutation.reset();
                    setEditOpen(true);
                  }}
                >
                  <Pencil size={14} /> Sửa tiếp nhận
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setCancelReason('');
                    cancelMutation.reset();
                    setCancelOpen(true);
                  }}
                >
                  <Ban size={14} /> Huỷ lệnh
                </Button>
              </>
            ) : null}
            <Can permission="QUOTE_CREATE">
              <Button onClick={() => setComposerOpen(true)} disabled={tasks.length === 0} title={tasks.length === 0 ? 'Cần ghi nhận hạng mục trước khi báo giá' : undefined}>
                <FileText size={14} /> Tạo báo giá
              </Button>
            </Can>
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)_280px]">
        {/* Cột trái: tình trạng tiếp nhận + xe + khách + lịch sử */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead title="Tình trạng tiếp nhận" sub="Do cố vấn ghi lúc nhận xe" />
            <dl className="flex flex-col gap-2.5 px-4 py-3 text-[11.5px]">
              {[
                ['Số km', job.intakeOdometer != null ? `${job.intakeOdometer.toLocaleString('vi-VN')} km` : '—'],
                ['Mức xăng', job.fuelLevel ? FUEL_LABELS[job.fuelLevel] ?? job.fuelLevel : '—'],
                ['Hứa trả khách', job.promisedAt ? formatDateTime(job.promisedAt) : '—'],
                ['Hình thức', SERVICE_TYPE_LABELS[job.serviceType] ?? job.serviceType],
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
                {job.initialSymptoms?.trim() || 'Không ghi nhận triệu chứng.'}
              </p>
            </div>
          </Card>

          <Card>
            <CardHead
              title="Ảnh hiện trạng"
              sub={`${photos.length} ảnh`}
              action={<ImageIcon size={14} className="text-muted" />}
            />
            {photos.length === 0 ? (
              <p className="px-4 py-5 text-center text-[11.5px] text-muted">Chưa có ảnh hiện trạng.</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 px-4 py-3">
                {photos.map((url) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border border-line">
                    <img src={url} alt="Ảnh hiện trạng" className="aspect-square w-full object-cover" />
                  </a>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHead title="Xe & khách hàng" sub={job.vin} />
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
                  <dd className="text-right font-bold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardHead title="Lịch sử dịch vụ" sub={vin ? `VIN ${vin}` : ''} />
            <div className="divide-y divide-line/70">
              {history.length === 0 ? (
                <p className="px-4 py-5 text-center text-[11.5px] text-muted">Chưa có lần sửa chữa nào trước đó.</p>
              ) : (
                history.slice(0, 5).map((item) => (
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
          </Card>

          <Card>
            <CardHead
              title="Nhật ký thay đổi"
              sub={logsQuery.isError ? 'Không tải được nhật ký' : `${changeLogs.length} mục`}
              action={<History size={14} className="text-muted" />}
            />
            <div className="flex max-h-80 flex-col divide-y divide-line/70 overflow-y-auto">
              {logsQuery.isPending ? (
                <p className="px-4 py-4 text-center text-[11.5px] text-muted">Đang tải nhật ký…</p>
              ) : changeLogs.length === 0 ? (
                <p className="px-4 py-4 text-center text-[11.5px] text-muted">Chưa có thay đổi nào được ghi.</p>
              ) : (
                changeLogs.slice(0, 20).map((entry) => (
                  <div key={entry.id} className="px-4 py-2.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink">{CHANGE_LOG_LABEL[entry.actionType] ?? entry.actionType}</span>
                      <span className="shrink-0 text-[10px] text-muted">{formatDateTime(entry.changedAt)}</span>
                    </div>
                    {entry.fieldName ? (
                      <p className="mt-0.5 text-muted">
                        {entry.fieldName}:{' '}
                        <span className="line-through">{entry.oldValue ?? '—'}</span> →{' '}
                        <span className="font-semibold text-ink">{entry.newValue ?? '—'}</span>
                      </p>
                    ) : entry.reason ? (
                      <p className="mt-0.5 text-muted">{entry.reason}</p>
                    ) : null}
                    <p className="mt-0.5 text-[10px] text-muted">bởi {entry.changedBy}</p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Cột giữa: hạng mục + báo giá */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead
              title="Hạng mục công việc"
              sub={`${finishedCount}/${tasks.length} hoàn thành · nguồn tính tiền công`}
              action={<Badge tone="neutral">{formatVND(labor)}</Badge>}
            />
            {canAssign && assignableTasks.length > 0 ? (
              <div className="border-b border-line bg-mist/50 px-4 py-3">
                <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">
                  Phân công xe · 1 khoang · 1 KTV chính
                </p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <Field label="KTV chính">
                    <Select
                      className="w-52"
                      value={vehicleAssign.technicianId}
                      disabled={assignVehicleMutation.isPending}
                      onChange={(event) =>
                        setVehicleAssign((current) => ({ ...current, technicianId: event.target.value }))
                      }
                    >
                      <option value="">Chọn kỹ thuật viên…</option>
                      {(techniciansQuery.data ?? []).map((technician) => (
                        <option key={technician.id} value={technician.id}>
                          {technician.fullName}
                          {technician.status === 'BUSY' ? ' (đang bận)' : ''}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Khoang chính">
                    <Select
                      className="w-40"
                      value={vehicleAssign.bayId}
                      disabled={assignVehicleMutation.isPending}
                      onChange={(event) => setVehicleAssign((current) => ({ ...current, bayId: event.target.value }))}
                    >
                      <option value="">Chọn khoang…</option>
                      {(baysQuery.data ?? [])
                        .filter((bay) => bay.active)
                        .map((bay) => (
                          <option key={bay.id} value={bay.id}>
                            {bay.bayNumber}
                            {bay.status === 'BUSY' ? ' (đang bận)' : ''}
                          </option>
                        ))}
                    </Select>
                  </Field>
                  <Button
                    disabled={!vehicleAssign.technicianId || assignVehicleMutation.isPending}
                    onClick={() =>
                      assignVehicleMutation.mutate({
                        technicianId: vehicleAssign.technicianId,
                        ...(vehicleAssign.bayId ? { bayId: Number(vehicleAssign.bayId) } : {}),
                      })
                    }
                  >
                    <Wrench size={12} />{' '}
                    {assignVehicleMutation.isPending
                      ? 'Đang phân công…'
                      : `Áp dụng cho ${assignableTasks.length} hạng mục`}
                  </Button>
                </div>
                <p className="mt-1.5 text-[10.5px] text-muted">
                  Áp cho hạng mục chưa bắt đầu. Hạng mục cần người/khoang riêng (chia việc) thì đổi từng dòng bên dưới.
                </p>
              </div>
            ) : null}
            {tasks.length === 0 ? (
              <p className="px-4 py-5 text-center text-[11.5px] text-amber-700">
                Chưa có hạng mục. Quản đốc cần ghi nhận kết quả kiểm tra xe trước khi cố vấn báo giá.
              </p>
            ) : (
              <div className="divide-y divide-line/70">
                {tasks.map((task) => (
                  <div key={task.id} className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-mist text-muted">
                        <Wrench size={13} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12.5px] font-bold text-ink">{task.taskName}</p>
                        <p className="text-[11px] text-muted">
                          {task.technicianName ?? 'Chưa gán KTV'}
                          {task.bayNumber ? ` · Khoang ${task.bayNumber}` : ''} · {task.standardLaborHours} h ×{' '}
                          {formatVND(task.hourlyRate)}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11.5px] font-bold tabular-nums text-ink">
                        {formatVND(task.standardLaborHours * task.hourlyRate)}
                      </span>
                      <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                      {canUpdate && editable && task.status !== 'FINISHED' && task.status !== 'CANCELLED' ? (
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
                    {canAssign && (task.status === 'PENDING' || task.status === 'DISPATCHED') ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2 pl-10">
                        <Select
                          className="w-52"
                          value={task.technicianId ?? ''}
                          disabled={assignTaskMutation.isPending}
                          onChange={(event) =>
                            event.target.value &&
                            assignTaskMutation.mutate({
                              taskId: task.id,
                              technicianId: event.target.value,
                              ...(task.bayId ? { bayId: task.bayId } : {}),
                            })
                          }
                        >
                          <option value="">Chọn kỹ thuật viên…</option>
                          {(techniciansQuery.data ?? []).map((technician) => (
                            <option key={technician.id} value={technician.id}>
                              {technician.fullName}
                              {technician.status === 'BUSY' && technician.id !== task.technicianId ? ' (đang bận)' : ''}
                            </option>
                          ))}
                        </Select>
                        <Select
                          className="w-40"
                          value={task.bayId != null ? String(task.bayId) : ''}
                          disabled={assignTaskMutation.isPending || !task.technicianId}
                          onChange={(event) =>
                            event.target.value &&
                            task.technicianId &&
                            assignTaskMutation.mutate({
                              taskId: task.id,
                              technicianId: task.technicianId,
                              bayId: Number(event.target.value),
                            })
                          }
                        >
                          <option value="">Chọn khoang…</option>
                          {(baysQuery.data ?? [])
                            .filter((bay) => bay.active)
                            .map((bay) => (
                              <option key={bay.id} value={bay.id}>
                                {bay.bayNumber}
                                {bay.status === 'BUSY' && bay.id !== task.bayId ? ' (đang bận)' : ''}
                              </option>
                            ))}
                        </Select>
                        {techniciansQuery.isError || baysQuery.isError ? (
                          <span className="text-[10.5px] text-red-600">Không tải được KTV/khoang.</span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[11.5px]">
              <span className="font-bold text-ink">Tổng tiền công</span>
              <span className="font-extrabold tabular-nums text-ink">{formatVND(labor)}</span>
            </div>
          </Card>

          <Can permission="JOB_CARD_ASSIGN">
            <Card>
              <CardHead title="Ghi nhận hạng mục" sub="Chọn từ danh mục thao tác để đúng giờ công/đơn giá; hạng mục phát sinh thì tự nhập" />
              <div className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_110px_150px_auto]">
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
                    placeholder={String(defaultRate)}
                    onChange={(event) => setTaskForm((current) => ({ ...current, hourlyRate: event.target.value }))}
                  />
                </Field>
                <div className="flex items-end">
                  <Button className="w-full" onClick={submitTask} disabled={taskMutation.isPending}>
                    {taskMutation.isPending ? 'Đang lưu…' : 'Thêm'}
                  </Button>
                </div>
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
          </Can>

          <Card>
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
        </div>

        {/* Cột phải: tiến trình + hướng dẫn */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead title="Tiến trình" sub="Theo trạng thái Job Card" />
            {cancelled ? (
              <p className="px-4 py-3 text-[11.5px] font-bold text-red-600">Lệnh đã huỷ.</p>
            ) : (
              <ol className="flex flex-col gap-0 px-4 py-3">
                {FLOW.map((step, index) => {
                  const done = index < activeStep;
                  const current = index === activeStep;
                  return (
                    <li key={step} className="flex gap-2.5">
                      <div className="flex flex-col items-center">
                        <span
                          className={cn(
                            'grid size-4 place-items-center rounded-full border text-[8px] font-extrabold',
                            done && 'border-emerald-500 bg-emerald-500 text-white',
                            current && 'border-ink bg-ink text-white',
                            !done && !current && 'border-line bg-white text-muted',
                          )}
                        >
                          {done ? '✓' : index + 1}
                        </span>
                        {index < FLOW.length - 1 ? <span className="my-0.5 h-4 w-px bg-line" /> : null}
                      </div>
                      <span className={cn('pb-2 text-[11px]', current ? 'font-extrabold text-ink' : 'text-muted')}>
                        {statusOf(step).label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          <Card>
            <CardHead title="Luồng báo giá" />
            <div className="flex flex-col gap-2 px-4 py-3 text-[11px] leading-relaxed text-muted">
              <p className="flex items-start gap-1.5">
                <ClipboardList size={12} className="mt-0.5 shrink-0" />
                Quản đốc/kỹ thuật viên kiểm tra xe và ghi hạng mục phát hiện.
              </p>
              <p className="flex items-start gap-1.5">
                <FileText size={12} className="mt-0.5 shrink-0" />
                Báo giá lấy tiền công từ hạng mục + phụ tùng theo mã (giá từ Parts catalog); bản mới tự thay bản cũ.
              </p>
              <p className="flex items-start gap-1.5">
                <Send size={12} className="mt-0.5 shrink-0" />
                Gửi khách → khách duyệt trên cổng khách hàng, BE giữ phụ tùng khi duyệt.
              </p>
            </div>
          </Card>

          <Card>
            <CardHead
              title="Phụ tùng chờ về"
              sub={backordersQuery.isError ? 'Không tải được backorder' : `${backorders.length} đơn backorder`}
              action={<PackageSearch size={14} className="text-muted" />}
            />
            <div className="divide-y divide-line/70">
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
            <div className="border-t border-line px-4 py-2.5">
              <Link
                to="/staff/parts/backorders"
                className="text-[11px] font-bold text-brand-600 hover:underline"
              >
                Mở module Phụ tùng để tạo theo dõi backorder
              </Link>
            </div>
          </Card>

          {job.status === 'COMPLETED' || job.status === 'CLOSED' ? (
            <Card>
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
        </div>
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
        hasApprovedQuotation={quotationsQuery.data?.some((item) => item.status === 'APPROVED') ?? false}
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
        {selectedQuotation ? <QuotationDetailContent quotation={selectedQuotation} /> : null}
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
          <Field label="Tên hạng mục">
            <Input
              value={taskEditForm.taskName}
              onChange={(event) => setTaskEditForm((current) => ({ ...current, taskName: event.target.value }))}
            />
          </Field>
          <Field label="Giờ công chuẩn">
            <Input
              inputMode="decimal"
              value={taskEditForm.standardLaborHours}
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
    </div>
  );
}
