import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiEndpoints } from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, PageHeader, SearchInput } from '@mekong/ui';
import { AlertTriangle, CheckCircle2, Search, Send, ShieldCheck } from 'lucide-react';

interface WarrantyClaimItem {
  id: string;
  vin?: string;
  claimCode?: string;
  issueDescription?: string;
  status?: string;
  createdAt?: string;
}

interface RecallCampaignItem {
  id: string;
  campaignCode?: string;
  title?: string;
  description?: string;
  status?: string;
}

interface VinPolicyResult {
  vin?: string;
  eligible?: boolean;
  expiryDate?: string;
  kmLimit?: number;
  remainingKm?: number;
  policyName?: string;
}

export function WarrantyPage() {
  const { session } = useAuth();
  const [claims, setClaims] = useState<WarrantyClaimItem[]>([]);
  const [campaigns, setCampaigns] = useState<RecallCampaignItem[]>([]);
  const [vinQuery, setVinQuery] = useState('');
  const [policy, setPolicy] = useState<VinPolicyResult | null>(null);
  const [recallNotice, setRecallNotice] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const headers = useCallback(
    () => ({
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
    }),
    [session?.accessToken],
  );

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [claimsRes, campaignsRes] = await Promise.all([
        fetch(`${apiEndpoints.workshop}/api/v1/services/warranty-claims`, { headers: headers() }),
        fetch(`${apiEndpoints.workshop}/api/v1/services/recalls/campaigns`, { headers: headers() }),
      ]);
      if (claimsRes.ok) {
        const claimsData = (await claimsRes.json()) as WarrantyClaimItem[] | { data?: WarrantyClaimItem[] };
        setClaims(Array.isArray(claimsData) ? claimsData : (claimsData.data ?? []));
      }
      if (campaignsRes.ok) {
        const campData = (await campaignsRes.json()) as RecallCampaignItem[] | { data?: RecallCampaignItem[] };
        setCampaigns(Array.isArray(campData) ? campData : (campData.data ?? []));
      }
    } catch {
      setError('Không thể tải dữ liệu bảo hành và chiến dịch triệu hồi từ máy chủ xưởng.');
    } finally {
      setLoading(false);
    }
  }, [headers]);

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
      const [policyRes, recallRes] = await Promise.all([
        fetch(`${apiEndpoints.workshop}/api/v1/services/vehicles/${encodeURIComponent(cleanVin)}/warranty-policy`, {
          headers: headers(),
        }),
        fetch(`${apiEndpoints.workshop}/api/v1/services/recalls/check/${encodeURIComponent(cleanVin)}`, {
          headers: headers(),
        }),
      ]);
      if (policyRes.ok) {
        const data = (await policyRes.json()) as VinPolicyResult;
        setPolicy(data);
      }
      if (recallRes.ok) {
        const recallData = await recallRes.json();
        const hasRecall = Array.isArray(recallData) ? recallData.length > 0 : Boolean(recallData?.affected);
        setRecallNotice(
          hasRecall
            ? `VIN ${cleanVin} thuộc diện chiến dịch triệu hồi đang hoạt động.`
            : `VIN ${cleanVin} hiện không có cảnh báo triệu hồi.`,
        );
      }
    } catch {
      setError('Không thể tra cứu thông tin bảo hành theo số VIN.');
    }
  };

  const handleUpdateClaimStatus = async (claimId: string, nextStatus: string) => {
    setError('');
    setFeedback('');
    try {
      const res = await fetch(`${apiEndpoints.workshop}/api/v1/services/warranty-claims/${claimId}/status`, {
        method: 'PATCH',
        headers: headers(),
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        throw new Error('Không thể cập nhật trạng thái claim bảo hành.');
      }
      setFeedback(`Đã cập nhật trạng thái claim sang ${nextStatus}.`);
      await loadInitial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi cập nhật claim.');
    }
  };

  const handleInviteRecall = async (campaignId: string) => {
    setError('');
    setFeedback('');
    try {
      const res = await fetch(`${apiEndpoints.workshop}/api/v1/services/recalls/campaigns/${campaignId}/invite`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        throw new Error('Không thể gửi lời mời VIN cho chiến dịch triệu hồi.');
      }
      setFeedback('Đã gửi thông báo mời xử lý triệu hồi cho các VIN bị ảnh hưởng.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi gửi lời mời triệu hồi.');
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
              placeholder="Nhập số VIN (VD: VNMAK3S2026000001)..."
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
                {policy.policyName && <p className="mt-1">Gói: {policy.policyName}</p>}
                {policy.expiryDate && <p className="mt-1">Hạn: {policy.expiryDate}</p>}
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
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
            <CheckCircle2 size={16} /> Yêu cầu Bảo hành (Warranty Claims)
          </h2>
          {claims.length === 0 ? (
            <p className="text-sm text-muted">Chưa có warranty claim nào trong hệ thống.</p>
          ) : (
            <div className="space-y-3">
              {claims.map((claim) => (
                <div key={claim.id} className="rounded-xl border border-line p-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">{claim.claimCode ?? claim.id.slice(0, 8)}</span>
                    <Badge tone="neutral">{claim.status ?? 'PENDING'}</Badge>
                  </div>
                  {claim.vin && <p className="mt-1 font-mono text-xs text-muted">VIN: {claim.vin}</p>}
                  {claim.issueDescription && <p className="mt-1 text-ink-2">{claim.issueDescription}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleUpdateClaimStatus(claim.id, 'APPROVED')}
                    >
                      Duyệt claim
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleUpdateClaimStatus(claim.id, 'REJECTED')}
                    >
                      Từ chối
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
            <AlertTriangle size={16} /> Chiến dịch Triệu hồi (Recall Campaigns)
          </h2>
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
