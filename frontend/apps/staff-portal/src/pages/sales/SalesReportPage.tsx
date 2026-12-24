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
import { Badge, Button, Card, CardHead, PageHeader, StatCard } from '@mekong/ui';
import { formatVND } from '@mekong/ui';
import { useAuth } from '@mekong/auth';
import { useQuery } from '@tanstack/react-query';
import { listAllContracts } from '@mekong/sales/features/services/contracts';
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

export function SalesReportPage({ demoOnly = false }: { demoOnly?: boolean }) {
  const reportQuery = useSalesReport(!demoOnly);
  const { session, user } = useAuth();
  const contracts = useQuery({
    queryKey: ['sales', 'contracts', 'personal-report', user?.id],
    enabled: !demoOnly && Boolean(session?.accessToken && user?.id),
    queryFn: async () => {
      if (!session?.accessToken || !user?.id) throw new Error('Thiếu phiên đăng nhập.');
      const rows = await listAllContracts(session.accessToken);
      return rows.filter((contract) => contract.salesStaffId === user.id && contract.contractStatus !== 'CANCELLED');
    },
  });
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
        <Card className="space-y-3 p-4">
          <h2 className="font-bold">Hợp đồng của tôi · toàn thời gian</h2>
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
