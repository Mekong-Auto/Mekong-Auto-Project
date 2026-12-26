import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import {
  AlertTriangle,
  BarChart3,
  Clock3,
  Download,
  Gauge,
  History,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  describeWorkshopError,
  exportStaffWorkshopKpiCsv,
  exportStaffWorkshopVehicleHistoryCsv,
  getStaffWorkshopKpiReport,
  getStaffWorkshopSlaAlerts,
  getStaffWorkshopVehicleHistory,
  type StaffWorkshopKpiGroupBy,
  type StaffWorkshopVehicleHistoryItem,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  CardHead,
  DataTable,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Progress,
  SearchInput,
  Segmented,
  StatCard,
} from '@mekong/ui';
import { formatDateTime, formatVND } from '@mekong/ui';
import { DropdownSelect as Select } from '../../shared/components/dropdown-select';
import { PaginationBar, type PageSize } from '../../shared/components/pagination';
import { statusOf } from '../../shared/lib/status';
import {
  SLA_ALERT_TYPE_LABEL,
  slaAlertTargetPath,
  slaAlertTypeLabel,
  slaSeverityBadge,
  triggerCsvDownload,
} from '../../features/service/workflow/analytics-helpers';

type TabId = 'kpi' | 'history' | 'sla';

const SERVICE_TYPE_OPTIONS = [
  { value: '', label: 'Tất cả loại dịch vụ' },
  { value: 'PERIODIC_MAINTENANCE', label: 'Bảo dưỡng định kỳ' },
  { value: 'GENERAL_REPAIR', label: 'Sửa chữa chung' },
  { value: 'INSPECTION_PACKAGE', label: 'Gói kiểm tra' },
  { value: 'WARRANTY_CLAIM', label: 'Bảo hành' },
  { value: 'RECALL_SERVICE', label: 'Triệu hồi' },
  { value: 'BODY_PAINT', label: 'Đồng sơn' },
];

const HISTORY_STATUS_OPTIONS = [
  'INTAKE',
  'INSPECTING',
  'QUOTED',
  'CUSTOMER_APPROVED',
  'IN_PROGRESS',
  'WAITING_PARTS',
  'QC_PENDING',
  'QC_PASSED',
  'PAYMENT_PENDING',
  'INSPECTION_COMPLETED',
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
];

function formatPercent(value?: number | null): string {
  if (value == null || !Number.isFinite(Number(value))) return '0%';
  const num = Number(value);
  return `${num.toFixed(1)}%`;
}

function formatDateTimeOrDash(value?: string | null): string {
  return value ? formatDateTime(value) : '—';
}

function formatDurationMinutes(minutes?: number | null): string {
  if (minutes == null || !Number.isFinite(minutes)) return '—';
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}g ${mins}p` : `${hours} giờ`;
}

export function WorkshopAnalyticsPage() {
  const { user } = useAuth();
  const canViewJobCards = user?.permissions.includes('JOB_CARD_VIEW') ?? false;
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = ((): TabId => {
    const raw = searchParams.get('tab');
    return raw === 'history' || raw === 'sla' ? raw : 'kpi';
  })();
  const [tab, setTab] = useState<TabId>(tabFromUrl);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setTab(tabFromUrl);
    setExportError(null);
  }, [tabFromUrl]);

  // KPI filter state
  const [kpiFromDate, setKpiFromDate] = useState('');
  const [kpiToDate, setKpiToDate] = useState('');
  const [groupBy, setGroupBy] = useState<StaffWorkshopKpiGroupBy>('AUTO');

  // Vehicle history filter state
  const [historyFromDate, setHistoryFromDate] = useState('');
  const [historyToDate, setHistoryToDate] = useState('');
  const [historyVin, setHistoryVin] = useState('');
  const [historyStatus, setHistoryStatus] = useState('');
  const [historyServiceType, setHistoryServiceType] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [historySize, setHistorySize] = useState<PageSize>(20);

  // SLA alerts filter state
  const [slaSeverityFilter, setSlaSeverityFilter] = useState<'ALL' | 'HIGH' | 'MEDIUM'>('ALL');
  const [slaTypeFilter, setSlaTypeFilter] = useState('');

  const switchTab = (next: TabId) => {
    setTab(next);
    setExportError(null);
    setSearchParams(next === 'kpi' ? {} : { tab: next }, { replace: true });
  };

  const kpiParams = useMemo(
    () => ({
      ...(kpiFromDate ? { fromDate: kpiFromDate } : {}),
      ...(kpiToDate ? { toDate: kpiToDate } : {}),
      groupBy,
    }),
    [kpiFromDate, kpiToDate, groupBy],
  );

  const historyParams = useMemo(
    () => ({
      ...(historyFromDate ? { fromDate: historyFromDate } : {}),
      ...(historyToDate ? { toDate: historyToDate } : {}),
      ...(historyVin.trim() ? { vin: historyVin.trim().toUpperCase() } : {}),
      ...(historyStatus ? { status: historyStatus } : {}),
      ...(historyServiceType ? { serviceType: historyServiceType } : {}),
      page: historyPage - 1,
      size: historySize,
    }),
    [historyFromDate, historyToDate, historyVin, historyStatus, historyServiceType, historyPage, historySize],
  );

  const kpiDateRangeInvalid = Boolean(kpiFromDate && kpiToDate && kpiFromDate > kpiToDate);
  const historyDateRangeInvalid = Boolean(
    historyFromDate && historyToDate && historyFromDate > historyToDate,
  );

  const kpiQuery = useQuery({
    queryKey: ['staff-workshop-kpi', kpiParams],
    queryFn: () => getStaffWorkshopKpiReport(kpiParams),
    enabled: tab === 'kpi' && !kpiDateRangeInvalid,
    retry: false,
  });

  const historyQuery = useQuery({
    queryKey: ['staff-workshop-vehicle-history', historyParams],
    queryFn: () => getStaffWorkshopVehicleHistory(historyParams),
    enabled: tab === 'history' && !historyDateRangeInvalid,
    retry: false,
  });

  const slaQuery = useQuery({
    queryKey: ['staff-workshop-sla-alerts'],
    queryFn: () => getStaffWorkshopSlaAlerts(),
    enabled: tab === 'sla',
    retry: false,
  });

  const kpiExportMutation = useMutation({
    mutationFn: () => exportStaffWorkshopKpiCsv(kpiParams),
    onMutate: () => setExportError(null),
    onSuccess: (result) => triggerCsvDownload(result),
    onError: (err) => setExportError(describeWorkshopError(err, 'Không xuất được file CSV báo cáo KPI.')),
  });

  const historyExportMutation = useMutation({
    mutationFn: () =>
      exportStaffWorkshopVehicleHistoryCsv({
        ...(historyFromDate ? { fromDate: historyFromDate } : {}),
        ...(historyToDate ? { toDate: historyToDate } : {}),
        ...(historyVin.trim() ? { vin: historyVin.trim().toUpperCase() } : {}),
        ...(historyStatus ? { status: historyStatus } : {}),
        ...(historyServiceType ? { serviceType: historyServiceType } : {}),
      }),
    onMutate: () => setExportError(null),
    onSuccess: (result) => triggerCsvDownload(result),
    onError: (err) => setExportError(describeWorkshopError(err, 'Không xuất được file CSV nhật ký xe.')),
  });

  const kpi = kpiQuery.data;
  const maxTrendIntake = useMemo(
    () => Math.max(1, ...(kpi?.trend ?? []).map((item) => Math.max(item.intakeJobCardsCount, item.completedJobCardsCount))),
    [kpi?.trend],
  );

  const filteredAlerts = useMemo(() => {
    const list = slaQuery.data?.alerts ?? [];
    return list.filter((alert) => {
      if (slaSeverityFilter !== 'ALL' && alert.severity.toUpperCase() !== slaSeverityFilter) return false;
      if (slaTypeFilter && alert.alertType !== slaTypeFilter) return false;
      return true;
    });
  }, [slaQuery.data?.alerts, slaSeverityFilter, slaTypeFilter]);

  const historyRows = historyQuery.data?.items ?? [];
  const historyTotal = historyQuery.data?.totalElements ?? historyRows.length;
  const historyStart = historyTotal === 0 ? 0 : (historyPage - 1) * historySize;
  const historyEnd = Math.min(historyStart + historyRows.length, historyTotal);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Báo cáo & Giám sát"
        title="Báo cáo KPI, Nhật ký xe & Cảnh báo SLA"
        sub="Dữ liệu tổng hợp 100% real-time từ workshop-service kèm xuất CSV chuẩn UTF-8 BOM cho Excel."
        actions={
          <Link
            to="/staff/service/vehicle-lifecycle"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3.5 py-2 text-[11.5px] font-bold text-ink hover:bg-mist"
          >
            <History size={14} /> Tra cứu VIN 360°
          </Link>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<TabId>
          value={tab}
          onChange={switchTab}
          items={[
            { id: 'kpi', label: 'KPI & Xu hướng' },
            { id: 'history', label: 'Nhật ký xe trong xưởng' },
            {
              id: 'sla',
              label: 'Cảnh báo SLA',
              count: slaQuery.data?.summary.totalAlerts,
            },
          ]}
        />
      </div>

      {exportError ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-[12px] font-semibold text-red-700">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" /> {exportError}
        </div>
      ) : null}

      {tab === 'kpi' ? (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead
              title="Bộ lọc kỳ báo cáo KPI"
              sub="Mặc định 30 ngày gần nhất; chế độ HOUR chỉ hỗ trợ tối đa 7 ngày (168 giờ)."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void kpiQuery.refetch()}
                    disabled={kpiQuery.isFetching}
                  >
                    <RefreshCw size={13} className={kpiQuery.isFetching ? 'animate-spin' : undefined} /> Làm mới
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => kpiExportMutation.mutate()}
                    disabled={kpiExportMutation.isPending || kpiDateRangeInvalid}
                  >
                    <Download size={13} /> {kpiExportMutation.isPending ? 'Đang xuất…' : 'Xuất CSV KPI'}
                  </Button>
                </div>
              }
            />
            <div className="grid gap-3 p-4 sm:grid-cols-3">
              <Field label="Từ ngày">
                <Input type="date" value={kpiFromDate} onChange={(e) => setKpiFromDate(e.target.value)} />
              </Field>
              <Field label="Đến ngày">
                <Input type="date" value={kpiToDate} onChange={(e) => setKpiToDate(e.target.value)} />
              </Field>
              <Field label="Gom nhóm xu hướng (groupBy)">
                <Select
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value as StaffWorkshopKpiGroupBy)}
                  aria-label="Chế độ gom nhóm xu hướng"
                >
                  <option value="AUTO">Tự động (AUTO)</option>
                  <option value="DAY">Theo ngày (DAY)</option>
                  <option value="HOUR">Theo giờ (HOUR · tối đa 7 ngày)</option>
                </Select>
              </Field>
            </div>
            {kpiDateRangeInvalid ? (
              <p className="px-4 pb-3 text-[11.5px] font-semibold text-red-700">
                Ngày bắt đầu không được lớn hơn ngày kết thúc.
              </p>
            ) : null}
          </Card>

          {kpiQuery.isPending ? (
            <Card className="p-10 text-center text-[12px] text-muted">Đang tải báo cáo KPI xưởng…</Card>
          ) : kpiQuery.isError ? (
            <Card>
              <EmptyState
                title="Không tải được báo cáo KPI"
                sub={describeWorkshopError(kpiQuery.error, 'Kiểm tra khoảng ngày hoặc thử lại sau.')}
                action={
                  <Button variant="outline" onClick={() => void kpiQuery.refetch()}>
                    Thử lại
                  </Button>
                }
              />
            </Card>
          ) : kpi ? (
            <>
              <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <StatCard
                  label="Tỷ lệ QC đạt lần đầu (FTR)"
                  value={formatPercent(kpi.qcQuality.firstTimeRightRate)}
                  hint={`${kpi.qcQuality.passedQcInspections} đạt / ${kpi.qcQuality.failedQcInspections} làm lại (${kpi.qcQuality.totalQcInspections} lượt QC)`}
                  icon={<ShieldCheck size={15} />}
                  tone="success"
                />
                <StatCard
                  label="Lấp đầy khoang xưởng"
                  value={formatPercent(kpi.capacityAndBottlenecks.bayUtilizationRate)}
                  hint={`${kpi.capacityAndBottlenecks.busyBays}/${kpi.capacityAndBottlenecks.activeBays} khoang hoạt động · ${kpi.capacityAndBottlenecks.waitingPartsJobCards} JC + ${kpi.capacityAndBottlenecks.waitingPartsPreDeliveryRequests} PK chờ hàng`}
                  icon={<Gauge size={15} />}
                  tone={
                    kpi.capacityAndBottlenecks.waitingPartsJobCards +
                      kpi.capacityAndBottlenecks.waitingPartsPreDeliveryRequests >
                    0
                      ? 'warn'
                      : 'brand'
                  }
                />
                <StatCard
                  label="Thời gian xử lý trung bình"
                  value={`${Number(kpi.cycleTime.avgCycleTimeHours ?? 0).toFixed(1)} giờ`}
                  hint={`${kpi.cycleTime.completedJobCardsCount} lệnh hoàn tất trong kỳ`}
                  icon={<Clock3 size={15} />}
                  tone="brand"
                />
                <StatCard
                  label="Doanh thu khách quyết toán"
                  value={formatVND(kpi.financialReconciliation.customerSettledRevenue)}
                  hint={`${kpi.financialReconciliation.totalOemClaimsCount} OEM claim (${formatVND(kpi.financialReconciliation.totalOemClaimsAmount)})`}
                  icon={<Wallet size={15} />}
                  tone="success"
                />
              </section>

              <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
                <Card>
                  <CardHead
                    title={`Xu hướng vận hành (${kpi.groupByApplied})`}
                    sub={`${formatDateTimeOrDash(kpi.fromDate)} → ${formatDateTimeOrDash(kpi.toDate)}`}
                    action={<BarChart3 size={15} className="text-muted" />}
                  />
                  {kpi.trend.length === 0 ? (
                    <p className="px-4 py-8 text-center text-[12px] text-muted">Không có dữ liệu xu hướng trong kỳ.</p>
                  ) : (
                    <div className="divide-y divide-line/70 px-4 py-2">
                      {kpi.trend.map((bucket) => (
                        <div key={bucket.bucketLabel} className="grid items-center gap-2 py-2.5 sm:grid-cols-[120px_1fr_140px]">
                          <span className="font-mono text-[11px] font-bold text-ink">{bucket.bucketLabel}</span>
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2 text-[10.5px] text-muted">
                              <span className="w-20 shrink-0">Tiếp nhận: {bucket.intakeJobCardsCount}</span>
                              <div className="flex-1">
                                <Progress value={(bucket.intakeJobCardsCount / maxTrendIntake) * 100} tone="brand" />
                              </div>
                            </div>
                            <div className="flex items-center gap-2 text-[10.5px] text-muted">
                              <span className="w-20 shrink-0">Hoàn tất: {bucket.completedJobCardsCount}</span>
                              <div className="flex-1">
                                <Progress value={(bucket.completedJobCardsCount / maxTrendIntake) * 100} tone="success" />
                              </div>
                            </div>
                          </div>
                          <div className="text-right text-[11px]">
                            <p className="font-bold tabular-nums text-ink">{formatVND(bucket.customerSettledRevenue)}</p>
                            <p className="text-[10px] text-muted">
                              QC: {bucket.qcPassedCount} đạt / {bucket.qcFailedCount} lỗi
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <CardHead
                    title="Đối soát OEM Claim theo trạng thái"
                    sub={`Tổng ${kpi.financialReconciliation.totalOemClaimsCount} hồ sơ · ${formatVND(kpi.financialReconciliation.totalOemClaimsAmount)}`}
                  />
                  <div className="divide-y divide-line/70 px-4 py-2">
                    {Object.keys(kpi.financialReconciliation.oemClaimsByStatus ?? {}).length === 0 ? (
                      <p className="py-8 text-center text-[12px] text-muted">Chưa có hồ sơ claim OEM trong kỳ.</p>
                    ) : (
                      Object.entries(kpi.financialReconciliation.oemClaimsByStatus).map(([status, detail]) => (
                        <div key={status} className="flex items-center justify-between py-2.5 text-[11.5px]">
                          <div className="flex items-center gap-2">
                            <Badge tone={statusOf(status).tone}>{statusOf(status).label}</Badge>
                            <span className="text-muted">{detail.count} hồ sơ</span>
                          </div>
                          <span className="font-bold tabular-nums text-ink">{formatVND(detail.totalAmount)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {tab === 'history' ? (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHead
              title="Bộ lọc nhật ký xe trong xưởng"
              sub="Phân trang server (mặc định 7 ngày gần nhất, xuất CSV tối đa 5.000 bản ghi)."
              action={
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void historyQuery.refetch()}
                    disabled={historyQuery.isFetching}
                  >
                    <RefreshCw size={13} className={historyQuery.isFetching ? 'animate-spin' : undefined} /> Làm mới
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => historyExportMutation.mutate()}
                    disabled={historyExportMutation.isPending || historyDateRangeInvalid}
                  >
                    <Download size={13} /> {historyExportMutation.isPending ? 'Đang xuất…' : 'Xuất CSV Nhật ký'}
                  </Button>
                </div>
              }
            />
            <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
              <Field label="Từ ngày">
                <Input
                  type="date"
                  value={historyFromDate}
                  onChange={(e) => {
                    setHistoryFromDate(e.target.value);
                    setHistoryPage(1);
                  }}
                />
              </Field>
              <Field label="Đến ngày">
                <Input
                  type="date"
                  value={historyToDate}
                  onChange={(e) => {
                    setHistoryToDate(e.target.value);
                    setHistoryPage(1);
                  }}
                />
              </Field>
              <Field label="Số khung (VIN)">
                <SearchInput
                  value={historyVin}
                  onChange={(value) => {
                    setHistoryVin(value);
                    setHistoryPage(1);
                  }}
                  placeholder="Tìm theo VIN…"
                />
              </Field>
              <Field label="Trạng thái">
                <Select
                  value={historyStatus}
                  onChange={(e) => {
                    setHistoryStatus(e.target.value);
                    setHistoryPage(1);
                  }}
                  aria-label="Lọc trạng thái nhật ký xe"
                >
                  <option value="">Tất cả trạng thái</option>
                  {HISTORY_STATUS_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {statusOf(value).label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Loại dịch vụ">
                <Select
                  value={historyServiceType}
                  onChange={(e) => {
                    setHistoryServiceType(e.target.value);
                    setHistoryPage(1);
                  }}
                  aria-label="Lọc loại dịch vụ nhật ký xe"
                >
                  {SERVICE_TYPE_OPTIONS.map((option) => (
                    <option key={option.value || 'ALL'} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {historyDateRangeInvalid ? (
              <p className="px-4 pb-3 text-[11.5px] font-semibold text-red-700">
                Ngày bắt đầu không được lớn hơn ngày kết thúc.
              </p>
            ) : null}
          </Card>

          <Card>
            {historyQuery.isPending ? (
              <p className="p-10 text-center text-[12px] text-muted">Đang tải nhật ký xe trong xưởng…</p>
            ) : historyQuery.isError ? (
              <EmptyState
                title="Không tải được nhật ký xe"
                sub={describeWorkshopError(historyQuery.error, 'Kiểm tra bộ lọc rồi thử lại.')}
                action={
                  <Button variant="outline" onClick={() => void historyQuery.refetch()}>
                    Thử lại
                  </Button>
                }
              />
            ) : historyRows.length === 0 ? (
              <EmptyState title="Không có lượt xe nào" sub="Thử nới khoảng ngày hoặc bỏ bớt điều kiện lọc." />
            ) : (
              <DataTable<StaffWorkshopVehicleHistoryItem>
                rows={historyRows}
                rowKey={(row) => row.jobCardId}
                columns={[
                  {
                    key: 'jobCard',
                    header: 'Job Card',
                    render: (row) => (
                      <div>
                        {canViewJobCards ? (
                          <Link
                            to={`/staff/service/job-cards/${encodeURIComponent(row.jobCardId)}`}
                            className="font-mono text-[11px] font-bold text-brand-600 hover:underline"
                          >
                            {row.jobCardCode}
                          </Link>
                        ) : (
                          <span className="font-mono text-[11px] font-bold text-ink">{row.jobCardCode}</span>
                        )}
                        <p className="text-[10.5px] text-muted">{row.serviceType ?? '—'}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'vehicle',
                    header: 'Xe & Khách',
                    render: (row) => (
                      <div>
                        <p className="font-bold text-ink">
                          {row.vehicleModel ?? 'Xe'} {row.licensePlate ? `· ${row.licensePlate}` : ''}
                        </p>
                        <Link
                          to={`/staff/service/vehicle-lifecycle?vin=${encodeURIComponent(row.vin)}`}
                          className="font-mono text-[10.5px] text-brand-600 hover:underline"
                        >
                          {row.vin}
                        </Link>
                        {row.customerName ? <p className="text-[10.5px] text-muted">{row.customerName}</p> : null}
                      </div>
                    ),
                  },
                  {
                    key: 'timeline',
                    header: 'Mốc giờ & Thời lượng',
                    render: (row) => (
                      <div className="text-[10.5px] text-muted">
                        <p>Nhận: {formatDateTimeOrDash(row.receivedAt)}</p>
                        <p>Hẹn: {formatDateTimeOrDash(row.promisedAt)}</p>
                        <p>
                          Giao: {formatDateTimeOrDash(row.handoverAt)} ·{' '}
                          <strong className="text-ink">{formatDurationMinutes(row.cycleTimeMinutes)}</strong>
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'resource',
                    header: 'Khoang · Nhân sự',
                    render: (row) => (
                      <div className="text-[11px]">
                        <p className="font-semibold text-ink">{row.bayCode ?? row.bayName ?? '—'}</p>
                        <p className="text-[10.5px] text-muted">CV: {row.serviceAdvisorName ?? '—'}</p>
                        <p className="text-[10.5px] text-muted">
                          KTV: {row.technicianNames?.length ? row.technicianNames.join(', ') : '—'}
                        </p>
                      </div>
                    ),
                  },
                  {
                    key: 'amounts',
                    header: 'Khách / OEM',
                    align: 'right',
                    render: (row) => (
                      <div className="text-right tabular-nums">
                        <p className="font-bold text-ink">{formatVND(row.customerAmount ?? 0)}</p>
                        {(row.oemClaimAmount ?? 0) > 0 ? (
                          <p className="text-[10.5px] text-emerald-700">OEM: {formatVND(row.oemClaimAmount ?? 0)}</p>
                        ) : null}
                      </div>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Trạng thái / QC',
                    render: (row) => (
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>
                        {row.qcResult ? (
                          <Badge tone={row.qcResult === 'PASSED' ? 'success' : 'danger'}>QC: {row.qcResult}</Badge>
                        ) : null}
                      </div>
                    ),
                  },
                ]}
              />
            )}
            <PaginationBar
              page={historyPage}
              pageSize={historySize}
              total={historyTotal}
              startIndex={historyStart}
              endIndex={historyEnd}
              onPageChange={setHistoryPage}
              onPageSizeChange={(next) => {
                setHistorySize(next);
                setHistoryPage(1);
              }}
              itemLabel="lượt xe"
            />
          </Card>
        </div>
      ) : null}

      {tab === 'sla' ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <StatCard
              label="Tổng cảnh báo SLA"
              value={slaQuery.isPending ? '—' : (slaQuery.data?.summary.totalAlerts ?? 0)}
              hint="Quét thời gian thực toàn xưởng"
              icon={<AlertTriangle size={15} />}
              tone={(slaQuery.data?.summary.totalAlerts ?? 0) > 0 ? 'warn' : 'success'}
            />
            <StatCard
              label="Mức độ cao (HIGH)"
              value={slaQuery.isPending ? '—' : (slaQuery.data?.summary.highSeverityCount ?? 0)}
              hint="Ưu tiên xử lý ngay"
              icon={<AlertTriangle size={15} />}
              tone={(slaQuery.data?.summary.highSeverityCount ?? 0) > 0 ? 'danger' : 'neutral'}
            />
            <StatCard
              label="Mức trung bình (MEDIUM)"
              value={slaQuery.isPending ? '—' : (slaQuery.data?.summary.mediumSeverityCount ?? 0)}
              hint="Theo dõi sát tiến độ"
              icon={<Clock3 size={15} />}
              tone="warn"
            />
            <StatCard
              label="Cập nhật lúc"
              value={slaQuery.data ? formatDateTime(slaQuery.data.generatedAt) : '—'}
              hint="Giờ Việt Nam (+07:00)"
              icon={<RefreshCw size={15} />}
              tone="neutral"
            />
          </div>

          <Card>
            <CardHead
              title="Danh sách cảnh báo SLA"
              sub={`${filteredAlerts.length} cảnh báo khớp bộ lọc · sắp xếp mức độ HIGH trước MEDIUM`}
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void slaQuery.refetch()}
                  disabled={slaQuery.isFetching}
                >
                  <RefreshCw size={13} className={slaQuery.isFetching ? 'animate-spin' : undefined} /> Quét lại
                </Button>
              }
            />
            <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-2">
              <Field label="Mức độ">
                <Select
                  value={slaSeverityFilter}
                  onChange={(e) => setSlaSeverityFilter(e.target.value as 'ALL' | 'HIGH' | 'MEDIUM')}
                  aria-label="Lọc mức độ cảnh báo SLA"
                >
                  <option value="ALL">Tất cả mức độ</option>
                  <option value="HIGH">Cao (HIGH)</option>
                  <option value="MEDIUM">Trung bình (MEDIUM)</option>
                </Select>
              </Field>
              <Field label="Loại cảnh báo">
                <Select
                  value={slaTypeFilter}
                  onChange={(e) => setSlaTypeFilter(e.target.value)}
                  aria-label="Lọc loại cảnh báo SLA"
                >
                  <option value="">Tất cả loại cảnh báo</option>
                  {Object.entries(SLA_ALERT_TYPE_LABEL).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label} ({slaQuery.data?.summary.byType[code] ?? 0})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {slaQuery.isPending ? (
              <p className="p-10 text-center text-[12px] text-muted">Đang quét cảnh báo SLA…</p>
            ) : slaQuery.isError ? (
              <EmptyState
                title="Không tải được cảnh báo SLA"
                sub={describeWorkshopError(slaQuery.error, 'Workshop-service không phản hồi.')}
                action={
                  <Button variant="outline" onClick={() => void slaQuery.refetch()}>
                    Thử lại
                  </Button>
                }
              />
            ) : filteredAlerts.length === 0 ? (
              <EmptyState title="Không có cảnh báo SLA" sub="Mọi phiếu và đơn phụ kiện đều đang đúng tiến độ." />
            ) : (
              <div className="divide-y divide-line/70">
                {filteredAlerts.map((alert, idx) => {
                  const sev = slaSeverityBadge(alert.severity);
                  const targetPath = slaAlertTargetPath(alert, user);
                  return (
                    <div
                      key={`${alert.alertType}-${alert.referenceId ?? idx}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={sev.tone}>{sev.label}</Badge>
                          <span className="text-[12px] font-bold text-ink">{slaAlertTypeLabel(alert.alertType)}</span>
                          {alert.status ? (
                            <Badge tone={statusOf(alert.status).tone}>{statusOf(alert.status).label}</Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          Mã: <strong className="font-mono text-ink">{alert.referenceCode ?? alert.referenceId ?? '—'}</strong>
                          {alert.vin ? (
                            <>
                              {' '}
                              · VIN: <strong className="font-mono text-ink">{alert.vin}</strong>
                            </>
                          ) : null}{' '}
                          · Đã chờ/quá hạn: <strong className="text-red-700">{alert.overdueHours} giờ</strong>
                          {alert.detectedSince ? ` (từ ${formatDateTime(alert.detectedSince)})` : ''}
                        </p>
                        {alert.reason ? <p className="mt-0.5 text-[11.5px] text-ink-3">{alert.reason}</p> : null}
                      </div>
                      {targetPath ? (
                        <Link
                          to={targetPath}
                          className="shrink-0 rounded-lg border border-line bg-white px-3 py-1.5 text-[11px] font-bold text-brand-600 hover:bg-mist"
                        >
                          Mở xử lý →
                        </Link>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
