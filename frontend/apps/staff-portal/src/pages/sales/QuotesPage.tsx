import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, DataTable, PageHeader, SearchInput, Segmented, formatDate, formatVND } from '@mekong/ui';
import { Eye, FilePlus2, Send, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { listAllLeads } from '../../features/sales/services/leads';
import { listQuotations, submitQuotation } from '../../features/sales/services/quotations';
import { getVehicleModels, getVehicleVariants } from '../../features/sales/services/vehicle-models';
import type { LeadListFilters, LeadResponse, QuotationResponse } from '../../features/sales/types';

type QuoteFilter = 'ALL' | 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';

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

const quoteStatuses: Record<string, { label: string; tone: 'neutral' | 'warn' | 'success' | 'danger' | 'brand' }> = {
  DRAFT: { label: 'Nháp', tone: 'neutral' },
  PENDING: { label: 'Chờ duyệt', tone: 'warn' },
  APPROVED: { label: 'Đã duyệt', tone: 'success' },
  REJECTED: { label: 'Từ chối', tone: 'danger' },
};

function customerName(lead?: LeadResponse): string {
  return lead?.customer?.fullName ?? lead?.contactFullName ?? 'Khách hàng chưa có tên';
}

function customerPhone(lead?: LeadResponse): string {
  return lead?.customer?.phone ?? lead?.contactPhone ?? '';
}

function quoteStatus(status: string) {
  return quoteStatuses[status] ?? { label: status, tone: 'neutral' as const };
}

function amount(value: number | string): number {
  return Number(value);
}

function QuoteDetails({
  quote,
  lead,
  vehicleName,
  onClose,
}: {
  quote: QuotationResponse;
  lead?: LeadResponse;
  vehicleName: string;
  onClose: () => void;
}) {
  const status = quoteStatus(quote.approvalStatus);
  const lines = [
    ['Giá niêm yết', amount(quote.basePrice)],
    ['Chiết khấu', -amount(quote.discountAmount)],
    ['Phụ tùng', amount(quote.accessoriesAmount)],
    ['Bảo hiểm dự kiến', amount(quote.insuranceEstimated)],
    ['Lệ phí đăng ký dự kiến', amount(quote.registrationFeeEstimated)],
  ] as const;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="quotation-details-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">
              {quote.quotationCode}
            </p>
            <h2 id="quotation-details-title" className="mt-1 text-lg font-extrabold text-ink">
              Chi tiết báo giá
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng chi tiết báo giá"
            onClick={onClose}
            className="rounded-lg p-2 text-muted transition hover:bg-slate-100 hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>
        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Khách hàng</p>
              <p className="mt-1 text-[13px] font-bold text-ink">{customerName(lead)}</p>
              <p className="mt-1 text-[11px] text-muted">{customerPhone(lead) || lead?.leadCode || quote.leadId}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Xe báo giá</p>
              <p className="mt-1 text-[13px] font-bold text-ink">{vehicleName}</p>
              <p className="mt-1 text-[11px] text-muted">Mã phiên bản: {quote.variantId}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Trạng thái</p>
              <div className="mt-1">
                <Badge tone={status.tone}>{status.label}</Badge>
                {quote.requiresManagerApproval ? (
                  <span className="ml-2 text-[10px] text-muted">Cần quản lý duyệt</span>
                ) : null}
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Ngày tạo · Hiệu lực</p>
              <p className="mt-1 text-[11px] text-ink">
                {formatDate(quote.createdAt)}
                {quote.validUntil ? ` · đến ${formatDate(quote.validUntil)}` : ''}
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {lines.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 text-[12px]">
                <span className="text-muted">{label}</span>
                <span className="font-semibold tabular-nums text-ink">
                  {value < 0 ? `−${formatVND(Math.abs(value))}` : formatVND(value)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
              <span className="text-[13px] font-extrabold text-ink">Tổng báo giá</span>
              <span className="text-xl font-black tabular-nums text-brand-700">
                {formatVND(amount(quote.totalAmount))}
              </span>
            </div>
          </div>
          {quote.rejectionReason ? (
            <div className="rounded-xl border border-red-100 bg-red-50 p-3 text-[11px] leading-5 text-red-800">
              Lý do từ chối: {quote.rejectionReason}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export function QuotesPage() {
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken ?? '';
  const apiReady = Boolean(accessToken && !accessToken.startsWith('demo.'));
  const [filter, setFilter] = useState<QuoteFilter>('ALL');
  const [query, setQuery] = useState('');
  const [selectedQuote, setSelectedQuote] = useState<QuotationResponse | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  const quotationsQuery = useQuery({
    queryKey: ['sales', 'quotations', user?.id],
    queryFn: ({ signal }) => listQuotations(accessToken, signal),
    enabled: apiReady,
  });
  const quotations = useMemo(() => quotationsQuery.data?.items ?? [], [quotationsQuery.data]);
  const leadsQuery = useQuery({
    queryKey: ['sales', 'quotation-leads', user?.id],
    queryFn: () => listAllLeads(leadFilters, accessToken),
    enabled: apiReady && quotations.length > 0,
    staleTime: 30_000,
  });
  const vehiclesQuery = useQuery({
    queryKey: ['sales', 'quotation-vehicle-catalog'],
    queryFn: async ({ signal }) => {
      const models = await getVehicleModels(accessToken, signal);
      const variantsByModel = await Promise.all(
        models.map((model) => getVehicleVariants(accessToken, model.id, signal)),
      );
      return models.flatMap((model, index) =>
        variantsByModel[index].map((variant) => ({
          id: variant.id,
          modelName: model.modelName,
          variantName: variant.name,
        })),
      );
    },
    enabled: apiReady && quotations.length > 0,
    staleTime: 5 * 60 * 1000,
  });
  const leadsById = useMemo(
    () => new Map((leadsQuery.data?.items ?? []).map((lead) => [lead.id, lead])),
    [leadsQuery.data],
  );
  const vehiclesById = useMemo(
    () => new Map((vehiclesQuery.data ?? []).map((vehicle) => [vehicle.id, vehicle])),
    [vehiclesQuery.data],
  );
  const canSubmit = Boolean(
    user?.roles?.some((role) => role === 'CAR_SALES_STAFF' || role === 'SALES_MANAGER'),
  );

  const submitMutation = useMutation({
    mutationFn: (quotationId: string) => {
      if (!apiReady) throw new Error('Cần đăng nhập Sales API để gửi duyệt báo giá.');
      return submitQuotation(quotationId, accessToken);
    },
    onSuccess: async (quotation) => {
      setActionError('');
      setActionMessage(
        quotation.approvalStatus === 'PENDING'
          ? `Báo giá ${quotation.quotationCode} đã được gửi quản lý duyệt.`
          : `Báo giá ${quotation.quotationCode} đã được duyệt tự động theo hạn mức.`,
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'quotations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-quotations', user?.id] }),
      ]);
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(error instanceof Error ? error.message : 'Không thể gửi duyệt báo giá.');
    },
  });

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return quotations.filter((quotation) => {
      const lead = leadsById.get(quotation.leadId);
      const matchesStatus = filter === 'ALL' || quotation.approvalStatus === filter;
      const matchesSearch =
        !needle ||
        quotation.quotationCode.toLocaleLowerCase().includes(needle) ||
        customerName(lead).toLocaleLowerCase().includes(needle) ||
        customerPhone(lead).toLocaleLowerCase().includes(needle) ||
        (lead?.leadCode ?? '').toLocaleLowerCase().includes(needle);
      return matchesStatus && matchesSearch;
    });
  }, [filter, leadsById, query, quotations]);

  const total = filtered.reduce((sum, quotation) => sum + amount(quotation.totalAmount), 0);
  const quoteCount = (status: QuoteFilter) =>
    status === 'ALL'
      ? quotations.length
      : quotations.filter((quotation) => quotation.approvalStatus === status).length;
  const vehicleName = (quotation: QuotationResponse) => {
    const vehicle = vehiclesById.get(quotation.variantId);
    return vehicle ? `${vehicle.modelName} · ${vehicle.variantName}` : `Phiên bản #${quotation.variantId}`;
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Báo giá xe"
        sub="Theo dõi báo giá, xem chi tiết và gửi quản lý duyệt."
        actions={
          <Link
            to="/staff/sales/quotes/new"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[12px] font-bold text-white shadow-sm transition hover:bg-brand-800"
          >
            <FilePlus2 size={15} /> Tạo báo giá
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Tìm khách hoặc mã báo giá…"
          className="w-full sm:w-72"
        />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: quoteCount('ALL') },
            { id: 'DRAFT', label: 'Nháp', count: quoteCount('DRAFT') },
            { id: 'PENDING', label: 'Chờ duyệt', count: quoteCount('PENDING') },
            { id: 'APPROVED', label: 'Đã duyệt', count: quoteCount('APPROVED') },
            { id: 'REJECTED', label: 'Từ chối', count: quoteCount('REJECTED') },
          ]}
        />
      </div>

      {actionMessage || actionError ? (
        <div
          role={actionError ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-[12px] ${
            actionError
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {actionError || actionMessage}
        </div>
      ) : null}
      {!apiReady ? (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          Cần đăng nhập Sales API để xem và xử lý báo giá.
        </div>
      ) : quotationsQuery.isLoading ? (
        <Card className="px-4 py-8 text-center text-[12px] text-muted">Đang tải báo giá...</Card>
      ) : quotationsQuery.isError ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-5">
          <p role="alert" className="text-[12px] text-red-700">
            {quotationsQuery.error instanceof Error
              ? quotationsQuery.error.message
              : 'Không thể tải danh sách báo giá.'}
          </p>
          <Button size="sm" variant="outline" onClick={() => void quotationsQuery.refetch()}>
            Thử lại
          </Button>
        </Card>
      ) : (
        <Card>
          {leadsQuery.isError ? (
            <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-2.5 text-[11px] text-red-800">
              Không tải được thông tin khách hàng; danh sách vẫn hiển thị bằng mã Lead.
            </p>
          ) : null}
          {vehiclesQuery.isError && quotations.length ? (
            <p role="status" className="border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-900">
              Không tải được tên phiên bản; danh sách đang hiển thị mã phiên bản.
            </p>
          ) : null}
          <DataTable
            rows={filtered}
            rowKey={(row) => row.id}
            columns={[
              {
                key: 'id',
                header: 'Mã',
                render: (row) => (
                  <span className="font-mono text-[11px] text-muted">{row.quotationCode}</span>
                ),
              },
              {
                key: 'customer',
                header: 'Khách hàng',
                render: (row) => {
                  const lead = leadsById.get(row.leadId);
                  return (
                    <div className="min-w-32">
                      <p className="font-bold text-ink">{customerName(lead)}</p>
                      <p className="text-[11px] text-muted">
                        {customerPhone(lead) || lead?.leadCode || `Lead ${row.leadId.slice(0, 8)}`}
                      </p>
                    </div>
                  );
                },
              },
              {
                key: 'car',
                header: 'Phiên bản',
                render: (row) => (
                  <span className="max-w-56 text-[11px] font-semibold text-ink">
                    {vehicleName(row)}
                  </span>
                ),
              },
              {
                key: 'price',
                header: 'Giá niêm yết',
                align: 'right',
                render: (row) => formatVND(amount(row.basePrice)),
              },
              {
                key: 'discount',
                header: 'Chiết khấu',
                align: 'right',
                render: (row) => (
                  <span className="text-amber-700">−{formatVND(amount(row.discountAmount))}</span>
                ),
              },
              {
                key: 'total',
                header: 'Tổng',
                align: 'right',
                render: (row) => (
                  <span className="font-extrabold tabular-nums text-ink">
                    {formatVND(amount(row.totalAmount))}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => {
                  const status = quoteStatus(row.approvalStatus);
                  return <Badge tone={status.tone}>{status.label}</Badge>;
                },
              },
              {
                key: 'created',
                header: 'Ngày tạo',
                align: 'right',
                render: (row) => (
                  <span className="text-[11px] text-muted">{formatDate(row.createdAt)}</span>
                ),
              },
              {
                key: 'actions',
                header: 'Thao tác',
                render: (row) => {
                  const sendText = !canSubmit
                    ? 'Không có quyền'
                    : row.approvalStatus === 'DRAFT'
                      ? 'Gửi duyệt'
                      : quoteStatus(row.approvalStatus).label;
                  return (
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Xem báo giá ${row.quotationCode}`}
                        onClick={() => setSelectedQuote(row)}
                      >
                        <Eye size={14} /> Xem
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`${sendText} báo giá ${row.quotationCode}`}
                        disabled={!canSubmit || row.approvalStatus !== 'DRAFT' || submitMutation.isPending}
                        onClick={() => {
                          setActionMessage('');
                          setActionError('');
                          submitMutation.mutate(row.id);
                        }}
                      >
                        <Send size={14} />
                        {submitMutation.isPending && submitMutation.variables === row.id
                          ? 'Đang gửi'
                          : sendText}
                      </Button>
                    </div>
                  );
                },
              },
            ]}
            footer={
              <tr>
                <td colSpan={5} className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-wide text-muted">
                  Tổng giá trị {filtered.length} báo giá
                </td>
                <td className="px-4 py-3 text-right text-[13px] font-extrabold tabular-nums text-ink">
                  {formatVND(total)}
                </td>
                <td colSpan={3} />
              </tr>
            }
          />
          {!filtered.length ? (
            <p className="px-4 py-10 text-center text-[12px] text-muted">
              {query.trim() ? 'Không tìm thấy báo giá phù hợp.' : 'Chưa có báo giá trong danh sách này.'}
            </p>
          ) : null}
        </Card>
      )}

      {selectedQuote ? (
        <QuoteDetails
          quote={selectedQuote}
          lead={leadsById.get(selectedQuote.leadId)}
          vehicleName={vehicleName(selectedQuote)}
          onClose={() => setSelectedQuote(null)}
        />
      ) : null}
    </div>
  );
}
