import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, RefreshCw, Search } from 'lucide-react';
import {
  cancelStaffPreDeliveryAccessory,
  confirmStaffPreDeliveryAccessory,
  describeWorkshopError,
  evaluateStaffPreDeliveryPricing,
  getStaffPreDeliveryAccessory,
  reconcileStaffPreDeliveryCancellation,
  rejectStaffPreDeliveryAccessory,
  requestRevisionStaffPreDeliveryAccessory,
  syncStaffPreDeliveryExecution,
  type StaffPreDeliveryAccessoryConfirmPayload,
  type StaffPreDeliveryAccessoryDecisionPayload,
  type StaffPreDeliveryAccessorySnapshot,
} from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, CardHead, Field, Input, PageHeader, Textarea } from '@mekong/ui';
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
const SALES_CANCEL_ROLES = ['CAR_SALES_STAFF', 'SALES_MANAGER'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
);

const ACTION_DONE_LABEL: Record<ActionInput['kind'], string> = {
  evaluate: 'Đã tính lại giá phụ kiện.',
  confirm: 'Đã xác nhận yêu cầu phụ kiện.',
  revision: 'Đã gửi yêu cầu Sales chỉnh sửa phụ kiện.',
  reject: 'Đã từ chối yêu cầu phụ kiện.',
  sync: 'Đã đồng bộ thực hiện phụ kiện.',
  cancel: 'Đã hủy yêu cầu phụ kiện.',
  reconcile: 'Đã đối soát hủy yêu cầu phụ kiện.',
};

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line p-2.5">
      <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-0.5 text-[11.5px] font-bold break-all text-ink">{value}</p>
    </div>
  );
}

function SnapshotDetails({ snapshot }: { snapshot: StaffPreDeliveryAccessorySnapshot }) {
  const confirmation = snapshot.confirmation;
  const pricing = snapshot.sourcedPricing;
  const cancellation = snapshot.cancellation;
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap gap-2">
        <Badge tone={confirmation?.status ? 'brand' : 'neutral'}>
          Xác nhận: {confirmation?.status ?? '—'}
        </Badge>
        <Badge tone={snapshot.executionStatus ? 'brand' : 'neutral'}>
          Thực hiện: {snapshot.executionStatus ?? '—'}
        </Badge>
        <Badge tone={snapshot.qcStatus ? 'success' : 'neutral'}>QC: {snapshot.qcStatus ?? '—'}</Badge>
        {cancellation ? <Badge tone="danger">Hủy: {cancellation.outcome ?? '—'}</Badge> : null}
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
    </div>
  );
}

export function PreDeliveryAccessoriesPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const roleSet = new Set((user?.roles ?? []).map(normalizeRole));
  const canWorkshopAction = WORKSHOP_ACTION_ROLES.some((role) => roleSet.has(role));
  const canCancel = SALES_CANCEL_ROLES.some((role) => roleSet.has(role));

  const [lookupInput, setLookupInput] = useState('');
  const [activeId, setActiveId] = useState('');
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

  const snapshotQuery = useQuery({
    queryKey: ['staff-pre-delivery-accessory', activeId],
    queryFn: () => getStaffPreDeliveryAccessory(activeId),
    enabled: Boolean(activeId),
    retry: false,
  });
  const snapshot = snapshotQuery.data;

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
      }
    },
    onSuccess: (next, input) => {
      setError(null);
      setFlash(ACTION_DONE_LABEL[input.kind]);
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

  const pending = actionMutation.isPending;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Phụ kiện trước bàn giao"
        title="Phụ kiện trước giao xe"
        sub="Tra cứu yêu cầu phụ kiện từ Sales theo UUID, tính giá và xác nhận phương án thực hiện tại xưởng."
        actions={
          <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
            {activeId ? `Đang xem ${activeId.slice(0, 8)}…` : 'Chưa chọn yêu cầu'}
          </Badge>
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
            <SnapshotDetails snapshot={snapshot} />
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

      <p className="text-[10.5px] leading-relaxed text-muted">
        Xưởng xử lý: SERVICE_ADVISOR, FOREMAN_QC, SERVICE_MANAGER, ADMIN, SYSTEM_ADMIN, GENERAL_MANAGER, MANAGER, GM.
        Sales hủy: CAR_SALES_STAFF, SALES_MANAGER. Xung đột phiên bản trả REQUEST_VERSION_CONFLICT; lệnh sửa/xác
        nhận sai trạng thái hoặc lệch Job Card/VIN bị BE chặn theo mã lỗi tương ứng.
      </p>
    </div>
  );
}
