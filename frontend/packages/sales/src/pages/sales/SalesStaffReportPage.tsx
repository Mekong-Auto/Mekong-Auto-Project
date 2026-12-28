import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { Button, Card, PageHeader, StatCard, formatVND } from '@mekong/ui';
import { listLeadAssignees } from '../../features/sales/services/leads';
import {
  buildSalesReportPeriod,
  getContractRevenueReport,
  getRevenueSummary,
  listStaffConversions,
} from '../../features/sales/services/sales-analytics';
import {
  FinanceReportApiError,
  formatDebtAsOfLabel,
  formatServerVnd,
  getSalesStaffRevenueReport,
} from '../../features/sales/services/finance-reports';

function currentDateInVietnam() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function SalesStaffReportPage() {
  const { session, user } = useAuth();
  const token = session?.accessToken;
  const apiReady = Boolean(token && !token.startsWith('demo.'));
  const today = currentDateInVietnam();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [through, setThrough] = useState(today);
  const [page, setPage] = useState(1);
  const valid = Boolean(from && through && from <= through);
  const period = valid ? buildSalesReportPeriod(from, through) : null;
  const report = useQuery({
    queryKey: ['sales', 'staff-report', user?.id, from, through, page],
    enabled: apiReady && Boolean(period),
    queryFn: () => listStaffConversions(period!.startIso, period!.endExclusiveIso, token!, page),
  });
  const revenueSummary = useQuery({
    queryKey: ['sales', 'revenue-summary', user?.id, from, through],
    enabled: apiReady && Boolean(period),
    queryFn: () => getRevenueSummary(period!.startIso, period!.endInclusiveIso, token!),
  });
  const contractRevenue = useQuery({
    queryKey: ['sales', 'contract-revenue', user?.id, from, through],
    enabled: apiReady && Boolean(period),
    queryFn: () => getContractRevenueReport(period!.startIso, period!.endExclusiveIso, token!),
  });
  const financeRevenue = useQuery({
    queryKey: ['finance', 'sales-staff-revenue', user?.id, from, through],
    enabled: apiReady && Boolean(period),
    retry: false,
    queryFn: () => getSalesStaffRevenueReport(period!.startIso, period!.endExclusiveIso, token!),
  });
  const staff = useQuery({
    queryKey: ['sales', 'staff-report-names', user?.id],
    enabled: apiReady,
    queryFn: () => listLeadAssignees(token!),
  });
  const names = new Map(staff.data?.map((person) => [person.id, person.name]) ?? []);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Báo cáo theo nhân viên & kỳ"
        sub="Tổng hợp giá trị hợp đồng, số đã thanh toán trong kỳ và hiệu suất chuyển đổi Lead theo nhân viên."
      />
      <Card className="space-y-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            Từ ngày
            <input
              type="date"
              className="block rounded-lg border border-line p-2"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="block text-sm">
            Đến hết ngày
            <input
              type="date"
              className="block rounded-lg border border-line p-2"
              value={through}
              onChange={(event) => {
                setThrough(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <Button
            variant="outline"
            disabled={
              !apiReady ||
              !valid ||
              report.isFetching ||
              revenueSummary.isFetching ||
              contractRevenue.isFetching ||
              financeRevenue.isFetching
            }
            onClick={() => {
              void report.refetch();
              void revenueSummary.refetch();
              void contractRevenue.refetch();
              void financeRevenue.refetch();
            }}
          >
            Làm mới
          </Button>
        </div>
        {!apiReady && <p role="status">Đăng nhập bằng tài khoản quản lý để xem dữ liệu thật.</p>}
        {!valid && <p role="alert">Chọn khoảng ngày hợp lệ.</p>}
        {apiReady && valid && (
          <div className="space-y-4 border-t border-line pt-3">
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-ink">Hợp đồng tạo trong kỳ (lọc theo ngày tạo)</h2>
              {revenueSummary.isLoading && (
                <p role="status" className="text-xs text-muted">Đang tải số liệu hợp đồng tạo trong kỳ…</p>
              )}
              {revenueSummary.isError && (
                <p role="alert" className="text-sm text-red-700">{revenueSummary.error.message}</p>
              )}
              {revenueSummary.data && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <StatCard
                    label="Tổng hợp đồng tạo trong kỳ"
                    value={revenueSummary.data.totalContracts}
                    hint={`Hoàn tất thanh toán: ${revenueSummary.data.completedContracts}`}
                  />
                  <StatCard
                    label="Tổng giá trị hợp đồng tạo trong kỳ"
                    value={formatVND(Number(revenueSummary.data.totalContractValue))}
                    hint="totalContractValue (trừ đã hủy)"
                  />
                  <StatCard
                    label="Đã thanh toán trên hợp đồng tạo trong kỳ"
                    value={formatVND(Number(revenueSummary.data.totalPaidAmount))}
                    hint="Số đã thanh toán hiện tại của các hợp đồng tạo trong kỳ"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-line pt-3">
              <h2 className="text-sm font-bold text-ink">Hợp đồng đã ký trong kỳ (lọc theo ngày ký)</h2>
              {contractRevenue.isLoading && (
                <p role="status" className="text-xs text-muted">Đang tải số liệu hợp đồng đã ký…</p>
              )}
              {contractRevenue.isError && (
                <p role="alert" className="text-sm text-red-700">{contractRevenue.error.message}</p>
              )}
              {contractRevenue.data && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <StatCard
                    label="Hợp đồng đã ký trong kỳ"
                    value={contractRevenue.data.signedContractCount}
                    hint="signedContractCount"
                  />
                  <StatCard
                    label="Giá trị hợp đồng đã ký trong kỳ"
                    value={formatVND(Number(contractRevenue.data.signedContractValue))}
                    hint="signedContractValue (trừ đã hủy)"
                  />
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-line pt-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-sm font-bold text-ink">Bảng tiền theo nhân viên (nguồn Finance)</h2>
                {formatDebtAsOfLabel(financeRevenue.data?.debtAsOf) && (
                  <p className="text-xs text-muted">
                    Công nợ hiện tại của hợp đồng ký trong kỳ · chốt tại{' '}
                    <strong className="text-ink">
                      {formatDebtAsOfLabel(financeRevenue.data?.debtAsOf)}
                    </strong>{' '}
                    (GMT+7)
                  </p>
                )}
              </div>
              {financeRevenue.data?.dataStatus === 'PARTIAL_MISSING_SOURCE' && (
                <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                  Báo cáo thiếu dữ liệu nguồn (PARTIAL_MISSING_SOURCE): một số giao dịch hoặc hợp đồng chưa đối chiếu được đầy đủ giữa Sales và Finance.
                </p>
              )}
              {financeRevenue.isLoading && (
                <p role="status" className="text-xs text-muted">Đang tải số liệu tiền từ Finance…</p>
              )}
              {financeRevenue.isError && (
                <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  {financeRevenue.error instanceof FinanceReportApiError && financeRevenue.error.status === 403
                    ? 'Tài khoản hiện tại không có quyền xem bảng tiền từ Finance (403).'
                    : financeRevenue.error instanceof FinanceReportApiError &&
                        (financeRevenue.error.status === 503 || financeRevenue.error.status === 502 || financeRevenue.error.status === 504)
                      ? 'Nguồn Finance hiện chưa khả dụng; không hiển thị số 0 thay cho dữ liệu chưa lấy được.'
                      : financeRevenue.error.message}
                </p>
              )}
              {financeRevenue.isSuccess && financeRevenue.data.staff.length === 0 && (
                <p className="text-sm text-muted">Chưa có phát sinh doanh số hoặc thu tiền trong kỳ.</p>
              )}
              {financeRevenue.isSuccess && financeRevenue.data.staff.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-max text-sm">
                    <thead className="text-muted">
                      <tr>
                        <th scope="col" className="p-2 text-left">Nhân viên</th>
                        <th scope="col" className="p-2 text-right">Doanh số đã ký</th>
                        <th scope="col" className="p-2 text-right">Đã thu trong kỳ</th>
                        <th scope="col" className="p-2 text-right">Công nợ còn lại</th>
                      </tr>
                    </thead>
                    <tbody>
                      {financeRevenue.data.staff.map((row) => (
                        <tr className="border-t border-line" key={row.salesStaffId}>
                          <th scope="row" className="p-2 text-left">
                            {names.get(row.salesStaffId) ?? row.salesStaffId}
                          </th>
                          <td className="p-2 text-right tabular-nums">{formatServerVnd(row.signedSalesAmount)}</td>
                          <td className="p-2 text-right tabular-nums">{formatServerVnd(row.collectedAmount)}</td>
                          <td className="p-2 text-right tabular-nums font-semibold">{formatServerVnd(row.outstandingDebtAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
        {report.isLoading && <p role="status">Đang tải báo cáo…</p>}
        {report.isError && (
          <p role="alert" className="text-sm text-red-700">
            {report.error.message}
          </p>
        )}
        {report.isSuccess && report.data.items.length === 0 && <p>Chưa có dữ liệu trong kỳ.</p>}
        {report.data && report.data.items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-sm">
              <thead className="text-muted">
                <tr>
                  <th scope="col" className="p-2 text-left">
                    Nhân viên
                  </th>
                  {['Tổng Lead', 'Đã chốt', 'Đã giao', 'Chuyển đổi'].map((label) => (
                    <th scope="col" className="p-2 text-right" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.data.items.map((item) => (
                  <tr className="border-t border-line" key={item.salesStaffId}>
                    <th scope="row" className="p-2 text-left">
                      {names.get(item.salesStaffId) ?? item.salesStaffId}
                    </th>
                    <td className="p-2 text-right">{item.totalLeads}</td>
                    <td className="p-2 text-right">{item.closedLeads}</td>
                    <td className="p-2 text-right">{item.handedOverLeads}</td>
                    <td className="p-2 text-right">
                      {item.conversionRate == null ? '—' : `${item.conversionRate}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {report.data && report.data.meta.totalPages > 1 && (
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Trang trước
            </Button>
            <span>
              Trang {page} / {report.data.meta.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= report.data.meta.totalPages}
              onClick={() => setPage(page + 1)}
            >
              Trang sau
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
