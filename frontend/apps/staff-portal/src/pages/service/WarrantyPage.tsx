import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  checkStaffRecallByVin,
  describeWorkshopError,
  getStaffVehicle,
  inviteStaffRecallVins,
  listStaffRecallCampaigns,
  listStaffVehicleOwnershipHistory,
  listStaffWarrantyClaims,
  payoutStaffWarrantyClaimFromOem,
  submitStaffWarrantyClaimToOem,
  transferStaffVehicleOwnership,
  updateStaffWarrantyClaimStatus,
  type StaffRecallCampaign,
  type StaffVehicleOwnershipHistoryEntry,
  type StaffVehicleProfile,
  type StaffWarrantyClaim,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Textarea,
  buttonClass,
  formatDateTime,
  formatVND,
} from '@mekong/ui';
import { AlertTriangle, CheckCircle2, Search, Send, ShieldCheck } from 'lucide-react';
import { Can } from '../../app/guards';
import { useAuth } from '@mekong/auth';
import { warrantyStatusOf } from '../../shared/lib/warranty-status';

type VehicleProfilePayload = Pick<
  StaffVehicleProfile,
  'vin' | 'brand' | 'model' | 'variant' | 'currentMileage' | 'warrantyEndDate' | 'warrantyKmLimit'
>;

interface VinPolicyResult {
  vin?: string;
  eligible?: boolean;
  expiryDate?: string | null;
  kmLimit?: number | null;
  remainingKm?: number;
  missingMileage?: boolean;
  policyName?: string;
}

const ACTIONABLE_STATUSES = new Set(['SUBMITTED', 'OPEN', 'PENDING_APPROVAL']);

function buildWarrantySummary(vehicle: VehicleProfilePayload): VinPolicyResult {
  const modelLabel = [vehicle.brand, vehicle.model, vehicle.variant].filter(Boolean).join(' ').trim();
  const hasExpiry = Boolean(vehicle.warrantyEndDate);
  const notExpired = vehicle.warrantyEndDate
    ? new Date(`${vehicle.warrantyEndDate}T23:59:59`).getTime() >= Date.now()
    : false;
  const hasKmLimit = typeof vehicle.warrantyKmLimit === 'number';
  const hasMileage = typeof vehicle.currentMileage === 'number' && Number.isFinite(vehicle.currentMileage);
  const remainingKm =
    hasKmLimit && hasMileage
      ? Math.max(0, (vehicle.warrantyKmLimit as number) - (vehicle.currentMileage as number))
      : undefined;
  // Khớp BE CURRENT_MILEAGE_REQUIRED: khi chính sách có hạn mức km mà xe thiếu số km hiện tại thì không đủ điều kiện.
  const withinKm = !hasKmLimit || (hasMileage && (vehicle.currentMileage as number) <= (vehicle.warrantyKmLimit as number));

  return {
    vin: vehicle.vin,
    eligible: hasExpiry && notExpired && withinKm,
    expiryDate: vehicle.warrantyEndDate,
    kmLimit: vehicle.warrantyKmLimit,
    remainingKm,
    missingMileage: hasKmLimit && !hasMileage,
    policyName: modelLabel || undefined,
  };
}

export function WarrantyPage() {
  const { user } = useAuth();
  const canApproveClaim =
    user?.roles.some((role) =>
      [
        'WARRANTY_SPECIALIST',
        'SERVICE_MANAGER',
        'ADMIN',
        'SYSTEM_ADMIN',
        'GENERAL_MANAGER',
        'MANAGER',
        'GM',
      ].includes(role.replace(/^ROLE_/i, '').toUpperCase()),
    ) ?? false;
  const hasOemRef = (claim: StaffWarrantyClaim) => Boolean(claim.oemRef?.trim());
  const canSubmitOem = (claim: StaffWarrantyClaim) =>
    ACTIONABLE_STATUSES.has(claim.status) && !hasOemRef(claim);
  const canManageOwnership =
    user?.roles.some((role) =>
      ['SERVICE_ADVISOR', 'SERVICE_MANAGER', 'ADMIN', 'SYSTEM_ADMIN', 'GENERAL_MANAGER'].includes(
        role.replace(/^ROLE_/i, '').toUpperCase(),
      ),
    ) ?? false;
  // Khớp BE SecurityConfig: GET /recalls/check/** & POST /recalls/campaigns/*/invite không mở cho GENERAL_MANAGER.
  const canCheckRecallByVin =
    user?.roles.some((role) =>
      ['ADMIN', 'SYSTEM_ADMIN', 'SERVICE_ADVISOR', 'FOREMAN_QC', 'WARRANTY_SPECIALIST'].includes(
        role.replace(/^ROLE_/i, '').toUpperCase(),
      ),
    ) ?? false;
  const canInviteRecall = canCheckRecallByVin;
  const [claims, setClaims] = useState<StaffWarrantyClaim[]>([]);
  const [campaigns, setCampaigns] = useState<StaffRecallCampaign[]>([]);
  const [vinQuery, setVinQuery] = useState('');
  const [lookupVin, setLookupVin] = useState('');
  const [policy, setPolicy] = useState<VinPolicyResult | null>(null);
  const [recallNotice, setRecallNotice] = useState<string>('');
  const [ownershipHistory, setOwnershipHistory] = useState<StaffVehicleOwnershipHistoryEntry[]>([]);
  const [ownershipLoading, setOwnershipLoading] = useState(false);
  const [ownershipError, setOwnershipError] = useState('');
  const [transferring, setTransferring] = useState(false);
  const emptyTransferForm = {
    newCustomerId: '',
    newCustomerName: '',
    newCustomerPhone: '',
    reason: '',
    evidenceRef: '',
  };
  const [transferForm, setTransferForm] = useState(emptyTransferForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busyClaimId, setBusyClaimId] = useState<number | null>(null);
  const [oemTarget, setOemTarget] = useState<StaffWarrantyClaim | null>(null);
  const [oemAmount, setOemAmount] = useState('');
  const [oemNotes, setOemNotes] = useState('');
  const [oemError, setOemError] = useState('');
  const [oemSubmitting, setOemSubmitting] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<StaffWarrantyClaim | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [claimsResult, campaignsResult] = await Promise.allSettled([
        listStaffWarrantyClaims(),
        listStaffRecallCampaigns(),
      ]);
      const errors: string[] = [];
      if (claimsResult.status === 'fulfilled') {
        setClaims(claimsResult.value);
      } else {
        errors.push(describeWorkshopError(claimsResult.reason, 'Không tải được hồ sơ bảo hành.'));
      }
      if (campaignsResult.status === 'fulfilled') {
        setCampaigns(campaignsResult.value);
      } else {
        errors.push(describeWorkshopError(campaignsResult.reason, 'Không tải được chiến dịch triệu hồi.'));
      }
      if (errors.length > 0) {
        setError(errors.join(' '));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const loadOwnershipHistory = useCallback(
    async (vin: string) => {
      if (!canManageOwnership || !vin) return;
      setOwnershipLoading(true);
      setOwnershipError('');
      try {
        setOwnershipHistory(await listStaffVehicleOwnershipHistory(vin));
      } catch (err) {
        setOwnershipError(describeWorkshopError(err, 'Không tải được lịch sử chủ sở hữu xe.'));
      } finally {
        setOwnershipLoading(false);
      }
    },
    [canManageOwnership],
  );

  const handleTransferOwnership = async (event: FormEvent) => {
    event.preventDefault();
    if (!lookupVin || !canManageOwnership) return;
    const newCustomerId = transferForm.newCustomerId.trim();
    if (!newCustomerId) {
      setOwnershipError('Cần nhập mã khách hàng mới (UUID) để chuyển chủ sở hữu xe.');
      return;
    }
    setOwnershipError('');
    setFeedback('');
    setTransferring(true);
    try {
      const result = await transferStaffVehicleOwnership(lookupVin, {
        newCustomerId,
        newCustomerName: transferForm.newCustomerName,
        newCustomerPhone: transferForm.newCustomerPhone,
        reason: transferForm.reason,
        evidenceRef: transferForm.evidenceRef,
      });
      setOwnershipHistory((current) => [
        result.history,
        ...current.filter((entry) => entry.id !== result.history.id),
      ]);
      setTransferForm(emptyTransferForm);
      setFeedback(
        `Đã chuyển chủ xe VIN ${lookupVin} sang ${result.vehicle.customerName ?? newCustomerId}.`,
      );
      void loadOwnershipHistory(lookupVin);
    } catch (err) {
      setOwnershipError(describeWorkshopError(err, 'Không thực hiện được chuyển chủ sở hữu xe.'));
    } finally {
      setTransferring(false);
    }
  };

  const handleLookupVin = async (e: FormEvent) => {
    e.preventDefault();
    const cleanVin = vinQuery.trim().toUpperCase();
    if (!cleanVin) return;
    setError('');
    setFeedback('');
    setLookupVin('');
    setPolicy(null);
    setRecallNotice('');
    setOwnershipHistory([]);
    setOwnershipError('');
    setTransferForm(emptyTransferForm);

    try {
      const [vehicleResult, recallResult] = await Promise.allSettled([
        getStaffVehicle(cleanVin),
        canCheckRecallByVin ? checkStaffRecallByVin(cleanVin) : Promise.resolve(null),
      ]);
      if (vehicleResult.status === 'fulfilled') {
        setPolicy(buildWarrantySummary(vehicleResult.value));
        setLookupVin(cleanVin);
        if (canManageOwnership) void loadOwnershipHistory(cleanVin);
      }
      if (recallResult.status === 'fulfilled' && recallResult.value) {
        const recall = recallResult.value;
        const campCount = recall.campaigns?.length ?? 0;
        setRecallNotice(
          recall.recallFound
            ? `VIN ${cleanVin} thuộc diện chiến dịch triệu hồi đang hoạt động (${campCount} chiến dịch).`
            : `VIN ${cleanVin} hiện không có cảnh báo triệu hồi.`,
        );
      }
      if (vehicleResult.status === 'rejected' && (recallResult.status === 'rejected' || !canCheckRecallByVin)) {
        setError(
          canCheckRecallByVin
            ? `Không tìm thấy thông tin bảo hành/triệu hồi cho VIN ${cleanVin} (vui lòng nhập đủ 17 ký tự hợp lệ).`
            : describeWorkshopError(vehicleResult.reason, 'Không tìm thấy thông tin xe theo số VIN.'),
        );
      } else if (vehicleResult.status === 'rejected') {
        setError(describeWorkshopError(vehicleResult.reason, 'Không tìm thấy thông tin xe theo số VIN.'));
      }
    } catch (err) {
      setError(describeWorkshopError(err, 'Không thể tra cứu thông tin bảo hành theo số VIN.'));
    }
  };

  const handleUpdateClaimStatus = async (claim: StaffWarrantyClaim, nextStatus: string) => {
    setError('');
    setFeedback('');
    setBusyClaimId(claim.id);
    try {
      await updateStaffWarrantyClaimStatus(claim.id, nextStatus, undefined);
      setFeedback(`Đã cập nhật hồ sơ #${claim.id} sang ${warrantyStatusOf(nextStatus).label}.`);
      await loadInitial();
    } catch (err) {
      setError(describeWorkshopError(err, 'Không thể cập nhật trạng thái hồ sơ bảo hành.'));
    } finally {
      setBusyClaimId(null);
    }
  };

  const openOemModal = (claim: StaffWarrantyClaim) => {
    setError('');
    setFeedback('');
    setOemTarget(claim);
    setOemAmount(
      claim.claimedAmount != null
        ? String(claim.claimedAmount)
        : claim.approvedAmount != null
          ? String(claim.approvedAmount)
          : '',
    );
    setOemNotes('');
    setOemError('');
  };

  const closeOemModal = () => {
    if (oemSubmitting) return;
    setOemTarget(null);
    setOemError('');
  };

  const submitOemModal = async (event: FormEvent) => {
    event.preventDefault();
    if (!oemTarget || oemSubmitting) return;
    setOemError('');
    const cleanAmount = oemAmount.trim().replace(/,/g, '');
    let claimedAmount: number | undefined;
    if (cleanAmount) {
      const parsed = Number(cleanAmount);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setOemError('Số tiền đề nghị hãng bảo hành không hợp lệ (cần số không âm).');
        return;
      }
      claimedAmount = parsed;
    }
    setOemSubmitting(true);
    try {
      const updated = await submitStaffWarrantyClaimToOem(oemTarget.id, {
        ...(claimedAmount != null ? { claimedAmount } : {}),
        ...(oemNotes.trim() ? { notes: oemNotes.trim() } : {}),
      });
      setOemTarget(null);
      setFeedback(
        `Đã gửi hồ sơ #${updated.id} sang hãng${updated.oemRef ? ` · mã OEM ${updated.oemRef}` : ''} → ${warrantyStatusOf(updated.status).label}.`,
      );
      await loadInitial();
    } catch (err) {
      setOemError(describeWorkshopError(err, 'Không thể gửi hồ sơ bảo hành sang hãng.'));
    } finally {
      setOemSubmitting(false);
    }
  };

  const openRejectModal = (claim: StaffWarrantyClaim) => {
    setError('');
    setFeedback('');
    setRejectTarget(claim);
    setRejectReason('');
    setRejectError('');
  };

  const closeRejectModal = () => {
    if (rejectSubmitting) return;
    setRejectTarget(null);
    setRejectError('');
  };

  const submitRejectModal = async (event: FormEvent) => {
    event.preventDefault();
    if (!rejectTarget || rejectSubmitting) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setRejectError('Cần nhập lý do khi từ chối hồ sơ bảo hành.');
      return;
    }
    setRejectError('');
    setRejectSubmitting(true);
    try {
      await updateStaffWarrantyClaimStatus(rejectTarget.id, 'REJECTED', reason);
      const rejectedId = rejectTarget.id;
      setRejectTarget(null);
      setFeedback(`Đã cập nhật hồ sơ #${rejectedId} sang ${warrantyStatusOf('REJECTED').label}.`);
      await loadInitial();
    } catch (err) {
      setRejectError(describeWorkshopError(err, 'Không thể cập nhật trạng thái hồ sơ bảo hành.'));
    } finally {
      setRejectSubmitting(false);
    }
  };

  const handlePayoutClaimFromOem = async (claim: StaffWarrantyClaim) => {
    setError('');
    setFeedback('');
    setBusyClaimId(claim.id);
    try {
      const updated = await payoutStaffWarrantyClaimFromOem(claim.id);
      setFeedback(
        `Hãng đã chi trả hồ sơ #${updated.id}${updated.paidAt ? ` lúc ${formatDateTime(updated.paidAt)}` : ''}.`,
      );
      await loadInitial();
    } catch (err) {
      setError(describeWorkshopError(err, 'Không thể xác nhận hãng đã chi trả hồ sơ bảo hành.'));
    } finally {
      setBusyClaimId(null);
    }
  };

  const handleInviteRecall = async (campaignId: string) => {
    setError('');
    setFeedback('');
    try {
      await inviteStaffRecallVins(campaignId);
      setFeedback('Đã gửi thông báo mời xử lý triệu hồi cho các VIN bị ảnh hưởng.');
    } catch (err) {
      setError(describeWorkshopError(err, 'Không thể gửi lời mời triệu hồi.'));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Bảo hành & Triệu hồi"
        title="Quản lý Bảo hành & Chiến dịch Triệu hồi"
        sub="Tra cứu chính sách theo VIN, xử lý Warranty Claim và điều phối chiến dịch triệu hồi"
        actions={
          <Button variant="outline" onClick={() => void loadInitial()} disabled={loading}>
            Làm mới
          </Button>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700"
        >
          {feedback}
        </div>
      )}

      <Card className="p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
          <Search size={16} /> Tra cứu Chính sách Bảo hành & Triệu hồi theo VIN
        </h2>
        <form onSubmit={handleLookupVin} className="flex flex-wrap gap-3">
          <div className="min-w-[260px] flex-1">
            <SearchInput
              value={vinQuery}
              onChange={(v) => setVinQuery(v)}
              placeholder="Nhập số VIN 17 ký tự (VD: RL4BZ3CDX00000001)..."
            />
          </div>
          <Button type="submit">Tra cứu VIN</Button>
        </form>

        {(policy || recallNotice) && (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {policy && (
              <div className="rounded-xl border border-line bg-mist/40 p-4 text-sm">
                <p className="flex items-center gap-1.5 font-bold text-ink">
                  <ShieldCheck size={15} /> Chính sách bảo hành
                </p>
                <p className="mt-1 text-muted">
                  Trạng thái:{' '}
                  <Badge tone={policy.eligible ? 'success' : 'warn'}>
                    {policy.eligible ? 'Còn hiệu lực' : 'Hết hạn / Không đủ điều kiện'}
                  </Badge>
                </p>
                {policy.policyName && <p className="mt-1">Mẫu xe: {policy.policyName}</p>}
                {policy.expiryDate && <p className="mt-1">Hạn bảo hành: {policy.expiryDate}</p>}
                {typeof policy.remainingKm === 'number' && (
                  <p className="mt-1">Số km còn lại: {policy.remainingKm.toLocaleString('vi-VN')} km</p>
                )}
                {policy.missingMileage && (
                  <p className="mt-1 text-xs font-medium text-amber-700">
                    Thiếu số km hiện tại — cần cập nhật số km trước khi xác nhận bảo hành.
                  </p>
                )}
              </div>
            )}
            {recallNotice && (
              <div className="rounded-xl border border-line bg-mist/40 p-4 text-sm">
                <p className="flex items-center gap-1.5 font-bold text-ink">
                  <AlertTriangle size={15} /> Trạng thái triệu hồi
                </p>
                <p className="mt-2 text-ink-2">{recallNotice}</p>
              </div>
            )}
          </div>
        )}
      </Card>

      {canManageOwnership && lookupVin ? (
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <ShieldCheck size={16} /> Chuyển chủ sở hữu xe · VIN {lookupVin}
            </h2>
            <Button
              size="sm"
              variant="outline"
              disabled={ownershipLoading}
              onClick={() => void loadOwnershipHistory(lookupVin)}
            >
              {ownershipLoading ? 'Đang tải…' : 'Làm mới lịch sử'}
            </Button>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-line p-3.5">
              <h3 className="text-xs font-bold text-ink">Lịch sử chuyển chủ sở hữu</h3>
              {ownershipHistory.length === 0 ? (
                <p className="mt-2 text-xs text-muted">
                  {ownershipLoading ? 'Đang tải lịch sử…' : 'Xe này chưa có bản ghi chuyển chủ sở hữu.'}
                </p>
              ) : (
                <div className="mt-2 space-y-2.5">
                  {ownershipHistory.map((entry) => (
                    <div key={entry.id} className="rounded-lg border border-line/70 p-2.5 text-xs">
                      <p className="font-semibold text-ink">
                        {entry.fromCustomerName ?? entry.fromCustomerId} →{' '}
                        {entry.toCustomerName ?? entry.toCustomerId}
                      </p>
                      <p className="mt-0.5 text-muted">
                        Chuyển lúc: {formatDateTime(entry.transferredAt)}
                        {entry.transferredBy ? ` · bởi ${entry.transferredBy}` : ''}
                      </p>
                      {entry.toCustomerPhone ? (
                        <p className="text-muted">SĐT chủ mới: {entry.toCustomerPhone}</p>
                      ) : null}
                      {entry.reason ? <p className="text-muted">Lý do: {entry.reason}</p> : null}
                      {entry.evidenceRef ? (
                        <p className="font-mono text-[10.5px] text-muted">Chứng từ: {entry.evidenceRef}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <form onSubmit={(event) => void handleTransferOwnership(event)} className="rounded-xl border border-line p-3.5">
              <h3 className="text-xs font-bold text-ink">Chuyển chủ xe</h3>
              <p className="mt-1 text-[10.5px] leading-relaxed text-muted">
                BE cập nhật chủ sở hữu theo VIN, ghi lịch sử và từ chối nếu mã khách mới trùng chủ hiện tại hoặc
                VIN sai định dạng. Thao tác áp dụng thời điểm hiện tại nếu không truyền effectiveAt.
              </p>
              <div className="mt-3 grid gap-2.5">
                <Field label="Mã khách hàng mới (UUID)" required>
                  <Input
                    value={transferForm.newCustomerId}
                    onChange={(event) =>
                      setTransferForm((current) => ({ ...current, newCustomerId: event.target.value }))
                    }
                    placeholder="VD: 11111111-2222-3333-4444-555555555555"
                  />
                </Field>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Field label="Tên khách hàng mới">
                    <Input
                      value={transferForm.newCustomerName}
                      onChange={(event) =>
                        setTransferForm((current) => ({ ...current, newCustomerName: event.target.value }))
                      }
                    />
                  </Field>
                  <Field label="Số điện thoại khách mới">
                    <Input
                      value={transferForm.newCustomerPhone}
                      onChange={(event) =>
                        setTransferForm((current) => ({ ...current, newCustomerPhone: event.target.value }))
                      }
                    />
                  </Field>
                </div>
                <Field label="Lý do chuyển chủ">
                  <Textarea
                    value={transferForm.reason}
                    onChange={(event) =>
                      setTransferForm((current) => ({ ...current, reason: event.target.value }))
                    }
                    placeholder="VD: Khách bán xe cho chủ mới…"
                  />
                </Field>
                <Field label="Mã chứng từ">
                  <Input
                    value={transferForm.evidenceRef}
                    onChange={(event) =>
                      setTransferForm((current) => ({ ...current, evidenceRef: event.target.value }))
                    }
                    placeholder="Số hợp đồng/giấy tờ đi kèm (nếu có)"
                  />
                </Field>
                <Button type="submit" disabled={transferring || !transferForm.newCustomerId.trim()}>
                  {transferring ? 'Đang chuyển…' : 'Xác nhận chuyển chủ sở hữu'}
                </Button>
              </div>
            </form>
          </div>
          {ownershipError ? (
            <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {ownershipError}
            </p>
          ) : null}
        </Card>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <CheckCircle2 size={16} /> Yêu cầu Bảo hành (Warranty Claims)
            </h2>
            <Can permission="WARRANTY_VIEW">
              <Link to="/staff/service/warranty-claims" className={buttonClass('outline', 'sm')}>
                Quản lý hồ sơ
              </Link>
            </Can>
          </div>
          {claims.length === 0 ? (
            <p className="text-sm text-muted">Chưa có warranty claim nào trong hệ thống.</p>
          ) : (
            <div className="space-y-3">
              {claims.map((claim) => {
                const claimStatus = warrantyStatusOf(claim.status);
                return (
                  <div key={String(claim.id)} className="rounded-xl border border-line p-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink">#{String(claim.id)}</span>
                      <Badge tone={claimStatus.tone}>{claimStatus.label}</Badge>
                    </div>
                    {claim.vin && <p className="mt-1 font-mono text-xs text-muted">VIN: {claim.vin}</p>}
                    {claim.issueDescription && <p className="mt-1 text-ink-2">{claim.issueDescription}</p>}
                    {claim.statusReason && (
                      <p className="mt-1 text-xs text-muted">Lý do: {claim.statusReason}</p>
                    )}
                    {(hasOemRef(claim) || claim.approvedAmount != null || claim.paidAt) && (
                      <div className="mt-1 grid gap-0.5 text-xs text-muted">
                        {hasOemRef(claim) && (
                          <p>
                            Mã OEM: <span className="font-mono font-semibold text-ink">{claim.oemRef}</span>
                          </p>
                        )}
                        {claim.approvedAmount != null && (
                          <p>Hãng duyệt: {formatVND(claim.approvedAmount)}</p>
                        )}
                        {claim.paidAt && <p>Hãng chi trả lúc: {formatDateTime(claim.paidAt)}</p>}
                      </div>
                    )}
                    {canApproveClaim && canSubmitOem(claim) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyClaimId === claim.id}
                          onClick={() => openOemModal(claim)}
                        >
                          Gửi hãng (OEM)
                        </Button>
                      </div>
                    )}
                    {canApproveClaim && (claim.status === 'APPROVED' || claim.status === 'COMPLETED') && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {hasOemRef(claim) ? (
                          <Button
                            size="sm"
                            disabled={busyClaimId === claim.id}
                            onClick={() => void handlePayoutClaimFromOem(claim)}
                          >
                            {busyClaimId === claim.id ? 'Đang xác nhận…' : 'Hãng đã chi trả (OEM)'}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyClaimId === claim.id}
                            onClick={() => void handleUpdateClaimStatus(claim, 'PAID')}
                          >
                            {busyClaimId === claim.id ? 'Đang xác nhận…' : 'Xác nhận hãng đã chi trả'}
                          </Button>
                        )}
                        {claim.status === 'COMPLETED' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyClaimId === claim.id}
                            onClick={() => void handleUpdateClaimStatus(claim, 'CLOSED')}
                          >
                            Đóng hồ sơ
                          </Button>
                        ) : null}
                      </div>
                    )}
                    {canApproveClaim && ACTIONABLE_STATUSES.has(claim.status) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyClaimId === claim.id}
                          onClick={() => void handleUpdateClaimStatus(claim, 'APPROVED')}
                        >
                          {busyClaimId === claim.id ? 'Đang duyệt…' : 'Duyệt claim'}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyClaimId === claim.id}
                          onClick={() => openRejectModal(claim)}
                        >
                          Từ chối
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
              <AlertTriangle size={16} /> Chiến dịch Triệu hồi (Recall Campaigns)
            </h2>
            <Can permission="RECALL_VIEW">
              <Link to="/staff/service/recalls" className={buttonClass('outline', 'sm')}>
                Quản lý chiến dịch
              </Link>
            </Can>
          </div>
          {campaigns.length === 0 ? (
            <p className="text-sm text-muted">Chưa có chiến dịch triệu hồi nào.</p>
          ) : (
            <div className="space-y-3">
              {campaigns.map((camp) => (
                <div key={camp.id} className="rounded-xl border border-line p-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">{camp.title ?? camp.campaignCode ?? camp.id}</span>
                    <Badge tone="warn">{camp.status ?? 'ACTIVE'}</Badge>
                  </div>
                  {camp.description && <p className="mt-1 text-ink-2">{camp.description}</p>}
                  {canInviteRecall ? (
                    <div className="mt-3">
                      <Button size="sm" variant="outline" onClick={() => void handleInviteRecall(camp.id)}>
                        <Send size={13} /> Mời VIN xử lý
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={oemTarget != null}
        onClose={closeOemModal}
        title={`Gửi hồ sơ #${oemTarget?.id ?? ''} sang hãng bảo hành`}
      >
        <form onSubmit={(event) => void submitOemModal(event)} className="grid gap-3">
          <p className="text-ink-2">
            Nhập số tiền đề nghị hãng chi trả (bỏ trống nếu không gửi kèm) và ghi chú cho hãng.
          </p>
          <Field label="Số tiền đề nghị (VND)">
            <Input
              value={oemAmount}
              onChange={(event) => setOemAmount(event.target.value)}
              inputMode="decimal"
              placeholder="VD: 2000000 (bỏ trống nếu không gửi)"
            />
          </Field>
          <Field label="Ghi chú gửi hãng">
            <Textarea
              value={oemNotes}
              onChange={(event) => setOemNotes(event.target.value)}
              placeholder="Bỏ trống nếu không có"
            />
          </Field>
          {oemError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {oemError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={closeOemModal} disabled={oemSubmitting}>
              Hủy
            </Button>
            <Button type="submit" disabled={oemSubmitting}>
              {oemSubmitting ? 'Đang gửi…' : 'Gửi hãng'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={rejectTarget != null}
        onClose={closeRejectModal}
        title={`Từ chối hồ sơ #${rejectTarget?.id ?? ''}`}
      >
        <form onSubmit={(event) => void submitRejectModal(event)} className="grid gap-3">
          <p className="text-ink-2">Cần ghi rõ lý do từ chối để hồ sơ và khách hàng có căn cứ đối chiếu.</p>
          <Field label="Lý do từ chối" required>
            <Textarea
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="VD: Không đủ điều kiện bảo hành theo chính sách hãng"
            />
          </Field>
          {rejectError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {rejectError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={closeRejectModal} disabled={rejectSubmitting}>
              Hủy
            </Button>
            <Button type="submit" disabled={rejectSubmitting}>
              {rejectSubmitting ? 'Đang từ chối…' : 'Xác nhận từ chối'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
