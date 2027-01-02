import {
  AlertCircle,
  ArrowUpRight,
  Clock3,
  FileCheck2,
  RefreshCw,
  Target,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardHead,
  PageHeader,
  Segmented,
  StatCard,
  formatVND,
} from '@mekong/ui';
import { useAuth } from '@mekong/auth';
import { useQuery } from '@tanstack/react-query';
import { contractBalance, listAllContracts } from '@mekong/sales/features/services/contracts';
import { buildSalesReportPeriod } from '@mekong/sales/features/services/sales-analytics';
import {
  FinanceReportApiError,
  findPersonalFinanceRow,
  formatDebtAsOfLabel,
  formatServerVnd,
  getSalesStaffRevenueReport,
} from '@mekong/sales/features/services/finance-reports';
import { useSalesReport } from '@mekong/sales/features/hooks/use-sales-report';
import { demoLeads } from '@mekong/sales/features/data/demo-leads';
import type { LeadResponse, LeadStatus, LeadTemperature } from '@mekong/sales/features/types';
import { resolveLeadAiDisplay } from '@mekong/sales/features/lib/ai-scoring';

const STATUS_ROWS: { status: LeadStatus; label: string; color: string }[] = [
  { status: 'NEW', label: 'Mới', color: 'bg-brand-600' },
  { status: 'CONTACTED', label: 'Đang chăm sóc', color: 'bg-sky-500' },
  { status: 'TEST_DRIVEN', label: 'Đã lái thử', color: 'bg-violet-500' },
  { status: 'NEGOTIATING', label: 'Thương lượng', color: 'bg-amber-500' },
  { status: 'WON', label: 'Đã chốt Lead', color: 'bg-emerald-500' },
  { status: 'LOST', label: 'Đã thất bại', color: 'bg-slate-400' },
];

const TEMPERATURE_ROWS: {
  temperature: LeadTemperature;
  label: string;
  tone: 'danger' | 'warn' | 'brand';
}[] = [
  { temperature: 'HOT', label: 'Tiềm năng cao', tone: 'danger' },
  { temperature: 'WARM', label: 'Đang cân nhắc', tone: 'warn' },
  { temperature: 'COLD', label: 'Tiềm năng thấp', tone: 'brand' },
];

type PeriodPreset = 'today' | 'week' | 'month' | 'custom';

const PERIOD_PRESETS: { id: PeriodPreset; label: string }[] = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'week', label: 'Tuần này' },
  { id: 'month', label: 'Tháng này' },
  { id: 'custom', label: 'Tùy chọn' },
];
const VIETNAM_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const LEADS_PATH = '/staff/sales/leads';
const CONTRACTS_PATH = '/staff/sales/contracts';
const TASK_LIMIT = 6;
const DAY_MS = 86_400_000;
const EMPTY_VALUE = '—';
const DATE_INPUT_CLASS =
  'block h-8 w-full rounded-lg border border-line bg-white px-2 text-xs text-ink focus-visible:outline-brand-600';
const LINK_CLASS =
  'inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-bold text-brand-700 hover:underline focus-visible:outline-brand-600';

function presetStart(preset: Exclude<PeriodPreset, 'custom'>, today: string) {
  if (preset === 'today') return today;
  if (preset === 'month') return `${today.slice(0, 7)}-01`;

  const monday = new Date(`${today}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

function dateLabel(date: string) {
  return date.split('-').reverse().join('/');
}

function percent(count: number, total: number) {
  return total > 0 ? Math.round((count / total) * 100) : 0;
}

function getFollowUp(lead: LeadResponse) {
  return lead.nextFollowUpDate ? Date.parse(lead.nextFollowUpDate) : Number.POSITIVE_INFINITY;
}

function financeErrorMessage(error: Error) {
  if (error instanceof FinanceReportApiError) {
    if (error.status === 403) {
      return 'Tài khoản hiện tại chưa có quyền xem số liệu doanh số và thu tiền (403).';
    }
    if ([502, 503, 504].includes(error.status)) {
      return `Tạm thời chưa tải được số liệu doanh số và thu tiền (${error.status}). Vui lòng thử lại sau.`;
    }
  }
  return error.message;
}

function DistributionRow({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  const percentage = percent(count, total);

  return (
    <div className="grid grid-cols-[7rem_1fr_minmax(3.5rem,auto)] items-center gap-2 text-xs sm:gap-3">
      <dt className="font-semibold text-ink">{label}</dt>
      <dd className="h-2 overflow-hidden rounded-full bg-mist-2" aria-hidden="true">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${percentage}%` }} />
      </dd>
      <dd className="text-right text-muted tabular-nums">
        <span className="font-bold text-ink">{count}</span> · {percentage}%
      </dd>
    </div>
  );
}

export function SalesReportPage({ demoOnly = false }: { demoOnly?: boolean }) {
  const { session, user } = useAuth();
  const accessToken = session?.accessToken;
  const userId = user?.id;
  const canLoad = !demoOnly && Boolean(accessToken && userId);
  const reportQuery = useSalesReport(canLoad);
  const now = Date.now();
  const today = VIETNAM_DATE.format(now);
  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [customFrom, setCustomFrom] = useState(() => presetStart('month', today));
  const [customThrough, setCustomThrough] = useState(today);
  const from = preset === 'custom' ? customFrom : presetStart(preset, today);
  const through = preset === 'custom' ? customThrough : today;
  const period =
    /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(through) && from <= through
      ? buildSalesReportPeriod(from, through)
      : null;

  const contracts = useQuery({
    queryKey: ['sales', 'contracts', 'personal-report', userId],
    enabled: canLoad,
    queryFn: async () => {
      if (!accessToken || !userId) throw new Error('Thiếu phiên đăng nhập.');
      const rows = await listAllContracts(accessToken);
      return rows.filter(
        (contract) => contract.salesStaffId === userId && contract.contractStatus !== 'CANCELLED',
      );
    },
  });
  const personalFinance = useQuery({
    queryKey: ['finance', 'personal-staff-revenue', userId, from, through],
    enabled: canLoad && Boolean(period),
    retry: false,
    queryFn: () => {
      if (!period || !accessToken) throw new Error('Cần đăng nhập và chọn kỳ báo cáo hợp lệ.');
      return getSalesStaffRevenueReport(period.startIso, period.endExclusiveIso, accessToken);
    },
  });

  const refreshing = reportQuery.isFetching || contracts.isFetching || personalFinance.isFetching;
  const refreshReport = () => {
    if (!canLoad) return;
    void Promise.all([
      reportQuery.refetch(),
      contracts.refetch(),
      period ? personalFinance.refetch() : undefined,
    ]);
  };

  const myFinanceRow = findPersonalFinanceRow(demoOnly ? undefined : personalFinance.data, userId);
  const partialFinance = !demoOnly && personalFinance.data?.dataStatus === 'PARTIAL_MISSING_SOURCE';
  const financeReady = Boolean(period && (demoOnly || personalFinance.isSuccess));
  const financeFallback = financeReady && !partialFinance ? 0 : undefined;
  const signedSales = financeReady
    ? (myFinanceRow?.signedSalesAmount ?? financeFallback)
    : undefined;
  const collected = financeReady ? (myFinanceRow?.collectedAmount ?? financeFallback) : undefined;
  const periodDebt = financeReady
    ? (myFinanceRow?.outstandingDebtAmount ?? financeFallback)
    : undefined;
  const signedCount = financeReady
    ? (myFinanceRow?.signedContractCount ?? financeFallback)
    : undefined;
  const debtAsOf =
    !demoOnly && financeReady && periodDebt !== undefined
      ? formatDebtAsOfLabel(personalFinance.data?.debtAsOf)
      : null;

  const report = demoOnly
    ? {
        leads: demoLeads,
        total: demoLeads.length,
        overdueCount: demoLeads.filter((lead) => getFollowUp(lead) < now).length,
      }
    : reportQuery.data;
  const leads = report?.leads ?? [];
  const total = report?.total ?? 0;
  const statusCounts = new Map<LeadStatus, number>();
  const temperatureCounts = new Map<LeadTemperature, number>();
  for (const lead of leads) {
    statusCounts.set(lead.status, (statusCounts.get(lead.status) ?? 0) + 1);
    const { temperature } = resolveLeadAiDisplay(lead);
    if (temperature)
      temperatureCounts.set(temperature, (temperatureCounts.get(temperature) ?? 0) + 1);
  }
  const wonCount = statusCounts.get('WON') ?? 0;
  const newCount = statusCounts.get('NEW') ?? 0;
  const urgentLeads = leads
    .map((lead) => {
      const followUp = getFollowUp(lead);
      return { lead, overdueAt: followUp < now ? followUp : Number.POSITIVE_INFINITY };
    })
    .filter(({ lead, overdueAt }) => Number.isFinite(overdueAt) || lead.status === 'NEW')
    .sort((a, b) => (a.overdueAt === b.overdueAt ? 0 : a.overdueAt - b.overdueAt))
    .slice(0, TASK_LIMIT);

  const activeContracts = demoOnly ? [] : (contracts.data ?? []);
  const signedContracts = activeContracts.filter((contract) => contract.signedAt);
  const signedValue = signedContracts.reduce(
    (sum, contract) => sum + Number(contract.totalPrice),
    0,
  );
  const totalValue = activeContracts.reduce(
    (sum, contract) => sum + Number(contract.totalPrice),
    0,
  );
  const totalPaid = activeContracts.reduce((sum, contract) => sum + Number(contract.paidAmount), 0);
  const paymentProgress = percent(totalPaid, signedValue);
  const contractsReady = demoOnly || contracts.data !== undefined;
  const contractsToFollow = activeContracts
    .filter(
      (contract) => !contract.signedAt || Number(contract.totalPrice) > Number(contract.paidAmount),
    )
    .slice(0, TASK_LIMIT);
  const contractMetrics = [
    { label: 'Hợp đồng hiệu lực', value: activeContracts.length },
    { label: 'Đã ký', value: signedContracts.length },
    { label: 'Chưa ký / Đang chờ', value: activeContracts.length - signedContracts.length },
    { label: 'Tổng công nợ còn lại', value: formatVND(totalValue - totalPaid) },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Báo cáo của tôi"
        sub="Theo dõi doanh số, khách hàng tiềm năng và hợp đồng của bạn."
        actions={
          <Button variant="outline" onClick={refreshReport} disabled={!canLoad || refreshing}>
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={refreshing ? 'animate-spin' : undefined}
            />
            Làm mới
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line pb-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Kỳ báo cáo doanh số"
        >
          <span className="text-xs font-semibold text-muted">Kỳ doanh số</span>
          <Segmented
            items={PERIOD_PRESETS}
            value={preset}
            onChange={setPreset}
            className="max-w-full flex-wrap whitespace-nowrap [&>button]:px-2 sm:[&>button]:px-3"
          />
        </div>
        {preset === 'custom' ? (
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs font-medium text-muted">
              <span>Từ ngày</span>
              <input
                type="date"
                value={customFrom}
                className={DATE_INPUT_CLASS}
                onChange={(event) => setCustomFrom(event.target.value)}
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-muted">
              <span>Đến hết ngày</span>
              <input
                type="date"
                value={customThrough}
                className={DATE_INPUT_CLASS}
                onChange={(event) => setCustomThrough(event.target.value)}
              />
            </label>
          </div>
        ) : (
          <p className="text-xs text-muted tabular-nums" aria-live="polite">
            {from === through ? dateLabel(today) : `${dateLabel(from)} – ${dateLabel(through)}`}
          </p>
        )}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Doanh số đã ký (trong kỳ)"
          value={formatServerVnd(signedSales)}
          hint={`${signedCount ?? EMPTY_VALUE} hợp đồng đã ký`}
          icon={<FileCheck2 size={16} aria-hidden="true" />}
          tone="brand"
        />
        <StatCard
          label="Đã thu / Còn phải thu (trong kỳ)"
          value={formatServerVnd(collected)}
          hint={
            <>
              <span className="font-semibold tabular-nums">
                Còn nợ: {formatServerVnd(periodDebt)}
              </span>
              {debtAsOf && (
                <span className="mt-0.5 block tabular-nums">Chốt lúc {debtAsOf} (GMT+7)</span>
              )}
            </>
          }
          icon={<Wallet size={16} aria-hidden="true" />}
          tone="success"
        />
        <StatCard
          label="Tỉ lệ chốt Lead"
          value={report ? `${percent(wonCount, total)}%` : EMPTY_VALUE}
          hint={
            <span className="tabular-nums">
              {report ? `${wonCount} / ${total} Lead` : '— / — Lead'}
            </span>
          }
          icon={<Target size={16} aria-hidden="true" />}
          tone="brand"
        />
        <StatCard
          label="Cần chăm sóc gấp"
          value={report?.overdueCount ?? EMPTY_VALUE}
          hint={
            <span className="tabular-nums">
              {report ? newCount : EMPTY_VALUE} Lead mới chưa xử lý
            </span>
          }
          icon={<Clock3 size={16} aria-hidden="true" />}
          tone="warn"
        />
      </div>

      {!period && (
        <p role="alert" className="text-sm text-red-700">
          Chọn khoảng ngày báo cáo hợp lệ.
        </p>
      )}
      {demoOnly && <p className="text-xs text-muted">Đang xem dữ liệu minh họa.</p>}
      {canLoad && period && personalFinance.isLoading && (
        <p role="status" className="text-xs text-muted">
          Đang tải số liệu doanh số và thu tiền…
        </p>
      )}
      {canLoad && period && (personalFinance.isError || partialFinance) && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            {personalFinance.isError
              ? financeErrorMessage(personalFinance.error)
              : 'Báo cáo chưa đầy đủ (PARTIAL_MISSING_SOURCE). Một số giao dịch hoặc hợp đồng chưa được đối chiếu.'}
          </p>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHead title="Phễu chuyển đổi khách hàng" sub="Trạng thái hiện tại của Lead" />
          {canLoad && reportQuery.isLoading && (
            <p role="status" className="p-4 text-sm text-muted">
              Đang tải Lead…
            </p>
          )}
          {canLoad && reportQuery.isError && (
            <p role="alert" className="px-4 pt-4 text-sm text-red-700">
              Không thể tải báo cáo Lead. {reportQuery.error.message}
            </p>
          )}
          {report && (
            <>
              <dl className="space-y-2.5 p-4">
                {STATUS_ROWS.map(({ status, label, color }) => (
                  <DistributionRow
                    key={status}
                    label={label}
                    color={color}
                    count={statusCounts.get(status) ?? 0}
                    total={total}
                  />
                ))}
              </dl>
              <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
                {TEMPERATURE_ROWS.map(({ temperature, label, tone }) => (
                  <Badge
                    key={temperature}
                    tone={tone}
                    className="normal-case tracking-normal tabular-nums"
                  >
                    {label} · {temperatureCounts.get(temperature) ?? 0}
                  </Badge>
                ))}
              </div>
            </>
          )}
        </Card>

        <Card className="min-w-0">
          <CardHead title="Tổng quan Hợp đồng & Công nợ" sub="Hợp đồng hiệu lực · Toàn thời gian" />
          {canLoad && contracts.isLoading && (
            <p role="status" className="px-4 pt-4 text-sm text-muted">
              Đang tải hợp đồng…
            </p>
          )}
          {canLoad && contracts.isError && (
            <p role="alert" className="px-4 pt-4 text-sm text-red-700">
              Không thể tải hợp đồng. {contracts.error.message}
            </p>
          )}
          <div className="space-y-4 p-4">
            <div>
              <div className="flex items-center justify-between gap-3 text-sm font-bold text-ink">
                <span>Tiến độ thu tiền</span>
                <span className="text-emerald-700 tabular-nums">
                  {contractsReady ? `${paymentProgress}%` : EMPTY_VALUE}
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-mist-2" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${Math.min(paymentProgress, 100)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                Đã thanh toán{' '}
                <strong className="text-ink tabular-nums">
                  {contractsReady ? formatVND(totalPaid) : EMPTY_VALUE}
                </strong>
                {' / Giá trị đã ký '}
                <strong className="text-ink tabular-nums">
                  {contractsReady ? formatVND(signedValue) : EMPTY_VALUE}
                </strong>
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-2.5">
              {contractMetrics.map(({ label, value }) => (
                <div
                  key={label}
                  className="min-w-0 rounded-xl border border-line bg-mist/50 px-3 py-2"
                >
                  <dt className="text-xs font-medium leading-snug text-muted">{label}</dt>
                  <dd className="mt-1 text-base font-extrabold break-words text-ink tabular-nums">
                    {contractsReady ? value : EMPTY_VALUE}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </Card>
      </div>

      <section aria-labelledby="sales-report-tasks" className="space-y-3">
        <h2 id="sales-report-tasks" className="text-base font-extrabold text-ink">
          Việc cần làm ngay
        </h2>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="min-w-0">
            <CardHead
              title="Khách cần liên hệ gấp"
              action={
                <Link to={LEADS_PATH} className={LINK_CLASS} aria-label="Xem tất cả Lead">
                  Xem tất cả
                </Link>
              }
            />
            {urgentLeads.length > 0 ? (
              <ul className="divide-y divide-line">
                {urgentLeads.map(({ lead, overdueAt }) => {
                  const name =
                    lead.customer?.fullName || lead.contactFullName || 'Chưa có tên khách';
                  const phone = lead.customer?.phone || lead.contactPhone;
                  const overdueDays = Number.isFinite(overdueAt)
                    ? Math.ceil((now - overdueAt) / DAY_MS)
                    : 0;
                  return (
                    <li
                      key={lead.id}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1 basis-36">
                        <p className="text-sm font-bold break-words text-ink">{name}</p>
                        <p className="mt-0.5 text-xs text-muted tabular-nums">
                          {phone || 'Chưa có số điện thoại'}
                          {lead.interestedModelId != null &&
                            ` · Dòng xe #${lead.interestedModelId}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={overdueDays > 0 ? 'danger' : 'brand'}
                          className="normal-case tracking-normal tabular-nums"
                        >
                          {overdueDays > 0 ? `Quá hạn ${overdueDays} ngày` : 'Mới'}
                        </Badge>
                        <Link
                          to={`${LEADS_PATH}?leadId=${encodeURIComponent(lead.id)}`}
                          className={`${LINK_CLASS} size-7 justify-center`}
                          aria-label={`Mở Lead của ${name}`}
                        >
                          <ArrowUpRight size={16} aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-4 py-5 text-sm text-muted">
                {report
                  ? 'Không có khách cần liên hệ gấp.'
                  : 'Chưa có dữ liệu khách hàng để hiển thị.'}
              </p>
            )}
          </Card>

          <Card className="min-w-0">
            <CardHead
              title="Hợp đồng cần theo dõi"
              action={
                <Link to={CONTRACTS_PATH} className={LINK_CLASS} aria-label="Xem tất cả hợp đồng">
                  Xem tất cả
                </Link>
              }
            />
            {contractsToFollow.length > 0 ? (
              <ul className="divide-y divide-line">
                {contractsToFollow.map((contract) => {
                  const waitingForSignature = !contract.signedAt;
                  return (
                    <li
                      key={contract.id}
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1 basis-36">
                        <p className="text-sm font-bold break-words text-ink tabular-nums">
                          {contract.contractNumber}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {contract.customer?.fullName || 'Chưa có tên khách'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={waitingForSignature ? 'warn' : 'danger'}
                          className="normal-case tracking-normal tabular-nums"
                        >
                          {waitingForSignature
                            ? 'Chờ ký'
                            : `Còn nợ ${formatVND(contractBalance(contract))}`}
                        </Badge>
                        <Link
                          to={`${CONTRACTS_PATH}/${encodeURIComponent(contract.id)}`}
                          className={`${LINK_CLASS} size-7 justify-center`}
                          aria-label={`Mở hợp đồng ${contract.contractNumber}`}
                        >
                          <ArrowUpRight size={16} aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-4 py-5 text-sm text-muted">
                {contractsReady
                  ? 'Không có hợp đồng cần theo dõi.'
                  : 'Chưa có dữ liệu hợp đồng để hiển thị.'}
              </p>
            )}
          </Card>
        </div>
      </section>
    </div>
  );
}
