import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Send, ShieldAlert, XCircle } from 'lucide-react';
import {
  createStaffWarrantyClaim,
  createStaffWarrantyClaimFromJobCard,
  describeWorkshopError,
  listStaffWarrantyClaims,
  payoutStaffWarrantyClaimFromOem,
  submitStaffWarrantyClaimToOem,
  updateStaffWarrantyClaimStatus,
  type StaffWarrantyClaim,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  Field,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Segmented,
  Select,
  Textarea,
} from '@mekong/ui';
import { formatDate, formatDateTime, formatVND } from '@mekong/ui';
import { useAuth } from '@mekong/auth';
import { ReturnedPartsPanel } from '../../features/service/components/ReturnedPartsPanel';
import { warrantyStatusOf } from '../../shared/lib/warranty-status';
import { FilterBar } from '../../shared/components/filter-bar';
import { PaginationBar, useClientPagination } from '../../shared/components/pagination';
import { DatePicker } from '../../shared/components/date-picker';
import { cn } from '@mekong/ui';

type Filter = 'ALL' | 'SUBMITTED' | 'OPEN' | 'PENDING_APPROVAL' | 'APPROVED' | 'PAID' | 'REJECTED' | 'CLOSED';

const FLOW = ['SUBMITTED', 'OPEN', 'PENDING_APPROVAL', 'APPROVED', 'PAID', 'CLOSED'];

const normalizeRole = (role: string) => role.replace(/^ROLE_/i, '').toUpperCase();

const UPDATE_ROLES = [
  'SERVICE_ADVISOR',
  'WARRANTY_SPECIALIST',
  'SERVICE_MANAGER',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
];

/** Duyệt/từ chối/chi trả/đóng hồ sơ: không gồm SERVICE_ADVISOR. */
const DECISION_ROLES = [
  'WARRANTY_SPECIALIST',
  'SERVICE_MANAGER',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
  'MANAGER',
  'GM',
];

/** Quyền lập hồ sơ mới qua POST /warranty-claims theo SecurityConfig.java (không gồm GENERAL_MANAGER). */
const CREATE_CLAIM_ROLES = ['ADMIN', 'SYSTEM_ADMIN', 'SERVICE_ADVISOR', 'WARRANTY_SPECIALIST'];

/** Phụ tùng thu hồi: không gồm MANAGER/GM theo ma trận quyền BE. */
const RETURNED_PART_ROLES = [
  'WARRANTY_SPECIALIST',
  'FOREMAN_QC',
  'SERVICE_ADVISOR',
  'SERVICE_MANAGER',
  'ADMIN',
  'SYSTEM_ADMIN',
  'GENERAL_MANAGER',
];

const EMPTY_FORM = { vin: '', customerName: '', issue: '' };
const EMPTY_JOB_CARD_CLAIM_FORM = {
  jobCardId: '',
  claimType: 'WARRANTY',
  issueDescription: '',
  oemLaborRate: '',
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function claimTypeLabel(value?: string | null): string {
  if (value === 'RECALL') return 'Triệu hồi';
  if (value === 'WARRANTY') return 'Bảo hành';
  return 'Chưa xác định';
}

export function WarrantyClaimsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const roleSet = new Set((user?.roles ?? []).map(normalizeRole));
  const canUpdateClaim = UPDATE_ROLES.some((role) => roleSet.has(role));
  const canCreateClaim = CREATE_CLAIM_ROLES.some((role) => roleSet.has(role));
  const canApproveClaim = DECISION_ROLES.some((role) => roleSet.has(role));
  const canManageReturnedParts = RETURNED_PART_ROLES.some((role) => roleSet.has(role));
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [fromDay, setFromDay] = useState('');
  const [toDay, setToDay] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fromJobCardOpen, setFromJobCardOpen] = useState(false);
  const [jobCardClaimForm, setJobCardClaimForm] = useState(EMPTY_JOB_CARD_CLAIM_FORM);
  const [jobCardClaimError, setJobCardClaimError] = useState<string | null>(null);
  const [oemSubmitClaim, setOemSubmitClaim] = useState<StaffWarrantyClaim | null>(null);
  const [oemForm, setOemForm] = useState({ claimedAmount: '', notes: '' });
  const [oemError, setOemError] = useState<string | null>(null);
  const [rejectClaim, setRejectClaim] = useState<StaffWarrantyClaim | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const claimsQuery = useQuery({
    queryKey: ['staff-warranty-claims'],
    queryFn: () => listStaffWarrantyClaims(),
    staleTime: 30_000,
  });
  const claims = claimsQuery.data ?? [];
  const selected = claims.find((row) => row.id === selectedId) ?? null;

  const visible = useMemo(
    () =>
      claims.filter((row) => {
        const matchFilter = filter === 'ALL' || row.status === filter;
        const claimDay = row.claimDate?.slice(0, 10) ?? '';
        const matchFrom = !fromDay || (claimDay !== '' && claimDay >= fromDay);
        const matchTo = !toDay || (claimDay !== '' && claimDay <= toDay);
        const text = `${row.id} ${row.vin} ${row.customerName ?? ''} ${row.issueDescription ?? ''} ${row.oemRef ?? ''}`.toLowerCase();
        return matchFilter && matchFrom && matchTo && text.includes(query.toLowerCase());
      }),
    [claims, filter, fromDay, toDay, query],
  );

  const notify = (message: string) => {
    setFlash(message);
    setError(null);
    setTimeout(() => setFlash(null), 3500);
  };
  const pagination = useClientPagination(visible, {
    resetKey: `${filter}|${fromDay}|${toDay}|${query}`,
  });

  const statusMutation = useMutation({
    mutationFn: (input: { claim: StaffWarrantyClaim; status: string; reason?: string }) =>
      updateStaffWarrantyClaimStatus(input.claim.id, input.status, input.reason),
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims'] });
      notify(`Hồ sơ #${claim.id} → ${warrantyStatusOf(claim.status).label}.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không cập nhật được trạng thái hồ sơ.'));
      setFlash(null);
    },
  });

  const oemSubmitMutation = useMutation({
    mutationFn: (input: { claim: StaffWarrantyClaim; claimedAmount?: number; notes?: string }) =>
      submitStaffWarrantyClaimToOem(input.claim.id, {
        ...(input.claimedAmount != null ? { claimedAmount: input.claimedAmount } : {}),
        ...(input.notes ? { notes: input.notes } : {}),
      }),
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims'] });
      setOemSubmitClaim(null);
      setOemError(null);
      setOemForm({ claimedAmount: '', notes: '' });
      notify(
        `Đã gửi hồ sơ #${claim.id} sang hãng${claim.oemRef ? ` · mã OEM ${claim.oemRef}` : ''} → ${warrantyStatusOf(claim.status).label}.`,
      );
    },
    onError: (mutationError) => {
      setOemError(describeWorkshopError(mutationError, 'Không gửi được hồ sơ sang hãng. Thử lại sau.'));
      setFlash(null);
    },
  });

  const oemPayoutMutation = useMutation({
    mutationFn: (claim: StaffWarrantyClaim) => payoutStaffWarrantyClaimFromOem(claim.id),
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims'] });
      notify(`Hãng đã chi trả hồ sơ #${claim.id}${claim.paidAt ? ` · ${formatDateTime(claim.paidAt)}` : ''}.`);
    },
    onError: (mutationError) => {
      setError(describeWorkshopError(mutationError, 'Không xác nhận được chi trả từ hãng. Thử lại sau.'));
      setFlash(null);
    },
  });

  const hasOemRef = (claim: StaffWarrantyClaim) => Boolean(claim.oemRef && claim.oemRef.trim());
  const isOemSubmitTable = (claim: StaffWarrantyClaim) =>
    ['SUBMITTED', 'OPEN', 'PENDING_APPROVAL'].includes(claim.status) && !hasOemRef(claim);
  const actionBusy =
    statusMutation.isPending || oemSubmitMutation.isPending || oemPayoutMutation.isPending;

  const openOemSubmitModal = (claim: StaffWarrantyClaim) => {
    setOemSubmitClaim(claim);
    setOemError(null);
    setOemForm({
      claimedAmount:
        claim.claimedAmount != null
          ? String(claim.claimedAmount)
          : claim.approvedAmount != null
            ? String(claim.approvedAmount)
            : '',
      notes: '',
    });
    setError(null);
  };

  const submitOemClaim = () => {
    if (!oemSubmitClaim) return;
    setOemError(null);
    let claimedAmount: number | undefined;
    const rawAmount = oemForm.claimedAmount.trim().replace(/,/g, '');
    if (rawAmount) {
      const parsed = Number(rawAmount);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setOemError('Số tiền đề nghị bảo hành không hợp lệ (cần số không âm).');
        setFlash(null);
        return;
      }
      claimedAmount = parsed;
    }
    oemSubmitMutation.mutate({
      claim: oemSubmitClaim,
      claimedAmount,
      notes: oemForm.notes.trim() || undefined,
    });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createStaffWarrantyClaim({
        vin: form.vin.trim().toUpperCase(),
        ...(form.customerName.trim() ? { customerName: form.customerName.trim() } : {}),
        issueDescription: form.issue.trim(),
      }),
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims'] });
      setForm(EMPTY_FORM);
      setCreateError(null);
      setCreateOpen(false);
      notify(`Đã lập hồ sơ #${claim.id} cho VIN ${claim.vin}.`);
    },
    onError: (mutationError) => {
      setCreateError(
        describeWorkshopError(mutationError, 'Không lập được hồ sơ. Kiểm tra VIN và hạn bảo hành.'),
      );
      setFlash(null);
    },
  });

  const fromJobCardMutation = useMutation({
    mutationFn: () => {
      const jobCardId = jobCardClaimForm.jobCardId.trim();
      if (!UUID_RE.test(jobCardId)) {
        throw new Error('Job Card ID phải là UUID hợp lệ.');
      }
      let oemLaborRate: number | undefined;
      const rawRate = jobCardClaimForm.oemLaborRate.trim().replace(/,/g, '');
      if (rawRate) {
        const parsed = Number(rawRate);
        if (!Number.isFinite(parsed)) {
          throw new Error('Đơn giá công OEM không hợp lệ.');
        }
        oemLaborRate = parsed;
      }
      return createStaffWarrantyClaimFromJobCard(jobCardId, {
        claimType: jobCardClaimForm.claimType,
        ...(jobCardClaimForm.issueDescription.trim()
          ? { issueDescription: jobCardClaimForm.issueDescription.trim() }
          : {}),
        ...(oemLaborRate != null ? { oemLaborRate } : {}),
      });
    },
    onSuccess: (claim) => {
      void queryClient.invalidateQueries({ queryKey: ['staff-warranty-claims'] });
      setFromJobCardOpen(false);
      setJobCardClaimForm(EMPTY_JOB_CARD_CLAIM_FORM);
      setJobCardClaimError(null);
      notify(`Đã lập hồ sơ #${claim.id} từ Job Card.`);
    },
    onError: (mutationError) => {
      if (mutationError instanceof Error && /UUID hợp lệ|không hợp lệ/.test(mutationError.message)) {
        setJobCardClaimError(mutationError.message);
        return;
      }
      setJobCardClaimError(
        describeWorkshopError(mutationError, 'Không lập được hồ sơ từ Job Card. Kiểm tra trạng thái Job Card.'),
      );
    },
  });

  const updateStatus = (claim: StaffWarrantyClaim, status: string) => {
    if (status === 'REJECTED') {
      setRejectClaim(claim);
      setRejectReason('');
      setRejectError(null);
      return;
    }
    statusMutation.mutate({ claim, status });
  };

  const submitRejectClaim = () => {
    if (!rejectClaim || statusMutation.isPending) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setRejectError('Cần nhập lý do khi từ chối hồ sơ bảo hành.');
      return;
    }
    setRejectError(null);
    statusMutation.mutate(
      { claim: rejectClaim, status: 'REJECTED', reason },
      {
        onSuccess: () => {
          setRejectClaim(null);
          setRejectReason('');
        },
        onError: (mutationError) => {
          setRejectError(
            describeWorkshopError(mutationError, 'Không cập nhật được trạng thái hồ sơ.'),
          );
        },
      },
    );
  };

  const submitted = claims.filter((row) => row.status === 'SUBMITTED').length;
  const inProgress = claims.filter((row) => row.status === 'OPEN' || row.status === 'PENDING_APPROVAL').length;
  const approved = claims.filter((row) => row.status === 'APPROVED').length;
  const paid = claims.filter((row) => row.status === 'PAID').length;
  const rejectedOrClosed = claims.filter(
    (row) => row.status === 'REJECTED' || row.status === 'COMPLETED' || row.status === 'CLOSED' || row.status === 'CANCELLED',
  ).length;
  const stepIndex = selected ? FLOW.indexOf(selected.status) : -1;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Bảo hành & triệu hồi · Chuyên viên bảo hành"
        title="Hồ sơ bảo hành"
        sub="Lập hồ sơ claim, gửi hãng và theo dõi duyệt/từ chối trên workshop-service."
        actions={
          <>
            <Badge tone="brand" className="px-3 py-1.5 text-[11px]">
              {submitted + inProgress} đang xử lý
            </Badge>
            {canUpdateClaim ? (
              <Button
                variant="outline"
                onClick={() => {
                  setJobCardClaimError(null);
                  setJobCardClaimForm(EMPTY_JOB_CARD_CLAIM_FORM);
                  setFromJobCardOpen(true);
                }}
              >
                <Plus size={15} /> Lập từ Job Card
              </Button>
            ) : null}
            {canCreateClaim ? (
              <Button
                onClick={() => {
                  setCreateError(null);
                  setCreateOpen(true);
                }}
              >
                <Plus size={15} /> Lập hồ sơ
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: 'Chờ xử lý', value: submitted, hint: 'Hồ sơ mới lập' },
          { label: 'Đang xử lý', value: inProgress, hint: 'Đang mở / chờ duyệt' },
          { label: 'Được bảo hành', value: approved, hint: 'Hãng đã duyệt, chờ chi trả' },
          { label: 'Đã chi trả', value: paid, hint: 'Hãng đã chi trả' },
          { label: 'Từ chối / đã đóng', value: rejectedOrClosed, hint: 'Từ chối, hoàn tất hoặc hủy' },
        ].map((item) => (
          <Card key={item.label} className="p-4">
            <p className="text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">{item.label}</p>
            <p className="mt-1 text-[20px] font-extrabold text-ink tabular-nums">{item.value}</p>
            <p className="text-[11px] text-muted">{item.hint}</p>
          </Card>
        ))}
      </div>

      <FilterBar className="gap-2.5">
        <div className="flex w-full flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Tìm mã hồ sơ, VIN, khách."
            className="w-full min-w-44 flex-1 sm:max-w-80"
          />
          <div className="w-40">
            <DatePicker value={fromDay} onChange={setFromDay} ariaLabel="Từ ngày" />
          </div>
          <span className="text-[11.5px] font-semibold text-muted">→</span>
          <div className="w-40">
            <DatePicker value={toDay} onChange={setToDay} ariaLabel="Đến ngày" />
          </div>
          {filter !== 'ALL' || query || fromDay || toDay ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFilter('ALL');
                setQuery('');
                setFromDay('');
                setToDay('');
              }}
            >
              Bỏ lọc
            </Button>
          ) : null}
        </div>
        <div className="flex w-full items-center gap-2 overflow-x-auto border-t border-line/70 pt-2">
          <Segmented
            value={filter}
            onChange={setFilter}
            items={[
              { id: 'ALL', label: 'Tất cả', count: claims.length },
              { id: 'SUBMITTED', label: 'Chờ xử lý' },
              { id: 'OPEN', label: 'Đang xử lý' },
              { id: 'PENDING_APPROVAL', label: 'Chờ duyệt' },
              { id: 'APPROVED', label: 'Đã duyệt' },
              { id: 'PAID', label: 'Đã chi trả' },
              { id: 'REJECTED', label: 'Từ chối' },
              { id: 'CLOSED', label: 'Đã đóng' },
            ]}
          />
        </div>
      </FilterBar>

      <Card>
        {claimsQuery.isPending ? (
          <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
            Đang tải hồ sơ bảo hành.
          </div>
        ) : claimsQuery.isError ? (
          <p className="px-4 py-8 text-center text-[12px] text-red-600">
            {describeWorkshopError(claimsQuery.error, 'Không tải được hồ sơ bảo hành.')}
          </p>
        ) : visible.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-muted">Chưa có hồ sơ nào.</p>
        ) : (
          <DataTable
            rows={pagination.pageItems}
            rowKey={(row) => String(row.id)}
            onRowClick={(row) => setSelectedId(row.id)}
            columns={[
              {
                key: 'id',
                header: 'Hồ sơ',
                render: (row) => (
                  <div>
                    <p className="font-mono text-[11px] whitespace-nowrap text-ink">WC-{row.id}</p>
                    <p className="text-[10.5px] text-muted">{claimTypeLabel(row.claimType)}</p>
                    <p className="text-[10.5px] text-muted">{row.claimDate ? formatDate(row.claimDate) : '-'}</p>
                  </div>
                ),
              },
              {
                key: 'vehicle',
                header: 'VIN',
                render: (row) => <span className="font-mono text-[10.5px] text-ink">{row.vin}</span>,
              },
              {
                key: 'customer',
                header: 'Khách hàng',
                render: (row) => <span className="font-semibold text-ink">{row.customerName ?? '-'}</span>,
              },
              {
                key: 'issue',
                header: 'Nội dung',
                render: (row) => (
                  <span className="line-clamp-2 max-w-[320px] text-[11.5px] text-ink-3">{row.issueDescription ?? '-'}</span>
                ),
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => (
                  <div className="flex flex-col items-start gap-0.5">
                    <Badge tone={warrantyStatusOf(row.status).tone} className="whitespace-nowrap">
                      {warrantyStatusOf(row.status).label}
                    </Badge>
                    {row.oemRef ? (
                      <span className="font-mono text-[10px] text-muted">OEM {row.oemRef}</span>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        )}
        <PaginationBar
          page={pagination.page}
          pageSize={pagination.pageSize}
          total={pagination.total}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="hồ sơ"
        />
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `Hồ sơ WC-${selected.id}` : ''}
        sub={selected ? `${selected.vin} · lập ${selected.claimDate ? formatDate(selected.claimDate) : '-'}` : undefined}
        width="lg"
        footer={
          selected ? (
            <div className="flex flex-wrap justify-end gap-2">
              {canUpdateClaim && selected.status === 'SUBMITTED' ? (
                <Button
                  variant="outline"
                  disabled={statusMutation.isPending}
                  onClick={() => updateStatus(selected, 'OPEN')}
                >
                  Nhận xử lý
                </Button>
              ) : null}
              {canUpdateClaim && (selected.status === 'SUBMITTED' || selected.status === 'OPEN') ? (
                <Button
                  variant="outline"
                  disabled={statusMutation.isPending}
                  onClick={() => updateStatus(selected, 'PENDING_APPROVAL')}
                >
                  <Send size={14} /> Gửi duyệt
                </Button>
              ) : null}
              {canApproveClaim &&
              (selected.status === 'SUBMITTED' || selected.status === 'OPEN' || selected.status === 'PENDING_APPROVAL') ? (
                <>
                  <Button
                    variant="outline"
                    disabled={statusMutation.isPending || oemSubmitMutation.isPending}
                    onClick={() => updateStatus(selected, 'REJECTED')}
                  >
                    <XCircle size={14} /> Từ chối
                  </Button>
                  <Button
                    disabled={actionBusy}
                    onClick={() => updateStatus(selected, 'APPROVED')}
                  >
                    <CheckCircle2 size={14} /> Duyệt hồ sơ
                  </Button>
                </>
              ) : null}
              {canApproveClaim && isOemSubmitTable(selected) ? (
                <Button variant="outline" disabled={actionBusy} onClick={() => openOemSubmitModal(selected)}>
                  <Send size={14} /> Gửi hãng (OEM)
                </Button>
              ) : null}
              {canApproveClaim && (selected.status === 'APPROVED' || selected.status === 'COMPLETED') ? (
                hasOemRef(selected) ? (
                  <Button disabled={actionBusy} onClick={() => oemPayoutMutation.mutate(selected)}>
                    <CheckCircle2 size={14} /> Xác nhận hãng đã chi trả (OEM)
                  </Button>
                ) : (
                  <Button disabled={actionBusy} onClick={() => updateStatus(selected, 'PAID')}>
                    <CheckCircle2 size={14} /> Xác nhận hãng đã chi trả
                  </Button>
                )
              ) : null}
              {canApproveClaim && (selected.status === 'PAID' || selected.status === 'COMPLETED') ? (
                <Button
                  variant={selected.status === 'COMPLETED' ? 'outline' : 'primary'}
                  disabled={actionBusy}
                  onClick={() => updateStatus(selected, 'CLOSED')}
                >
                  <CheckCircle2 size={14} /> Đóng hồ sơ
                </Button>
              ) : null}
              {['SUBMITTED', 'OPEN', 'PENDING_APPROVAL', 'APPROVED', 'COMPLETED', 'PAID'].includes(selected.status) &&
              !canApproveClaim &&
              !(canUpdateClaim && (selected.status === 'SUBMITTED' || selected.status === 'OPEN')) ? (
                <p className="text-[11px] font-semibold text-muted">
                  Chỉ chuyên viên/quản lý bảo hành được duyệt, gửi hãng, xác nhận chi trả hoặc đóng hồ sơ.
                </p>
              ) : null}
              {['REJECTED', 'CLOSED', 'CANCELLED'].includes(selected.status) ? (
                <p className="text-[11px] font-semibold text-muted">Hồ sơ đã ở trạng thái cuối, không còn thao tác chuyển trạng thái.</p>
              ) : null}
            </div>
          ) : null
        }
      >
        {selected ? (
          <div className="flex flex-col gap-4">
            <Badge tone={warrantyStatusOf(selected.status).tone}>{warrantyStatusOf(selected.status).label}</Badge>

            <div className="grid gap-2 text-[11.5px] sm:grid-cols-2">
              {[
                ['Loại claim', claimTypeLabel(selected.claimType)],
                ['VIN', selected.vin],
                [
                  'Khách hàng',
                  selected.customerName || selected.customerPhone
                    ? `${selected.customerName ?? '-'}${selected.customerPhone ? ` · ${selected.customerPhone}` : ''}`
                    : '-',
                ],
                [
                  'Xe',
                  [selected.vehicleModel, selected.licensePlate].filter(Boolean).join(' · ') || '-',
                ],
                ['Ngày bán xe', selected.soldAt ? formatDate(selected.soldAt) : '-'],
                ['Phiếu sửa chữa', selected.jobCardId ? `JC-${selected.jobCardId}` : '-'],
                ['Ngày lập', selected.claimDate ? formatDateTime(selected.claimDate) : '-'],
                ['Minh chứng', selected.evidenceImages === '[]' ? 'Chưa có ảnh' : 'Có ảnh đính kèm'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-line p-2.5">
                  <p className="text-[10px] tracking-wide text-muted uppercase">{label}</p>
                  <p className="mt-0.5 break-words font-bold text-ink">{value}</p>
                </div>
              ))}
            </div>

            {selected.laborAmount != null || selected.partsAmount != null || selected.claimedAmount != null ? (
              <div className="grid gap-2 rounded-xl border border-line p-3 text-[11.5px] sm:grid-cols-3">
                <div>
                  <p className="text-[10px] tracking-wide text-muted uppercase">Công OEM</p>
                  <p className="mt-0.5 font-bold text-ink">
                    {selected.laborAmount != null ? formatVND(selected.laborAmount) : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] tracking-wide text-muted uppercase">Phụ tùng OEM</p>
                  <p className="mt-0.5 font-bold text-ink">
                    {selected.partsAmount != null ? formatVND(selected.partsAmount) : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] tracking-wide text-muted uppercase">Tổng đề nghị</p>
                  <p className="mt-0.5 font-bold text-ink">
                    {selected.claimedAmount != null ? formatVND(selected.claimedAmount) : '-'}
                  </p>
                </div>
              </div>
            ) : null}

            {hasOemRef(selected) || selected.approvedAmount != null || selected.paidAt ? (
              <div className="grid gap-2 rounded-xl border border-brand/20 bg-brand/[0.03] p-3 text-[11.5px] sm:grid-cols-3">
                <div>
                  <p className="text-[10px] tracking-wide text-muted uppercase">Mã hồ sơ hãng (OEM)</p>
                  <p className="mt-0.5 font-mono text-[11px] font-bold text-ink">{selected.oemRef ?? '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] tracking-wide text-muted uppercase">Hãng duyệt</p>
                  <p className="mt-0.5 font-bold text-ink">
                    {selected.approvedAmount != null ? formatVND(selected.approvedAmount) : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] tracking-wide text-muted uppercase">Hãng chi trả lúc</p>
                  <p className="mt-0.5 font-bold text-ink">
                    {selected.paidAt ? formatDateTime(selected.paidAt) : '-'}
                  </p>
                </div>
              </div>
            ) : null}

            {selected.statusReason ? (
              <div className="rounded-xl border border-line bg-mist/60 p-3 text-[11.5px]">
                <p className="text-[10px] tracking-wide text-muted uppercase">Lý do xử lý</p>
                <p className="mt-1 font-semibold text-ink">{selected.statusReason}</p>
                {(selected.statusUpdatedBy || selected.statusUpdatedAt) && (
                  <p className="mt-1 text-[10.5px] text-muted">
                    {selected.statusUpdatedBy ? `Bởi ${selected.statusUpdatedBy}` : ''}
                    {selected.statusUpdatedBy && selected.statusUpdatedAt ? ' · ' : ''}
                    {selected.statusUpdatedAt ? formatDateTime(selected.statusUpdatedAt) : ''}
                  </p>
                )}
              </div>
            ) : null}

            <div className="rounded-xl bg-mist p-3 text-[11.5px] text-ink-3">{selected.issueDescription ?? '-'}</div>

            <ReturnedPartsPanel
              key={selected.id}
              claimId={selected.id}
              jobCardId={selected.jobCardId ?? undefined}
              canManage={canManageReturnedParts}
              onNotify={notify}
            />

            <div>
              <p className="mb-2 text-[11px] font-bold text-ink">Tiến trình hồ sơ</p>
              <ol className="flex flex-col gap-0">
                {FLOW.map((step, index) => {
                  const rejected = selected.status === 'REJECTED';
                  const done = rejected ? index === 0 : stepIndex >= 0 && index <= stepIndex;
                  return (
                    <li key={step} className="flex gap-2.5">
                      <div className="flex flex-col items-center">
                        <span
                          className={cn(
                            'grid size-4 place-items-center rounded-full border text-[8px] font-extrabold',
                            done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line bg-white text-muted',
                          )}
                        >
                          {done ? '✓' : index + 1}
                        </span>
                        {index < FLOW.length - 1 ? <span className="my-0.5 h-4 w-px bg-line" /> : null}
                      </div>
                      <span className={cn('pb-2 text-[11px]', done ? 'font-bold text-ink' : 'text-muted')}>
                        {warrantyStatusOf(step).label}
                      </span>
                    </li>
                  );
                })}
                {selected.status === 'REJECTED' ? (
                  <li className="flex items-center gap-2 pl-0.5 text-[11px] font-bold text-red-600">
                    <XCircle size={12} /> Hãng từ chối - không chi trả
                  </li>
                ) : null}
              </ol>
            </div>

            <p className="rounded-xl bg-mist p-3 text-[10.5px] leading-relaxed text-muted">
              Gửi hãng (OEM) lưu mã tham chiếu, số tiền hãng duyệt và thời điểm chi trả do hãng trả về; không ghi đè số tiền
              của khách. Hồ sơ đã duyệt có mã OEM dùng xác nhận chi trả từ hãng; hồ sơ cũ không có mã OEM vẫn xác nhận trạng
              thái thủ công.
            </p>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={createOpen}
        onClose={() => {
          if (createMutation.isPending) return;
          setCreateOpen(false);
          setCreateError(null);
        }}
        title="Lập hồ sơ bảo hành"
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
              disabled={!form.vin.trim() || !form.issue.trim() || createMutation.isPending}
            >
              Tạo hồ sơ
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label="VIN (xe đã bán)" required hint="17 ký tự; BE kiểm xe tồn tại và còn hạn bảo hành.">
            <Input
              value={form.vin}
              onChange={(event) => setForm({ ...form, vin: event.target.value })}
              placeholder="RL4BZ3CDX00000001"
              className="font-mono"
            />
          </Field>
          <Field label="Tên khách hàng">
            <Input
              value={form.customerName}
              onChange={(event) => setForm({ ...form, customerName: event.target.value })}
              placeholder="Không bắt buộc"
            />
          </Field>
          <Field label="Nội dung lỗi" required>
            <Textarea
              value={form.issue}
              onChange={(event) => setForm({ ...form, issue: event.target.value })}
              placeholder="Mô tả hiện tượng, điều kiện phát sinh."
            />
          </Field>
          {createError ? (
            <p role="alert" className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
              {createError}
            </p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={fromJobCardOpen}
        onClose={() => {
          if (fromJobCardMutation.isPending) return;
          setFromJobCardOpen(false);
          setJobCardClaimError(null);
        }}
        title="Lập hồ sơ claim từ Job Card"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setFromJobCardOpen(false)}
              disabled={fromJobCardMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              onClick={() => {
                setJobCardClaimError(null);
                fromJobCardMutation.mutate();
              }}
              disabled={!jobCardClaimForm.jobCardId.trim() || fromJobCardMutation.isPending}
            >
              Tạo hồ sơ
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field
            label="Job Card ID (UUID)"
            required
            hint="Job Card phải ở QC_PASSED, PAYMENT_PENDING, COMPLETED hoặc CLOSED."
          >
            <Input
              value={jobCardClaimForm.jobCardId}
              onChange={(event) =>
                setJobCardClaimForm({ ...jobCardClaimForm, jobCardId: event.target.value })
              }
              placeholder="00000000-0000-4000-8000-000000000000"
              className="font-mono"
            />
          </Field>
          <Field label="Loại claim" required hint="BE kiểm ngữ cảnh bảo hành/triệu hồi của Job Card.">
            <Select
              value={jobCardClaimForm.claimType}
              onChange={(event) =>
                setJobCardClaimForm({ ...jobCardClaimForm, claimType: event.target.value })
              }
            >
              <option value="WARRANTY">WARRANTY — Bảo hành</option>
              <option value="RECALL">RECALL — Triệu hồi</option>
            </Select>
          </Field>
          <Field label="Nội dung lỗi">
            <Textarea
              value={jobCardClaimForm.issueDescription}
              onChange={(event) =>
                setJobCardClaimForm({ ...jobCardClaimForm, issueDescription: event.target.value })
              }
              placeholder="Không bắt buộc; BE tự lấy theo Job Card/chính sách nếu bỏ trống."
            />
          </Field>
          <Field label="Đơn giá công OEM (VND/giờ)" hint="Không bắt buộc; không được âm.">
            <Input
              value={jobCardClaimForm.oemLaborRate}
              onChange={(event) =>
                setJobCardClaimForm({ ...jobCardClaimForm, oemLaborRate: event.target.value })
              }
              placeholder="Ví dụ 300000"
              inputMode="decimal"
            />
          </Field>
          {jobCardClaimError ? (
            <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
              {jobCardClaimError}
            </p>
          ) : null}
          <p className="text-[10.5px] leading-relaxed text-muted">
            BE tự tính công/phụ tùng chính sách và tổng đề nghị; claim mới ở SUBMITTED và không cho trùng claim cùng loại
            đang xử lý trên cùng Job Card.
          </p>
        </div>
      </Modal>

      <Modal
        open={Boolean(oemSubmitClaim)}
        onClose={() => {
          if (oemSubmitMutation.isPending) return;
          setOemSubmitClaim(null);
          setOemError(null);
        }}
        title={oemSubmitClaim ? `Gửi hãng bảo hành · WC-${oemSubmitClaim.id}` : ''}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setOemSubmitClaim(null);
                setOemError(null);
              }}
              disabled={oemSubmitMutation.isPending}
            >
              Hủy
            </Button>
            <Button onClick={submitOemClaim} disabled={oemSubmitMutation.isPending}>
              <Send size={14} /> Gửi hãng
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <div className="rounded-xl bg-mist p-3 text-[11.5px] text-ink-3">
            <p>
              <span className="font-bold text-ink">VIN:</span> {oemSubmitClaim?.vin ?? '-'} ·{' '}
              <span className="font-bold text-ink">Trạng thái:</span>{' '}
              {oemSubmitClaim ? warrantyStatusOf(oemSubmitClaim.status).label : '-'}
            </p>
            <p className="mt-1">{oemSubmitClaim?.issueDescription ?? '-'}</p>
          </div>
          <Field
            label="Số tiền đề nghị (VND)"
            hint="Không bắt buộc; là số tiền gửi kèm lên hãng, không phải số tiền trên hồ sơ."
          >
            <Input
              value={oemForm.claimedAmount}
              onChange={(event) => setOemForm({ ...oemForm, claimedAmount: event.target.value })}
              placeholder="Ví dụ 2500000"
              inputMode="decimal"
            />
          </Field>
          <Field label="Ghi chú gửi hãng">
            <Textarea
              value={oemForm.notes}
              onChange={(event) => setOemForm({ ...oemForm, notes: event.target.value })}
              placeholder="Thông tin bổ sung cho hãng (không bắt buộc)."
            />
          </Field>
          {oemError ? (
            <p role="alert" className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
              {oemError}
            </p>
          ) : null}
          <p className="text-[10.5px] leading-relaxed text-muted">
            Hãng trả về mã hồ sơ (oemRef) và trạng thái APPROVED / REJECTED / PENDING_APPROVAL. Nếu hãng không phản hồi hoặc
            dữ liệu không hợp lệ, hồ sơ giữ nguyên trạng thái cũ.
          </p>
        </div>
      </Modal>

      <Modal
        open={Boolean(rejectClaim)}
        onClose={() => {
          if (statusMutation.isPending) return;
          setRejectClaim(null);
          setRejectError(null);
        }}
        title={rejectClaim ? `Từ chối hồ sơ · WC-${rejectClaim.id}` : ''}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setRejectClaim(null);
                setRejectError(null);
              }}
              disabled={statusMutation.isPending}
            >
              Hủy
            </Button>
            <Button onClick={submitRejectClaim} disabled={statusMutation.isPending}>
              {statusMutation.isPending ? 'Đang từ chối…' : 'Xác nhận từ chối'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <div className="rounded-xl bg-mist p-3 text-[11.5px] text-ink-3">
            <p>
              <span className="font-bold text-ink">VIN:</span> {rejectClaim?.vin ?? '-'} ·{' '}
              <span className="font-bold text-ink">Trạng thái:</span>{' '}
              {rejectClaim ? warrantyStatusOf(rejectClaim.status).label : '-'}
            </p>
            <p className="mt-1">{rejectClaim?.issueDescription ?? '-'}</p>
          </div>
          <Field label="Lý do từ chối" required>
            <Textarea
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="VD: Không đủ điều kiện bảo hành theo chính sách hãng"
            />
          </Field>
          {rejectError ? (
            <p role="alert" className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
              {rejectError}
            </p>
          ) : null}
        </div>
      </Modal>

      <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
        <ShieldAlert size={11} /> Hồ sơ mới ở SUBMITTED; xử lý theo luồng SUBMITTED → OPEN → PENDING_APPROVAL → APPROVED/REJECTED → PAID → CLOSED. Từ chối bắt buộc nhập lý do; duyệt/gửi hãng/chi trả/đóng chỉ chuyên viên hoặc quản lý bảo hành.
      </p>
    </div>
  );
}
