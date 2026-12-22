import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
} from 'lucide-react';
import { apiEndpoints } from '@mekong/api-client';
import { useAuth } from '@mekong/auth';

type PeriodPreset = 'Tháng 11/2026' | 'Tháng này' | 'Quý này' | 'Năm nay' | 'Tùy chỉnh';
type ApiEnvelope<T> = { data: T; message?: string | null; meta?: PaginationMeta | null };
type PaginationMeta = { page: number; pageSize: number; total: number; totalPages: number };
type ResourceError = { message: string; status?: number; code?: string };
type ApiResource<T> = { data: T | null; loading: boolean; error: ResourceError | null; retry: () => void };
type StatusTone = 'blue' | 'green' | 'violet' | 'amber' | 'red';

interface StaffConversionRow {
  salesStaffId: string;
  totalLeads: number;
  closedLeads: number;
  handedOverLeads: number;
  conversionRate: number | string | null;
}

interface LeadClassificationBucket {
  classification: 'HOT' | 'WARM' | 'COLD' | string;
  totalLeads: number;
  closedLeads: number;
  handedOverLeads: number;
  conversionRate: number | string | null;
}

interface LeadClassificationReport {
  from: string;
  to: string;
  totalLeads: number;
  unscoredLeads: number;
  totalClosedLeads: number;
  totalHandedOverLeads: number;
  overallConversionRate: number | string | null;
  classifications: LeadClassificationBucket[];
}

interface FinanceCollectionsReport {
  from: string;
  to: string;
  currency: string;
  totalCollected: number | string;
  transactionCount: number;
  byPaymentMethod: Record<string, number | string | null>;
  byPaymentPurpose: Record<string, number | string | null>;
}

interface VehicleModelOption {
  id: number;
  modelCode: string;
  modelName: string;
}

interface VehicleVariantOption {
  id: number;
  modelId: number;
  name: string;
  price: number | string;
}

interface InventorySummary {
  modelId: number | null;
  variantId: number | null;
  unit: string;
  totalVins: number;
  byInventoryStatus: Record<string, number>;
  byPdiStatus: Record<string, number>;
}

interface VehicleDetail {
  vin: string;
  modelId: number | null;
  modelCode: string | null;
  modelName: string | null;
  variantId: number | null;
  variantName: string | null;
  engineNumber: string | null;
  color: string | null;
  status: string;
  location: string | null;
  pdiStatus: string | null;
  arrivalDate: string | null;
  expectedArrivalDate: string | null;
  createdAt: string | null;
}

interface PdiHistoryItem {
  pdiId: string;
  inspectedBy: string | null;
  inspectedAt: string | null;
  result: string;
  notes: string | null;
}

interface PdiVinResult {
  vin: string;
  inventoryStatus: string;
  currentPdiStatus: string;
  pdiCheckedBy: string | null;
  pdiCheckedAt: string | null;
  history: PdiHistoryItem[];
}

interface VinReservation {
  id: string;
  vin: string;
  holdType: string;
  status: string;
  expiresAt: string | null;
  createdAt: string;
  note: string | null;
}

interface VehicleHandover {
  id: string;
  vin: string;
  status: string;
  handoverDate: string | null;
  createdAt: string;
}

const inventoryStatusOptions: { key: string; label: string; tone: StatusTone }[] = [
  { key: 'INCOMING', label: 'Đang về từ hãng', tone: 'blue' },
  { key: 'IN_WAREHOUSE', label: 'Trong kho', tone: 'green' },
  { key: 'DISPLAY', label: 'Trưng bày', tone: 'violet' },
  { key: 'TEST_DRIVE', label: 'Lái thử', tone: 'amber' },
  { key: 'HOLD', label: 'Đang giữ VIN', tone: 'violet' },
  { key: 'SOLD', label: 'Đã bán', tone: 'blue' },
  { key: 'DELIVERED', label: 'Đã bàn giao', tone: 'green' },
];

const pdiStatusOptions: { key: string; label: string; tone: StatusTone }[] = [
  { key: 'PENDING', label: 'Chờ kiểm tra', tone: 'amber' },
  { key: 'PASSED', label: 'Đạt PDI', tone: 'green' },
  { key: 'FAILED', label: 'Không đạt', tone: 'red' },
];

const paymentMethods = [
  { key: 'CASH', label: 'Tiền mặt' },
  { key: 'BANK_TRANSFER', label: 'Chuyển khoản' },
  { key: 'POS', label: 'POS' },
  { key: 'CREDIT', label: 'Tín dụng' },
];

const paymentPurposes = [
  { key: 'CAR_DEPOSIT', label: 'Đặt cọc xe' },
  { key: 'CONTRACT_INSTALLMENT', label: 'Thanh toán hợp đồng' },
  { key: 'REGISTRATION_FEE', label: 'Phí đăng ký' },
  { key: 'PLATE_FEE', label: 'Phí biển số' },
  { key: 'SERVICE_PAYMENT', label: 'Thanh toán dịch vụ' },
  { key: 'PARTS_RETAIL', label: 'Bán lẻ phụ tùng' },
];

const toneClasses: Record<StatusTone, { card: string; text: string; badge: string }> = {
  blue: { card: 'bg-blue-50 text-blue-700', text: 'text-blue-700', badge: 'bg-blue-50 text-blue-700' },
  green: { card: 'bg-emerald-50 text-emerald-700', text: 'text-emerald-700', badge: 'bg-emerald-50 text-emerald-700' },
  violet: { card: 'bg-violet-50 text-violet-700', text: 'text-violet-700', badge: 'bg-violet-50 text-violet-700' },
  amber: { card: 'bg-amber-50 text-amber-700', text: 'text-amber-700', badge: 'bg-amber-50 text-amber-700' },
  red: { card: 'bg-red-50 text-red-700', text: 'text-red-700', badge: 'bg-red-50 text-red-700' },
};

class ApiRequestFailure extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiRequestFailure';
  }
}

async function requestJson<T>(url: string, token: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    signal,
  });
  const responseText = await response.text();
  let payload: unknown = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new Error('API trả về dữ liệu không đúng định dạng JSON.');
    }
  }

  if (!response.ok) {
    const body = isRecord(payload) ? payload : {};
    const code = typeof body.code === 'string' ? body.code : undefined;
    const message = typeof body.message === 'string' ? body.message : `Yêu cầu API thất bại (HTTP ${response.status}).`;
    throw new ApiRequestFailure(response.status, message, code);
  }
  if (payload === null) {
    throw new Error('API trả về phản hồi rỗng.');
  }
  return payload as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toResourceError(error: unknown): ResourceError {
  if (error instanceof ApiRequestFailure) {
    if (error.code === 'FEATURE_REALIGNING_IN_PROGRESS') {
      return { status: error.status, code: error.code, message: 'Sales Analytics đang tạm tắt ở môi trường này.' };
    }
    if (error.status === 401) {
      return { status: error.status, code: error.code, message: 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.' };
    }
    if (error.status === 403) {
      return { status: error.status, code: error.code, message: 'Tài khoản hiện tại không có quyền xem dữ liệu này.' };
    }
    if (error.status === 404) {
      return { status: error.status, code: error.code, message: 'Không tìm thấy dữ liệu tương ứng trên BE.' };
    }
    return { status: error.status, code: error.code, message: `${error.message} (HTTP ${error.status})` };
  }
  if (error instanceof TypeError) {
    return { message: 'Không kết nối được API. Kiểm tra API Gateway và cấu hình địa chỉ dịch vụ.' };
  }
  return { message: error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định khi tải dữ liệu.' };
}

function useApiResource<T>(url: string | null, token: string | undefined, requestVersion = 0): ApiResource<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: ResourceError | null }>({
    data: null,
    loading: false,
    error: null,
  });

  useEffect(() => {
    if (!url || !token) {
      setState({ data: null, loading: false, error: null });
      return;
    }

    const controller = new AbortController();
    setState({ data: null, loading: true, error: null });
    void requestJson<T>(url, token, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ data: null, loading: false, error: toResourceError(error) });
      });

    return () => controller.abort();
  }, [attempt, requestVersion, token, url]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, retry };
}

function buildUrl(base: string, path: string, query?: string): string {
  const url = `${base.replace(/\/+$/, '')}${path}`;
  return query ? `${url}?${query}` : url;
}

function vietnamToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function addIsoDays(value: string, days: number): string {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function isoDayNumber(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

interface ReportRange {
  fromDate: string;
  toDate: string;
  from: string;
  to: string;
  error: string | null;
}

function resolveReportRange(period: PeriodPreset, customFrom: string, customTo: string): ReportRange {
  const today = vietnamToday();
  const [year, month] = today.split('-').map(Number);
  let fromDate = '';
  let toDate = '';

  if (period === 'Tùy chỉnh') {
    fromDate = customFrom;
    toDate = customTo;
  } else if (period === 'Năm nay') {
    fromDate = `${year}-01-01`;
    toDate = today;
  } else if (period === 'Quý này') {
    const quarterStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
    fromDate = `${year}-${String(quarterStartMonth).padStart(2, '0')}-01`;
    toDate = today;
  } else if (period === 'Tháng 11/2026') {
    fromDate = '2026-11-01';
    toDate = '2026-11-30';
  } else {
    fromDate = `${year}-${String(month).padStart(2, '0')}-01`;
    toDate = today;
  }

  if (!isValidIsoDate(fromDate) || !isValidIsoDate(toDate)) {
    return { fromDate, toDate, from: '', to: '', error: 'Chọn ngày bắt đầu và ngày kết thúc hợp lệ.' };
  }
  if (fromDate > toDate) {
    return { fromDate, toDate, from: '', to: '', error: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.' };
  }
  if (isoDayNumber(toDate) - isoDayNumber(fromDate) + 1 > 366) {
    return { fromDate, toDate, from: '', to: '', error: 'Khoảng báo cáo không được vượt quá 366 ngày.' };
  }

  return {
    fromDate,
    toDate,
    from: `${fromDate}T00:00:00+07:00`,
    to: `${addIsoDays(toDate, 1)}T00:00:00+07:00`,
    error: null,
  };
}

function buildRangeQuery(range: ReportRange): string | null {
  if (range.error) return null;
  const params = new URLSearchParams();
  params.set('from', range.from);
  params.set('to', range.to);
  return params.toString();
}

function formatNumber(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  return Number.isFinite(number) ? new Intl.NumberFormat('vi-VN').format(number) : '—';
}

function formatPercent(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  return Number.isFinite(number)
    ? `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(number)}%`
    : '—';
}

function formatVnd(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') value = 0;
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount)
    : '—';
}

function formatVietnamDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

function formatVietnamDate(value: string | null | undefined): string {
  if (!value) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }
  return formatVietnamDateTime(value);
}

function displayStatus(value: string | null | undefined): string {
  if (!value) return '—';
  const labels: Record<string, string> = {
    INCOMING: 'Đang về từ hãng',
    IN_WAREHOUSE: 'Trong kho',
    DISPLAY: 'Trưng bày',
    TEST_DRIVE: 'Lái thử',
    HOLD: 'Đang giữ VIN',
    SOLD: 'Đã bán',
    DELIVERED: 'Đã bàn giao',
    PENDING: 'Chờ kiểm tra',
    PASSED: 'Đạt PDI',
    FAILED: 'Không đạt',
    DRAFT: 'Bản nháp',
    PENDING_DEPOSIT: 'Chờ đặt cọc',
    LOCKED: 'Đang giữ VIN',
    CANCELLED: 'Đã hủy',
    CONVERTED_CONTRACT: 'Đã chuyển hợp đồng',
    STOCK_HOLD: 'Giữ xe trong kho',
    PRE_ORDER_INCOMING: 'Giữ xe đang về',
    CONFIRMED: 'Đã xác nhận',
    ACTIVE: 'Đang hiệu lực',
    EXPIRED: 'Hết hạn',
    RELEASED: 'Đã giải phóng',
    SCHEDULED: 'Đã lên lịch',
    COMPLETED: 'Hoàn tất',
  };
  return labels[value] ?? value.replaceAll('_', ' ');
}

function statusTone(value: string | null | undefined): StatusTone {
  if (['PASSED', 'DELIVERED', 'COMPLETED', 'CONFIRMED', 'LOCKED', 'CONVERTED_CONTRACT'].includes(value ?? '')) return 'green';
  if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(value ?? '')) return 'red';
  if (['PENDING', 'INCOMING', 'SCHEDULED', 'DRAFT', 'PENDING_DEPOSIT'].includes(value ?? '')) return 'amber';
  if (value === 'HOLD' || value === 'DISPLAY' || value === 'TEST_DRIVE') return 'violet';
  return 'blue';
}

function PeriodFilter({
  value,
  onChange,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
}: {
  value: PeriodPreset;
  onChange: (value: PeriodPreset) => void;
  fromDate: string;
  toDate: string;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5">
        <CalendarDays size={15} className="text-muted" />
        <span className="sr-only">Khoảng thời gian báo cáo</span>
        <select value={value} onChange={(event) => onChange(event.target.value as PeriodPreset)} className="bg-transparent text-xs font-bold text-ink outline-none">
          <option value="Tháng này">Tháng này</option>
          <option value="Quý này">Quý này</option>
          <option value="Năm nay">Năm nay</option>
          <option value="Tháng 11/2026">Tháng 11/2026</option>
          <option value="Tùy chỉnh">Tùy chỉnh</option>
        </select>
      </label>
      {value === 'Tùy chỉnh' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
          <label className="sr-only">Từ ngày</label>
          <input aria-label="Từ ngày báo cáo" type="date" value={fromDate} onChange={(event) => onFromDateChange(event.target.value)} className="w-[130px] text-xs text-ink outline-none" />
          <span className="text-xs text-muted">đến</span>
          <label className="sr-only">Đến ngày</label>
          <input aria-label="Đến ngày báo cáo" type="date" value={toDate} onChange={(event) => onToDateChange(event.target.value)} className="w-[130px] text-xs text-ink outline-none" />
        </div>
      )}
    </div>
  );
}

function ResourceError({ error, retry }: { error: ResourceError; retry?: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800" role="alert">
      <span className="flex items-center gap-2"><AlertCircle size={15} className="shrink-0" />{error.message}</span>
      {retry && (
        <button type="button" onClick={retry} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 font-bold hover:bg-red-100">
          <RefreshCw size={13} /> Thử lại
        </button>
      )}
    </div>
  );
}

function ResourceContent<T>({
  resource,
  children,
  emptyMessage = 'Chưa có dữ liệu.',
}: {
  resource: ApiResource<T>;
  children: (data: T) => ReactNode;
  emptyMessage?: string;
}) {
  if (resource.loading) return <p className="py-6 text-center text-xs text-muted">Đang tải dữ liệu...</p>;
  if (resource.error) return <ResourceError error={resource.error} retry={resource.retry} />;
  if (resource.data === null) return <p className="py-6 text-center text-xs text-muted">{emptyMessage}</p>;
  return <>{children(resource.data)}</>;
}

function StatCard({ label, value, tone = 'blue', note }: { label: string; value: string; tone?: StatusTone; note?: string }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className={`mt-2 text-2xl font-extrabold ${toneClasses[tone].text}`}>{value}</p>
      {note && <p className="mt-1 text-[10px] text-muted">{note}</p>}
    </article>
  );
}

function StatusCountGroup({
  title,
  total,
  options,
  counts,
}: {
  title: string;
  total: number;
  options: { key: string; label: string; tone: StatusTone }[];
  counts: Record<string, number>;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h3 className="text-sm font-extrabold text-ink">{title}</h3>
        <span className="text-xs font-semibold text-muted">Tổng tập VIN: {formatNumber(total)}</span>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {options.map((option) => (
          <div key={option.key} className="rounded-xl bg-mist p-3">
            <p className="text-[11px] text-muted">{option.label}</p>
            <p className={`mt-1 text-lg font-extrabold ${toneClasses[option.tone].text}`}>{formatNumber(counts[option.key] ?? 0)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function DirectorDashboardPage() {
  const { session, user } = useAuth();
  const accessToken = session?.accessToken;
  const isGeneralManager = (user?.roles ?? []).some((role) => role === 'GENERAL_MANAGER' || role === 'ROLE_GENERAL_MANAGER');
  const [period, setPeriod] = useState<PeriodPreset>('Tháng này');
  const [customFrom, setCustomFrom] = useState(() => {
    const today = vietnamToday();
    return `${today.slice(0, 7)}-01`;
  });
  const [customTo, setCustomTo] = useState(vietnamToday);
  const [staffPage, setStaffPage] = useState(1);
  const range = useMemo(() => resolveReportRange(period, customFrom, customTo), [customFrom, customTo, period]);
  const rangeQuery = useMemo(() => buildRangeQuery(range), [range]);

  useEffect(() => {
    setStaffPage(1);
  }, [range.from, range.to]);

  const conversionUrl = useMemo(() => {
    if (!isGeneralManager || !rangeQuery) return null;
    const params = new URLSearchParams(rangeQuery);
    params.set('page', String(staffPage));
    params.set('pageSize', '20');
    params.set('sort', 'conversionRate,desc');
    return buildUrl(apiEndpoints.sales, '/api/v1/sales/analytics/staff-conversion', params.toString());
  }, [isGeneralManager, rangeQuery, staffPage]);
  const classificationUrl = useMemo(
    () => isGeneralManager && rangeQuery
      ? buildUrl(apiEndpoints.sales, '/api/v1/sales/analytics/lead-classification', rangeQuery)
      : null,
    [isGeneralManager, rangeQuery],
  );
  const financeUrl = useMemo(
    () => isGeneralManager && rangeQuery
      ? buildUrl(apiEndpoints.finance, '/api/v1/finance/reports/collections', rangeQuery)
      : null,
    [isGeneralManager, rangeQuery],
  );

  const staffConversion = useApiResource<ApiEnvelope<StaffConversionRow[]>>(conversionUrl, accessToken);
  const leadClassification = useApiResource<ApiEnvelope<LeadClassificationReport>>(classificationUrl, accessToken);
  const financeCollections = useApiResource<FinanceCollectionsReport>(financeUrl, accessToken);

  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-[11px] font-extrabold tracking-[0.16em] text-brand-600 uppercase">MEKONG AUTO 3S · ĐỒNG NAI</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Tổng quan điều hành</h1>
          <p className="mt-1 text-sm text-muted">Báo cáo Sales, thực thu Finance, kho xe/PDI và tra cứu VIN.</p>
        </div>
        <PeriodFilter
          value={period}
          onChange={setPeriod}
          fromDate={customFrom}
          toDate={customTo}
          onFromDateChange={setCustomFrom}
          onToDateChange={setCustomTo}
        />
      </header>

      {!isGeneralManager ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          Các báo cáo này chỉ dành cho tài khoản Giám đốc đại lý. Không gửi request GM-only cho tài khoản hiện tại.
        </div>
      ) : (
        <>
          {range.error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800" role="alert">{range.error}</div>}
          <section className="grid gap-4 2xl:grid-cols-2" aria-label="Báo cáo Sales">
            <StaffConversionPanel resource={staffConversion} page={staffPage} onPageChange={setStaffPage} rangeError={range.error} />
            <LeadClassificationPanel resource={leadClassification} rangeError={range.error} />
          </section>
          <FinanceCollectionsPanel resource={financeCollections} rangeError={range.error} />
          <InventorySummaryPanel accessToken={accessToken} />
          <VinLookupPanel accessToken={accessToken} />
        </>
      )}
    </div>
  );
}

function StaffConversionPanel({
  resource,
  page,
  onPageChange,
  rangeError,
}: {
  resource: ApiResource<ApiEnvelope<StaffConversionRow[]>>;
  page: number;
  onPageChange: (page: number) => void;
  rangeError: string | null;
}) {
  const response = resource.data;
  const meta = response?.meta;
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/50">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
        <div>
          <h2 className="text-base font-extrabold text-ink">Chuyển đổi theo nhân viên</h2>
          <p className="mt-1 text-xs text-muted">Lead đã chốt/bàn giao trong nhóm Lead được tạo trong kỳ</p>
        </div>
        {meta && <span className="rounded-lg bg-mist px-2.5 py-1.5 text-[10px] font-bold text-muted">{formatNumber(meta.total)} nhân viên</span>}
      </header>
      <div className="p-5">
        {rangeError ? <ResourceError error={{ message: rangeError }} /> : (
          <ResourceContent resource={resource} emptyMessage="Chưa có dữ liệu chuyển đổi trong kỳ.">
            {(data) => {
              const items = data.data ?? [];
              const pagination = data.meta;
              return (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <thead className="bg-mist text-[10px] font-extrabold uppercase tracking-wide text-muted">
                        <tr>
                          <th className="px-3 py-3">Mã nhân viên</th>
                          <th className="px-3 py-3">Lead được tạo trong kỳ</th>
                          <th className="px-3 py-3">Lead đã chốt trong nhóm Lead được tạo trong kỳ</th>
                          <th className="px-3 py-3">Lead đã bàn giao trong nhóm Lead được tạo trong kỳ</th>
                          <th className="px-3 py-3">Tỷ lệ chuyển đổi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {items.map((item) => (
                          <tr key={item.salesStaffId} className="hover:bg-slate-50">
                            <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] text-ink" title={item.salesStaffId}>{item.salesStaffId}</td>
                            <td className="px-3 py-3 text-ink">{formatNumber(item.totalLeads)}</td>
                            <td className="px-3 py-3 text-ink">{formatNumber(item.closedLeads)}</td>
                            <td className="px-3 py-3 text-ink">{formatNumber(item.handedOverLeads)}</td>
                            <td className="px-3 py-3 font-bold text-brand-700">{formatPercent(item.conversionRate)}</td>
                          </tr>
                        ))}
                        {items.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-xs text-muted">Không có nhân viên trong trang này.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  {pagination && pagination.totalPages > 1 && (
                    <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                      <span className="text-[11px] text-muted">Trang {pagination.page} / {pagination.totalPages}</span>
                      <div className="flex gap-2">
                        <button type="button" disabled={pagination.page <= 1} onClick={() => onPageChange(page - 1)} className="rounded-lg border border-line p-2 text-muted enabled:hover:bg-mist disabled:opacity-40" aria-label="Trang trước">
                          <ChevronLeft size={15} />
                        </button>
                        <button type="button" disabled={pagination.page >= pagination.totalPages} onClick={() => onPageChange(page + 1)} className="rounded-lg border border-line p-2 text-muted enabled:hover:bg-mist disabled:opacity-40" aria-label="Trang sau">
                          <ChevronRight size={15} />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              );
            }}
          </ResourceContent>
        )}
      </div>
    </section>
  );
}

function LeadClassificationPanel({
  resource,
  rangeError,
}: {
  resource: ApiResource<ApiEnvelope<LeadClassificationReport>>;
  rangeError: string | null;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
      <header className="mb-4">
        <h2 className="text-base font-extrabold text-ink">Phân loại Lead</h2>
        <p className="mt-1 text-xs text-muted">Phân loại đã lưu trên Lead được tạo trong kỳ</p>
      </header>
      {rangeError ? <ResourceError error={{ message: rangeError }} /> : (
        <ResourceContent resource={resource} emptyMessage="Chưa có dữ liệu phân loại Lead trong kỳ.">
          {({ data }) => (
            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <StatCard label="Lead được tạo trong kỳ" value={formatNumber(data.totalLeads)} />
                <StatCard label="Lead đã chốt trong nhóm tạo kỳ" value={formatNumber(data.totalClosedLeads)} tone="green" />
                <StatCard label="Lead đã bàn giao trong nhóm tạo kỳ" value={formatNumber(data.totalHandedOverLeads)} tone="violet" />
                <StatCard label="Tỷ lệ chuyển đổi chung" value={formatPercent(data.overallConversionRate)} tone="blue" />
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {(['HOT', 'WARM', 'COLD'] as const).map((classification) => {
                  const bucket = data.classifications?.find((item) => item.classification === classification);
                  const tone: StatusTone = classification === 'HOT' ? 'red' : classification === 'WARM' ? 'amber' : 'blue';
                  return (
                    <article key={classification} className="rounded-xl border border-line p-3">
                      <p className="text-[11px] font-extrabold text-ink">{classification}</p>
                      <p className={`mt-2 text-xl font-extrabold ${toneClasses[tone].text}`}>{formatNumber(bucket?.totalLeads ?? 0)}</p>
                      <p className="mt-1 text-[10px] text-muted">Lead · chuyển đổi {formatPercent(bucket?.conversionRate)}</p>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </ResourceContent>
      )}
    </section>
  );
}

function FinanceCollectionsPanel({
  resource,
  rangeError,
}: {
  resource: ApiResource<FinanceCollectionsReport>;
  rangeError: string | null;
}) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-ink">Thực thu Finance</h2>
          <p className="mt-1 text-xs text-muted">Giao dịch đã xác nhận · VND</p>
        </div>
      </header>
      {rangeError ? <ResourceError error={{ message: rangeError }} /> : (
        <ResourceContent resource={resource} emptyMessage="Chưa có báo cáo thực thu trong kỳ.">
          {(report) => (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <StatCard label="Tổng thực thu đã xác nhận" value={formatVnd(report.totalCollected)} tone="green" />
                <StatCard label="Số giao dịch" value={formatNumber(report.transactionCount)} tone="blue" />
              </div>
              <p className="mt-3 text-[10px] text-muted">
                Kỳ báo cáo: {formatVietnamDateTime(report.from)} – {formatVietnamDateTime(report.to)} · {report.currency || 'VND'}
              </p>
              <div className="mt-5 grid gap-5 xl:grid-cols-2">
                <PaymentBreakdown title="Theo phương thức thanh toán" items={paymentMethods} values={report.byPaymentMethod} />
                <PaymentBreakdown title="Theo mục đích thu" items={paymentPurposes} values={report.byPaymentPurpose} />
              </div>
            </>
          )}
        </ResourceContent>
      )}
    </section>
  );
}

function PaymentBreakdown({
  title,
  items,
  values,
}: {
  title: string;
  items: { key: string; label: string }[];
  values: Record<string, number | string | null>;
}) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-extrabold text-ink">{title}</h3>
      <dl className="divide-y divide-line rounded-xl border border-line">
        {items.map((item) => (
          <div key={item.key} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
            <dt className="text-muted">{item.label}</dt>
            <dd className="font-bold text-ink">{formatVnd(values?.[item.key] ?? 0)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function InventorySummaryPanel({ accessToken }: { accessToken?: string }) {
  const { user } = useAuth();
  const isGeneralManager = (user?.roles ?? []).some((role) => role === 'GENERAL_MANAGER' || role === 'ROLE_GENERAL_MANAGER');
  const [modelId, setModelId] = useState('');
  const [variantId, setVariantId] = useState('');
  const modelsUrl = isGeneralManager ? buildUrl(apiEndpoints.vehicle, '/api/v1/vehicles/catalog/models') : null;
  const modelsResource = useApiResource<ApiEnvelope<VehicleModelOption[]>>(modelsUrl, accessToken);
  const models = modelsResource.data?.data ?? [];
  const variantsUrl = isGeneralManager && modelId
    ? buildUrl(apiEndpoints.vehicle, `/api/v1/vehicles/catalog/models/${encodeURIComponent(modelId)}/variants`)
    : null;
  const variantsResource = useApiResource<ApiEnvelope<VehicleVariantOption[]>>(variantsUrl, accessToken);
  const variants = variantsResource.data?.data ?? [];
  const summaryQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (modelId) params.set('modelId', modelId);
    if (variantId) params.set('variantId', variantId);
    return params.toString();
  }, [modelId, variantId]);
  const summaryUrl = isGeneralManager
    ? buildUrl(apiEndpoints.vehicle, '/api/v1/vehicles/inventory/summary', summaryQuery)
    : null;
  const summaryResource = useApiResource<ApiEnvelope<InventorySummary>>(summaryUrl, accessToken);

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-ink">Tổng hợp kho xe & PDI</h2>
          <p className="mt-1 text-xs text-muted">Ảnh chụp trạng thái hiện tại theo dòng xe và phiên bản</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
            <span className="sr-only">Lọc theo dòng xe</span>
            <select value={modelId} onChange={(event) => { setModelId(event.target.value); setVariantId(''); }} className="max-w-[180px] bg-transparent text-xs font-semibold text-ink outline-none">
              <option value="">Tất cả dòng xe</option>
              {models.map((model) => <option key={model.id} value={model.id}>{model.modelName}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
            <span className="sr-only">Lọc theo phiên bản</span>
            <select value={variantId} onChange={(event) => setVariantId(event.target.value)} disabled={!modelId || variants.length === 0} className="max-w-[180px] bg-transparent text-xs font-semibold text-ink outline-none disabled:text-muted">
              <option value="">Tất cả phiên bản</option>
              {variants.map((variant) => <option key={variant.id} value={variant.id}>{variant.name}</option>)}
            </select>
          </label>
        </div>
      </header>
      {modelsResource.error && <ResourceError error={modelsResource.error} retry={modelsResource.retry} />}
      {variantsResource.error && <ResourceError error={variantsResource.error} retry={variantsResource.retry} />}
      <ResourceContent resource={summaryResource} emptyMessage="Chưa có tổng hợp kho xe.">
        {(response) => (
          <>
            <StatCard label="Tổng VIN trong tập lọc" value={`${formatNumber(response.data.totalVins)} ${response.data.unit || 'xe'}`} tone="blue" />
            <div className="grid gap-4 xl:grid-cols-2">
              <StatusCountGroup
                title="Trạng thái kho"
                total={response.data.totalVins}
                options={inventoryStatusOptions}
                counts={response.data.byInventoryStatus ?? {}}
              />
              <StatusCountGroup
                title="Trạng thái PDI"
                total={response.data.totalVins}
                options={pdiStatusOptions}
                counts={response.data.byPdiStatus ?? {}}
              />
            </div>
          </>
        )}
      </ResourceContent>
    </section>
  );
}

function VinLookupPanel({ accessToken }: { accessToken?: string }) {
  const { user } = useAuth();
  const isGeneralManager = (user?.roles ?? []).some((role) => role === 'GENERAL_MANAGER' || role === 'ROLE_GENERAL_MANAGER');
  const [vinInput, setVinInput] = useState('');
  const [lookupVin, setLookupVin] = useState('');
  const [validationError, setValidationError] = useState('');
  const [requestVersion, setRequestVersion] = useState(0);
  const vehicleUrl = isGeneralManager && lookupVin
    ? buildUrl(apiEndpoints.vehicle, `/api/v1/vehicles/${encodeURIComponent(lookupVin)}`)
    : null;
  const vehicleResource = useApiResource<ApiEnvelope<VehicleDetail>>(vehicleUrl, accessToken, requestVersion);
  const vehicle = vehicleResource.data?.data ?? null;
  const pdiUrl = vehicle
    ? buildUrl(apiEndpoints.vehicle, `/api/v1/vehicles/${encodeURIComponent(lookupVin)}/pdi-inspections`)
    : null;
  const pdiResource = useApiResource<ApiEnvelope<PdiVinResult>>(pdiUrl, accessToken, requestVersion);
  const salesReservationUrl = vehicle
    ? buildUrl(apiEndpoints.sales, '/api/v1/sales/vin-reservations', new URLSearchParams({ vin: lookupVin, page: '1', pageSize: '100' }).toString())
    : null;
  const reservationResource = useApiResource<ApiEnvelope<VinReservation[]>>(salesReservationUrl, accessToken, requestVersion);
  const handoverUrl = vehicle
    ? buildUrl(apiEndpoints.sales, '/api/v1/sales/vehicle-handovers', new URLSearchParams({ vin: lookupVin, page: '1', pageSize: '100' }).toString())
    : null;
  const handoverResource = useApiResource<ApiEnvelope<VehicleHandover[]>>(handoverUrl, accessToken, requestVersion);

  function submitLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = vinInput.trim().toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(normalized)) {
      setValidationError('VIN phải gồm đúng 17 ký tự hợp lệ.');
      return;
    }
    setValidationError('');
    setLookupVin(normalized);
    setRequestVersion((value) => value + 1);
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/50">
      <header className="border-b border-line p-5">
        <h2 className="text-base font-extrabold text-ink">Tra cứu VIN</h2>
        <p className="mt-1 text-xs text-muted">Đối chiếu Vehicle, lịch sử PDI, giữ VIN và bàn giao từ Sales.</p>
        <form onSubmit={submitLookup} className="mt-4 flex flex-wrap gap-2">
          <label className="relative">
            <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input value={vinInput} onChange={(event) => setVinInput(event.target.value)} placeholder="Nhập VIN 17 ký tự" className="w-72 max-w-full rounded-xl border border-line py-2.5 pr-3 pl-9 text-xs font-mono outline-none focus:border-brand-600" aria-label="VIN cần tra cứu" />
          </label>
          <button type="submit" className="rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-700">Tra cứu</button>
        </form>
        {validationError && <p className="mt-2 text-xs text-red-700" role="alert">{validationError}</p>}
      </header>
      <div className="p-5">
        {!lookupVin ? (
          <p className="text-xs text-muted">Nhập VIN để xem hồ sơ xe và các phát sinh liên quan.</p>
        ) : (
          <>
            {vehicleResource.error?.status === 404 && (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900" role="status">
                VIN {lookupVin} không tồn tại trong Vehicle; chưa gửi yêu cầu tra cứu giữ VIN hoặc bàn giao bên Sales.
              </div>
            )}
            <div className="grid gap-4 xl:grid-cols-2">
              <LookupCard title="Thông tin xe">
                <ResourceContent resource={vehicleResource}>
                  {(response) => <VehicleDetailView vehicle={response.data} />}
                </ResourceContent>
              </LookupCard>
              <LookupCard title="PDI hiện hành & lịch sử">
                {vehicleResource.loading ? <p className="text-xs text-muted">Đang xác minh VIN...</p> :
                  vehicleResource.error?.status === 404 ? <p className="text-xs text-muted">VIN không tồn tại nên chưa có dữ liệu PDI để hiển thị.</p> :
                    <ResourceContent resource={pdiResource}>
                      {(response) => <PdiDetailView pdi={response.data} />}
                    </ResourceContent>}
              </LookupCard>
              <LookupCard title="Giữ VIN từ Sales">
                {vehicleResource.loading ? <p className="text-xs text-muted">Đang xác minh VIN...</p> :
                  vehicleResource.error?.status === 404 ? <p className="text-xs text-muted">Không tra cứu Sales do VIN không tồn tại trong Vehicle.</p> :
                    <ResourceContent resource={reservationResource}>
                      {(response) => <ReservationList reservations={response.data ?? []} />}
                    </ResourceContent>}
              </LookupCard>
              <LookupCard title="Bàn giao từ Sales">
                {vehicleResource.loading ? <p className="text-xs text-muted">Đang xác minh VIN...</p> :
                  vehicleResource.error?.status === 404 ? <p className="text-xs text-muted">Không tra cứu Sales do VIN không tồn tại trong Vehicle.</p> :
                    <ResourceContent resource={handoverResource}>
                      {(response) => <HandoverList handovers={response.data ?? []} />}
                    </ResourceContent>}
              </LookupCard>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function LookupCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-line p-4">
      <h3 className="mb-3 text-xs font-extrabold text-ink">{title}</h3>
      {children}
    </section>
  );
}

function VehicleDetailView({ vehicle }: { vehicle: VehicleDetail }) {
  const items = [
    ['Dòng xe', vehicle.modelName],
    ['Phiên bản', vehicle.variantName],
    ['Màu sắc', vehicle.color],
    ['Trạng thái kho', displayStatus(vehicle.status)],
    ['Vị trí', vehicle.location],
    ['Ngày tiếp nhận', formatVietnamDate(vehicle.arrivalDate)],
    ['Dự kiến về kho', formatVietnamDate(vehicle.expectedArrivalDate)],
  ];
  return (
    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[10px] text-muted">{label}</dt>
          <dd className="mt-0.5 truncate text-xs font-semibold text-ink">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function PdiDetailView({ pdi }: { pdi: PdiVinResult }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted">Kết quả hiện hành</span>
        <StatusBadge value={pdi.currentPdiStatus} />
      </div>
      <p className="mt-2 text-[10px] text-muted">Kiểm tra gần nhất: {formatVietnamDateTime(pdi.pdiCheckedAt)}</p>
      <div className="mt-3 space-y-2">
        {pdi.history?.length ? pdi.history.map((item) => (
          <article key={item.pdiId} className="rounded-lg bg-mist p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge value={item.result} />
              <span className="text-[10px] text-muted">{formatVietnamDateTime(item.inspectedAt)}</span>
            </div>
            {item.notes && <p className="mt-2 text-xs text-ink">{item.notes}</p>}
          </article>
        )) : <p className="text-xs text-muted">Chưa có lịch sử kiểm tra PDI.</p>}
      </div>
    </div>
  );
}

function ReservationList({ reservations }: { reservations: VinReservation[] }) {
  if (reservations.length === 0) return <p className="text-xs text-muted">VIN có thật nhưng chưa phát sinh giữ VIN.</p>;
  return (
    <div className="space-y-2">
      {reservations.map((item) => (
        <article key={item.id} className="rounded-lg bg-mist p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusBadge value={item.status} />
            <span className="text-[10px] text-muted">{displayStatus(item.holdType)}</span>
          </div>
          <p className="mt-2 text-[10px] text-muted">Tạo: {formatVietnamDateTime(item.createdAt)} · Hết hạn: {formatVietnamDateTime(item.expiresAt)}</p>
          {item.note && <p className="mt-1 text-xs text-ink">{item.note}</p>}
        </article>
      ))}
    </div>
  );
}

function HandoverList({ handovers }: { handovers: VehicleHandover[] }) {
  if (handovers.length === 0) return <p className="text-xs text-muted">VIN có thật nhưng chưa phát sinh bàn giao.</p>;
  return (
    <div className="space-y-2">
      {handovers.map((item) => (
        <article key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-mist p-3">
          <StatusBadge value={item.status} />
          <span className="text-[10px] text-muted">Ngày bàn giao: {formatVietnamDateTime(item.handoverDate ?? item.createdAt)}</span>
        </article>
      ))}
    </div>
  );
}

function StatusBadge({ value }: { value: string }) {
  const tone = statusTone(value);
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${toneClasses[tone].badge}`}>{displayStatus(value)}</span>;
}
