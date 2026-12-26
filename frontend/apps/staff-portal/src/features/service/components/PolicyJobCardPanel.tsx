import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, ShieldCheck, Trash2 } from 'lucide-react';
import {
  createStaffWarrantyClaimFromJobCard,
  describeWorkshopError,
  issueStaffPolicyParts,
  reserveStaffPolicyParts,
  type StaffPolicyPartsItem,
} from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, CardHead, Field, Input, Modal, Select, Textarea } from '@mekong/ui';
import { ReturnedPartsPanel } from './ReturnedPartsPanel';

const POLICY_PARTS_ROLES = [
  'SERVICE_ADVISOR',
  'FOREMAN_QC',
  'WARRANTY_SPECIALIST',
  'SERVICE_MANAGER',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
];

const FROM_JOB_CARD_ROLES = [
  'SERVICE_ADVISOR',
  'WARRANTY_SPECIALIST',
  'SERVICE_MANAGER',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
];

const CLAIM_READY_STATUSES = ['QC_PASSED', 'PAYMENT_PENDING', 'COMPLETED', 'CLOSED'];

const LOCKED_POLICY_PARTS_STATUSES = ['COMPLETED', 'CLOSED', 'CANCELLED', 'PAYMENT_PENDING'];

const normalizeRole = (role: string) => role.replace(/^ROLE_/i, '').toUpperCase();

interface ItemDraft {
  partNumber: string;
  quantity: string;
}

export interface PolicyJobCardPanelProps {
  jobCardId: string;
  jobStatus: string;
  serviceType?: string | null;
  billingMode?: string | null;
  recallCampaignId?: string | null;
  warrantyClaimId?: number | null;
  onReload: () => void;
  onNotify?: (message: string) => void;
}

export function PolicyJobCardPanel({
  jobCardId,
  jobStatus,
  serviceType,
  billingMode,
  recallCampaignId,
  warrantyClaimId,
  onReload,
  onNotify,
}: PolicyJobCardPanelProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const roles = new Set((user?.roles ?? []).map(normalizeRole));
  const canManagePolicyParts = POLICY_PARTS_ROLES.some((role) => roles.has(role));
  const canCreateClaim = FROM_JOB_CARD_ROLES.some((role) => roles.has(role));
  const defaultClaimType =
    billingMode === 'RECALL_ONLY' ||
    serviceType === 'RECALL_SERVICE' ||
    serviceType === 'RECALL' ||
    recallCampaignId
      ? 'RECALL'
      : 'WARRANTY';
  const canCreateClaimNow = canCreateClaim && CLAIM_READY_STATUSES.includes(jobStatus);
  const partsLocked = LOCKED_POLICY_PARTS_STATUSES.includes(jobStatus);

  const [items, setItems] = useState<ItemDraft[]>([{ partNumber: '', quantity: '1' }]);
  const [notes, setNotes] = useState('');
  const [partsError, setPartsError] = useState<string | null>(null);
  const [partsNotice, setPartsNotice] = useState<string | null>(null);

  const [claimOpen, setClaimOpen] = useState(false);
  const [claimForm, setClaimForm] = useState({
    claimType: defaultClaimType,
    issueDescription: '',
    oemLaborRate: '',
  });
  const [claimError, setClaimError] = useState<string | null>(null);

  const invalidateJob = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card', jobCardId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-card-logs', jobCardId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-job-tasks', jobCardId] });
  };

  const parseItems = (): StaffPolicyPartsItem[] | null => {
    const result: StaffPolicyPartsItem[] = [];
    for (const row of items) {
      const partNumber = row.partNumber.trim();
      if (!partNumber) continue;
      const quantity = Number(row.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        setPartsError(`Số lượng cho mã ${partNumber} phải là số nguyên lớn hơn 0.`);
        setPartsNotice(null);
        return null;
      }
      result.push({ partNumber, quantity });
    }
    return result;
  };

  const policyPartsMutation = useMutation({
    mutationFn: (kind: 'reserve' | 'issue') => {
      const parsed = parseItems();
      if (parsed === null) throw new Error('VALIDATION');
      const payload = {
        ...(parsed.length > 0 ? { items: parsed } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };
      return kind === 'reserve'
        ? reserveStaffPolicyParts(jobCardId, payload)
        : issueStaffPolicyParts(jobCardId, payload);
    },
    onSuccess: (_data, kind) => {
      setPartsError(null);
      const message =
        kind === 'reserve'
          ? 'Đã giữ chỗ phụ tùng chính sách cho Job Card.'
          : 'Đã xuất kho phụ tùng chính sách cho Job Card.';
      setPartsNotice(message);
      onNotify?.(message);
      invalidateJob();
      onReload();
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error && mutationError.message === 'VALIDATION') return;
      setPartsNotice(null);
      setPartsError(
        describeWorkshopError(mutationError, 'Không thực hiện được thao tác phụ tùng chính sách.'),
      );
    },
  });

  const claimMutation = useMutation({
    mutationFn: () => {
      let oemLaborRate: number | undefined;
      const rawRate = claimForm.oemLaborRate.trim().replace(/,/g, '');
      if (rawRate) {
        const parsed = Number(rawRate);
        if (!Number.isFinite(parsed)) {
          throw new Error('Đơn giá công OEM không hợp lệ.');
        }
        oemLaborRate = parsed;
      }
      return createStaffWarrantyClaimFromJobCard(jobCardId, {
        ...(claimForm.claimType ? { claimType: claimForm.claimType } : {}),
        ...(claimForm.issueDescription.trim() ? { issueDescription: claimForm.issueDescription.trim() } : {}),
        ...(oemLaborRate != null ? { oemLaborRate } : {}),
      });
    },
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims'] });
      setClaimOpen(false);
      setClaimError(null);
      setClaimForm({ claimType: defaultClaimType, issueDescription: '', oemLaborRate: '' });
      onNotify?.(`Đã lập hồ sơ claim #${claim.id} từ Job Card.`);
      invalidateJob();
      onReload();
    },
    onError: (mutationError) => {
      if (
        mutationError instanceof Error &&
        mutationError.message === 'Đơn giá công OEM không hợp lệ.'
      ) {
        setClaimError(mutationError.message);
        return;
      }
      setClaimError(describeWorkshopError(mutationError, 'Không lập được hồ sơ claim từ Job Card.'));
    },
  });

  const addItemRow = () => {
    setItems((rows) => [...rows, { partNumber: '', quantity: '1' }]);
  };

  const updateItemRow = (index: number, patch: Partial<ItemDraft>) => {
    setItems((rows) => rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  };

  const removeItemRow = (index: number) => {
    setItems((rows) => (rows.length <= 1 ? [{ partNumber: '', quantity: '1' }] : rows.filter((_, i) => i !== index)));
  };

  const policyKind =
    billingMode === 'RECALL_ONLY' || serviceType === 'RECALL_SERVICE'
      ? 'Triệu hồi'
      : billingMode === 'MIXED'
        ? 'Bảo hành / triệu hồi (hỗn hợp)'
        : 'Bảo hành';

  return (
    <Card className="min-w-0">
      <CardHead
        title="Chính sách bảo hành / triệu hồi · Claim & phụ tùng"
        sub="Giữ chỗ/xuất kho phụ tùng chính sách, lập claim từ Job Card sau QC và theo dõi phụ tùng thu hồi."
        action={
          <Badge tone="brand">
            {policyKind}
          </Badge>
        }
      />
      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap gap-2 text-[11px]">
          <Badge tone={warrantyClaimId != null ? 'success' : 'neutral'}>
            {warrantyClaimId != null ? `Claim #${warrantyClaimId}` : 'Chưa gắn claim'}
          </Badge>
          {recallCampaignId ? <Badge tone="danger">Có chiến dịch triệu hồi</Badge> : null}
          <Badge tone={partsLocked ? 'neutral' : 'brand'}>
            {partsLocked ? `Phụ tùng chính sách khoá ở ${jobStatus}` : `Job Card ${jobStatus}`}
          </Badge>
        </div>

        <div className="rounded-xl border border-line p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-ink" />
              <p className="text-[11.5px] font-bold text-ink">Phụ tùng chính sách (giữ chỗ / xuất kho)</p>
            </div>
            {canManagePolicyParts ? (
              <Button size="sm" variant="outline" onClick={addItemRow} disabled={partsLocked}>
                <Plus size={13} /> Thêm dòng
              </Button>
            ) : null}
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
            Để trống danh sách với Job Card có chiến dịch triệu hồi để BE tự dùng mã phụ tùng bắt buộc của chiến dịch.
          </p>
          {canManagePolicyParts ? (
            <>
              <div className="mt-3 flex flex-col gap-2">
                {items.map((row, index) => (
                  <div key={index} className="grid gap-2 sm:grid-cols-[1fr_120px_auto]">
                    <Field label={`Mã phụ tùng #${index + 1}`}>
                      <Input
                        value={row.partNumber}
                        onChange={(event) => updateItemRow(index, { partNumber: event.target.value })}
                        placeholder="Mã phụ tùng"
                        disabled={partsLocked}
                        className="font-mono"
                      />
                    </Field>
                    <Field label="Số lượng">
                      <Input
                        value={row.quantity}
                        onChange={(event) => updateItemRow(index, { quantity: event.target.value })}
                        type="number"
                        min={1}
                        disabled={partsLocked}
                      />
                    </Field>
                    <div className="flex items-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => removeItemRow(index)}
                        disabled={partsLocked}
                        aria-label={`Xóa dòng phụ tùng ${index + 1}`}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <Field label="Ghi chú phụ tùng chính sách" className="mt-3">
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Không bắt buộc"
                  disabled={partsLocked}
                />
              </Field>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={partsLocked || policyPartsMutation.isPending}
                  onClick={() => policyPartsMutation.mutate('reserve')}
                >
                  Giữ chỗ phụ tùng chính sách
                </Button>
                <Button
                  variant="outline"
                  disabled={partsLocked || policyPartsMutation.isPending}
                  onClick={() => policyPartsMutation.mutate('issue')}
                >
                  Xuất kho phụ tùng chính sách
                </Button>
              </div>
              {partsLocked ? (
                <p className="mt-2 text-[10.5px] font-semibold text-amber-700">
                  Job Card đang ở trạng thái {jobStatus} nên BE không cho thao tác phụ tùng chính sách.
                </p>
              ) : null}
              {partsNotice ? (
                <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                  {partsNotice}
                </p>
              ) : null}
              {partsError ? (
                <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
                  {partsError}
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-2 text-[10.5px] text-muted">
              Chỉ cố vấn dịch vụ, quản đốc, chuyên viên bảo hành hoặc quản lý được thao tác phụ tùng chính sách.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-line p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11.5px] font-bold text-ink">Lập claim từ Job Card</p>
              <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
                BE tính tiền công/phụ tùng chính sách và tổng đề nghị; chỉ áp dụng khi Job Card đã QC đạt, chờ thanh toán,
                hoàn tất hoặc đã đóng.
              </p>
            </div>
            {canCreateClaim ? (
              <Button
                size="sm"
                variant="outline"
                disabled={!canCreateClaimNow}
                onClick={() => {
                  setClaimError(null);
                  setClaimForm({ claimType: defaultClaimType, issueDescription: '', oemLaborRate: '' });
                  setClaimOpen(true);
                }}
              >
                Lập claim từ Job Card
              </Button>
            ) : (
              <span className="text-[10.5px] text-muted">Vai trò hiện tại không được lập claim từ Job Card.</span>
            )}
          </div>
          {canCreateClaim && !canCreateClaimNow ? (
            <p className="mt-2 text-[10.5px] font-semibold text-muted">
              Chờ Job Card chuyển sang QC_PASSED/PAYMENT_PENDING/COMPLETED/CLOSED để lập claim.
            </p>
          ) : null}
        </div>

        <ReturnedPartsPanel
          key={jobCardId}
          jobCardId={jobCardId}
          canManage={canManagePolicyParts}
          onNotify={onNotify}
        />
      </div>

      <Modal
        open={claimOpen}
        onClose={() => {
          if (claimMutation.isPending) return;
          setClaimOpen(false);
          setClaimError(null);
        }}
        title="Lập hồ sơ claim từ Job Card"
        footer={
          <>
            <Button variant="outline" onClick={() => setClaimOpen(false)} disabled={claimMutation.isPending}>
              Hủy
            </Button>
            <Button onClick={() => claimMutation.mutate()} disabled={claimMutation.isPending}>
              Tạo claim
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label="Loại claim" required hint="WARRANTY hoặc RECALL; BE kiểm ngữ cảnh chính sách của Job Card.">
            <Select
              value={claimForm.claimType}
              onChange={(event) => setClaimForm({ ...claimForm, claimType: event.target.value })}
            >
              <option value="WARRANTY">WARRANTY — Bảo hành</option>
              <option value="RECALL">RECALL — Triệu hồi</option>
            </Select>
          </Field>
          <Field label="Nội dung lỗi">
            <Textarea
              value={claimForm.issueDescription}
              onChange={(event) => setClaimForm({ ...claimForm, issueDescription: event.target.value })}
              placeholder="Không bắt buộc; mặc định BE lấy theo Job Card/chính sách."
            />
          </Field>
          <Field label="Đơn giá công OEM (VND/giờ)" hint="Không bắt buộc; bỏ trống để BE tự tính theo chính sách.">
            <Input
              value={claimForm.oemLaborRate}
              onChange={(event) => setClaimForm({ ...claimForm, oemLaborRate: event.target.value })}
              placeholder="Ví dụ 300000"
              inputMode="decimal"
            />
          </Field>
          {claimError ? (
            <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
              {claimError}
            </p>
          ) : null}
          <p className="text-[10.5px] leading-relaxed text-muted">
            Claim mới ở trạng thái SUBMITTED; hệ thống không cho tạo trùng claim cùng loại đang xử lý cho cùng Job Card.
          </p>
        </div>
      </Modal>
    </Card>
  );
}
