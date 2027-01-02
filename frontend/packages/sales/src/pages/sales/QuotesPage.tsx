import { useSalesBasePath } from './sales-navigation';
import { isCurrentApprovedQuotation, newContractPath } from './sales-contract-links';
import { QuotationPrintSheet } from './QuotationPrintSheet';
import { useEffect, useMemo, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { normalizeRole, useAuth } from '@mekong/auth';
import { Badge, Button, Card, DataTable, PageHeader, SearchInput, Segmented, buttonClass, formatDate, formatVND } from '@mekong/ui';
import { Ban, Check, Eye, FilePlus2, Printer, Send, TrendingUp, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { listAllLeads, listLeadAssignees } from '../../features/sales/services/leads';
import { listAllSalesContracts } from '../../features/sales/services/customer-sales';
import { isContractDraftReservation, quotationDiscountBreakdown } from '../../features/sales/services/contracts';
import { listVinReservations, type VinReservationResponse } from '../../features/sales/services/vin-reservations';
import {
  approveQuotation,
  listQuotations,
  rejectQuotation,
  requestQuotationChanges,
  submitQuotation,
} from '../../features/sales/services/quotations';
import { getVehicleModels, getVehicleVariants } from '../../features/sales/services/vehicle-models';
import type { LeadAssignee, LeadListFilters, LeadResponse, QuotationResponse } from '../../features/sales/types';

type QuoteFilter = 'ALL' | 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';
type QuoteTrendPeriod = 'DAY' | 'MONTH';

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

function percentage(value: number, total: number): string {
  return total > 0 ? `${Math.round((value / total) * 100)}%` : '0%';
}

function localDateKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

function localMonthKey(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}`;
}

function ManagerDashboard({
  quotations,
  staffNames,
  contracts,
  contractsLoading,
  contractsError,
}: {
  quotations: QuotationResponse[];
  staffNames: Map<string, string>;
  contracts: Array<{ quotationId?: string | null }>;
  contractsLoading: boolean;
  contractsError: boolean;
}) {
  const [trendPeriod, setTrendPeriod] = useState<QuoteTrendPeriod>('DAY');
  const now = new Date();
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const nextWeek = new Date(now);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const newThisPeriod = quotations.filter((quote) => new Date(quote.createdAt) >= thirtyDaysAgo).length;
  const pending = quotations.filter((quote) => quote.approvalStatus === 'PENDING').length;
  const approved = quotations.filter((quote) => quote.approvalStatus === 'APPROVED').length;
  const rejected = quotations.filter((quote) => quote.approvalStatus === 'REJECTED').length;
  const expiring = quotations.filter((quote) => {
    if (!quote.validUntil || quote.approvalStatus === 'REJECTED') return false;
    const expiresAt = new Date(quote.validUntil);
    return expiresAt >= now && expiresAt <= nextWeek;
  }).length;
  const contractedQuoteIds = new Set(
    contracts.map((contract) => contract.quotationId).filter((id): id is string => Boolean(id)),
  );
  const converted = quotations.filter((quote) => contractedQuoteIds.has(quote.id)).length;
  const recentDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = localDateKey(date);
    return {
      key,
      label: new Intl.DateTimeFormat('vi-VN', { weekday: 'short', day: 'numeric' }).format(date),
      count: quotations.filter((quote) => localDateKey(new Date(quote.createdAt)) === key).length,
    };
  });
  const recentMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const key = localMonthKey(date);
    return {
      key,
      label: new Intl.DateTimeFormat('vi-VN', { month: 'short' }).format(date),
      count: quotations.filter((quote) => localMonthKey(new Date(quote.createdAt)) === key).length,
    };
  });
  const trendItems = trendPeriod === 'DAY' ? recentDays : recentMonths;
  const maxTrendCount = Math.max(1, ...trendItems.map((item) => item.count));
  const statusRows = [
    { status: 'PENDING', label: 'Chờ duyệt', color: 'bg-amber-500', count: pending },
    { status: 'APPROVED', label: 'Đã duyệt', color: 'bg-emerald-500', count: approved },
    { status: 'REJECTED', label: 'Từ chối', color: 'bg-rose-500', count: rejected },
    {
      status: 'DRAFT',
      label: 'Nháp',
      color: 'bg-slate-400',
      count: quotations.filter((quote) => quote.approvalStatus === 'DRAFT').length,
    },
  ];
  const employeeRows = Array.from(
    quotations.reduce((byStaff, quote) => {
      const current = byStaff.get(quote.salesStaffId) ?? {
        id: quote.salesStaffId,
        total: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
        converted: 0,
      };
      current.total += 1;
      if (quote.approvalStatus === 'PENDING') current.pending += 1;
      if (quote.approvalStatus === 'APPROVED') current.approved += 1;
      if (quote.approvalStatus === 'REJECTED') current.rejected += 1;
      if (contractedQuoteIds.has(quote.id)) current.converted += 1;
      byStaff.set(quote.salesStaffId, current);
      return byStaff;
    }, new Map<string, { id: string; total: number; pending: number; approved: number; rejected: number; converted: number }>()),
  )
    .map(([, row]) => row)
    .sort((left, right) => right.total - left.total);

  const metricCards = [
    { label: 'Tổng báo giá', value: String(quotations.length), note: 'Theo dữ liệu Sales API hiện trả về', tone: 'text-ink' },
    { label: 'Báo giá mới', value: String(newThisPeriod), note: '30 ngày gần nhất', tone: 'text-brand-700' },
    { label: 'Chờ duyệt', value: String(pending), note: 'Cần trưởng phòng xử lý', tone: 'text-amber-700' },
    { label: 'Đã duyệt', value: String(approved), note: 'Được chấp thuận', tone: 'text-emerald-700' },
    { label: 'Bị từ chối', value: String(rejected), note: 'Có lý do từ chối', tone: 'text-rose-700' },
    { label: 'Đã gửi khách', value: '—', note: 'Backend chưa lưu trạng thái gửi', tone: 'text-muted' },
    { label: 'Sắp hết hạn', value: String(expiring), note: 'Trong 7 ngày tới', tone: 'text-orange-700' },
    {
      label: 'Chuyển thành hợp đồng',
      value: contractsLoading || contractsError ? '—' : String(converted),
      note: contractsError ? 'Không tải được dữ liệu hợp đồng' : 'Đối chiếu theo mã báo giá',
      tone: 'text-indigo-700',
    },
  ];

  return (
    <section aria-label="Tổng quan quản lý báo giá" className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map((metric) => (
          <Card key={metric.label} className="min-h-28 p-4">
            <p className="text-[11px] font-semibold text-muted">{metric.label}</p>
            <p className={`mt-2 text-2xl font-black tabular-nums ${metric.tone}`}>{metric.value}</p>
            <p className="mt-1 text-[10px] text-muted">{metric.note}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4 xl:col-span-1">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-[13px] font-extrabold text-ink">
                Báo giá theo {trendPeriod === 'DAY' ? 'ngày' : 'tháng'}
              </h2>
              <p className="mt-1 text-[10px] text-muted">
                {trendPeriod === 'DAY' ? '7 ngày gần nhất' : '6 tháng gần nhất'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Segmented
                value={trendPeriod}
                onChange={setTrendPeriod}
                items={[
                  { id: 'DAY', label: 'Ngày' },
                  { id: 'MONTH', label: 'Tháng' },
                ]}
              />
              <TrendingUp size={16} className="shrink-0 text-brand-700" />
            </div>
          </div>
          <div className="flex h-36 items-end justify-between gap-2">
            {trendItems.map((item) => (
              <div key={item.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[10px] font-bold tabular-nums text-muted">{item.count}</span>
                <div
                  className="w-full max-w-8 rounded-t-md bg-brand-600 transition-all"
                  style={{ height: `${Math.max(4, (item.count / maxTrendCount) * 82)}%` }}
                  title={`${item.label}: ${item.count} báo giá`}
                />
                <span className="text-[9px] text-muted">{item.label}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-4">
            <h2 className="text-[13px] font-extrabold text-ink">Báo giá theo trạng thái</h2>
            <p className="mt-1 text-[10px] text-muted">{quotations.length} báo giá</p>
          </div>
          <div className="space-y-3">
            {statusRows.map((row) => (
              <div key={row.status}>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="font-semibold text-ink">{row.label}</span>
                  <span className="tabular-nums text-muted">
                    {row.count} · {percentage(row.count, quotations.length)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${row.color}`}
                    style={{ width: `${quotations.length ? (row.count / quotations.length) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-4">
            <h2 className="text-[13px] font-extrabold text-ink">Hiệu quả chuyển đổi</h2>
            <p className="mt-1 text-[10px] text-muted">Báo giá có hợp đồng liên kết / tổng báo giá</p>
          </div>
          <div className="rounded-xl bg-indigo-50 p-4">
            <p className="text-3xl font-black tabular-nums text-indigo-800">
              {contractsLoading || contractsError ? '—' : percentage(converted, quotations.length)}
            </p>
            <p className="mt-1 text-[11px] text-indigo-900">
              {contractsLoading
                ? 'Đang tải hợp đồng…'
                : contractsError
                  ? 'Không tải được dữ liệu hợp đồng để đối chiếu.'
                  : `${converted} báo giá đã liên kết hợp đồng.`}
            </p>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-[13px] font-extrabold text-ink">Hiệu quả theo nhân viên</h2>
        </div>
        {employeeRows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[11px]">
              <thead className="bg-slate-50 text-[9px] font-bold uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3">Nhân viên</th>
                  <th className="px-4 py-3 text-right">Đã tạo</th>
                  <th className="px-4 py-3 text-right">Chờ duyệt</th>
                  <th className="px-4 py-3 text-right">Đã duyệt</th>
                  <th className="px-4 py-3 text-right">Từ chối</th>
                  <th className="px-4 py-3 text-right">Thành hợp đồng</th>
                  <th className="px-4 py-3 text-right">Tỷ lệ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {employeeRows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-semibold text-ink">
                      {staffNames.get(row.id) ?? `Nhân viên ${row.id.slice(0, 8)}`}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.total}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.pending}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.approved}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.rejected}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {contractsLoading || contractsError ? '—' : row.converted}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-brand-700">
                      {contractsLoading || contractsError ? '—' : percentage(row.converted, row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-8 text-center text-[11px] text-muted">Chưa có dữ liệu hiệu quả theo nhân viên.</p>
        )}
      </Card>
    </section>
  );
}

function QuoteDetails({
  quote,
  lead,
  vehicle,
  staffName,
  canViewTeam,
  canApprove,
  canDecide,
  decisionPending,
  actionError,
  onApprove,
  onReject,
  onRequestChanges,
  onClose,
}: {
  quote: QuotationResponse;
  lead?: LeadResponse;
  vehicle?: { modelName: string; variantName: string };
  staffName?: string;
  canViewTeam: boolean;
  canApprove: boolean;
  canDecide: boolean;
  decisionPending: boolean;
  actionError: string;
  onApprove: () => void;
  onReject: () => void;
  onRequestChanges: () => void;
  onClose: () => void;
}) {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const clearPrintSheet = () => setPrinting(false);
    window.addEventListener('afterprint', clearPrintSheet);
    return () => window.removeEventListener('afterprint', clearPrintSheet);
  }, []);

  const status = quoteStatus(quote.approvalStatus);
  const referenceLabel = quote.approvalStatus === 'DRAFT' ? 'BẢN NHÁP'
    : quote.approvalStatus === 'APPROVED' ? undefined
    : `BẢN THAM KHẢO · ${status.label.toLocaleUpperCase('vi-VN')}`;
  const { approvedDiscount, promotionDiscount } = quotationDiscountBreakdown(quote);
  const lines = [
    ['Giá niêm yết', amount(quote.basePrice)],
    ['Chiết khấu', -approvedDiscount],
    [quote.promotionCodeSnapshot ? `Khuyến mãi ${quote.promotionCodeSnapshot}` : 'Khuyến mãi', -promotionDiscount],
    ['Phụ tùng', amount(quote.accessoriesAmount)],
    ['Bảo hiểm dự kiến', amount(quote.insuranceEstimated)],
    ['Lệ phí đăng ký dự kiến', amount(quote.registrationFeeEstimated)],
  ] as const;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] print:hidden sm:p-6">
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
          {actionError ? (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
              {actionError}
            </p>
          ) : null}
          <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Khách hàng</p>
              <p className="mt-1 text-[13px] font-bold text-ink">{customerName(lead)}</p>
              <p className="mt-1 text-[11px] text-muted">{customerPhone(lead) || lead?.leadCode || quote.leadId}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Xe báo giá</p>
              <p className="mt-1 text-[13px] font-bold text-ink">
                {vehicle ? `${vehicle.modelName} · ${vehicle.variantName}` : `Phiên bản #${quote.variantId}`}
              </p>
              <p className="mt-1 text-[11px] text-muted">Mã phiên bản: {quote.variantId}</p>
            </div>
            {canViewTeam ? (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Nhân viên lập</p>
                <p className="mt-1 text-[13px] font-bold text-ink">{staffName ?? `Nhân viên ${quote.salesStaffId.slice(0, 8)}`}</p>
              </div>
            ) : null}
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
          <div className="rounded-xl border border-line p-4">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-ink">Kiểm soát chiết khấu</h3>
            <div className="mt-3 flex items-center justify-between gap-4 text-[11px]">
              <span className="text-muted">Tỷ lệ chiết khấu</span>
              <span className="font-bold text-amber-700">
                {amount(quote.basePrice) > 0
                  ? `${((amount(quote.discountAmount) / amount(quote.basePrice)) * 100).toFixed(2)}%`
                  : '—'}
              </span>
            </div>
          </div>
          {quote.rejectionReason ? (
            <div className="rounded-xl border border-red-100 bg-red-50 p-3 text-[11px] leading-5 text-red-800">
              Lý do từ chối: {quote.rejectionReason}
            </div>
          ) : null}
          {quote.revisionNote && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            Yêu cầu điều chỉnh: {quote.revisionNote}
          </p>}
          <div className="rounded-xl border border-line p-4">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-ink">Lịch sử báo giá</h3>
            <p className="mt-2 text-[11px] text-muted">Tạo lúc {formatDate(quote.createdAt)}</p>
            {quote.approvalStatus === 'APPROVED' && quote.approvedAt ? (
              <p className="mt-1 text-[11px] text-emerald-700">
                Duyệt lúc {formatDate(quote.approvedAt)}
                {quote.approvedByManagerId ? ` · Quản lý ${quote.approvedByManagerId.slice(0, 8)}` : ''}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            <Button size="sm" variant="outline" onClick={() => {
              flushSync(() => setPrinting(true));
              window.print();
            }}>
              <Printer size={14} /> In báo giá / Tải PDF
            </Button>
            {canApprove && quote.approvalStatus === 'PENDING' && (
              <>
                <Button size="sm" variant="outline" disabled={!canDecide || decisionPending} onClick={onRequestChanges}>
                  Yêu cầu điều chỉnh
                </Button>
                <Button size="sm" variant="outline" disabled={!canDecide || decisionPending} onClick={onReject}>
                  <Ban size={14} /> Từ chối
                </Button>
                <Button size="sm" disabled={!canDecide || decisionPending} onClick={onApprove}>
                  <Check size={14} /> {decisionPending ? 'Đang xử lý…' : 'Phê duyệt'}
                </Button>
              </>
            )}
          </div>
        </div>
      </section>
      {printing && createPortal(
        <QuotationPrintSheet
          quote={quote}
          buyerName={customerName(lead)}
          buyerPhone={customerPhone(lead)}
          leadCode={lead?.leadCode}
          staffName={staffName}
          modelName={vehicle?.modelName}
          variantName={vehicle?.variantName}
          referenceLabel={referenceLabel}
        />,
        document.body,
      )}
    </div>
  );
}

function QuoteDecisionDialog({
  quote,
  revision,
  isPending,
  error,
  onClose,
  onSubmit,
}: {
  quote: QuotationResponse;
  revision: boolean;
  isPending: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="quotation-reject-title"
        className="w-full max-w-lg rounded-2xl border border-line bg-white shadow-2xl"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (reason.trim()) onSubmit(reason.trim());
          }}
        >
          <header className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-brand-700">{quote.quotationCode}</p>
              <h2 id="quotation-reject-title" className="mt-1 text-[16px] font-extrabold text-ink">
                {revision ? 'Yêu cầu điều chỉnh báo giá' : 'Từ chối báo giá'}
              </h2>
            </div>
            <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-slate-100">
              <X size={18} />
            </button>
          </header>
          <div className="space-y-3 p-5">
            {error ? (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                {error}
              </p>
            ) : null}
            <label className="block text-[11px] font-bold text-ink">
              {revision ? 'Ghi chú điều chỉnh' : 'Lý do từ chối'} <span className="text-red-600">*</span>
              <textarea
                autoFocus
                required
                minLength={1}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="mt-1.5 min-h-28 w-full rounded-xl border border-line bg-white px-3 py-2 text-[12px] font-normal text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                placeholder="Nhập lý do để nhân viên biết nội dung cần khắc phục…"
              />
            </label>
            <p className="text-[10px] leading-4 text-muted">
              {revision ? 'Báo giá trở về Nháp để nhân viên sửa và gửi duyệt lại.' : 'Lý do này được lưu cùng báo giá đã từ chối.'}
            </p>
          </div>
          <footer className="flex justify-end gap-2 border-t border-line px-5 py-4">
            <Button type="button" size="sm" variant="outline" onClick={onClose}>Hủy</Button>
            <Button type="submit" size="sm" disabled={!reason.trim() || isPending}>
              {isPending ? 'Đang lưu…' : revision ? 'Gửi yêu cầu điều chỉnh' : 'Xác nhận từ chối'}
            </Button>
          </footer>
        </form>
      </section>
    </div>
  );
}

export function QuotesPage() {
  const salesBasePath = useSalesBasePath();
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken ?? '';
  const apiReady = Boolean(accessToken && !accessToken.startsWith('demo.'));
  const roles = (user?.roles ?? []).map(normalizeRole);
  const canViewTeam = roles.some((role) => role === 'SALES_MANAGER' || role === 'GENERAL_MANAGER');
  const canApprove = roles.includes('SALES_MANAGER');
  const canCreate = roles.some((role) => role === 'CAR_SALES_STAFF' || role === 'SALES_MANAGER');
  const watchReview = apiReady && !canViewTeam && roles.includes('CAR_SALES_STAFF');
  const [filter, setFilter] = useState<QuoteFilter>('ALL');
  const [query, setQuery] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [rejectingQuoteId, setRejectingQuoteId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [revisionRequested, setRevisionRequested] = useState(false);

  const quotationsQuery = useQuery({
    queryKey: ['sales', 'quotations', user?.id],
    queryFn: ({ signal }) => listQuotations(accessToken, signal),
    enabled: apiReady,
    refetchInterval: ({ state }) => watchReview && state.data?.items.some((quote) => quote.approvalStatus === 'PENDING')
      ? 30_000
      : false,
  });
  const quotations = useMemo(() => quotationsQuery.data?.items ?? [], [quotationsQuery.data]);
  const hasApprovedQuotes = quotations.some((quote) => quote.approvalStatus === 'APPROVED');
  const selectedQuote = quotations.find((quotation) => quotation.id === selectedQuoteId) ?? null;
  const rejectingQuote = quotations.find((quotation) => quotation.id === rejectingQuoteId) ?? null;
  const staffQuery = useQuery({
    queryKey: ['sales', 'quotation-staff-directory', user?.id],
    queryFn: () => listLeadAssignees(accessToken),
    enabled: apiReady && canViewTeam,
    staleTime: 5 * 60 * 1000,
  });
  const contractsQuery = useQuery({
    queryKey: ['sales', 'contracts', 'quotation-links', user?.id],
    queryFn: () => listAllSalesContracts(accessToken),
    enabled: apiReady && (canViewTeam || (canCreate && hasApprovedQuotes)),
    staleTime: 20_000,
  });
  const reservationsQuery = useQuery({
    queryKey: ['sales', 'vin-reservations', user?.id, ''],
    queryFn: ({ signal }) => listVinReservations(accessToken, undefined, signal),
    enabled: apiReady && canCreate && hasApprovedQuotes,
    staleTime: 20_000,
  });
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
  const staffNames = useMemo(
    () => new Map((staffQuery.data ?? []).map((staff: LeadAssignee) => [staff.id, staff.name])),
    [staffQuery.data],
  );
  const scopeQuotations = useMemo(
    () => (canViewTeam && selectedStaffId
      ? quotations.filter((quotation) => quotation.salesStaffId === selectedStaffId)
      : quotations),
    [canViewTeam, quotations, selectedStaffId],
  );

  const contractsByQuotation = new Map<string, string>();
  const usedReservations = new Set<string>();
  for (const contract of contractsQuery.data?.items ?? []) {
    if (contract.reservationId) usedReservations.add(contract.reservationId);
    if (contract.contractStatus !== 'CANCELLED' && contract.quotationId && !contractsByQuotation.has(contract.quotationId)) {
      contractsByQuotation.set(contract.quotationId, contract.id);
    }
  }
  const now = Date.now();
  const draftHoldsByQuotation = new Map<string, VinReservationResponse>();
  const reservationStatusByQuotation = new Map<string, VinReservationResponse['status']>();
  for (const hold of reservationsQuery.data?.items ?? []) {
    if (!hold.quotationId) continue;
    if (isContractDraftReservation(hold, now) && !usedReservations.has(hold.id)) {
      const current = draftHoldsByQuotation.get(hold.quotationId);
      if (!current || (current.status === 'PENDING_DEPOSIT' && hold.status === 'LOCKED')) {
        draftHoldsByQuotation.set(hold.quotationId, hold);
      }
    }
    if (hold.status === 'LOCKED' || hold.status === 'CONVERTED_CONTRACT') {
      reservationStatusByQuotation.set(hold.quotationId, hold.status);
    } else if (hold.status === 'PENDING_DEPOSIT' && Date.parse(hold.expiresAt) > now
      && !reservationStatusByQuotation.has(hold.quotationId)) {
      reservationStatusByQuotation.set(hold.quotationId, hold.status);
    }
  }

  function nextQuotationStep(quote: QuotationResponse) {
    if (quote.approvalStatus !== 'APPROVED') return null;
    const contractId = contractsByQuotation.get(quote.id);
    if (contractId) return { label: 'Xem hợp đồng', to: `${salesBasePath}/contracts/${encodeURIComponent(contractId)}` };
    if (!canCreate || (!canApprove && quote.salesStaffId !== user?.id)
      || !contractsQuery.isSuccess || !reservationsQuery.isSuccess
      || contractsQuery.isFetching || reservationsQuery.isFetching) return null;

    const hold = draftHoldsByQuotation.get(quote.id);
    const quoteIsCurrent = isCurrentApprovedQuotation(quote, now);
    if (hold && hold.leadId === quote.leadId && quoteIsCurrent) {
      return { label: 'Tạo hợp đồng', to: newContractPath(salesBasePath, hold) };
    }
    const reservationStatus = reservationStatusByQuotation.get(quote.id);
    if (!quoteIsCurrent && !reservationStatus) return null;
    return {
      label: quoteIsCurrent && (!reservationStatus || reservationStatus === 'PENDING_DEPOSIT') ? 'Giữ VIN' : 'Xem giữ VIN',
      to: `${salesBasePath}/vin-holds?${new URLSearchParams({ quotationId: quote.id })}`,
    };
  }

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
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-approved-quotes', user?.id] }),
      ]);
    },
    onError: (error) => {
      setActionMessage('');
      setActionError(error instanceof Error ? error.message : 'Không thể gửi duyệt báo giá.');
    },
  });

  const approveMutation = useMutation({
    mutationFn: (quotationId: string) => {
      if (!apiReady || !canApprove) throw new Error('Chỉ trưởng phòng kinh doanh mới được phê duyệt báo giá.');
      return approveQuotation(quotationId, accessToken);
    },
    onSuccess: async (quotation) => {
      setActionError('');
      setDetailsError('');
      setActionMessage(`Đã phê duyệt báo giá ${quotation.quotationCode}.`);
      setSelectedQuoteId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'quotations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-quotations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-approved-quotes', user?.id] }),
      ]);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ quotationId, reason, revision }: { quotationId: string; reason: string; revision: boolean }) => {
      if (!apiReady || !canApprove) throw new Error('Chỉ trưởng phòng kinh doanh được xử lý báo giá.');
      return revision ? requestQuotationChanges(quotationId, reason, accessToken) : rejectQuotation(quotationId, reason, accessToken);
    },
    onSuccess: async (quotation, { revision }) => {
      setActionError('');
      setRejectError('');
      setActionMessage(revision ? `Đã gửi yêu cầu điều chỉnh báo giá ${quotation.quotationCode}.`
        : `Đã từ chối báo giá ${quotation.quotationCode} và lưu lý do.`);
      setRejectingQuoteId(null);
      setSelectedQuoteId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'quotations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'lead-quotations', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-approved-quotes', user?.id] }),
      ]);
    },
  });

  const openDecisionDialog = (id: string, revision: boolean) => {
    setActionError('');
    setActionMessage('');
    setDetailsError('');
    setRejectError('');
    rejectMutation.reset();
    setRevisionRequested(revision);
    setRejectingQuoteId(id);
  };

  const closeRejectDialog = () => {
    setRejectingQuoteId(null);
    setRejectError('');
    rejectMutation.reset();
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return scopeQuotations.filter((quotation) => {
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
  }, [filter, leadsById, query, scopeQuotations]);

  const total = filtered.reduce((sum, quotation) => sum + amount(quotation.totalAmount), 0);
  const quoteCount = (status: QuoteFilter) =>
    status === 'ALL'
      ? scopeQuotations.length
      : scopeQuotations.filter((quotation) => quotation.approvalStatus === status).length;
  const vehicleName = (quotation: QuotationResponse) => {
    const vehicle = vehiclesById.get(quotation.variantId);
    return vehicle ? `${vehicle.modelName} · ${vehicle.variantName}` : `Phiên bản #${quotation.variantId}`;
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title={canViewTeam ? 'Quản lý báo giá' : 'Báo giá xe'}
        sub={canViewTeam
          ? 'Theo dõi báo giá của đội ngũ, kiểm soát chiết khấu và xử lý yêu cầu phê duyệt.'
          : 'Theo dõi báo giá, xem chi tiết và gửi quản lý duyệt.'}
        actions={
          canCreate ? (
            <Link
              to={`${salesBasePath}/quotes/new`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[12px] font-bold text-white shadow-sm transition hover:bg-brand-800"
            >
              <FilePlus2 size={15} /> Tạo báo giá
            </Link>
          ) : null
        }
      />

      {canViewTeam && !quotationsQuery.isLoading && !quotationsQuery.isError ? (
        <>
          <ManagerDashboard
            quotations={scopeQuotations}
            staffNames={staffNames}
            contracts={contractsQuery.data?.items ?? []}
            contractsLoading={contractsQuery.isLoading}
            contractsError={contractsQuery.isError}
          />
          {staffQuery.isError ? (
            <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] text-amber-900">
              Không tải được tên nhân viên; bảng vẫn hiển thị bằng mã nhân viên.
            </div>
          ) : null}
        </>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <div role="group" aria-label="Tìm báo giá" className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Tìm khách hoặc mã báo giá…"
            className="w-full min-w-0 sm:max-w-sm"
          />
          {canViewTeam ? (
            <label className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line bg-white px-3 text-[11px] font-semibold text-muted">
              Nhân viên
              <select
                aria-label="Lọc báo giá theo nhân viên"
                value={selectedStaffId}
                onChange={(event) => setSelectedStaffId(event.target.value)}
                className="max-w-52 bg-transparent text-[11px] font-bold text-ink outline-none"
              >
                <option value="">Toàn đội</option>
                {(staffQuery.data ?? []).map((staff) => (
                  <option key={staff.id} value={staff.id}>{staff.name}</option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <div role="group" aria-label="Lọc trạng thái báo giá" className="max-w-full overflow-x-auto">
          <Segmented
            className="w-max whitespace-nowrap"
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
          {(contractsQuery.isError || reservationsQuery.isError) && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-900">
              <p>Chưa đối chiếu được hợp đồng hoặc lượt giữ VIN.</p>
              <Button size="sm" variant="outline" onClick={() => {
                if (contractsQuery.isError) void contractsQuery.refetch();
                if (reservationsQuery.isError) void reservationsQuery.refetch();
              }}>Thử lại</Button>
            </div>
          )}
          <DataTable
            rows={filtered}
            rowKey={(row) => row.id}
            columns={[
              ...(canViewTeam
                ? [{
                    key: 'staff',
                    header: 'Nhân viên lập',
                    render: (row: QuotationResponse) => (
                      <span className="text-[11px] font-semibold text-ink">
                        {staffNames.get(row.salesStaffId) ?? `NV ${row.salesStaffId.slice(0, 8)}`}
                      </span>
                    ),
                  }]
                : []),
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
                  return (
                    <div className="space-y-1">
                      <Badge tone={status.tone}>{status.label}</Badge>
                      {row.approvalStatus === 'REJECTED' && row.rejectionReason && (
                        <p className="max-w-52 break-words text-[11px] text-rose-700">Lý do: {row.rejectionReason}</p>
                      )}
                      {row.approvalStatus === 'DRAFT' && row.revisionNote && (
                        <p className="max-w-52 break-words text-[11px] text-amber-800">Cần điều chỉnh: {row.revisionNote}</p>
                      )}
                    </div>
                  );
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
                  const canDecide = canApprove &&
                    row.approvalStatus === 'PENDING' &&
                    row.salesStaffId !== user?.id;
                  const canRevise = canCreate && (canApprove || row.salesStaffId === user?.id);
                  const canSubmit = row.approvalStatus === 'DRAFT' && canRevise;
                  const nextStep = nextQuotationStep(row);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Xem báo giá ${row.quotationCode}`}
                        onClick={() => {
                          setDetailsError('');
                          setSelectedQuoteId(row.id);
                        }}
                      >
                        <Eye size={14} /> Xem
                      </Button>
                      {nextStep && <Link className={buttonClass('outline', 'sm')} to={nextStep.to}>{nextStep.label}</Link>}
                      {canSubmit && (
                        <Link className={buttonClass('outline', 'sm')} to={`${salesBasePath}/quotes/new?${new URLSearchParams({ quotationId: row.id })}`}>
                          Chỉnh sửa
                        </Link>
                      )}
                      {canRevise && row.approvalStatus === 'REJECTED' && (
                        <Link className={buttonClass('outline', 'sm')} to={`${salesBasePath}/quotes/new?${new URLSearchParams({ copyFrom: row.id })}`}>
                          Tạo lại từ báo giá này
                        </Link>
                      )}
                      {canSubmit ? (
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Gửi duyệt báo giá ${row.quotationCode}`}
                          disabled={submitMutation.isPending}
                          onClick={() => {
                            setActionMessage('');
                            setActionError('');
                            submitMutation.mutate(row.id);
                          }}
                        >
                          <Send size={14} />
                          {submitMutation.isPending && submitMutation.variables === row.id ? 'Đang gửi' : 'Gửi duyệt'}
                        </Button>
                      ) : null}
                      {canApprove && row.approvalStatus === 'PENDING' ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            aria-label={`Từ chối báo giá ${row.quotationCode}`}
                            disabled={!canDecide || rejectMutation.isPending}
                            title={!canDecide ? 'Không thể tự duyệt hoặc từ chối báo giá do chính bạn lập.' : undefined}
                            onClick={() => openDecisionDialog(row.id, false)}
                          >
                            <Ban size={14} /> Từ chối
                          </Button>
                          <Button
                            size="sm"
                            aria-label={`Phê duyệt báo giá ${row.quotationCode}`}
                            disabled={!canDecide || approveMutation.isPending}
                            title={!canDecide ? 'Không thể tự duyệt hoặc từ chối báo giá do chính bạn lập.' : undefined}
                            onClick={() =>
                              approveMutation.mutate(row.id, {
                                onError: (error) => {
                                  setActionMessage('');
                                  setActionError(
                                    error instanceof Error ? error.message : 'Không thể phê duyệt báo giá.',
                                  );
                                },
                              })
                            }
                          >
                            <Check size={14} />
                            {approveMutation.isPending && approveMutation.variables === row.id ? 'Đang duyệt' : 'Duyệt'}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  );
                },
              },
            ]}
            footer={
              <tr>
                <td colSpan={canViewTeam ? 6 : 5} className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-wide text-muted">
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

      {selectedQuote && !rejectingQuote ? (
        <QuoteDetails
          quote={selectedQuote}
          lead={leadsById.get(selectedQuote.leadId)}
          vehicle={vehiclesById.get(selectedQuote.variantId)}
          staffName={staffNames.get(selectedQuote.salesStaffId)
            ?? (selectedQuote.salesStaffId === user?.id ? user.displayName : undefined)}
          canViewTeam={canViewTeam}
          canApprove={canApprove}
          canDecide={canApprove && selectedQuote.salesStaffId !== user?.id}
          decisionPending={approveMutation.isPending || rejectMutation.isPending}
          actionError={detailsError}
          onApprove={() =>
            approveMutation.mutate(selectedQuote.id, {
              onError: (error) => {
                setDetailsError(
                  error instanceof Error ? error.message : 'Không thể phê duyệt báo giá.',
                );
              },
            })
          }
          onReject={() => openDecisionDialog(selectedQuote.id, false)}
          onRequestChanges={() => openDecisionDialog(selectedQuote.id, true)}
          onClose={() => {
            setSelectedQuoteId(null);
            setDetailsError('');
          }}
        />
      ) : null}
      {rejectingQuote ? (
        <QuoteDecisionDialog
          key={rejectingQuote.id}
          quote={rejectingQuote}
          revision={revisionRequested}
          isPending={rejectMutation.isPending}
          error={rejectError}
          onClose={closeRejectDialog}
          onSubmit={(reason) => {
            setRejectError('');
            rejectMutation.mutate(
              { quotationId: rejectingQuote.id, reason, revision: revisionRequested },
              {
                onError: (error) => {
                  setRejectError(
                    error instanceof Error ? error.message : 'Không thể từ chối báo giá.',
                  );
                },
              },
            );
          }}
        />
      ) : null}
    </div>
  );
}
