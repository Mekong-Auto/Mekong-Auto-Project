import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  AlertTriangle,
  CarFront,
  Clock3,
  Plus,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Segmented,
  Select,
  Textarea,
  formatDateTime,
  formatVND,
} from '@mekong/ui';
import { listAllLeads } from '../../features/sales/services/leads';
import { listQuotations } from '../../features/sales/services/quotations';
import {
  cancelVinReservation,
  createVinReservation,
  listAllVinReservations,
  type VinReservation,
  type VinReservationStatus,
} from '../../features/sales/services/contracts';
import type { LeadListFilters, LeadResponse, QuotationResponse } from '../../features/sales/types';

type ReservationFilter = 'ALL' | 'PENDING_DEPOSIT' | 'LOCKED' | 'EXPIRED' | 'CANCELLED' | 'CONVERTED_CONTRACT';
type BadgeTone = 'neutral' | 'warn' | 'success' | 'danger' | 'brand';

const EMPTY_RESERVATIONS: VinReservation[] = [];
const EMPTY_QUOTATIONS: QuotationResponse[] = [];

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

const reservationStatus: Record<VinReservationStatus, { label: string; tone: BadgeTone }> = {
  PENDING_DEPOSIT: { label: 'Chờ cọc', tone: 'warn' },
  LOCKED: { label: 'Đã xác nhận cọc', tone: 'success' },
  EXPIRED: { label: 'Hết hạn', tone: 'danger' },
  CANCELLED: { label: 'Đã hủy', tone: 'neutral' },
  CONVERTED_CONTRACT: { label: 'Đã gắn hợp đồng', tone: 'brand' },
};

function customerName(lead?: LeadResponse): string {
  return lead?.customer?.fullName ?? lead?.contactFullName ?? 'Chưa có tên khách hàng';
}

function remaining(iso: string): { text: string; expired: boolean } {
  const diff = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(diff)) return { text: 'Không xác định', expired: true };
  const expired = diff <= 0;
  const minutes = Math.abs(Math.round(diff / 60_000));
  const hours = Math.floor(minutes / 60);
  const text = expired
    ? `Quá hạn ${hours > 0 ? `${hours} giờ` : `${minutes} phút`}`
    : hours > 0
      ? `Còn ${hours} giờ ${minutes % 60} phút`
      : `Còn ${minutes} phút`;
  return { text, expired };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function validQuote(quotation: QuotationResponse): boolean {
  return quotation.approvalStatus === 'APPROVED'
    && (!quotation.validUntil || new Date(quotation.validUntil).getTime() > Date.now());
}

export function VinHoldsPage() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken ?? '';
  const apiReady = Boolean(accessToken && !accessToken.startsWith('demo.'));
  const roles = (user?.roles ?? []).map((role) => role.replace(/^ROLE_/, ''));
  const canWrite = roles.some((role) => ['CAR_SALES_STAFF', 'SALES_MANAGER'].includes(role));
  const canManage = roles.includes('SALES_MANAGER');
  const [filter, setFilter] = useState<ReservationFilter>('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [quoteId, setQuoteId] = useState('');
  const [vin, setVin] = useState('');
  const [feedback, setFeedback] = useState<{ message: string; error: boolean } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<VinReservation | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const reservationsQuery = useQuery({
    queryKey: ['sales', 'vin-hold-reservations', user?.id],
    queryFn: () => listAllVinReservations(accessToken),
    enabled: apiReady && canWrite,
  });
  const quotationsQuery = useQuery({
    queryKey: ['sales', 'vin-hold-approved-quotes', user?.id],
    queryFn: ({ signal }) => listQuotations(accessToken, signal),
    enabled: apiReady && canWrite,
  });
  const leadsQuery = useQuery({
    queryKey: ['sales', 'vin-hold-leads', user?.id],
    queryFn: () => listAllLeads(leadFilters, accessToken),
    enabled: apiReady && canWrite,
    staleTime: 30_000,
  });

  const reservations = reservationsQuery.data ?? EMPTY_RESERVATIONS;
  const quotations = quotationsQuery.data?.items ?? EMPTY_QUOTATIONS;
  const leadsById = useMemo(
    () => new Map((leadsQuery.data?.items ?? []).map((lead) => [lead.id, lead])),
    [leadsQuery.data?.items],
  );
  const quotationsById = useMemo(
    () => new Map(quotations.map((quotation) => [quotation.id, quotation])),
    [quotations],
  );
  const activeQuotationIds = useMemo(
    () => new Set(
      reservations
        .filter((reservation) => reservation.status === 'PENDING_DEPOSIT' || reservation.status === 'LOCKED')
        .map((reservation) => reservation.quotationId)
        .filter((id): id is string => Boolean(id)),
    ),
    [reservations],
  );
  const eligibleQuotes = useMemo(
    () => quotations
      .filter((quotation) => {
        const lead = leadsById.get(quotation.leadId);
        return validQuote(quotation)
          && !activeQuotationIds.has(quotation.id)
          && Boolean(lead?.customerId)
          && lead?.status !== 'WON'
          && lead?.status !== 'LOST';
      })
      .sort((left, right) => left.quotationCode.localeCompare(right.quotationCode, 'vi')),
    [activeQuotationIds, leadsById, quotations],
  );
  const selectedQuote = eligibleQuotes.find((quotation) => quotation.id === quoteId);

  const filteredReservations = useMemo(
    () => reservations.filter((reservation) => filter === 'ALL' || reservation.status === filter),
    [filter, reservations],
  );
  const expiringCount = reservations.filter((reservation) => {
    if (reservation.status !== 'PENDING_DEPOSIT' && reservation.status !== 'LOCKED') return false;
    const expiresAt = new Date(reservation.expiresAt).getTime();
    return expiresAt > Date.now() && expiresAt - Date.now() <= 24 * 60 * 60 * 1000;
  }).length;
  const loadError = reservationsQuery.error ?? quotationsQuery.error ?? leadsQuery.error;

  const invalidateSalesData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-reservations', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'approval-vin-reservations', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-approved-quotes', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'contract-candidates', user?.id] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: () => {
      if (!apiReady || !canWrite || !accessToken) throw new Error('Cần đăng nhập bằng tài khoản Sale để giữ VIN.');
      if (!selectedQuote) throw new Error('Chọn báo giá đã duyệt và còn hạn.');
      if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) throw new Error('VIN phải có đúng 17 ký tự hợp lệ.');
      const lead = leadsById.get(selectedQuote.leadId);
      if (!lead?.customerId) throw new Error('Báo giá phải thuộc Lead đã liên kết với khách hàng CRM.');
      return createVinReservation({
        leadId: selectedQuote.leadId,
        quotationId: selectedQuote.id,
        vin,
        holdType: 'STOCK_HOLD',
      }, accessToken);
    },
    onSuccess: async (reservation) => {
      setFeedback({ message: `Đã tạo phiếu giữ VIN ${reservation.vin}.`, error: false });
      setCreateOpen(false);
      setQuoteId('');
      setVin('');
      await invalidateSalesData();
    },
    onError: (error) => setFeedback({ message: errorMessage(error, 'Không thể tạo phiếu giữ VIN.'), error: true }),
  });

  const cancelMutation = useMutation({
    mutationFn: () => {
      if (!apiReady || !canWrite || !accessToken || !cancelTarget) {
        throw new Error('Không thể hủy phiếu giữ VIN bằng phiên đăng nhập hiện tại.');
      }
      return cancelVinReservation(cancelTarget.id, accessToken, cancelReason.trim() || undefined);
    },
    onSuccess: async (reservation) => {
      setFeedback({ message: `Đã hủy phiếu giữ VIN ${reservation.vin}.`, error: false });
      setCancelTarget(null);
      setCancelReason('');
      await invalidateSalesData();
    },
    onError: (error) => setFeedback({ message: errorMessage(error, 'Không thể hủy phiếu giữ VIN.'), error: true }),
  });

  const closeCreate = () => {
    if (createMutation.isPending) return;
    setCreateOpen(false);
    createMutation.reset();
    setFeedback(null);
    setQuoteId('');
    setVin('');
  };

  const loading = reservationsQuery.isLoading || quotationsQuery.isLoading || leadsQuery.isLoading;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Giữ số VIN"
        sub="Tạo phiếu giữ từ báo giá đã duyệt; Sales API kiểm tra VIN còn trong kho, khớp phiên bản và chưa bị giữ hoặc gắn hợp đồng."
        actions={<Button disabled={!apiReady || !canWrite} onClick={() => { createMutation.reset(); setFeedback(null); setCreateOpen(true); }}><Plus size={15} /> Giữ VIN mới</Button>}
      />

      {!apiReady ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          Cần đăng nhập bằng tài khoản thật để tải và tạo phiếu giữ VIN.
        </p>
      ) : null}
      {apiReady && !canWrite ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Tài khoản không có quyền quản lý phiếu giữ VIN.
        </p>
      ) : null}
      {loadError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không tải được dữ liệu giữ VIN: {errorMessage(loadError, 'Lỗi không xác định.')}
        </p>
      ) : null}
      {feedback ? (
        <p role={feedback.error ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-[12px] ${feedback.error ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
          {feedback.message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: reservations.length },
            { id: 'PENDING_DEPOSIT', label: 'Chờ cọc', count: reservations.filter((row) => row.status === 'PENDING_DEPOSIT').length },
            { id: 'LOCKED', label: 'Đã xác nhận cọc', count: reservations.filter((row) => row.status === 'LOCKED').length },
            { id: 'EXPIRED', label: 'Hết hạn', count: reservations.filter((row) => row.status === 'EXPIRED').length },
            { id: 'CANCELLED', label: 'Đã hủy', count: reservations.filter((row) => row.status === 'CANCELLED').length },
            { id: 'CONVERTED_CONTRACT', label: 'Đã gắn hợp đồng', count: reservations.filter((row) => row.status === 'CONVERTED_CONTRACT').length },
          ]}
        />
        {expiringCount > 0 ? (
          <div className="ml-auto flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">
            <AlertTriangle size={13} /> {expiringCount} VIN sắp hết hạn trong 24 giờ
          </div>
        ) : null}
      </div>

      {filteredReservations.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CarFront size={20} />}
            title={loading ? 'Đang tải phiếu giữ VIN…' : 'Không có phiếu giữ VIN'}
            sub={loading ? 'Đang đồng bộ dữ liệu từ Sales API.' : 'Thử đổi bộ lọc hoặc tạo phiếu giữ từ báo giá đã duyệt.'}
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredReservations.map((reservation) => {
            const time = remaining(reservation.expiresAt);
            const lead = leadsById.get(reservation.leadId);
            const quotation = reservation.quotationId ? quotationsById.get(reservation.quotationId) : undefined;
            const state = reservationStatus[reservation.status];
            const canCancel = reservation.status === 'PENDING_DEPOSIT' || (reservation.status === 'LOCKED' && canManage);
            return (
              <Card key={reservation.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] tracking-wide text-muted">{reservation.vin}</p>
                    <p className="mt-0.5 truncate text-[13.5px] font-extrabold text-ink">
                      {quotation?.quotationCode ?? 'Phiếu giữ VIN'}
                    </p>
                  </div>
                  <Badge tone={state.tone}>{state.label}</Badge>
                </div>

                <div className="flex flex-col gap-2 px-4 py-3 text-[11.5px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Khách hàng</span>
                    <span className="text-right font-semibold text-ink">{customerName(lead)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Mã Lead</span>
                    <span className="font-semibold text-ink">{lead?.leadCode ?? reservation.leadId}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Báo giá</span>
                    <span className="font-semibold text-ink">{quotation?.quotationCode ?? reservation.quotationId ?? '—'}</span>
                  </div>
                  {quotation ? (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted">Giá báo</span>
                      <span className="font-semibold text-ink">{formatVND(Number(quotation.totalAmount))}</span>
                    </div>
                  ) : null}
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Mã phiếu</span>
                    <span className="max-w-[65%] truncate font-mono text-[10px] text-ink">{reservation.id}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Giữ đến</span>
                    <span className="font-semibold text-ink tabular-nums">{formatDateTime(reservation.expiresAt)}</span>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
                  {reservation.status === 'PENDING_DEPOSIT' || reservation.status === 'LOCKED' ? (
                    <span className={time.expired ? 'inline-flex items-center gap-1 text-[11px] font-bold text-red-600' : 'inline-flex items-center gap-1 text-[11px] font-bold text-amber-700'}>
                      <Clock3 size={12} /> {time.text}
                    </span>
                  ) : (
                    <span className="text-[11px] text-muted">Cập nhật {formatDateTime(reservation.updatedAt)}</span>
                  )}
                  {canCancel ? (
                    <Button size="sm" variant="outline" disabled={cancelMutation.isPending} onClick={() => { cancelMutation.reset(); setCancelTarget(reservation); setCancelReason(''); }}>
                      Hủy giữ
                    </Button>
                  ) : reservation.status === 'PENDING_DEPOSIT' ? (
                    <span className="text-[10.5px] text-muted">Chờ kế toán xác nhận cọc</span>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-muted">
        Nhập VIN theo hồ sơ kho. Tạo phiếu không ghi nhận tiền cọc; xác nhận cọc thuộc quy trình thanh toán và được xử lý bởi tài khoản có thẩm quyền.
      </p>

      <Modal
        open={createOpen}
        onClose={closeCreate}
        title="Tạo phiếu giữ VIN"
        fitViewport
        footer={
          <>
            <Button variant="ghost" onClick={closeCreate} disabled={createMutation.isPending}>Hủy</Button>
            <Button
              onClick={() => {
                setFeedback(null);
                createMutation.mutate();
              }}
              disabled={!apiReady || !canWrite || !selectedQuote || !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) || createMutation.isPending}
            >
              {createMutation.isPending ? 'Đang kiểm tra và giữ VIN…' : 'Tạo phiếu giữ'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {createMutation.isError ? (
            <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] text-red-700">
              {errorMessage(createMutation.error, 'Không thể tạo phiếu giữ VIN.')}
            </p>
          ) : null}
          {quotationsQuery.isError || leadsQuery.isError ? (
            <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-[12px] text-red-700">
              Không tải được báo giá hoặc hồ sơ khách hàng cần thiết để tạo phiếu.
            </p>
          ) : null}
          {eligibleQuotes.length === 0 && !quotationsQuery.isLoading && !leadsQuery.isLoading ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
              Chưa có báo giá nào đã duyệt, còn hạn, gắn với khách hàng CRM và chưa có phiếu giữ hoạt động.
            </p>
          ) : null}
          <Field label="Báo giá đã duyệt" required>
            <Select value={quoteId} onChange={(event) => setQuoteId(event.target.value)} disabled={createMutation.isPending}>
              <option value="">Chọn báo giá</option>
              {eligibleQuotes.map((quotation) => {
                const lead = leadsById.get(quotation.leadId);
                return (
                  <option key={quotation.id} value={quotation.id}>
                    {quotation.quotationCode} · {customerName(lead)} · {formatVND(Number(quotation.totalAmount))}
                  </option>
                );
              })}
            </Select>
          </Field>
          {selectedQuote ? (
            <div className="grid gap-2 rounded-xl border border-line bg-slate-50 p-3 text-[11.5px] sm:grid-cols-2">
              <p><span className="text-muted">Khách hàng: </span><strong>{customerName(leadsById.get(selectedQuote.leadId))}</strong></p>
              <p><span className="text-muted">Mã Lead: </span><strong>{leadsById.get(selectedQuote.leadId)?.leadCode ?? selectedQuote.leadId}</strong></p>
              <p><span className="text-muted">Phiên bản ID: </span><strong>{selectedQuote.variantId}</strong></p>
              <p><span className="text-muted">Giá báo: </span><strong>{formatVND(Number(selectedQuote.totalAmount))}</strong></p>
            </div>
          ) : null}
          <Field
            label="VIN trong kho"
            required
            hint="Nhập 17 ký tự VIN. Sales API sẽ xác thực xe còn trong kho, đúng phiên bản báo giá và chưa được giữ hoặc bán."
          >
            <Input
              value={vin}
              onChange={(event) => setVin(event.target.value.toUpperCase().replace(/\s/g, '').slice(0, 17))}
              maxLength={17}
              autoComplete="off"
              placeholder="Ví dụ: 1HGCM82633A004352"
              disabled={createMutation.isPending}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => {
          if (cancelMutation.isPending) return;
          setCancelTarget(null);
          cancelMutation.reset();
          setCancelReason('');
        }}
        title="Hủy phiếu giữ VIN"
        footer={
          <>
            <Button variant="ghost" disabled={cancelMutation.isPending} onClick={() => { setCancelTarget(null); cancelMutation.reset(); }}>Đóng</Button>
            <Button
              variant="danger"
              disabled={!cancelTarget || cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {cancelMutation.isPending ? 'Đang hủy…' : 'Xác nhận hủy'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-[12px] text-muted">
            Phiếu VIN <strong className="font-mono text-ink">{cancelTarget?.vin}</strong> sẽ được gửi yêu cầu hủy đến Sales API.
          </p>
          <Field label="Lý do hủy">
            <Textarea value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} rows={3} maxLength={500} />
          </Field>
          {cancelMutation.error ? (
            <p role="alert" className="text-[12px] text-red-700">{errorMessage(cancelMutation.error, 'Không thể hủy phiếu giữ VIN.')}</p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
