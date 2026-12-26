import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackageCheck, Plus } from 'lucide-react';
import {
  createStaffWarrantyReturnedPart,
  createStaffWarrantyReturnedPartForClaim,
  describeWorkshopError,
  listStaffWarrantyReturnedParts,
  listStaffWarrantyReturnedPartsByClaim,
  updateStaffWarrantyReturnedPartStatus,
  type StaffWarrantyReturnedPart,
  type StaffWarrantyReturnedPartStatus,
} from '@mekong/api-client';
import { Badge, Button, Field, Input, Modal, Select, Textarea } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';

const STATUS_LABELS: Record<string, string> = {
  PENDING_RETURN: 'Chờ thu hồi',
  RECEIVED_AT_WAREHOUSE: 'Đã nhận tại kho',
  SHIPPED_TO_OEM: 'Đã gửi hãng',
  SCRAPPED: 'Đã hủy bỏ',
};

const STATUS_TONE: Record<string, 'neutral' | 'brand' | 'success' | 'warn' | 'danger'> = {
  PENDING_RETURN: 'warn',
  RECEIVED_AT_WAREHOUSE: 'brand',
  SHIPPED_TO_OEM: 'success',
  SCRAPPED: 'neutral',
};

const NEXT_STATUSES: Record<string, StaffWarrantyReturnedPartStatus[]> = {
  PENDING_RETURN: ['RECEIVED_AT_WAREHOUSE', 'SHIPPED_TO_OEM', 'SCRAPPED'],
  RECEIVED_AT_WAREHOUSE: ['SHIPPED_TO_OEM', 'SCRAPPED'],
};

const EMPTY_PART_FORM = {
  partNumber: '',
  partName: '',
  quantity: '1',
  trackingNumber: '',
  note: '',
};

export interface ReturnedPartsPanelProps {
  claimId?: number;
  jobCardId?: string;
  canManage: boolean;
  onNotify?: (message: string) => void;
}

export function ReturnedPartsPanel({ claimId, jobCardId, canManage, onNotify }: ReturnedPartsPanelProps) {
  const queryClient = useQueryClient();
  const queryKey =
    claimId != null
      ? ['staff-warranty-returned-parts', 'claim', claimId]
      : ['staff-warranty-returned-parts', 'job', jobCardId ?? ''];
  const partsQuery = useQuery({
    queryKey,
    queryFn: () =>
      claimId != null
        ? listStaffWarrantyReturnedPartsByClaim(claimId)
        : listStaffWarrantyReturnedParts({ jobCardId }),
    enabled: canManage && (claimId != null || Boolean(jobCardId)),
    retry: false,
    staleTime: 15_000,
  });
  const parts = partsQuery.data ?? [];
  const [slowLoading, setSlowLoading] = useState(false);

  useEffect(() => {
    if (!partsQuery.isPending) {
      setSlowLoading(false);
      return;
    }
    setSlowLoading(false);
    const timer = setTimeout(() => setSlowLoading(true), 8000);
    return () => clearTimeout(timer);
  }, [claimId, jobCardId, partsQuery.isPending]);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_PART_FORM);
  const [editingPart, setEditingPart] = useState<StaffWarrantyReturnedPart | null>(null);
  const [editForm, setEditForm] = useState({ returnStatus: '', trackingNumber: '', note: '' });
  const [localError, setLocalError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: () => {
      const quantity = Number(form.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error('Số lượng phụ tùng thu hồi phải là số nguyên lớn hơn 0.');
      }
      const payload = {
        partNumber: form.partNumber.trim(),
        partName: form.partName.trim(),
        quantity,
        ...(jobCardId ? { jobCardId } : {}),
        ...(form.trackingNumber.trim() ? { trackingNumber: form.trackingNumber.trim() } : {}),
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
      };
      return claimId != null
        ? createStaffWarrantyReturnedPartForClaim(claimId, payload)
        : createStaffWarrantyReturnedPart(payload);
    },
    onSuccess: (part) => {
      void queryClient.invalidateQueries({ queryKey });
      setCreateOpen(false);
      setForm(EMPTY_PART_FORM);
      setLocalError(null);
      onNotify?.(`Đã thêm phụ tùng thu hồi ${part.partNumber}.`);
    },
    onError: (mutationError) => {
      setLocalError(
        describeWorkshopError(mutationError, 'Không thêm được phụ tùng thu hồi. Kiểm tra lại thông tin.'),
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editingPart) throw new Error('Chưa chọn phụ tùng thu hồi.');
      return updateStaffWarrantyReturnedPartStatus(editingPart.id, {
        returnStatus: editForm.returnStatus,
        ...(editForm.trackingNumber.trim() ? { trackingNumber: editForm.trackingNumber.trim() } : {}),
        ...(editForm.note.trim() ? { note: editForm.note.trim() } : {}),
      });
    },
    onSuccess: (part) => {
      void queryClient.invalidateQueries({ queryKey });
      setEditingPart(null);
      setLocalError(null);
      onNotify?.(`Phụ tùng ${part.partNumber} → ${STATUS_LABELS[part.returnStatus] ?? part.returnStatus}.`);
    },
    onError: (mutationError) => {
      setLocalError(
        describeWorkshopError(mutationError, 'Không cập nhật được trạng thái phụ tùng thu hồi.'),
      );
    },
  });

  const openEdit = (part: StaffWarrantyReturnedPart) => {
    const next = NEXT_STATUSES[part.returnStatus]?.[0] ?? '';
    setEditingPart(part);
    setEditForm({ returnStatus: next, trackingNumber: part.trackingNumber ?? '', note: '' });
    setLocalError(null);
  };

  const submitCreate = () => {
    if (!form.partNumber.trim() || !form.partName.trim()) {
      setLocalError('Cần nhập mã và tên phụ tùng thu hồi.');
      return;
    }
    setLocalError(null);
    createMutation.mutate();
  };

  const submitUpdate = () => {
    if (!editingPart || !editForm.returnStatus) {
      setLocalError('Cần chọn trạng thái mới cho phụ tùng thu hồi.');
      return;
    }
    setLocalError(null);
    updateMutation.mutate();
  };

  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PackageCheck size={15} className="text-ink" />
          <p className="text-[11.5px] font-bold text-ink">Phụ tùng thu hồi bảo hành</p>
          <Badge tone="neutral">{canManage ? parts.length : '—'}</Badge>
        </div>
        {canManage ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setLocalError(null);
              setCreateOpen(true);
            }}
          >
            <Plus size={13} /> Thêm phụ tùng thu hồi
          </Button>
        ) : (
          <span className="text-[10.5px] text-muted">Chỉ chuyên viên bảo hành/quản đốc/quản lý được cập nhật.</span>
        )}
      </div>

      {localError && !createOpen && !editingPart ? (
        <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
          {localError}
        </p>
      ) : null}

      {!canManage ? (
        <p className="mt-3 text-[11px] text-muted">
          Chỉ chuyên viên bảo hành/quản đốc/quản lý được xem và cập nhật phụ tùng thu hồi.
        </p>
      ) : partsQuery.isPending ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="text-[11px] text-muted">
            {slowLoading ? 'Tải phụ tùng thu hồi quá lâu…' : 'Đang tải phụ tùng thu hồi…'}
          </p>
          {slowLoading ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void partsQuery.refetch()}
            >
              Thử lại
            </Button>
          ) : null}
        </div>
      ) : partsQuery.isError ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p role="alert" className="text-[11px] text-red-600">
            {describeWorkshopError(partsQuery.error, 'Không tải được phụ tùng thu hồi.')}
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={partsQuery.isFetching}
            onClick={() => void partsQuery.refetch()}
          >
            {partsQuery.isFetching ? 'Đang thử lại…' : 'Thử lại'}
          </Button>
        </div>
      ) : parts.length === 0 ? (
        <p className="mt-3 text-[11px] text-muted">Chưa ghi nhận phụ tùng thu hồi.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {parts.map((part) => {
            const nextStatuses = NEXT_STATUSES[part.returnStatus] ?? [];
            return (
              <div key={part.id} className="rounded-lg border border-line/80 bg-mist/30 p-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-bold text-ink">
                      <span className="font-mono">{part.partNumber}</span> · {part.partName} × {part.quantity}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-muted">
                      {part.trackingNumber ? `Vận đơn ${part.trackingNumber}` : 'Chưa có vận đơn'}
                      {part.note ? ` · ${part.note}` : ''}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {part.handledBy ? `Xử lý bởi ${part.handledBy}` : ''}
                      {part.updatedAt ? ` · ${formatDateTime(part.updatedAt)}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone={STATUS_TONE[part.returnStatus] ?? 'neutral'}>
                      {STATUS_LABELS[part.returnStatus] ?? part.returnStatus}
                    </Badge>
                    {canManage && nextStatuses.length > 0 ? (
                      <Button size="sm" variant="outline" onClick={() => openEdit(part)}>
                        Cập nhật trạng thái
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => {
          if (createMutation.isPending) return;
          setCreateOpen(false);
          setLocalError(null);
        }}
        title="Thêm phụ tùng thu hồi bảo hành"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setCreateOpen(false);
                setLocalError(null);
              }}
              disabled={createMutation.isPending}
            >
              Hủy
            </Button>
            <Button onClick={submitCreate} disabled={createMutation.isPending}>
              Lưu phụ tùng
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label="Mã phụ tùng" required>
            <Input
              value={form.partNumber}
              onChange={(event) => setForm({ ...form, partNumber: event.target.value })}
              placeholder="Ví dụ 1A0-18-110"
              maxLength={64}
              className="font-mono"
            />
          </Field>
          <Field label="Tên phụ tùng" required>
            <Input
              value={form.partName}
              onChange={(event) => setForm({ ...form, partName: event.target.value })}
              placeholder="Tên phụ tùng thu hồi"
              maxLength={255}
            />
          </Field>
          <Field label="Số lượng" required>
            <Input
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
              inputMode="numeric"
              type="number"
              min={1}
            />
          </Field>
          <Field label="Số vận đơn">
            <Input
              value={form.trackingNumber}
              onChange={(event) => setForm({ ...form, trackingNumber: event.target.value })}
              placeholder="Không bắt buộc"
              maxLength={120}
            />
          </Field>
          <Field label="Ghi chú">
            <Textarea
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              placeholder="Không bắt buộc"
              maxLength={1000}
            />
          </Field>
          {localError ? (
            <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
              {localError}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(editingPart)}
        onClose={() => {
          if (updateMutation.isPending) return;
          setEditingPart(null);
          setLocalError(null);
        }}
        title={
          editingPart
            ? `Cập nhật phụ tùng thu hồi · ${editingPart.partNumber}`
            : 'Cập nhật phụ tùng thu hồi'
        }
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setEditingPart(null);
                setLocalError(null);
              }}
              disabled={updateMutation.isPending}
            >
              Hủy
            </Button>
            <Button onClick={submitUpdate} disabled={updateMutation.isPending}>
              Cập nhật
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label="Trạng thái mới" required>
            <Select
              value={editForm.returnStatus}
              onChange={(event) => setEditForm({ ...editForm, returnStatus: event.target.value })}
            >
              {(NEXT_STATUSES[editingPart?.returnStatus ?? ''] ?? []).map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status] ?? status}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Số vận đơn">
            <Input
              value={editForm.trackingNumber}
              onChange={(event) => setEditForm({ ...editForm, trackingNumber: event.target.value })}
              placeholder="Không bắt buộc"
              maxLength={120}
            />
          </Field>
          <Field label="Ghi chú">
            <Textarea
              value={editForm.note}
              onChange={(event) => setEditForm({ ...editForm, note: event.target.value })}
              placeholder="Không bắt buộc"
              maxLength={1000}
            />
          </Field>
          {localError ? (
            <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
              {localError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
