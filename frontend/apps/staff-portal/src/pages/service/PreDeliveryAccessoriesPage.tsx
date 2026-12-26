import { useCallback, useEffect, useRef, useState, type FormEvent, type MutableRefObject, type ReactNode } from 'react';
import { Link, useInRouterContext, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CarFront, CheckCircle2, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { hasWorkshopReportAccess } from '../../features/service/workflow/analytics-helpers';
import {
  cancelStaffPreDeliveryAccessory,
  confirmStaffPreDeliveryAccessory,
  createStaffCustomerVehicle,
  describeWorkshopError,
  evaluateStaffPreDeliveryPricing,
  getStaffPreDeliveryAccessory,
  reconcileStaffPreDeliveryCancellation,
  rejectStaffPreDeliveryAccessory,
  requestRevisionStaffPreDeliveryAccessory,
  syncStaffPreDeliveryExecution,
  updateStaffPreDeliveryScheduleOrShortage,
  type CreateStaffCustomerVehiclePayload,
  type StaffPreDeliveryAccessoryConfirmPayload,
  type StaffPreDeliveryAccessoryDecisionPayload,
  type StaffPreDeliveryAccessorySnapshot,
  type StaffPreDeliveryScheduleShortagePayload,
} from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, CardHead, Field, Input, Modal, PageHeader, Textarea } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';

const WORKSHOP_ACTION_ROLES = [
  'SERVICE_ADVISOR',
  'FOREMAN_QC',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
  'SERVICE_MANAGER',
];
const CUSTOMER_VEHICLE_CREATE_ROLES = ['SERVICE_ADVISOR', 'ADMIN', 'SYSTEM_ADMIN', 'GENERAL_MANAGER'];
const SALES_CANCEL_ROLES = ['CAR_SALES_STAFF', 'SALES_MANAGER'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/i;

function SafeLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return (
      <Link to={to} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={to} className={className}>
      {children}
    </a>
  );
}

interface ShortageDraftRow {
  partNumber: string;
  partName: string;
  missingQuantity: string;
  eta: string;
}

function emptyShortageRow(): ShortageDraftRow {
  return { partNumber: '', partName: '', missingQuantity: '1', eta: '' };
}

const normalizeRole = (role: string) => role.replace(/^ROLE_/i, '').toUpperCase();

function formatDateTimeOrDash(value?: string | null): string {
  return value ? formatDateTime(value) : '—';
}

function formatMoney(value?: number | null): string {
  if (value == null) return '—';
  return `${Number(value).toLocaleString('vi-VN')} đ`;
}

function toIsoOrUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function newIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === 'x' ? rand : (rand % 4) + 8;
    return value.toString(16);
  });
}

type ActionInput = { id: string } & (
  | { kind: 'evaluate' }
  | { kind: 'confirm'; payload: StaffPreDeliveryAccessoryConfirmPayload }
  | { kind: 'revision'; payload: StaffPreDeliveryAccessoryDecisionPayload }
  | { kind: 'reject'; payload: StaffPreDeliveryAccessoryDecisionPayload }
  | { kind: 'sync'; jobCardId: string }
  | { kind: 'cancel'; requestVersion: number; reason?: string; idempotencyKey: string }
  | { kind: 'reconcile' }
  | { kind: 'scheduleShortage'; payload: StaffPreDeliveryScheduleShortagePayload; cleared?: boolean }
);

const ACTION_DONE_LABEL: Record<ActionInput['kind'], string> = {
  evaluate: 'Đã tính lại giá phụ kiện.',
  confirm: 'Đã xác nhận yêu cầu phụ kiện.',
  revision: 'Đã gửi yêu cầu Sales chỉnh sửa phụ kiện.',
  reject: 'Đã từ chối yêu cầu phụ kiện.',
  sync: 'Đã đồng bộ thực hiện phụ kiện.',
  cancel: 'Đã hủy yêu cầu phụ kiện.',
  reconcile: 'Đã đối soát hủy yêu cầu phụ kiện.',
  scheduleShortage: 'Đã cập nhật lịch thực hiện và tình trạng thiếu phụ kiện.',
};

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line p-2.5">
      <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-0.5 text-[11.5px] font-bold break-all text-ink">{value}</p>
    </div>
  );
}

function emptyVehicleForm(vin = '') {
  return {
    vin,
    customerId: '',
    licensePlate: '',
    brand: 'Toyota',
    model: '',
    productionYear: String(new Date().getFullYear()),
    currentMileage: '0',
    modelCode: '',
    variant: '',
    color: '',
    customerName: '',
    customerPhone: '',
  };
}

function RouterQuerySync({
  onSalesRequestId,
  syncUrlRef,
}: {
  onSalesRequestId: (id: string) => void;
  syncUrlRef: MutableRefObject<((id: string) => void) | null>;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const candidate = searchParams.get('salesRequestId')?.trim() ?? '';
  const callbackRef = useRef(onSalesRequestId);
  callbackRef.current = onSalesRequestId;

  useEffect(() => {
    syncUrlRef.current = (nextId: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('salesRequestId', nextId);
          return next;
        },
        { replace: true },
      );
    };
    return () => {
      syncUrlRef.current = null;
    };
  }, [setSearchParams, syncUrlRef]);

  useEffect(() => {
    if (UUID_RE.test(candidate)) {
      callbackRef.current(candidate);
    }
  }, [candidate]);

  return null;
}

function SnapshotDetails({
  snapshot,
  canViewJobCard,
  canViewLifecycle,
}: {
  snapshot: StaffPreDeliveryAccessorySnapshot;
  canViewJobCard: boolean;
  canViewLifecycle: boolean;
}) {
  const confirmation = snapshot.confirmation;
  const pricing = snapshot.sourcedPricing;
  const cancellation = snapshot.cancellation;
  const shortageItems = confirmation?.shortageItems ?? [];
  const executionTone =
    snapshot.executionStatus === 'WAITING_PARTS'
      ? 'danger'
      : snapshot.executionStatus === 'COMPLETED'
        ? 'success'
        : snapshot.executionStatus
          ? 'brand'
          : 'neutral';
  const qcTone =
    snapshot.qcStatus === 'PASSED'
      ? 'success'
      : snapshot.qcStatus === 'FAILED'
        ? 'danger'
        : snapshot.qcStatus === 'PENDING'
          ? 'warn'
          : 'neutral';
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Badge tone={confirmation?.status ? 'brand' : 'neutral'}>
            Xác nhận: {confirmation?.status ?? '—'}
          </Badge>
          <Badge tone={executionTone}>
            Thực hiện: {snapshot.executionStatus ?? '—'}
          </Badge>
          <Badge tone={qcTone}>QC: {snapshot.qcStatus ?? '—'}</Badge>
          {cancellation ? <Badge tone="danger">Hủy: {cancellation.outcome ?? '—'}</Badge> : null}
        </div>
        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
          {snapshot.jobCardId && canViewJobCard ? (
            <SafeLink
              to={`/staff/service/job-cards/${encodeURIComponent(snapshot.jobCardId)}`}
              className="text-brand-600 hover:underline"
            >
              Mở Job Card →
            </SafeLink>
          ) : null}
          {snapshot.vin && canViewLifecycle ? (
            <SafeLink
              to={`/staff/service/vehicle-lifecycle?vin=${encodeURIComponent(snapshot.vin)}`}
              className="text-brand-600 hover:underline"
            >
              Hồ sơ VIN 360° →
            </SafeLink>
          ) : null}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <Info label="Sales request ID" value={snapshot.salesRequestId} />
        <Info label="Phiên bản yêu cầu" value={String(snapshot.requestVersion)} />
        <Info label="Contract ID" value={snapshot.contractId ?? '—'} />
        <Info label="VIN" value={snapshot.vin ?? '—'} />
        <Info label="Event sequence" value={snapshot.eventSequence != null ? String(snapshot.eventSequence) : '—'} />
        <Info label="Work items hash" value={snapshot.workItemsHash ?? '—'} />
        <Info label="Xác nhận bởi" value={confirmation?.confirmedBy ?? '—'} />
        <Info label="Xác nhận lúc" value={formatDateTimeOrDash(confirmation?.confirmedAt)} />
        <Info label="Dự kiến bắt đầu" value={formatDateTimeOrDash(confirmation?.estimatedStartAt)} />
        <Info label="Dự kiến hoàn tất" value={formatDateTimeOrDash(confirmation?.estimatedCompletionAt)} />
        <Info label="Lý do xác nhận" value={confirmation?.reason ?? '—'} />
        <Info label="Ghi chú cố vấn" value={confirmation?.advisorNotes ?? '—'} />
        <Info label="Lý do dời lịch / thiếu hàng" value={confirmation?.scheduleChangeReason ?? '—'} />
        <Info label="ETA phụ kiện dự kiến" value={formatDateTimeOrDash(confirmation?.partsEta)} />
        <Info
          label="Nguồn giá"
          value={pricing ? `${pricing.source ?? '—'} · ${pricing.pricingReference ?? '—'}` : '—'}
        />
        <Info label="Tiền phụ tùng" value={formatMoney(pricing?.partsTotalAmount)} />
        <Info label="Tiền công" value={formatMoney(pricing?.laborTotalAmount)} />
        <Info label="Tổng dự kiến" value={formatMoney(pricing?.estimatedTotalAmount)} />
        <Info label="Giá hiệu lực đến" value={formatDateTimeOrDash(pricing?.validUntil)} />
        <Info label="Ghi chú giá" value={pricing?.note ?? '—'} />
        <Info label="Job Card" value={snapshot.jobCardId ?? '—'} />
        <Info label="QC inspection" value={snapshot.qcInspectionId ?? '—'} />
        <Info
          label="Đủ hạng mục bắt buộc"
          value={snapshot.mandatoryItemsCompleted == null ? '—' : snapshot.mandatoryItemsCompleted ? 'Có' : 'Chưa'}
        />
        <Info label="Bản xác minh" value={snapshot.verifiedVersion != null ? String(snapshot.verifiedVersion) : '—'} />
        <Info label="Hash đã xác minh" value={snapshot.verifiedWorkItemsHash ?? '—'} />
        <Info label="Hoàn tất lúc" value={formatDateTimeOrDash(snapshot.completedAt)} />
        <Info label="QC kiểm lúc" value={formatDateTimeOrDash(snapshot.qcInspectedAt)} />
        {cancellation ? (
          <>
            <Info label="Mã hủy" value={cancellation.cancelOperationId ?? '—'} />
            <Info label="Lý do hủy" value={cancellation.reason ?? '—'} />
          </>
        ) : null}
      </div>

      {shortageItems.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <p className="text-[11px] font-extrabold text-amber-900">
            Danh sách phụ kiện đang thiếu ({shortageItems.length})
          </p>
          <div className="mt-2 divide-y divide-amber-200/70">
            {shortageItems.map((item, idx) => (
              <div
                key={`${item.partNumber}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11.5px]"
              >
                <div>
                  <span className="font-mono font-bold text-ink">{item.partNumber}</span>
                  {item.partName ? <span className="ml-2 text-ink-3">{item.partName}</span> : null}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-amber-900">
                  <span className="font-bold">Thiếu: {item.missingQuantity}</span>
                  <span>ETA: {formatDateTimeOrDash(item.eta)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <p className="text-[10.5px] text-muted">
        Quy tắc tính đủ hạng mục bắt buộc: bỏ qua task đã hủy (CANCELLED); mỗi hạng mục bắt buộc cần có ít nhất 1 task
        active gắn đúng <code className="font-mono">sourceSalesItemId</code> và 100% task đó đạt FINISHED.
      </p>
    </div>
  );
}

export function PreDeliveryAccessoriesPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const inRouter = useInRouterContext();
  const roleSet = new Set((user?.roles ?? []).map(normalizeRole));
  const canWorkshopAction = WORKSHOP_ACTION_ROLES.some((role) => roleSet.has(role));
  const canCreateCustomerVehicle = CUSTOMER_VEHICLE_CREATE_ROLES.some((role) => roleSet.has(role));
  const canCancel = SALES_CANCEL_ROLES.some((role) => roleSet.has(role));
  const canViewJobCard = user?.permissions?.includes('JOB_CARD_VIEW') ?? canWorkshopAction;
  const canViewLifecycle = hasWorkshopReportAccess(user?.roles);

  const initialQueryId = (() => {
    if (typeof window === 'undefined') return '';
    const candidate = new URLSearchParams(window.location.search).get('salesRequestId')?.trim() ?? '';
    return UUID_RE.test(candidate) ? candidate : '';
  })();

  const [lookupInput, setLookupInput] = useState(initialQueryId);
  const [activeId, setActiveId] = useState(initialQueryId);
  const syncUrlRef = useRef<((id: string) => void) | null>(null);
  const handleRouteSalesRequestId = useCallback((nextId: string) => {
    setLookupInput(nextId);
    setActiveId(nextId);
  }, []);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [confirmJobCardId, setConfirmJobCardId] = useState('');
  const [confirmStartAt, setConfirmStartAt] = useState('');
  const [confirmCompletionAt, setConfirmCompletionAt] = useState('');
  const [confirmReason, setConfirmReason] = useState('');
  const [confirmNotes, setConfirmNotes] = useState('');
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [syncJobCardId, setSyncJobCardId] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  // Dời lịch & thiếu phụ kiện sau xác nhận (POST /schedule-or-shortage)
  const [scheduleStartAt, setScheduleStartAt] = useState('');
  const [scheduleCompletionAt, setScheduleCompletionAt] = useState('');
  const [scheduleReason, setScheduleReason] = useState('');
  const [schedulePartsEta, setSchedulePartsEta] = useState('');
  const [shortageRows, setShortageRows] = useState<ShortageDraftRow[]>([]);

  // Modal tạo hồ sơ xe mới trong xưởng (POST /customer-vehicles) trước khi tạo Job Card
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [vehicleError, setVehicleError] = useState<string | null>(null);
  const [vehicleForm, setVehicleForm] = useState(() => emptyVehicleForm());

  // Đổi yêu cầu phụ kiện thì đặt lại toàn bộ form thao tác cũ để tránh gửi nhầm syncJobCardId/dời lịch của đơn trước.
  useEffect(() => {
    setConfirmJobCardId('');
    setConfirmStartAt('');
    setConfirmCompletionAt('');
    setConfirmReason('');
    setConfirmNotes('');
    setDecisionReason('');
    setDecisionNotes('');
    setSyncJobCardId('');
    setCancelReason('');
    setScheduleStartAt('');
    setScheduleCompletionAt('');
    setScheduleReason('');
    setSchedulePartsEta('');
    setShortageRows([]);
    setFlash(null);
    setError(null);
  }, [activeId]);

  const snapshotQuery = useQuery({
    queryKey: ['staff-pre-delivery-accessory', activeId],
    queryFn: () => getStaffPreDeliveryAccessory(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });
  const snapshot = snapshotQuery.data;

  const createVehicleMutation = useMutation({
    mutationFn: (payload: CreateStaffCustomerVehiclePayload) => createStaffCustomerVehicle(payload),
    onSuccess: (created) => {
      setVehicleError(null);
      setVehicleForm(emptyVehicleForm());
      setVehicleModalOpen(false);
      setError(null);
      setFlash(`Đã tạo hồ sơ xe VIN ${created.vin} trong xưởng — có thể mở Job Card ngay.`);
    },
    onError: (mutationError) => {
      setVehicleError(describeWorkshopError(mutationError, 'Không tạo được hồ sơ xe trong xưởng.'));
    },
  });

  const actionMutation = useMutation({
    mutationFn: (input: ActionInput) => {
      switch (input.kind) {
        case 'evaluate':
          return evaluateStaffPreDeliveryPricing(input.id);
        case 'confirm':
          return confirmStaffPreDeliveryAccessory(input.id, input.payload);
        case 'revision':
          return requestRevisionStaffPreDeliveryAccessory(input.id, input.payload);
        case 'reject':
          return rejectStaffPreDeliveryAccessory(input.id, input.payload);
        case 'sync':
          return syncStaffPreDeliveryExecution(input.id, input.jobCardId);
        case 'cancel':
          return cancelStaffPreDeliveryAccessory(
            input.id,
            { requestVersion: input.requestVersion, ...(input.reason ? { reason: input.reason } : {}) },
            input.idempotencyKey,
          );
        case 'reconcile':
          return reconcileStaffPreDeliveryCancellation(input.id);
        case 'scheduleShortage':
          return updateStaffPreDeliveryScheduleOrShortage(input.id, input.payload);
      }
    },
    onSuccess: (next, input) => {
      setError(null);
      if (input.kind === 'scheduleShortage' && input.cleared) {
        setShortageRows([]);
        setFlash(
          'Đã gỡ trạng thái thiếu hàng. Nếu Job Card đang WAITING_PARTS, chuyển về IN_PROGRESS rồi bấm Đồng bộ thực hiện.',
        );
      } else {
        setFlash(ACTION_DONE_LABEL[input.kind]);
      }
      if (next?.salesRequestId) {
        queryClient.setQueryData(['staff-pre-delivery-accessory', next.salesRequestId], next);
      } else {
        void queryClient.invalidateQueries({ queryKey: ['staff-pre-delivery-accessory', activeId] });
      }
    },
    onError: (mutationError) => {
      setFlash(null);
      setError(describeWorkshopError(mutationError, 'Không thực hiện được thao tác phụ kiện trước giao xe.'));
    },
  });

  const fail = (message: string) => {
    setFlash(null);
    setError(message);
  };

  const submitLookup = (event: FormEvent) => {
    event.preventDefault();
    const id = lookupInput.trim();
    if (!UUID_RE.test(id)) {
      fail('salesRequestId phải là UUID hợp lệ.');
      return;
    }
    setError(null);
    syncUrlRef.current?.(id);
    if (id === activeId) {
      void snapshotQuery.refetch();
    } else {
      setActiveId(id);
    }
  };

  const submitConfirm = () => {
    if (!snapshot) return;
    const jobCardId = confirmJobCardId.trim();
    if (jobCardId && !UUID_RE.test(jobCardId)) {
      fail('Job Card ID phải là UUID hợp lệ.');
      return;
    }
    const payload: StaffPreDeliveryAccessoryConfirmPayload = {};
    if (jobCardId) payload.jobCardId = jobCardId;
    const startAt = toIsoOrUndefined(confirmStartAt);
    const completionAt = toIsoOrUndefined(confirmCompletionAt);
    if (startAt) payload.estimatedStartAt = startAt;
    if (completionAt) payload.estimatedCompletionAt = completionAt;
    if (confirmReason.trim()) payload.reason = confirmReason.trim();
    if (confirmNotes.trim()) payload.advisorNotes = confirmNotes.trim();
    setError(null);
    actionMutation.mutate({ id: snapshot.salesRequestId, kind: 'confirm', payload });
  };

  const submitDecision = (kind: 'revision' | 'reject') => {
    if (!snapshot) return;
    const reason = decisionReason.trim();
    if (!reason) {
      fail(kind === 'reject' ? 'Cần nhập lý do từ chối yêu cầu phụ kiện.' : 'Cần nhập lý do yêu cầu chỉnh sửa.');
      return;
    }
    const payload: StaffPreDeliveryAccessoryDecisionPayload = { reason };
    if (decisionNotes.trim()) payload.advisorNotes = decisionNotes.trim();
    setError(null);
    actionMutation.mutate({ id: snapshot.salesRequestId, kind, payload });
  };

  const submitSync = () => {
    if (!snapshot) return;
    const jobCardId = syncJobCardId.trim() || snapshot.jobCardId || '';
    if (!UUID_RE.test(jobCardId)) {
      fail('Cần Job Card ID hợp lệ để đồng bộ thực hiện.');
      return;
    }
    setError(null);
    actionMutation.mutate({ id: snapshot.salesRequestId, kind: 'sync', jobCardId });
  };

  const submitCancel = () => {
    if (!snapshot) return;
    setError(null);
    actionMutation.mutate({
      id: snapshot.salesRequestId,
      kind: 'cancel',
      requestVersion: snapshot.requestVersion,
      ...(cancelReason.trim() ? { reason: cancelReason.trim() } : {}),
      idempotencyKey: newIdempotencyKey(),
    });
  };

  const submitScheduleOrShortage = () => {
    if (!snapshot) return;
    const startAt = toIsoOrUndefined(scheduleStartAt);
    const completionAt = toIsoOrUndefined(scheduleCompletionAt);
    const partsEta = toIsoOrUndefined(schedulePartsEta);
    if (startAt && completionAt && new Date(completionAt).getTime() < new Date(startAt).getTime()) {
      fail('Dự kiến hoàn tất mới phải lớn hơn hoặc bằng dự kiến bắt đầu mới.');
      return;
    }

    const parsedShortages: NonNullable<StaffPreDeliveryScheduleShortagePayload['shortageItems']> = [];
    for (const row of shortageRows) {
      const partNumber = row.partNumber.trim();
      const missingQuantity = Number(row.missingQuantity);
      if (!partNumber) {
        fail('Mỗi dòng phụ kiện thiếu phải nhập mã phụ tùng.');
        return;
      }
      if (!Number.isInteger(missingQuantity) || missingQuantity < 1) {
        fail(`Số lượng thiếu của mã ${partNumber} phải là số nguyên >= 1.`);
        return;
      }
      const eta = toIsoOrUndefined(row.eta);
      parsedShortages.push({
        partNumber,
        ...(row.partName.trim() ? { partName: row.partName.trim() } : {}),
        missingQuantity,
        ...(eta ? { eta } : {}),
      });
    }

    const payload: StaffPreDeliveryScheduleShortagePayload = {};
    if (startAt) payload.estimatedStartAt = startAt;
    if (completionAt) payload.estimatedCompletionAt = completionAt;
    if (scheduleReason.trim()) payload.scheduleChangeReason = scheduleReason.trim();
    if (partsEta) payload.partsEta = partsEta;
    if (shortageRows.length > 0) payload.shortageItems = parsedShortages;

    if (Object.keys(payload).length === 0) {
      fail('Nhập ít nhất một thông tin dời lịch hoặc thêm dòng phụ kiện thiếu.');
      return;
    }

    setError(null);
    actionMutation.mutate({ id: snapshot.salesRequestId, kind: 'scheduleShortage', payload });
  };

  const clearShortage = () => {
    if (!snapshot) return;
    const payload: StaffPreDeliveryScheduleShortagePayload = {
      shortageItems: [],
      ...(scheduleReason.trim() ? { scheduleChangeReason: scheduleReason.trim() } : {}),
      ...(toIsoOrUndefined(scheduleCompletionAt)
        ? { estimatedCompletionAt: toIsoOrUndefined(scheduleCompletionAt) }
        : {}),
    };
    setError(null);
    actionMutation.mutate({ id: snapshot.salesRequestId, kind: 'scheduleShortage', payload, cleared: true });
  };

  const submitCreateVehicle = (event: FormEvent) => {
    event.preventDefault();
    setVehicleError(null);
    const vin = vehicleForm.vin.trim().toUpperCase();
    const customerId = vehicleForm.customerId.trim();
    const licensePlate = vehicleForm.licensePlate.trim();
    const brand = vehicleForm.brand.trim();
    const model = vehicleForm.model.trim();
    const year = Number(vehicleForm.productionYear);
    const mileage = Number(vehicleForm.currentMileage);
    const phone = vehicleForm.customerPhone.trim();

    if (!VIN_RE.test(vin)) {
      setVehicleError('VIN phải gồm đúng 17 ký tự hợp lệ (không chứa I, O, Q).');
      return;
    }
    if (!UUID_RE.test(customerId)) {
      setVehicleError('customerId bắt buộc là UUID (identityUserId của khách mua bên Sales).');
      return;
    }
    if (!licensePlate || licensePlate.length > 16) {
      setVehicleError('Biển số tạm là bắt buộc và tối đa 16 ký tự.');
      return;
    }
    if (phone.length > 20) {
      setVehicleError('Số điện thoại khách hàng tối đa 20 ký tự.');
      return;
    }
    if (!brand || !model) {
      setVehicleError('Cần nhập hãng xe và dòng xe.');
      return;
    }
    if (!Number.isInteger(year) || year < 1980 || year > 2100) {
      setVehicleError('Năm sản xuất không hợp lệ.');
      return;
    }
    if (!Number.isFinite(mileage) || mileage < 0) {
      setVehicleError('Số km hiện tại phải >= 0 (xe mới truyền 0).');
      return;
    }

    createVehicleMutation.mutate({
      vin,
      customerId,
      licensePlate,
      brand,
      model,
      productionYear: year,
      currentMileage: mileage,
      ...(vehicleForm.modelCode.trim() ? { modelCode: vehicleForm.modelCode.trim() } : {}),
      ...(vehicleForm.variant.trim() ? { variant: vehicleForm.variant.trim() } : {}),
      ...(vehicleForm.color.trim() ? { color: vehicleForm.color.trim() } : {}),
      ...(vehicleForm.customerName.trim() ? { customerName: vehicleForm.customerName.trim() } : {}),
      ...(phone ? { customerPhone: phone } : {}),
    });
  };

  const pending = actionMutation.isPending;
  const canUpdateScheduleOrShortage = Boolean(
    snapshot &&
      canWorkshopAction &&
      snapshot.confirmation?.status === 'CONFIRMED' &&
      !['COMPLETED', 'CANCELLED'].includes(snapshot.executionStatus ?? '') &&
      snapshot.cancellation?.outcome !== 'CANCELLED',
  );
  const hasActiveShortage = Boolean(
    snapshot &&
      (snapshot.executionStatus === 'WAITING_PARTS' ||
        (snapshot.confirmation?.shortageItems?.length ?? 0) > 0),
  );

  return (
    <div className="flex flex-col gap-5">
      {inRouter ? (
        <RouterQuerySync onSalesRequestId={handleRouteSalesRequestId} syncUrlRef={syncUrlRef} />
      ) : null}
      <PageHeader
        eyebrow="Xưởng dịch vụ · Phụ kiện trước bàn giao"
        title="Phụ kiện trước giao xe"
        sub="Tra cứu yêu cầu phụ kiện từ Sales theo UUID, tính giá, xác nhận và cập nhật dời lịch/thiếu hàng tại xưởng."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCreateCustomerVehicle ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setVehicleError(null);
                  setVehicleForm(emptyVehicleForm(snapshot?.vin ?? ''));
                  setVehicleModalOpen(true);
                }}
              >
                <CarFront size={14} /> Tạo hồ sơ xe mới
              </Button>
            ) : null}
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {activeId ? `Đang xem ${activeId.slice(0, 8)}…` : 'Chưa chọn yêu cầu'}
            </Badge>
          </div>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}
      {error ? (
        <div className="fade-in flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" /> {error}
        </div>
      ) : null}

      <Card>
        <CardHead
          title="Tra cứu yêu cầu"
          sub="BE chưa có endpoint danh sách và snapshot chưa trả danh sách hạng mục; nhập UUID yêu cầu từ Sales."
        />
        <form className="flex flex-col gap-2 p-4 sm:flex-row sm:items-end" onSubmit={submitLookup}>
          <Field label="salesRequestId (UUID)" required className="flex-1">
            <Input
              value={lookupInput}
              onChange={(event) => setLookupInput(event.target.value)}
              placeholder="00000000-0000-4000-8000-000000000000"
              className="font-mono"
            />
          </Field>
          <Button type="submit" disabled={!lookupInput.trim()}>
            <Search size={14} /> Tra cứu
          </Button>
        </form>
      </Card>

      {activeId ? (
        <Card>
          <CardHead
            title={snapshot ? `Yêu cầu ${snapshot.salesRequestId}` : 'Yêu cầu phụ kiện'}
            sub={snapshot ? `requestVersion ${snapshot.requestVersion} · contract ${snapshot.contractId ?? '—'}` : activeId}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => void snapshotQuery.refetch()}
                disabled={snapshotQuery.isFetching}
              >
                <RefreshCw size={13} /> Tải lại
              </Button>
            }
          />
          {snapshotQuery.isPending ? (
            <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
              <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
              Đang tải yêu cầu phụ kiện.
            </div>
          ) : snapshotQuery.isError ? (
            <p className="px-4 py-8 text-center text-[12px] text-red-600">
              {describeWorkshopError(snapshotQuery.error, 'Không tìm thấy yêu cầu phụ kiện trước giao xe.')}
            </p>
          ) : snapshot ? (
            <SnapshotDetails
              snapshot={snapshot}
              canViewJobCard={canViewJobCard}
              canViewLifecycle={canViewLifecycle}
            />
          ) : null}
        </Card>
      ) : null}

      {snapshot && canWorkshopAction ? (
        <Card>
          <CardHead
            title="Xử lý tại xưởng"
            sub="Tính giá, xác nhận, yêu cầu chỉnh sửa/từ chối hoặc đồng bộ thực hiện theo trạng thái hiện tại của yêu cầu."
          />
          <div className="flex flex-col gap-4 p-4">
            <div>
              <Button variant="outline" disabled={pending} onClick={() => actionMutation.mutate({ id: snapshot.salesRequestId, kind: 'evaluate' })}>
                Tính giá phụ kiện
              </Button>
            </div>

            <div className="border-t border-line pt-4">
              <p className="mb-2 text-[12px] font-bold text-ink">Xác nhận yêu cầu</p>
              <p className="mb-2.5 text-[10.5px] leading-relaxed text-muted">
                Mẹo khi kho có nguy cơ thiếu phụ kiện: bỏ trống <strong>Job Card ID</strong> khi bấm Xác nhận để đơn lên{' '}
                <code className="font-mono">CONFIRMED</code> trước (tránh Parts trả 409 rollback về{' '}
                <code className="font-mono">PENDING_REVIEW</code>), rồi cập nhật thiếu hàng bên dưới.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Job Card ID (tuỳ chọn)">
                  <Input
                    value={confirmJobCardId}
                    onChange={(event) => setConfirmJobCardId(event.target.value)}
                    placeholder="UUID Job Card nếu đã có"
                    className="font-mono"
                  />
                </Field>
                <Field label="Dự kiến bắt đầu">
                  <Input
                    type="datetime-local"
                    value={confirmStartAt}
                    onChange={(event) => setConfirmStartAt(event.target.value)}
                  />
                </Field>
                <Field label="Dự kiến hoàn tất">
                  <Input
                    type="datetime-local"
                    value={confirmCompletionAt}
                    onChange={(event) => setConfirmCompletionAt(event.target.value)}
                  />
                </Field>
                <Field label="Lý do / ghi chú ngắn">
                  <Input
                    value={confirmReason}
                    onChange={(event) => setConfirmReason(event.target.value)}
                    placeholder="Không bắt buộc"
                  />
                </Field>
                <Field label="Ghi chú cố vấn" className="sm:col-span-2">
                  <Textarea
                    value={confirmNotes}
                    onChange={(event) => setConfirmNotes(event.target.value)}
                    placeholder="Thông tin thêm cho Sales/khách"
                  />
                </Field>
              </div>
              <Button className="mt-3" disabled={pending} onClick={submitConfirm}>
                Xác nhận yêu cầu
              </Button>
            </div>

            <div className="border-t border-line pt-4">
              <p className="mb-2 text-[12px] font-bold text-ink">Yêu cầu chỉnh sửa hoặc từ chối</p>
              <div className="grid gap-3">
                <Field label="Lý do" required>
                  <Textarea
                    value={decisionReason}
                    onChange={(event) => setDecisionReason(event.target.value)}
                    placeholder="Bắt buộc khi yêu cầu chỉnh sửa hoặc từ chối"
                  />
                </Field>
                <Field label="Ghi chú cố vấn">
                  <Input
                    value={decisionNotes}
                    onChange={(event) => setDecisionNotes(event.target.value)}
                    placeholder="Không bắt buộc (kèm ghi chú chỉnh sửa/từ chối)"
                  />
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="outline" disabled={pending} onClick={() => submitDecision('revision')}>
                  Yêu cầu chỉnh sửa
                </Button>
                <Button variant="outline" disabled={pending} onClick={() => submitDecision('reject')}>
                  Từ chối yêu cầu
                </Button>
              </div>
            </div>

            {canUpdateScheduleOrShortage ? (
              <div className="border-t border-line pt-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-bold text-ink">Cập nhật dời lịch & thiếu phụ kiện</p>
                    <p className="text-[10.5px] text-muted">
                      Chỉ áp dụng khi đơn đã CONFIRMED. Gửi danh sách thiếu để chuyển WAITING_PARTS; gỡ thiếu khi hàng về đủ.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShortageRows((rows) => [...rows, emptyShortageRow()])}
                  >
                    <Plus size={13} /> Thêm dòng thiếu hàng
                  </Button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Dự kiến bắt đầu mới">
                    <Input
                      type="datetime-local"
                      value={scheduleStartAt}
                      onChange={(event) => setScheduleStartAt(event.target.value)}
                    />
                  </Field>
                  <Field label="Dự kiến hoàn tất mới">
                    <Input
                      type="datetime-local"
                      value={scheduleCompletionAt}
                      onChange={(event) => setScheduleCompletionAt(event.target.value)}
                    />
                  </Field>
                  <Field label="ETA phụ kiện chung">
                    <Input
                      type="datetime-local"
                      value={schedulePartsEta}
                      onChange={(event) => setSchedulePartsEta(event.target.value)}
                    />
                  </Field>
                  <Field label="Lý do dời lịch / thiếu hàng">
                    <Input
                      value={scheduleReason}
                      onChange={(event) => setScheduleReason(event.target.value)}
                      placeholder="VD: Thiếu mã phim cách nhiệt, dự kiến về sau 2 ngày"
                    />
                  </Field>
                </div>

                {shortageRows.length > 0 ? (
                  <div className="mt-3 flex flex-col gap-2">
                    {shortageRows.map((row, index) => (
                      <div
                        key={index}
                        className="grid gap-2 rounded-xl border border-line bg-mist/40 p-3 sm:grid-cols-[1fr_1fr_90px_180px_auto]"
                      >
                        <Field label="Mã phụ tùng" required>
                          <Input
                            value={row.partNumber}
                            placeholder="VD: ACC-FILM-3M"
                            className="font-mono"
                            onChange={(event) =>
                              setShortageRows((rows) =>
                                rows.map((item, i) =>
                                  i === index ? { ...item, partNumber: event.target.value } : item,
                                ),
                              )
                            }
                          />
                        </Field>
                        <Field label="Tên phụ tùng">
                          <Input
                            value={row.partName}
                            placeholder="Tuỳ chọn (BE tự lấy theo đơn)"
                            onChange={(event) =>
                              setShortageRows((rows) =>
                                rows.map((item, i) =>
                                  i === index ? { ...item, partName: event.target.value } : item,
                                ),
                              )
                            }
                          />
                        </Field>
                        <Field label="SL thiếu" required>
                          <Input
                            type="number"
                            min={1}
                            step={1}
                            value={row.missingQuantity}
                            onChange={(event) =>
                              setShortageRows((rows) =>
                                rows.map((item, i) =>
                                  i === index ? { ...item, missingQuantity: event.target.value } : item,
                                ),
                              )
                            }
                          />
                        </Field>
                        <Field label="ETA dòng">
                          <Input
                            type="datetime-local"
                            value={row.eta}
                            onChange={(event) =>
                              setShortageRows((rows) =>
                                rows.map((item, i) => (i === index ? { ...item, eta: event.target.value } : item)),
                              )
                            }
                          />
                        </Field>
                        <div className="flex items-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Xóa dòng thiếu hàng ${index + 1}`}
                            onClick={() => setShortageRows((rows) => rows.filter((_, i) => i !== index))}
                          >
                            <Trash2 size={14} className="text-red-600" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" disabled={pending} onClick={submitScheduleOrShortage}>
                    Lưu lịch / báo thiếu hàng
                  </Button>
                  {hasActiveShortage ? (
                    <Button type="button" variant="outline" disabled={pending} onClick={clearShortage}>
                      Gỡ thiếu hàng (hàng về đủ)
                    </Button>
                  ) : null}
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
                  Khi hàng về đủ: (1) Bấm <strong>Gỡ thiếu hàng</strong> → (2) Nếu Job Card đang{' '}
                  <code className="font-mono">WAITING_PARTS</code>, chuyển về{' '}
                  <code className="font-mono">IN_PROGRESS</code> trên Job Card/Kanban → (3) Bấm{' '}
                  <strong>Đồng bộ thực hiện</strong> bên dưới để BE tự giữ phụ tùng lại.
                </p>
              </div>
            ) : null}

            <div className="border-t border-line pt-4">
              <p className="mb-2 text-[12px] font-bold text-ink">Đồng bộ thực hiện</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field label="Job Card ID" className="flex-1" required>
                  <Input
                    value={syncJobCardId}
                    onChange={(event) => setSyncJobCardId(event.target.value)}
                    placeholder={snapshot.jobCardId ?? 'UUID Job Card thực hiện phụ kiện'}
                    className="font-mono"
                  />
                </Field>
                <Button variant="outline" disabled={pending} onClick={submitSync}>
                  Đồng bộ thực hiện
                </Button>
              </div>
            </div>

            {snapshot.cancellation?.outcome === 'CANCELLATION_PENDING_WORKSHOP' ? (
              <div className="border-t border-line pt-4">
                <p className="mb-1 text-[12px] font-bold text-ink">Đối soát hủy đang chờ</p>
                <p className="mb-2 text-[10.5px] leading-relaxed text-muted">
                  Yêu cầu đang chờ xưởng đối soát hủy (CANCELLATION_PENDING_WORKSHOP). BE kiểm trạng thái thực hiện/giữ
                  phụ tùng để trả CANCELLED hoặc REJECTED_BY_WORKSHOP (hoặc giữ chờ nếu còn phần đã xuất).
                </p>
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() => actionMutation.mutate({ id: snapshot.salesRequestId, kind: 'reconcile' })}
                >
                  Đối soát hủy
                </Button>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {snapshot && canCancel ? (
        <Card>
          <CardHead
            title="Hủy yêu cầu phụ kiện"
            sub="Thao tác Sales gửi sang xưởng; BE yêu cầu Idempotency-Key dạng UUID và đúng requestVersion hiện tại."
          />
          <div className="flex flex-col gap-3 p-4">
            <Field label="Lý do hủy">
              <Textarea
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="Không bắt buộc"
              />
            </Field>
            <div>
              <Button variant="outline" disabled={pending} onClick={submitCancel}>
                Hủy yêu cầu
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      <Modal
        open={vehicleModalOpen}
        onClose={() => {
          if (createVehicleMutation.isPending) return;
          setVehicleModalOpen(false);
        }}
        title="Tạo hồ sơ xe mới trong xưởng"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={createVehicleMutation.isPending}
              onClick={() => setVehicleModalOpen(false)}
            >
              Đóng
            </Button>
            <Button
              type="submit"
              form="pre-delivery-create-vehicle-form"
              disabled={createVehicleMutation.isPending}
            >
              {createVehicleMutation.isPending ? 'Đang tạo…' : 'Lưu hồ sơ xe'}
            </Button>
          </>
        }
      >
        <form id="pre-delivery-create-vehicle-form" className="grid gap-3" onSubmit={submitCreateVehicle}>
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
            Dùng cho xe mới chưa bàn giao từ Sales cần mở Job Card lắp phụ kiện. <strong>customerId</strong> bắt buộc
            là đúng <code className="font-mono">identityUserId</code> của khách mua bên Sales (lệch hoặc trống sẽ lỗi{' '}
            <code className="font-mono">CONFLICT_OWNERSHIP_DIFF</code> khi đồng bộ bàn giao).
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Số khung (VIN)" required>
              <Input
                value={vehicleForm.vin}
                maxLength={17}
                placeholder="17 ký tự VIN"
                className="font-mono uppercase"
                onChange={(event) => setVehicleForm((f) => ({ ...f, vin: event.target.value }))}
              />
            </Field>
            <Field label="customerId (identityUserId Sales)" required>
              <Input
                value={vehicleForm.customerId}
                placeholder="UUID tài khoản khách hàng"
                className="font-mono"
                onChange={(event) => setVehicleForm((f) => ({ ...f, customerId: event.target.value }))}
              />
            </Field>
            <Field label="Biển số tạm (<= 16 ký tự)" required>
              <Input
                value={vehicleForm.licensePlate}
                maxLength={16}
                placeholder="VD: TAM-00123"
                onChange={(event) => setVehicleForm((f) => ({ ...f, licensePlate: event.target.value }))}
              />
            </Field>
            <Field label="Số điện thoại khách (<= 20 ký tự)">
              <Input
                value={vehicleForm.customerPhone}
                maxLength={20}
                placeholder="VD: 0901234567"
                onChange={(event) => setVehicleForm((f) => ({ ...f, customerPhone: event.target.value }))}
              />
            </Field>
            <Field label="Hãng xe" required>
              <Input
                value={vehicleForm.brand}
                placeholder="Toyota"
                onChange={(event) => setVehicleForm((f) => ({ ...f, brand: event.target.value }))}
              />
            </Field>
            <Field label="Dòng xe" required>
              <Input
                value={vehicleForm.model}
                placeholder="VD: Camry 2.5Q"
                onChange={(event) => setVehicleForm((f) => ({ ...f, model: event.target.value }))}
              />
            </Field>
            <Field label="Năm sản xuất" required>
              <Input
                type="number"
                value={vehicleForm.productionYear}
                onChange={(event) => setVehicleForm((f) => ({ ...f, productionYear: event.target.value }))}
              />
            </Field>
            <Field label="Số km hiện tại (xe mới = 0)" required>
              <Input
                type="number"
                min={0}
                value={vehicleForm.currentMileage}
                onChange={(event) => setVehicleForm((f) => ({ ...f, currentMileage: event.target.value }))}
              />
            </Field>
            <Field label="Tên khách hàng">
              <Input
                value={vehicleForm.customerName}
                placeholder="Họ và tên khách mua"
                onChange={(event) => setVehicleForm((f) => ({ ...f, customerName: event.target.value }))}
              />
            </Field>
            <Field label="Mã dòng xe (modelCode)">
              <Input
                value={vehicleForm.modelCode}
                placeholder="VD: CAMRY, VIOS, HILUX"
                onChange={(event) => setVehicleForm((f) => ({ ...f, modelCode: event.target.value }))}
              />
            </Field>
          </div>
          {vehicleError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
              {vehicleError}
            </p>
          ) : null}
        </form>
      </Modal>

      <p className="text-[10.5px] leading-relaxed text-muted">
        Xưởng xử lý: SERVICE_ADVISOR, FOREMAN_QC, SERVICE_MANAGER, ADMIN, SYSTEM_ADMIN, GENERAL_MANAGER, MANAGER, GM.
        Sales hủy: CAR_SALES_STAFF, SALES_MANAGER. Xung đột phiên bản trả REQUEST_VERSION_CONFLICT; lệnh sửa/xác
        nhận sai trạng thái hoặc lệch Job Card/VIN bị BE chặn theo mã lỗi tương ứng.
      </p>
    </div>
  );
}
