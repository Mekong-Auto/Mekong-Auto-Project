import { DropdownSelect } from '../../../shared/components/dropdown-select';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, ClipboardCheck, ShieldCheck, Wrench } from 'lucide-react';
import {
  createStaffJobTask,
  createStaffWarrantyClaim,
  describeWorkshopError,
  type StaffJobTask,
  type StaffRecallCampaign,
  type StaffVehicleProfile,
  type StaffWarrantyClaim,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, Field, Input, formatDate, formatDateTime } from '@mekong/ui';
import { cn } from '@mekong/ui';
import { statusOf } from '../../../shared/lib/status';
import type { FlowMeta } from '../workflow/reception-flow';
import {
  VERIFY_BRANCH_LABEL,
  branchTasksOf,
  evaluateWarrantyPolicy,
  findOpenWarrantyClaim,
  orderedRecallCampaigns,
  recallCampaignName,
  recallLaborHours,
  recallRemedyLabel,
  recallTaskName,
  warrantyTaskName,
  type VerifyBranch,
} from '../workflow/warranty-recall';

export interface WarrantyRecallPanelProps {
  jobCardId: string;
  tasks: StaffJobTask[];
  meta: FlowMeta;
  vehicle?: StaffVehicleProfile;
  recallCampaigns: StaffRecallCampaign[];
  claims: StaffWarrantyClaim[];
  recallLoading?: boolean;
  claimsLoading?: boolean;
  symptoms?: string;
  disabled?: boolean;
  onReload: () => void;
  onNotify?: (message: string) => void;
  onPatchMeta: (patch: Partial<FlowMeta>) => Promise<void>;
}

/**
 * Thẻ xác minh theo chính sách bảo hành / triệu hồi trên Job Card.
 *
 * - Triệu hồi: đối chiếu VIN với chiến dịch, tạo hạng mục RECALL 0đ theo biện pháp của chiến dịch.
 * - Bảo hành: đọc hạn bảo hành/km từ hồ sơ xe, tạo claim và hạng mục 0đ.
 * - Phát sinh ngoài chính sách bật cờ để mở lại bước báo giá/duyệt/quyết toán.
 */
export function WarrantyRecallPanel(props: WarrantyRecallPanelProps) {
  const {
    jobCardId,
    tasks,
    meta,
    vehicle,
    recallCampaigns,
    claims,
    recallLoading,
    claimsLoading,
    symptoms,
    disabled,
    onReload,
    onNotify,
    onPatchMeta,
  } = props;
  const campaigns = orderedRecallCampaigns(recallCampaigns);
  const policy = evaluateWarrantyPolicy(vehicle);
  const openClaim = claims.find((claim) => claim.id === meta.warrantyClaimId) ?? findOpenWarrantyClaim(claims);
  const [campaignId, setCampaignId] = useState(meta.recallCampaignId ?? campaigns[0]?.id ?? '');
  const [warrantyItem, setWarrantyItem] = useState(meta.verifyNote?.trim() || symptoms?.trim() || '');
  const [note, setNote] = useState(meta.verifyNote ?? '');
  const [error, setError] = useState('');
  const selectedCampaign = campaigns.find((campaign) => campaign.id === campaignId) ?? campaigns[0] ?? null;
  const branch = meta.verifyBranch;
  const branchTasks = branch ? branchTasksOf(tasks, branch) : [];
  const branchDone =
    branchTasks.length > 0 && branchTasks.every((task) => task.status === 'FINISHED');

  const applyMutation = useMutation({
    mutationFn: async (target: VerifyBranch) => {
      if (disabled) throw new Error('Phiếu đang khoá — không đổi được nhánh chính sách.');
      const verifiedAt = new Date().toISOString();
      const basePatch: Partial<FlowMeta> = {
        verifyBranch: target,
        verifiedAt,
        verifyNote: note.trim() || undefined,
        customerPayExtras: meta.customerPayExtras === true,
      };

      if (target === 'RECALL') {
        if (!selectedCampaign) {
          throw new Error('VIN chưa thuộc chiến dịch triệu hồi nào — kiểm tra lại danh sách chiến dịch.');
        }
        await onPatchMeta({
          ...basePatch,
          recallCampaignId: selectedCampaign.id,
          recallCampaignName: recallCampaignName(selectedCampaign),
          recallRemedyType: selectedCampaign.remedyType ?? undefined,
          warrantyClaimId: undefined,
          warrantyEndDate: undefined,
        });
        if (branchTasksOf(tasks, 'RECALL').length === 0) {
          await createStaffJobTask(jobCardId, {
            taskName: recallTaskName(selectedCampaign),
            standardLaborHours: recallLaborHours(selectedCampaign),
            hourlyRate: 0,
            taskType: 'RECALL',
            approvalStatus: 'NOT_REQUIRED',
            sourceType: 'ADVISOR_ADDED',
            notes: [
              `Chiến dịch: ${recallCampaignName(selectedCampaign)}`,
              `Biện pháp: ${recallRemedyLabel(selectedCampaign.remedyType)}`,
              selectedCampaign.requiredPartCode ? `Phụ tùng thu hồi: ${selectedCampaign.requiredPartCode}` : '',
              'Thuộc chính sách triệu hồi — không thu tiền khách.',
              note.trim() ? `Ghi chú xác minh: ${note.trim()}` : '',
            ]
              .filter(Boolean)
              .join('\n'),
          });
        }
        return `Đã áp dụng nhánh triệu hồi ${selectedCampaign.campaignCode} — hạng mục 0đ đã sẵn cho quản đốc.`;
      }

      if (policy.state === 'UNKNOWN') {
        throw new Error(policy.reasons[0] ?? 'Hồ sơ xe chưa có hạn bảo hành — không xác minh được.');
      }
      let claim = openClaim;
      if (!claim) {
        claim = await createStaffWarrantyClaim({
          vin: vehicle?.vin ?? '',
          ...(vehicle?.customerName ? { customerName: vehicle.customerName } : {}),
          issueDescription:
            warrantyItem.trim() || symptoms?.trim() || 'Tiếp nhận xử lý theo chính sách bảo hành',
        });
      }
      await onPatchMeta({
        ...basePatch,
        warrantyClaimId: claim.id,
        warrantyEndDate: policy.endDate ?? undefined,
        recallCampaignId: undefined,
        recallCampaignName: undefined,
        recallRemedyType: undefined,
      });
      if (branchTasksOf(tasks, 'WARRANTY').length === 0) {
        await createStaffJobTask(jobCardId, {
          taskName: warrantyTaskName(warrantyItem || symptoms),
          standardLaborHours: 1,
          hourlyRate: 0,
          taskType: 'REPAIR',
          approvalStatus: 'NOT_REQUIRED',
          sourceType: 'ADVISOR_ADDED',
          notes: [
            `Claim bảo hành #${claim.id}`,
            policy.endDate ? `Hạn bảo hành: ${policy.endDate}` : '',
            policy.kmLimit != null
              ? `Hạn mức km: ${policy.kmLimit.toLocaleString('vi-VN')} km`
              : '',
            'Thuộc chính sách bảo hành — không thu tiền khách.',
            note.trim() ? `Ghi chú xác minh: ${note.trim()}` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        });
      }
      return `Đã áp dụng bảo hành · claim #${claim.id} — hạng mục 0đ đã sẵn cho quản đốc.`;
    },
    onMutate: () => {
      setError('');
    },
    onSuccess: (message) => {
      onReload();
      onNotify?.(message);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không áp dụng được chính sách bảo hành/triệu hồi.'));
    },
  });

  const extrasMutation = useMutation({
    mutationFn: (value: boolean) => onPatchMeta({ customerPayExtras: value }),
    onSuccess: () => onNotify?.('Đã cập nhật cờ phát sinh khách tự trả.'),
    onError: (mutationError) =>
      setError(describeWorkshopError(mutationError, 'Không lưu được cờ phát sinh khách trả.')),
  });

  return (
    <Card>
      <CardHead
        title="Xác minh bảo hành / triệu hồi"
        sub="Chính sách quyết định việc nào đi 0đ; phát sinh ngoài chính sách mới báo giá khách."
        action={
          <Badge tone={branch ? 'success' : 'warn'}>
            {branch ? VERIFY_BRANCH_LABEL[branch] : 'Chưa chọn nhánh'}
          </Badge>
        }
      />
      <div className="grid gap-3 p-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold tracking-wide text-muted uppercase">Chính sách triệu hồi</p>
            <Badge tone={selectedCampaign?.status === 'ACTIVE' ? 'danger' : 'neutral'}>
              {selectedCampaign ? statusOf(selectedCampaign.status).label : 'Không có'}
            </Badge>
          </div>
          {recallLoading ? (
            <p className="mt-2 text-[11px] text-muted">Đang tra VIN theo chiến dịch…</p>
          ) : campaigns.length === 0 ? (
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-[10.5px] font-semibold text-amber-800">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
              VIN không thuộc chiến dịch triệu hồi đang mở.
            </p>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              {campaigns.length > 1 ? (
                <Field label="Chiến dịch áp dụng">
                  <DropdownSelect
                    className="h-8 w-full rounded-lg border border-line bg-white px-2 text-[11px] font-semibold"
                    value={selectedCampaign?.id ?? ''}
                    onChange={(event) => setCampaignId(event.target.value)}
                    disabled={disabled}
                  >
                    {campaigns.map((campaign) => (
                      <option key={campaign.id} value={campaign.id}>
                        {recallCampaignName(campaign)}
                      </option>
                    ))}
                  </DropdownSelect>
                </Field>
              ) : null}
              {selectedCampaign ? (
                <dl className="flex flex-col gap-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Chiến dịch</dt>
                    <dd className="text-right font-bold text-ink">{selectedCampaign.campaignCode}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Biện pháp</dt>
                    <dd className="text-right font-bold text-ink">{recallRemedyLabel(selectedCampaign.remedyType)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Hạng mục</dt>
                    <dd className="text-right font-bold text-ink">{selectedCampaign.defaultTaskName}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Giờ công / phụ tùng</dt>
                    <dd className="text-right font-bold text-ink">
                      {recallLaborHours(selectedCampaign)} h
                      {selectedCampaign.requiredPartCode ? ` · ${selectedCampaign.requiredPartCode}` : ''}
                    </dd>
                  </div>
                </dl>
              ) : null}
              <Button
                size="sm"
                disabled={disabled || applyMutation.isPending || !selectedCampaign}
                onClick={() => applyMutation.mutate('RECALL')}
              >
                <Wrench size={12} />{' '}
                {applyMutation.isPending && !branch ? 'Đang áp dụng…' : 'Áp dụng triệu hồi · tạo việc 0đ'}
              </Button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold tracking-wide text-muted uppercase">Chính sách bảo hành</p>
            <Badge tone={policy.state === 'ACTIVE' ? 'success' : policy.state === 'EXPIRED' ? 'danger' : 'neutral'}>
              {policy.state === 'ACTIVE' ? 'Còn hạn' : policy.state === 'EXPIRED' ? 'Quá hạn' : 'Chưa rõ'}
            </Badge>
          </div>
          <dl className="mt-2 flex flex-col gap-1 text-[11px]">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Hạn bảo hành</dt>
              <dd className="text-right font-bold text-ink">
                {policy.endDate ? formatDate(policy.endDate) : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Km hiện tại / hạn mức</dt>
              <dd className="text-right font-bold text-ink">
                {policy.currentMileage != null ? `${policy.currentMileage.toLocaleString('vi-VN')} km` : '—'}
                {policy.kmLimit != null ? ` / ${policy.kmLimit.toLocaleString('vi-VN')} km` : ''}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Claim đang mở</dt>
              <dd className="text-right font-bold text-ink">
                {claimsLoading ? 'Đang tải…' : openClaim ? `#${openClaim.id} · ${openClaim.status}` : 'Chưa có'}
              </dd>
            </div>
          </dl>
          {policy.reasons.length > 0 ? (
            <p className="mt-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-[10.5px] leading-relaxed font-semibold text-amber-800">
              {policy.reasons[0]}
            </p>
          ) : null}
          <Field label="Nội dung bảo hành" className="mt-2">
            <Input
              value={warrantyItem}
              onChange={(event) => setWarrantyItem(event.target.value)}
              placeholder="VD: Cảm biến túi khí hành khách lỗi"
              disabled={disabled}
            />
          </Field>
          <Button
            size="sm"
            className="mt-2"
            variant="outline"
            disabled={disabled || applyMutation.isPending || policy.state === 'UNKNOWN'}
            onClick={() => applyMutation.mutate('WARRANTY')}
          >
            <ShieldCheck size={12} />{' '}
            {applyMutation.isPending && !branch ? 'Đang áp dụng…' : 'Áp dụng bảo hành · tạo claim & việc 0đ'}
          </Button>
        </div>
      </div>

      <div className="grid gap-2 px-4 pb-3">
        <Field label="Ghi chú xác minh (in lên phiếu bàn giao)">
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Đối chiếu VIN, hạn bảo hành, phụ tùng thu hồi…"
            disabled={disabled}
          />
        </Field>
        <label className="flex items-center gap-2 text-[11px] font-semibold text-ink">
          <input
            type="checkbox"
            checked={meta.customerPayExtras === true}
            disabled={disabled || extrasMutation.isPending}
            onChange={(event) => extrasMutation.mutate(event.target.checked)}
          />
          Có hạng mục khách tự trả ngoài chính sách (mở lại bước báo giá/duyệt/quyết toán)
        </label>
        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            {error}
          </p>
        ) : null}
        {branch ? (
          <div className="rounded-lg bg-mist px-3 py-2 text-[10.5px] leading-relaxed text-ink-3">
            <p className="flex items-center gap-1.5 font-bold text-ink">
              {branchDone ? <CheckCircle2 size={12} className="text-emerald-600" /> : <ClipboardCheck size={12} />}
              Nhánh {VERIFY_BRANCH_LABEL[branch]} · {branchTasks.length} hạng mục 0đ
              {meta.verifiedAt ? ` · xác minh ${formatDateTime(meta.verifiedAt)}` : ''}
            </p>
            {meta.recallCampaignName ? <p className="mt-0.5">Chiến dịch: {meta.recallCampaignName}</p> : null}
            {meta.warrantyClaimId ? <p className="mt-0.5">Claim: #{meta.warrantyClaimId}</p> : null}
            {branchTasks.length > 0 ? (
              <ul className="mt-1 flex flex-col gap-0.5">
                {branchTasks.map((task) => (
                  <li key={task.id} className={cn('flex items-center justify-between gap-2')}>
                    <span className="truncate">{task.taskName}</span>
                    <Badge tone={statusOf(task.status).tone}>{statusOf(task.status).label}</Badge>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="mt-1 text-muted">
              KTV xác nhận đúng lỗi/chiến dịch rồi quản đốc chuyển thi công; việc thuộc chính sách không chờ khách
              duyệt giá.
            </p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
