import {
  AlertCircle,
  BarChart3,
  Clock3,
  Database,
  Flame,
  RefreshCw,
  Target,
  Wifi,
} from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, CardHead, PageHeader, StatCard } from '@mekong/ui';
import { formatVND } from '@mekong/ui';
import { useAuth } from '@mekong/auth';
import { useQuery } from '@tanstack/react-query';
import { listAllContracts } from '@mekong/sales/features/services/contracts';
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
import { SalesApiError } from '@mekong/sales/features/services/leads';

const STATUS_ROWS: { status: LeadStatus; label: string; color: string }[] = [
  { status: 'NEW', label: 'Mới', color: 'bg-brand-600' },
  { status: 'CONTACTED', label: 'Đang chăm sóc', color: 'bg-sky-500' },
  { status: 'TEST_DRIVEN', label: 'Đã lái thử', color: 'bg-violet-500' },
  { status: 'NEGOTIATING', label: 'Thương lượng', color: 'bg-amber-500' },
  { status: 'WON', label: 'Đã chốt Lead', color: 'bg-emerald-500' },
  { status: 'LOST', label: 'Đã thất bại', color: 'bg-slate-400' },
];

const TEMPERATURE_ROWS: { temperature: LeadTemperature; label: string; color: string }[] = [
  { temperature: 'HOT', label: 'Tiềm năng cao', color: 'bg-rose-500' },
  { temperature: 'WARM', label: 'Đang cân nhắc', color: 'bg-amber-500' },
  { temperature: 'COLD', label: 'Tiềm năng thấp', color: 'bg-sky-500' },
];

const DEMO_REPORT = {
  leads: demoLeads,
  total: demoLeads.length,
  overdueCount: demoLeads.filter(
    (lead) => lead.nextFollowUpDate !== null && new Date(lead.nextFollowUpDate).getTime() < Date.now(),
  ).length,
};

function countStatus(leads: LeadResponse[], status: LeadStatus): number {
  return leads.filter((lead) => lead.status === status).length;
}

function countTemperature(leads: LeadResponse[], temperature: LeadTemperature): number {
  return leads.filter((lead) => resolveLeadAiDisplay(lead).temperature === temperature).length;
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
  const percentage = total ? Math.round((count / total) * 100) : 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-[12px]">
        <span className="font-semibold text-ink">{label}</span>
        <span className="shrink-0 text-muted">
          {count} <span className="text-[10px]">({percentage}%)</span>
        </span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-mist-2">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

function currentDateInVietnam() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function SalesReportPage({ demoOnly = false }: { demoOnly?: boolean }) {
  const reportQuery = useSalesReport(!demoOnly);
  const { session, user } = useAuth();
  const today = currentDateInVietnam();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [through, setThrough] = useState(today);
  const validPeriod = Boolean(from && through && from <= through);
  const period = validPeriod ? buildSalesReportPeriod(from, through) : null;
  const contracts = useQuery({
    queryKey: ['sales', 'contracts', 'personal-report', user?.id],
    enabled: !demoOnly && Boolean(session?.accessToken && user?.id),
    queryFn: async () => {
      if (!session?.accessToken || !user?.id) throw new Error('Thiếu phiên đăng nhập.');
      const rows = await listAllContracts(session.accessToken);
      return rows.filter((contract) => contract.salesStaffId === user.id && contract.contractStatus !== 'CANCELLED');
    },
  });
  const personalFinance = useQuery({
    queryKey: ['finance', 'personal-staff-revenue', user?.id, from, through],
    enabled: !demoOnly && Boolean(session?.accessToken && user?.id && period),
    retry: false,
    queryFn: () => getSalesStaffRevenueReport(period!.startIso, period!.endExclusiveIso, session!.accessToken),
  });
  const myFinanceRow = findPersonalFinanceRow(personalFinance.data, user?.id);
  const signedContracts = contracts.data?.filter((contract) => contract.signedAt);
  const report = demoOnly ? DEMO_REPORT : reportQuery.data;
  const leads = report?.leads ?? [];
  const total = report?.total ?? 0;
  const hotCount = countTemperature(leads, 'HOT');
  const wonCount = countStatus(leads, 'WON');
  const errorMessage =
    reportQuery.error instanceof SalesApiError
      ? reportQuery.error.message
      : reportQuery.error instanceof Error
        ? reportQuery.error.message
        : 'Không thể tải báo cáo bán hàng.';

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Quản lý · Báo cáo cá nhân"
        title="Báo cáo của tôi"
        sub="Lead được phân công và hợp đồng của tài khoản tư vấn bán xe hiện tại."
        actions={
          <>
            <Badge tone={demoOnly ? 'warn' : reportQuery.isSuccess ? 'success' : 'neutral'}>
              {demoOnly ? (
                <>
                  <Database size={12} /> DỮ LIỆU MINH HỌA
                </>
              ) : reportQuery.isSuccess ? (
                <>
                  <Wifi size={12} /> SALES API
                </>
              ) : (
                'CHƯA KẾT NỐI'
              )}
            </Badge>
            {!demoOnly ? (
              <Button variant="outline" onClick={() => void reportQuery.refetch()} disabled={reportQuery.isFetching}>
                <RefreshCw size={14} className={reportQuery.isFetching ? 'animate-spin' : undefined} />
                Làm mới
              </Button>
            ) : null}
          </>
        }
      />

      {!demoOnly && (
        <Card className="space-y-4 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-bold">Số liệu tiền cá nhân theo kỳ (nguồn Finance)</h2>
              {formatDebtAsOfLabel(personalFinance.data?.debtAsOf) && (
                <p className="text-xs text-muted">
                  Công nợ hiện tại của hợp đồng ký trong kỳ · chốt tại{' '}
                  <strong className="text-ink">
                    {formatDebtAsOfLabel(personalFinance.data?.debtAsOf)}
                  </strong>{' '}
                  (GMT+7)
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="block text-xs">
                Từ ngày
                <input
                  type="date"
                  className="mt-1 block rounded-lg border border-line p-1.5 text-sm"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </label>
              <label className="block text-xs">
                Đến hết ngày
                <input
                  type="date"
                  className="mt-1 block rounded-lg border border-line p-1.5 text-sm"
                  value={through}
                  onChange={(event) => setThrough(event.target.value)}
                />
              </label>
              <Button
                variant="outline"
                size="sm"
                disabled={!validPeriod || personalFinance.isFetching}
                onClick={() => void personalFinance.refetch()}
              >
                Tải lại
              </Button>
            </div>
          </div>
          {!validPeriod && <p role="alert" className="text-sm text-red-700">Chọn khoảng ngày hợp lệ.</p>}
          {validPeriod && personalFinance.isLoading && (
            <p role="status" className="text-sm text-muted">Đang tải số liệu cá nhân từ Finance…</p>
          )}
          {validPeriod && personalFinance.isError && (
            <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              {personalFinance.error instanceof FinanceReportApiError && personalFinance.error.status === 403
                ? 'Tài khoản hiện tại không có quyền đọc báo cáo doanh thu Finance (403).'
                : personalFinance.error instanceof FinanceReportApiError &&
                    (personalFinance.error.status === 503 || personalFinance.error.status === 502 || personalFinance.error.status === 504)
                  ? 'Nguồn Finance hiện chưa khả dụng; không hiển thị số 0 thay cho dữ liệu chưa lấy được.'
                  : personalFinance.error.message}
            </p>
          )}
          {validPeriod && personalFinance.data?.dataStatus === 'PARTIAL_MISSING_SOURCE' && (
            <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
              Báo cáo thiếu dữ liệu nguồn (PARTIAL_MISSING_SOURCE): một số giao dịch hoặc hợp đồng chưa đối chiếu được đầy đủ giữa Sales và Finance.
            </p>
          )}
          {validPeriod && personalFinance.isSuccess && !myFinanceRow && (
            <p className="text-sm text-muted">Chưa có phát sinh doanh số hoặc thu tiền cá nhân trong kỳ.</p>
          )}
          {validPeriod && personalFinance.isSuccess && myFinanceRow && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-max text-sm">
                <thead className="text-muted">
                  <tr>
                    <th scope="col" className="p-2 text-right">Doanh số đã ký</th>
                    <th scope="col" className="p-2 text-right">Đã thu trong kỳ</th>
                    <th scope="col" className="p-2 text-right">Công nợ còn lại</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-line">
                    <td className="p-2 text-right tabular-nums">{formatServerVnd(myFinanceRow.signedSalesAmount)}</td>
                    <td className="p-2 text-right tabular-nums">{formatServerVnd(myFinanceRow.collectedAmount)}</td>
                    <td className="p-2 text-right tabular-nums font-semibold">{formatServerVnd(myFinanceRow.outstandingDebtAmount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <div className="space-y-3 border-t border-line pt-3">
            <h2 className="font-bold">Hợp đồng của tôi · toàn thời gian (nguồn Sales)</h2>
            {contracts.isPending && <p role="status">Đang tải hợp đồng…</p>}
            {contracts.isError && <p role="alert" className="text-sm text-red-700">{contracts.error.message}{' '}
              <Button variant="outline" size="sm" onClick={() => void contracts.refetch()}>Tải lại</Button></p>}
            {contracts.data && signedContracts && (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Tổng hợp đồng hiệu lực" value={contracts.data.length} />
                <StatCard label="Hợp đồng đã ký" value={signedContracts.length} />
                <StatCard label="Giá trị hợp đồng đã ký"
                  value={formatVND(signedContracts.reduce((total, contract) => total + Number(contract.totalPrice), 0))} />
                <StatCard label="Đã thanh toán trên hợp đồng"
                  value={formatVND(contracts.data.reduce((total, contract) => total + Number(contract.paidAmount), 0))} />
              </div>
            )}
          </div>
        </Card>
      )}

      {demoOnly ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          <Database size={15} className="mt-0.5 shrink-0" />
          <p>Dữ liệu đang hiển thị chỉ để xem giao diện; không đến từ Backend và không đại diện cho tài khoản thật.</p>
        </div>
      ) : null}

      {!demoOnly && reportQuery.isLoading ? (
        <Card>
          <div className="flex items-center gap-2 p-6 text-[12px] text-muted">
            <RefreshCw size={15} className="animate-spin" /> Đang tải báo cáo từ Sales API…
          </div>
        </Card>
      ) : null}

      {!demoOnly && reportQuery.isError ? (
        <Card>
          <div className="flex items-start gap-2 p-5 text-[12px] text-red-700">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Không thể tải báo cáo</p>
              <p className="mt-1">{errorMessage}</p>
            </div>
          </div>
        </Card>
      ) : null}

      {report ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Tổng Lead" value={total} hint="Theo phạm vi dữ liệu được cấp" icon={<Target size={15} />} tone="brand" />
            <StatCard label="Lead tiềm năng cao" value={hotCount} hint="Phân loại HOT" icon={<Flame size={15} />} tone="danger" />
            <StatCard
              label="Quá hạn chăm sóc"
              value={report.overdueCount}
              hint="Theo bộ lọc overdue của API"
              icon={<Clock3 size={15} />}
              tone="warn"
            />
            <StatCard label="Đã chốt Lead" value={wonCount} hint="Trạng thái Lead, không đồng nghĩa doanh thu" icon={<BarChart3 size={15} />} tone="success" />
          </div>

          {total === 0 ? (
            <Card>
              <div className="p-8 text-center">
                <p className="text-[14px] font-bold text-ink">Chưa có Lead để tổng hợp</p>
                <p className="mt-1 text-[12px] text-muted">Khi có dữ liệu Lead trong phạm vi được cấp, báo cáo sẽ cập nhật tại đây.</p>
              </div>
            </Card>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHead title="Phễu khách hàng tiềm năng" sub="Phân bố theo trạng thái Lead hiện tại" />
                <div className="flex flex-col gap-4 p-4">
                  {STATUS_ROWS.map((row) => (
                    <DistributionRow
                      key={row.status}
                      label={row.label}
                      count={countStatus(leads, row.status)}
                      total={total}
                      color={row.color}
                    />
                  ))}
                </div>
              </Card>

              <Card>
                <CardHead title="Mức độ tiềm năng" sub="Phân loại Lead theo đánh giá Sales API" />
                <div className="flex flex-col gap-4 p-4">
                  {TEMPERATURE_ROWS.map((row) => (
                    <DistributionRow
                      key={row.temperature}
                      label={row.label}
                      count={countTemperature(leads, row.temperature)}
                      total={total}
                      color={row.color}
                    />
                  ))}
                </div>
              </Card>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
