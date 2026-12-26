import { DropdownSelect as Select } from '../../shared/components/dropdown-select';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CarFront, CheckCircle2, Megaphone, Plus, RefreshCw, Search, Send, TriangleAlert } from 'lucide-react';
import {
  ApiError,
  checkStaffRecallByVin,
  createStaffRecallCampaign,
  describeWorkshopError,
  inviteStaffRecallVins,
  listStaffRecallCampaigns,
  listStaffRecallVins,
  syncStaffRecallCampaignsFromOem,
  type StaffRecallCheck,
} from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, CardHead, DataTable, Field, Input, Modal, PageHeader, SearchInput, Segmented, Textarea } from '@mekong/ui';
import { formatDate, formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { hasStaffRole } from '../../shared/lib/roles';
import { PaginationBar, useClientPagination } from '../../shared/components/pagination';
import { cn } from '@mekong/ui';

type VinFilter = 'ALL' | 'INVITED' | 'NOT_INVITED' | 'DONE';

const REMEDY_LABEL: Record<string, string> = {
  REPLACE_ALL: 'Thay toàn bộ',
  INSPECT_AND_REPLACE: 'Kiểm tra & thay thế',
  SOFTWARE_UPDATE: 'Cập nhật phần mềm',
  INSPECT_ONLY: 'Chỉ kiểm tra',
};

const EMPTY_FORM = {
  code: '',
  title: '',
  taskName: '',
  remedy: 'REPLACE_ALL',
  vins: '',
};

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;

/** Quyền sync-oem theo đúng @PreAuthorize của RecallCampaignController. */
const SYNC_OEM_ROLES = [
  'SERVICE_ADVISOR',
  'WARRANTY_SPECIALIST',
  'SERVICE_MANAGER',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
];
/** Quyền tạo chiến dịch triệu hồi theo SecurityConfig POST /recalls/campaigns. */
const CREATE_CAMPAIGN_ROLES = ['ADMIN', 'SYSTEM_ADMIN', 'GENERAL_MANAGER', 'WARRANTY_SPECIALIST'];
/** Quyền tra VIN triệu hồi và mời VIN xử lý theo SecurityConfig GET /recalls/check/** & POST /invite. */
const INVITE_AND_CHECK_ROLES = [
  'ADMIN',
  'SYSTEM_ADMIN',
  'SERVICE_ADVISOR',
  'FOREMAN_QC',
  'WARRANTY_SPECIALIST',
];

export function RecallCampaignsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canSyncOem = SYNC_OEM_ROLES.some((role) => hasStaffRole(user?.roles, role));
  const canCreateCampaign = CREATE_CAMPAIGN_ROLES.some((role) => hasStaffRole(user?.roles, role));
  const canInviteVins = INVITE_AND_CHECK_ROLES.some((role) => hasStaffRole(user?.roles, role));
  const canCheckVin = INVITE_AND_CHECK_ROLES.some((role) => hasStaffRole(user?.roles, role));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<VinFilter>('ALL');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [vinCheck, setVinCheck] = useState('');
  const [vinResult, setVinResult] = useState<StaffRecallCheck | null>(null);
  const [vinError, setVinError] = useState('');

  const campaignsQuery = useQuery({
    queryKey: ['staff-recall-campaigns'],
    queryFn: () => listStaffRecallCampaigns(),
    staleTime: 60_000,
  });
  const campaigns = campaignsQuery.data ?? [];
  const selected =
    campaigns.find(
      (campaign) =>
        campaign.id === selectedId ||
        (selectedId != null && campaign.campaignCode.toUpperCase() === selectedId.toUpperCase()),
    ) ??
    campaigns[0] ??
    null;
  const effectiveId = selected?.id ?? '';

  const vinsQuery = useQuery({
    queryKey: ['staff-recall-vins', effectiveId],
    queryFn: () => listStaffRecallVins(effectiveId),
    enabled: Boolean(effectiveId),
  });
  const campaignVins = vinsQuery.data ?? [];

  const visibleVins = useMemo(
    () =>
      campaignVins.filter((row) => {
        const done = row.resolved || (row.completionStatus != null && row.completionStatus !== 'NOT_STARTED');
        const matchFilter =
          filter === 'ALL' ||
          (filter === 'INVITED' && row.invited) ||
          (filter === 'NOT_INVITED' && !row.invited) ||
          (filter === 'DONE' && done);
        const text = `${row.vin} ${row.licensePlate ?? ''} ${row.customerName ?? ''} ${row.vehicleModel ?? ''}`.toLowerCase();
        return matchFilter && text.includes(query.toLowerCase());
      }),
    [campaignVins, filter, query],
  );

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 3500);
  };
  const pagination = useClientPagination(visibleVins, {
    resetKey: `${effectiveId}|${filter}|${query}`,
  });

  const refreshVins = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-recall-vins', effectiveId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-recall-campaigns'] });
  };

  const vinCheckMutation = useMutation({
    mutationFn: (vin: string) => checkStaffRecallByVin(vin),
    onSuccess: (result) => {
      setVinResult(result);
      setVinError('');
    },
    onError: (mutationError) => {
      setVinResult(null);
      setVinError(describeWorkshopError(mutationError, 'Không tra được VIN. Kiểm tra lại 17 ký tự.'));
    },
  });

  const submitVinCheck = () => {
    const vin = vinCheck.trim().toUpperCase();
    setVinError('');
    if (!VIN_RE.test(vin)) {
      setVinResult(null);
      setVinError('VIN phải đúng 17 ký tự (không dùng I, O, Q).');
      return;
    }
    vinCheckMutation.mutate(vin);
  };

  const inviteMutation = useMutation({
    mutationFn: (vins?: string[]) => inviteStaffRecallVins(effectiveId, vins),
    onSuccess: (invited) => {
      refreshVins();
      notify(`Đã đánh dấu mời ${invited.length} khách (BE chưa gửi email/SMS).`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không gửi được lời mời.'));
      setFlash(null);
    },
  });

  const syncOemMutation = useMutation({
    mutationFn: () => syncStaffRecallCampaignsFromOem(),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-recall-campaigns'] });
      if (result.campaign?.id) {
        setSelectedId(result.campaign.id);
        void queryClient.invalidateQueries({ queryKey: ['staff-recall-vins', result.campaign.id] });
      } else {
        void queryClient.invalidateQueries({ queryKey: ['staff-recall-vins'] });
      }
      notify(
        `Đã đồng bộ ${result.campaign?.campaignCode ?? 'chiến dịch'} từ hãng: thêm ${result.vinsAdded} VIN, tổng ${result.totalVins} VIN.`,
      );
    },
    onError: (mutationError) => {
      setError(
        mutationError instanceof ApiError && mutationError.status === 502
          ? 'Không kết nối được hệ thống triệu hồi của hãng (OEM) hoặc dữ liệu hãng trả về không hợp lệ. Chiến dịch giữ nguyên, thử lại sau ít phút.'
          : describeWorkshopError(mutationError, 'Không đồng bộ được chiến dịch triệu hồi từ hãng.'),
      );
      setFlash(null);
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createStaffRecallCampaign({
        campaignCode: form.code.trim().toUpperCase(),
        title: form.title.trim(),
        defaultTaskName: form.taskName.trim(),
        remedyType: form.remedy,
        vins: form.vins
          .split(/[\n,;\s]+/)
          .map((value) => value.trim().toUpperCase())
          .filter(Boolean),
      }),
    onSuccess: (campaign) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-recall-campaigns'] });
      setSelectedId(campaign.id);
      setForm(EMPTY_FORM);
      setCreateError(null);
      setCreateOpen(false);
      notify(`Đã tạo chiến dịch ${campaign.campaignCode}.`);
    },
    onError: (mutationError) => {
      setCreateError(
        describeWorkshopError(mutationError, 'Không tạo được chiến dịch. Kiểm tra mã/tiêu đề/hạng mục.'),
      );
      setFlash(null);
    },
  });

  const invited = campaignVins.filter((row) => row.invited).length;
  const completed = campaignVins.filter(
    (row) => row.resolved || (row.completionStatus != null && row.completionStatus !== 'NOT_STARTED'),
  ).length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Bảo hành & triệu hồi · Chuyên viên bảo hành"
        title="Chiến dịch triệu hồi"
        sub="Nhận danh sách VIN từ hãng, mời khách đưa xe vào xưởng và theo dõi tiến độ xử lý."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {campaigns.filter((campaign) => campaign.status === 'ACTIVE').length} đang hiệu lực
            </Badge>
            {canSyncOem ? (
              <Button
                variant="outline"
                onClick={() => syncOemMutation.mutate()}
                disabled={syncOemMutation.isPending || campaignsQuery.isFetching}
              >
                <RefreshCw size={15} className={syncOemMutation.isPending ? 'animate-spin' : undefined} />{' '}
                {syncOemMutation.isPending ? 'Đang đồng bộ OEM…' : 'Đồng bộ từ hãng'}
              </Button>
            ) : null}
            {canCreateCampaign ? (
              <Button
                onClick={() => {
                  setCreateError(null);
                  setCreateOpen(true);
                }}
              >
                <Plus size={15} /> Nhập chiến dịch
              </Button>
            ) : null}
          </>
        }
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}
      {error ? (
        <div className="fade-in rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      {canCheckVin ? (
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-extrabold tracking-wide text-muted uppercase">Tra VIN theo chiến dịch</span>
          <div className="w-64">
            <Input
              value={vinCheck}
              placeholder="17 ký tự VIN"
              className="font-mono uppercase"
              onChange={(event) => setVinCheck(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitVinCheck();
              }}
            />
          </div>
          <Button variant="outline" size="sm" onClick={submitVinCheck} disabled={vinCheckMutation.isPending}>
            <Search size={13} /> {vinCheckMutation.isPending ? 'Đang tra…' : 'Kiểm tra'}
          </Button>
          {vinResult ? (
            vinResult.recallFound ? (
              <Badge tone="danger">
                <TriangleAlert size={11} /> Thuộc {vinResult.campaigns.length} chiến dịch
              </Badge>
            ) : (
              <Badge tone="success">
                <CheckCircle2 size={11} /> Không thuộc chiến dịch nào
              </Badge>
            )
          ) : null}
        </div>
        {vinError ? <p className="mt-2 text-[11px] font-semibold text-red-600">{vinError}</p> : null}
        {vinResult?.recallFound ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {vinResult.campaigns.map((campaign) => (
              <button
                key={`${campaign.id}-${campaign.campaignCode}`}
                type="button"
                onClick={() => {
                  const matched = campaigns.find(
                    (item) =>
                      item.id === campaign.id ||
                      item.campaignCode.toUpperCase() === campaign.campaignCode.toUpperCase(),
                  );
                  if (matched) {
                    setSelectedId(matched.id);
                    setVinError('');
                  } else {
                    setVinError(
                      `Chiến dịch ${campaign.campaignCode} chưa có trong danh sách nội bộ (có thể cần đồng bộ từ hãng).`,
                    );
                  }
                }}
                className="rounded-lg border border-line px-2.5 py-1 text-left text-[10.5px] transition-colors hover:border-ink/30"
              >
                <span className="font-mono text-muted">{campaign.campaignCode}</span> ·{' '}
                <span className="font-bold text-ink">{campaign.title}</span>
              </button>
            ))}
          </div>
        ) : null}
        {vinResult && !vinResult.recallFound ? (
          <p className="mt-2 text-[10.5px] text-muted">Xe không nằm trong danh sách VIN bị ảnh hưởng.</p>
        ) : null}
      </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="self-start">
          <CardHead title="Chiến dịch" sub={`${campaigns.length} chiến dịch`} />
          <div className="flex max-h-[640px] flex-col gap-1.5 overflow-y-auto p-2">
            {campaignsQuery.isPending ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">Đang tải…</p>
            ) : campaignsQuery.isError ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-red-600">
                {describeWorkshopError(campaignsQuery.error, 'Không tải được chiến dịch.')}
              </p>
            ) : campaigns.length === 0 ? (
              <p className="px-3 py-8 text-center text-[11.5px] text-muted">Chưa có chiến dịch nào.</p>
            ) : (
              campaigns.map((campaign) => (
                <button
                  key={campaign.id}
                  type="button"
                  onClick={() => setSelectedId(campaign.id)}
                  className={cn(
                    'rounded-xl border p-3 text-left transition-colors',
                    campaign.id === effectiveId ? 'border-ink bg-mist/60' : 'border-line hover:border-ink/20',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-muted">{campaign.campaignCode}</span>
                    <Badge tone={statusOf(campaign.status).tone}>{statusOf(campaign.status).label}</Badge>
                  </div>
                  <p className="mt-1 text-[12.5px] font-extrabold text-ink">{campaign.title}</p>
                  <p className="mt-0.5 text-[10.5px] text-muted">
                    {REMEDY_LABEL[campaign.remedyType ?? ''] ?? campaign.remedyType ?? 'Chưa rõ biện pháp'} · hạng mục{' '}
                    {campaign.defaultTaskName}
                  </p>
                </button>
              ))
            )}
          </div>
        </Card>

        {selected ? (
          <div className="flex flex-col gap-4">
            <Card>
              <CardHead
                title={selected.title}
                sub={`${selected.campaignCode} · ban hành ${formatDate(selected.issuedAt ?? selected.createdAt)}`}
                action={<Badge tone={statusOf(selected.status).tone}>{statusOf(selected.status).label}</Badge>}
              />
              <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  ['Biện pháp', REMEDY_LABEL[selected.remedyType ?? ''] ?? selected.remedyType ?? '—'],
                  ['Hạng mục tự gắn', selected.defaultTaskName],
                  ['Giờ công', selected.laborHours != null ? `${selected.laborHours} giờ` : '—'],
                  ['Phạm vi', `${campaignVins.length} VIN`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-line p-2.5 text-[11.5px]">
                    <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                    <p className="mt-0.5 font-bold text-ink">{value}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-[11px]">
                <span className="text-muted">Phụ tùng thu hồi:</span>
                <span className="font-mono font-bold text-ink">{selected.requiredPartCode ?? 'Không cần'}</span>
                <span className="ml-auto text-muted">
                  Đã mời {invited}/{campaignVins.length} · hoàn tất {completed}
                </span>
              </div>
            </Card>

            <Card>
              <CardHead
                title="Danh sách VIN bị ảnh hưởng"
                sub="Mời khách đưa xe vào xưởng; trạng thái xử lý theo Job Card."
                action={
                  canInviteVins ? (
                    <Button
                      size="sm"
                      onClick={() => inviteMutation.mutate(undefined)}
                      disabled={inviteMutation.isPending || campaignVins.every((row) => row.invited)}
                    >
                      <Send size={12} /> Mời tất cả chưa gửi
                    </Button>
                  ) : undefined
                }
              />
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
                <SearchInput value={query} onChange={setQuery} placeholder="Tìm VIN, biển số, khách…" className="w-full sm:w-64" />
                <Segmented
                  value={filter}
                  onChange={setFilter}
                  items={[
                    { id: 'ALL', label: 'Tất cả', count: campaignVins.length },
                    { id: 'NOT_INVITED', label: 'Chưa mời' },
                    { id: 'INVITED', label: 'Đã mời' },
                    { id: 'DONE', label: 'Đã xử lý' },
                  ]}
                />
              </div>
              {vinsQuery.isPending ? (
                <p className="px-4 py-8 text-center text-[11.5px] text-muted">Đang tải VIN…</p>
              ) : (
                <>
                  <DataTable
                    rows={pagination.pageItems}
                  rowKey={(row) => row.id}
                  columns={[
                    {
                      key: 'vin',
                      header: 'VIN',
                      render: (row) => (
                        <div>
                          <p className="font-mono text-[10.5px] text-ink">{row.vin}</p>
                          <p className="text-[10.5px] text-muted">{row.licensePlate ?? '—'}</p>
                        </div>
                      ),
                    },
                    {
                      key: 'vehicle',
                      header: 'Xe / Khách hàng',
                      render: (row) => (
                        <div>
                          <p className="font-semibold text-ink">{row.vehicleModel ?? '—'}</p>
                          <p className="text-[11px] text-muted">
                            {row.customerName ?? 'Chưa đối chiếu'} · {row.customerPhone ?? '—'}
                          </p>
                        </div>
                      ),
                    },
                    {
                      key: 'soldAt',
                      header: 'Ngày bán',
                      render: (row) => <span className="tabular-nums">{row.soldAt ? formatDate(row.soldAt) : '—'}</span>,
                    },
                    {
                      key: 'invited',
                      header: 'Lời mời',
                      render: (row) => (
                        <div className="flex flex-col items-start gap-1">
                          <Badge tone={row.invited ? 'success' : 'neutral'}>{row.invited ? 'Đã mời' : 'Chưa mời'}</Badge>
                          {row.invitedAt ? <span className="text-[9.5px] text-muted">{formatDateTime(row.invitedAt)}</span> : null}
                        </div>
                      ),
                    },
                    {
                      key: 'completion',
                      header: 'Hoàn thành',
                      render: (row) => (
                        <Badge tone={row.resolved ? 'success' : 'neutral'}>
                          {row.resolved ? 'Đã xử lý' : statusOf(row.completionStatus ?? 'NOT_STARTED').label}
                        </Badge>
                      ),
                    },
                    {
                      key: 'action',
                      header: '',
                      align: 'right',
                      render: (row) =>
                        !canInviteVins || row.invited ? null : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={inviteMutation.isPending}
                            onClick={() => inviteMutation.mutate([row.vin])}
                          >
                            <Send size={12} /> Mời
                          </Button>
                        ),
                    },
                    ]}
                  />
                  <PaginationBar
                    page={pagination.page}
                    pageSize={pagination.pageSize}
                    total={pagination.total}
                    startIndex={pagination.startIndex}
                    endIndex={pagination.endIndex}
                    onPageChange={pagination.setPage}
                    onPageSizeChange={pagination.setPageSize}
                    itemLabel="VIN"
                  />
                </>
              )}
            </Card>

            <p className="flex flex-col gap-1 text-[10.5px] text-muted">
              <span className="flex items-center gap-1.5">
                <CarFront size={11} /> Khi tạo Job Card từ lịch hẹn, BE tự gắn hạng mục “{selected.defaultTaskName}”.
              </span>
              <span className="flex items-center gap-1.5">
                <Megaphone size={11} /> Mời khách hiện chỉ đánh dấu trong DB; gửi email/SMS chưa được BE triển khai.
              </span>
              <span className="flex items-center gap-1.5">
                <RefreshCw size={11} /> “Đồng bộ từ hãng” gọi OEM để cập nhật chiến dịch và bổ sung VIN còn thiếu; VIN đã có
                không bị ghi đè.
              </span>
            </p>
          </div>
        ) : null}
      </div>

      <Modal
        open={createOpen}
        onClose={() => {
          if (createMutation.isPending) return;
          setCreateOpen(false);
          setCreateError(null);
        }}
        title="Nhập chiến dịch triệu hồi"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setCreateOpen(false);
                setCreateError(null);
              }}
              disabled={createMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              onClick={() => {
                setCreateError(null);
                createMutation.mutate();
              }}
              disabled={!form.code || !form.title || !form.taskName || createMutation.isPending}
            >
              Tạo chiến dịch
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mã chiến dịch" required>
            <Input
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value })}
              placeholder="RECALL-DEMO-003"
              className="font-mono"
            />
          </Field>
          <Field label="Biện pháp">
            <Select value={form.remedy} onChange={(event) => setForm({ ...form, remedy: event.target.value })}>
              {Object.entries(REMEDY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tiêu đề" required className="sm:col-span-2">
            <Input
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Mô tả đợt triệu hồi"
            />
          </Field>
          <Field label="Hạng mục tự gắn vào Job Card" required className="sm:col-span-2">
            <Input
              value={form.taskName}
              onChange={(event) => setForm({ ...form, taskName: event.target.value })}
              placeholder="Thay cụm cảm biến túi khí hành khách"
            />
          </Field>
          <Field label="Danh sách VIN" hint="Mỗi dòng một VIN, có thể dán từ file hãng" className="sm:col-span-2">
            <Textarea
              value={form.vins}
              onChange={(event) => setForm({ ...form, vins: event.target.value })}
              placeholder={'MR0KB3CD500123401\nMR0KB3CD500123388'}
              className="font-mono text-[11px]"
            />
          </Field>
          {createError ? (
            <p
              role="alert"
              className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 sm:col-span-2"
            >
              {createError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
