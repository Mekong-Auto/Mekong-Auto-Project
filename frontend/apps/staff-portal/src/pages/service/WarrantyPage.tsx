import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  checkStaffRecallByVin,
  describeWorkshopError,
  getStaffVehicle,
  inviteStaffRecallVins,
  listStaffRecallCampaigns,
  listStaffWarrantyClaims,
  updateStaffWarrantyClaimStatus,
  type StaffRecallCampaign,
  type StaffVehicleProfile,
  type StaffWarrantyClaim,
} from '@mekong/api-client';
import { Badge, Button, Card, PageHeader, SearchInput, buttonClass } from '@mekong/ui';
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
  const remainingKm =
    hasKmLimit && typeof vehicle.currentMileage === 'number'
      ? Math.max(0, (vehicle.warrantyKmLimit as number) - vehicle.currentMileage)
      : undefined;
  const withinKm =
    !hasKmLimit ||
    typeof vehicle.currentMileage !== 'number' ||
    vehicle.currentMileage <= (vehicle.warrantyKmLimit as number);

  return {
    vin: vehicle.vin,
    eligible: hasExpiry && notExpired && withinKm,
    expiryDate: vehicle.warrantyEndDate,
    kmLimit: vehicle.warrantyKmLimit,
    remainingKm,
    policyName: modelLabel || undefined,
  };
}

export function WarrantyPage() {
  const { user } = useAuth();
  const canApproveClaim =
    user?.roles.some((role) =>
      ['WARRANTY_SPECIALIST', 'SYSTEM_ADMIN', 'GENERAL_MANAGER'].includes(role.replace(/^ROLE_/i, '').toUpperCase()),
    ) ?? false;
  const [claims, setClaims] = useState<StaffWarrantyClaim[]>([]);
  const [campaigns, setCampaigns] = useState<StaffRecallCampaign[]>([]);
  const [vinQuery, setVinQuery] = useState('');
  const [policy, setPolicy] = useState<VinPolicyResult | null>(null);
  const [recallNotice, setRecallNotice] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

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

  const handleLookupVin = async (e: FormEvent) => {
    e.preventDefault();
    const cleanVin = vinQuery.trim().toUpperCase();
    if (!cleanVin) return;
    setError('');
    setFeedback('');
    setPolicy(null);
    setRecallNotice('');

    try {
      const [vehicleResult, recallResult] = await Promise.allSettled([
        getStaffVehicle(cleanVin),
        checkStaffRecallByVin(cleanVin),
      ]);
      if (vehicleResult.status === 'fulfilled') {
        setPolicy(buildWarrantySummary(vehicleResult.value));
      }
      if (recallResult.status === 'fulfilled') {
        const recall = recallResult.value;
        const campCount = recall.campaigns?.length ?? 0;
        setRecallNotice(
          recall.recallFound
            ? `VIN ${cleanVin} thuộc diện chiến dịch triệu hồi đang hoạt động (${campCount} chiến dịch).`
            : `VIN ${cleanVin} hiện không có cảnh báo triệu hồi.`,
        );
      }
      if (vehicleResult.status === 'rejected' && recallResult.status === 'rejected') {
        setError(
          `Không tìm thấy thông tin bảo hành/triệu hồi cho VIN ${cleanVin} (vui lòng nhập đủ 17 ký tự hợp lệ).`,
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
    let reason: string | undefined;
    if (nextStatus === 'REJECTED') {
      const rawReason = window.prompt('Nhập lý do từ chối hồ sơ bảo hành:');
      if (!rawReason || !rawReason.trim()) {
        setError('Cần nhập lý do khi từ chối hồ sơ bảo hành.');
        return;
      }
      reason = rawReason.trim();
    }
    try {
      await updateStaffWarrantyClaimStatus(claim.id, nextStatus, reason);
      setFeedback(`Đã cập nhật hồ sơ #${claim.id} sang ${warrantyStatusOf(nextStatus).label}.`);
      await loadInitial();
    } catch (err) {
      setError(describeWorkshopError(err, 'Không thể cập nhật trạng thái hồ sơ bảo hành.'));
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
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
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
                    {canApproveClaim && ACTIONABLE_STATUSES.has(claim.status) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleUpdateClaimStatus(claim, 'APPROVED')}
                        >
                          Duyệt claim
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleUpdateClaimStatus(claim, 'REJECTED')}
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
                  <div className="mt-3">
                    <Button size="sm" variant="outline" onClick={() => void handleInviteRecall(camp.id)}>
                      <Send size={13} /> Mời VIN xử lý
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
