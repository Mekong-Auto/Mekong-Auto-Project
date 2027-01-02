import { useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Field,
  Modal,
  PageHeader,
  Segmented,
  Textarea,
  buttonClass,
  formatDateTime,
  formatVND,
} from '@mekong/ui';
import { Check, Clock3, X } from 'lucide-react';
import { listAllLeads } from '../../features/sales/services/leads';
import {
  approveQuotation,
  listQuotations,
  rejectQuotation,
} from '../../features/sales/services/quotations';
import {
  cancelVinReservation,
  contractErrorMessage,
  extendVinReservation,
  listAllVinReservations,
  listContractReviewQueue,
  listReadableContractReviews,
  type VinReservation,
} from '../../features/sales/services/contracts';
import type { LeadListFilters, LeadResponse, QuotationResponse } from '../../features/sales/types';
import { ContractReviewActions, ContractScanDownload } from './ContractReviewActions';
import { contractReviewQueueKey } from '../../features/sales/hooks/use-sales-approval-count';
import { useSalesBasePath } from './sales-navigation';

type Tab = 'DISCOUNT' | 'VIN' | 'CONTRACT';

const EMPTY_QUOTATIONS: QuotationResponse[] = [];
const EMPTY_RESERVATIONS: VinReservation[] = [];

const leadFilters: LeadListFilters = {
  page: 1,
  pageSize: 100,
  q: '',
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

function customerName(lead?: LeadResponse): string {
  return lead?.customer?.fullName ?? lead?.contactFullName ?? 'Chưa có tên khách hàng';
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function activeHold(reservation: VinReservation): boolean {
  return reservation.status === 'PENDING_DEPOSIT' || reservation.status === 'LOCKED';
}

export function SalesApprovalsView({
  readOnly = false,
  title = 'Hàng chờ duyệt',
  renderContractLink,
}: {
  readOnly?: boolean;
  title?: string;
  renderContractLink?: (contractId: string) => ReactNode;
} = {}) {
  const salesBasePath = useSalesBasePath();
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken ?? '';
  const apiReady = Boolean(accessToken && !accessToken.startsWith('demo.'));
  const roles = (user?.roles ?? []).map((role) => role.replace(/^ROLE_/, ''));
  const canView = roles.some((role) => ['SALES_MANAGER', 'GENERAL_MANAGER'].includes(role));
  const canApprove = !readOnly && roles.includes('SALES_MANAGER');
  const [tab, setTab] = useState<Tab>('DISCOUNT');
  const [rejectingQuote, setRejectingQuote] = useState<QuotationResponse | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const activeTab = tab === 'CONTRACT' && !canView ? 'DISCOUNT' : tab;
  const reviewQueue = useQuery({
    queryKey: canApprove ? contractReviewQueueKey(user?.id) : [...contractReviewQueueKey(user?.id), 'read-only'],
    queryFn: ({ signal }) => canApprove
      ? listContractReviewQueue(accessToken, signal)
      : listReadableContractReviews(accessToken, signal),
    enabled: apiReady && canView && (canApprove || activeTab === 'CONTRACT'),
    retry: canApprove ? undefined : false,
  });
  const reviewItems = apiReady && canView ? reviewQueue.data ?? [] : [];
  const quotationsQuery = useQuery({
    queryKey: ['sales', 'quotations', user?.id],
    queryFn: ({ signal }) => listQuotations(accessToken, signal),
    enabled: apiReady && canView,
  });
  const reservationsQuery = useQuery({
    queryKey: ['sales', 'approval-vin-reservations', user?.id],
    queryFn: () => listAllVinReservations(accessToken, { expired: false }),
    enabled: apiReady && canView,
  });
  const leadsQuery = useQuery({
    queryKey: ['sales', 'approval-leads', user?.id],
    queryFn: () => listAllLeads(leadFilters, accessToken),
    enabled: apiReady && canView,
    staleTime: 30_000,
  });

  const quotations = quotationsQuery.data?.items ?? EMPTY_QUOTATIONS;
  const leadsById = useMemo(
    () => new Map((leadsQuery.data?.items ?? []).map((lead) => [lead.id, lead])),
    [leadsQuery.data?.items],
  );
  const pendingQuotes = useMemo(
    () => quotations.filter((quotation) => quotation.approvalStatus === 'PENDING'),
    [quotations],
  );
  const activeReservations = useMemo(
    () => (reservationsQuery.data ?? EMPTY_RESERVATIONS).filter(activeHold),
    [reservationsQuery.data],
  );

  const invalidateSalesData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sales', 'quotations', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'approval-vin-reservations', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'contract-candidates', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-reservations', user?.id] }),
    ]);
  };

  const approveMutation = useMutation({
    onMutate: () => {
      setActionMessage('');
      setActionError('');
    },
    mutationFn: (quotation: QuotationResponse) => {
      if (!apiReady || !canApprove) throw new Error('Chỉ trưởng phòng kinh doanh mới được phê duyệt báo giá.');
      return approveQuotation(quotation.id, accessToken);
    },
    onSuccess: async (quotation) => {
      setActionError('');
      setActionMessage(`Đã phê duyệt báo giá ${quotation.quotationCode}.`);
      await invalidateSalesData();
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(messageOf(error, 'Không thể phê duyệt báo giá.'));
    },
  });

  const rejectMutation = useMutation({
    onMutate: () => {
      setActionMessage('');
      setActionError('');
    },
    mutationFn: ({ quotation, reason }: { quotation: QuotationResponse; reason: string }) => {
      if (!apiReady || !canApprove) throw new Error('Chỉ trưởng phòng kinh doanh mới được từ chối báo giá.');
      return rejectQuotation(quotation.id, reason, accessToken);
    },
    onSuccess: async (quotation) => {
      setActionError('');
      setActionMessage(`Đã từ chối báo giá ${quotation.quotationCode} và lưu lý do.`);
      setRejectingQuote(null);
      setRejectReason('');
      await invalidateSalesData();
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(messageOf(error, 'Không thể từ chối báo giá.'));
    },
  });

  const extendMutation = useMutation({
    onMutate: () => {
      setActionMessage('');
      setActionError('');
    },
    mutationFn: (reservation: VinReservation) => {
      if (!apiReady || !canApprove) throw new Error('Chỉ trưởng phòng kinh doanh mới được gia hạn giữ VIN.');
      return extendVinReservation(reservation.id, 60, accessToken);
    },
    onSuccess: async (reservation) => {
      setActionError('');
      setActionMessage(`Đã gia hạn giữ VIN ${reservation.vin} thêm 60 phút.`);
      await invalidateSalesData();
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(messageOf(error, 'Không thể gia hạn giữ VIN.'));
    },
  });

  const cancelMutation = useMutation({
    onMutate: () => {
      setActionMessage('');
      setActionError('');
    },
    mutationFn: (reservation: VinReservation) => {
      if (!apiReady || !canApprove) throw new Error('Chỉ trưởng phòng kinh doanh mới được hủy giữ VIN tại hàng chờ quản lý.');
      return cancelVinReservation(reservation.id, accessToken, 'Hủy từ hàng chờ quản lý');
    },
    onSuccess: async (reservation) => {
      setActionError('');
      setActionMessage(`Đã hủy giữ VIN ${reservation.vin}.`);
      await invalidateSalesData();
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(messageOf(error, 'Không thể hủy giữ VIN.'));
    },
  });

  const loading = quotationsQuery.isLoading || reservationsQuery.isLoading || leadsQuery.isLoading;
  const loadError = quotationsQuery.error ?? reservationsQuery.error ?? leadsQuery.error;
  const mutationPending =
    approveMutation.isPending || rejectMutation.isPending || extendMutation.isPending || cancelMutation.isPending;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Quản lý · Phê duyệt"
        title={title}
        sub={canApprove ? 'Xử lý báo giá, giữ VIN và hồ sơ hợp đồng.' : 'Theo dõi báo giá, giữ VIN và hồ sơ hợp đồng ở chế độ chỉ đọc.'}
        actions={(canApprove || reviewQueue.isSuccess) && (
          <Badge tone="warn" className="px-3 py-1.5 text-[11px]">
            {pendingQuotes.length + activeReservations.length + reviewItems.length} hồ sơ
          </Badge>
        )}
      />

      {!apiReady ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          Cần đăng nhập bằng tài khoản thật để xem hồ sơ.
        </p>
      ) : null}
      {apiReady && !canView ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Tài khoản không có quyền xem hàng chờ phê duyệt.
        </p>
      ) : null}
      {activeTab !== 'CONTRACT' && loadError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không tải được hàng chờ: {messageOf(loadError, 'Lỗi không xác định.')}
        </p>
      ) : null}
      {actionError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">{actionError}</p>
      ) : null}
      {actionMessage ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] font-semibold text-emerald-800">{actionMessage}</p>
      ) : null}

      {activeTab !== 'CONTRACT' && <Card>
        <div className="p-4 text-[12px] text-muted">
          Chỉ báo giá ở trạng thái <strong className="text-ink">Chờ duyệt</strong> mới xuất hiện tại đây.
          Thời hạn giữ VIN đã hết không được gia hạn; chỉ các phiếu đang còn hiệu lực mới nằm trong hàng chờ xử lý.
        </div>
      </Card>}

      <Segmented<Tab>
        value={activeTab}
        onChange={setTab}
        items={[
          { id: 'DISCOUNT', label: 'Báo giá chờ duyệt', count: pendingQuotes.length },
          { id: 'VIN', label: 'Giữ VIN đang hiệu lực', count: activeReservations.length },
          ...(canView ? [{
            id: 'CONTRACT' as const,
            label: 'Hợp đồng chờ duyệt',
            count: canApprove || reviewQueue.isSuccess ? reviewItems.length : undefined,
          }] : []),
        ]}
      />

      {activeTab === 'DISCOUNT' ? (
        <Card>
          <DataTable
            rows={pendingQuotes}
            rowKey={(row) => row.id}
            empty={<p className="px-4 py-10 text-center text-[12px] text-muted">{loading ? 'Đang tải báo giá…' : 'Không còn báo giá nào chờ duyệt.'}</p>}
            columns={[
              { key: 'code', header: 'Mã báo giá', render: (row) => <span className="font-mono text-[11px] text-muted">{row.quotationCode} · v{row.versionNo}</span> },
              {
                key: 'customer',
                header: 'Khách hàng',
                render: (row) => {
                  const lead = leadsById.get(row.leadId);
                  return (
                    <div>
                      <p className="font-bold text-ink">{customerName(lead)}</p>
                      <p className="text-[11px] text-muted">{lead?.leadCode ?? row.leadId}</p>
                    </div>
                  );
                },
              },
              { key: 'base', header: 'Giá xe', align: 'right', render: (row) => formatVND(Number(row.basePrice)) },
              {
                key: 'discount',
                header: 'Chiết khấu',
                align: 'right',
                render: (row) => (
                  <span className="font-bold text-amber-700">
                    {formatVND(Number(row.discountAmount))}
                    <span className="ml-1 text-[10px]">
                      ({Number(row.basePrice) > 0 ? ((Number(row.discountAmount) / Number(row.basePrice)) * 100).toFixed(1) : '0.0'}%)
                    </span>
                  </span>
                ),
              },
              { key: 'total', header: 'Tổng báo giá', align: 'right', render: (row) => <span className="font-extrabold tabular-nums">{formatVND(Number(row.totalAmount))}</span> },
              {
                key: 'action',
                header: '',
                align: 'right',
                render: (row) => canApprove && (
                  <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="outline" disabled={!canApprove || mutationPending} onClick={() => setRejectingQuote(row)}>
                      <X size={13} /> Từ chối
                    </Button>
                    <Button size="sm" disabled={!canApprove || mutationPending} onClick={() => approveMutation.mutate(row)}>
                      <Check size={13} /> Duyệt
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      ) : activeTab === 'VIN' ? (
        <Card>
          <DataTable
            rows={activeReservations}
            rowKey={(row) => row.id}
            empty={<p className="px-4 py-10 text-center text-[12px] text-muted">{loading ? 'Đang tải phiếu giữ VIN…' : 'Không có phiếu giữ VIN đang hiệu lực.'}</p>}
            columns={[
              { key: 'vin', header: 'VIN', render: (row) => <span className="font-mono text-[10.5px] text-muted">{row.vin}</span> },
              {
                key: 'customer',
                header: 'Khách hàng',
                render: (row) => {
                  const lead = leadsById.get(row.leadId);
                  return (
                    <div>
                      <p className="font-bold text-ink">{customerName(lead)}</p>
                      <p className="text-[11px] text-muted">{lead?.leadCode ?? row.leadId}</p>
                    </div>
                  );
                },
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => <Badge tone={row.status === 'LOCKED' ? 'success' : 'warn'}>{row.status === 'LOCKED' ? 'Đã cọc' : 'Chờ cọc'}</Badge>,
              },
              {
                key: 'expires',
                header: 'Giữ đến',
                render: (row) => (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-amber-700">
                    <Clock3 size={12} /> {formatDateTime(row.expiresAt)}
                  </span>
                ),
              },
              {
                key: 'action',
                header: '',
                align: 'right',
                render: (row) => canApprove && (
                  <div className="flex justify-end gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canApprove || mutationPending}
                      onClick={() => {
                        if (window.confirm(`Hủy phiếu giữ VIN ${row.vin}?`)) cancelMutation.mutate(row);
                      }}
                    >
                      Hủy giữ
                    </Button>
                    <Button size="sm" disabled={!canApprove || mutationPending} onClick={() => extendMutation.mutate(row)}>
                      Gia hạn 60 phút
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      ) : apiReady && canView && (
        <Card>
          {reviewQueue.isError ? (
            <div className="space-y-2 p-4">
              <p role="alert" className="text-xs text-red-800">Không tải được hàng chờ hợp đồng. {contractErrorMessage(reviewQueue.error)}</p>
              <Button size="sm" variant="outline" disabled={reviewQueue.isFetching}
                onClick={() => void reviewQueue.refetch()}>Tải lại hàng chờ hợp đồng</Button>
            </div>
          ) : (
            <DataTable
              rows={reviewItems}
              rowKey={(row) => row.contractId}
              empty={<p className="px-4 py-10 text-center text-xs text-muted">{reviewQueue.isLoading
                ? 'Đang tải hàng chờ hợp đồng…' : 'Không có hợp đồng chờ duyệt hoặc xác minh chữ ký.'}</p>}
              columns={[
                { key: 'contract', header: 'Hợp đồng', render: (row) => (
                  <div>
                    <p className="font-bold text-ink">{row.contractNumber}</p>
                    <p className="font-mono text-[11px] text-muted">{row.vin}</p>
                  </div>
                ) },
                { key: 'customer', header: 'Khách hàng', render: (row) => row.customerName },
                { key: 'total', header: 'Giá trị hợp đồng', align: 'right', render: (row) => formatVND(Number(row.totalPrice)) },
                { key: 'status', header: 'Trạng thái', render: (row) => (
                  <Badge tone={row.workflowStatus === 'PENDING_REVIEW' ? 'warn' : 'brand'}>
                    {row.workflowStatus === 'PENDING_REVIEW' ? 'Chờ duyệt' : 'Chờ xác minh chữ ký'}
                  </Badge>
                ) },
                { key: 'action', header: 'Thao tác', render: (row) => (
                  <div className="space-y-2">
                    {renderContractLink ? renderContractLink(row.contractId) : (
                      <Link className={buttonClass('ghost', 'sm')} to={`${salesBasePath}/contracts/${encodeURIComponent(row.contractId)}`}>
                        Xem chi tiết hợp đồng
                      </Link>
                    )}
                    {canApprove ? (
                      <ContractReviewActions
                        key={`${row.contractId}:${row.workflowStatus}:${row.latestSignedDocument?.id ?? ''}`}
                        contractId={row.contractId} contractNumber={row.contractNumber} accessToken={accessToken}
                        status={row.workflowStatus} scan={row.latestSignedDocument} onSuccess={(message) => {
                          setActionError('');
                          setActionMessage(message);
                        }}
                      />
                    ) : row.workflowStatus === 'PENDING_SIGNATURE_VERIFICATION' && row.latestSignedDocument?.status === 'PENDING' ? (
                      <ContractScanDownload contractId={row.contractId} contractNumber={row.contractNumber}
                        accessToken={accessToken} documentId={row.latestSignedDocument.id} label="Tải bản scan đã nộp" />
                    ) : null}
                  </div>
                ) },
              ]}
            />
          )}
        </Card>
      )}

      <Modal
        open={Boolean(rejectingQuote)}
        onClose={() => {
          if (rejectMutation.isPending) return;
          setRejectingQuote(null);
          setRejectReason('');
        }}
        title="Từ chối báo giá"
        footer={
          <>
            <Button variant="ghost" disabled={rejectMutation.isPending} onClick={() => setRejectingQuote(null)}>Đóng</Button>
            <Button
              variant="danger"
              disabled={!rejectingQuote || !rejectReason.trim() || rejectMutation.isPending}
              onClick={() => {
                if (rejectingQuote) rejectMutation.mutate({ quotation: rejectingQuote, reason: rejectReason.trim() });
              }}
            >
              Từ chối báo giá
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[12px] text-muted">
            {rejectingQuote ? `${rejectingQuote.quotationCode} · ${customerName(leadsById.get(rejectingQuote.leadId))}` : ''}
          </p>
          <Field label="Lý do từ chối" required>
            <Textarea value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} rows={4} maxLength={500} />
          </Field>
          {rejectMutation.error ? (
            <p role="alert" className="text-[12px] text-red-700">{messageOf(rejectMutation.error, 'Không thể từ chối báo giá.')}</p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
