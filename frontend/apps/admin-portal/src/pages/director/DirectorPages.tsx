import { useCallback, useEffect, useMemo, useState } from 'react';
import { normalizeRole, useAuth } from '@mekong/auth';
import { Link, useSearchParams } from 'react-router-dom';
import { SalesApprovalsView } from '@mekong/sales/pages/SalesApprovalsView';
import { SalesStaffReportPage } from '@mekong/sales/pages/SalesStaffReportPage';
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CarFront,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Clock3,
  Eye,
  FileText,
  Search,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { apiEndpoints } from '@mekong/api-client';
import { useDirectorDataAccess } from './use-director-data-access';

type Tone = 'blue' | 'green' | 'violet' | 'amber' | 'red' | 'cyan';
type PeriodPreset = 'Tháng 11/2026' | 'Tháng này' | 'Quý này' | 'Năm nay' | 'Tùy chỉnh';
type ApiMeta = { page: number; pageSize: number; total: number; totalPages: number };
type ApiEnvelope<T> = { data: T; meta?: ApiMeta | null; message?: string | null };
type ApiFailure = { message: string; status?: number };
type ApiResource<T> = { data: ApiEnvelope<T> | null; loading: boolean; error: ApiFailure | null; retry: () => void };
type PagedApiResource<T> = { data: T[] | null; loading: boolean; error: ApiFailure | null; retry: () => void };

interface ApiSalesStaff {
  id: string;
  name: string;
}

interface ApiContract {
  id: string;
  contractNumber: string;
  customerId: string;
  customer?: { id: string; fullName: string; phone: string } | null;
  salesStaffId: string;
  vin: string | null;
  totalPrice: number | string;
  paidAmount: number | string;
  contractStatus: string;
  paymentMethodExpected?: string | null;
  signedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  items?: ApiContractItem[] | null;
}

interface ApiContractItem {
  itemType: string;
  itemName: string;
  quantity: number;
  unitPrice: number | string;
  discountAmount: number | string;
  lineTotal: number | string;
}

interface ApiVehicleDisplay {
  vin: string;
  modelName: string | null;
  variantName: string | null;
}

interface ApiInventoryVehicle {
  vin: string;
  modelId: number;
  modelName: string;
  variantId: number;
  variantName: string;
  color: string | null;
  status: string;
  pdiStatus: string;
  location: string | null;
}

interface ApiVinReservationInventory {
  vin: string;
  hasActiveReservation: boolean;
  hasContract: boolean;
}

interface ApiHandover {
  id: string;
  contractId: string;
  vin: string;
  salesStaffId: string;
  status: string;
  handoverDate: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface ApiLead {
  id: string;
  assignedSalesStaffId: string | null;
  interestedModelId: number | null;
  status: string;
  createdAt: string;
}

interface ApiTestDrive {
  id: string;
  salesStaffId: string;
  status: string;
  appointmentDate: string;
  createdAt: string;
}

interface ApiQuotation {
  id: string;
  salesStaffId: string;
  approvalStatus: string;
  requiresManagerApproval: boolean;
  createdAt?: string;
}

async function requestDirectorApi<T>(
  url: string,
  token: string,
  signal: AbortSignal,
  method: 'GET' | 'POST' = 'GET',
  body?: string,
): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
    },
    body: method === 'POST' ? body : undefined,
    signal,
  });
  const text = await response.text();
  let payload: unknown;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new Error('API trả về dữ liệu không đúng định dạng JSON.');
  }
  if (!response.ok) {
    const details = typeof payload === 'object' && payload !== null ? payload as Record<string, unknown> : {};
    const failure = new Error(
      typeof details.message === 'string' ? details.message : `API thất bại (HTTP ${response.status}).`,
    ) as Error & { status?: number };
    failure.status = response.status;
    throw failure;
  }
  if (payload === null) throw new Error('API trả về phản hồi rỗng.');
  return payload as T;
}

function directorApiError(error: unknown): ApiFailure {
  const status = error instanceof Error && 'status' in error
    ? (error as Error & { status?: number }).status
    : undefined;
  if (status === 401) return { status, message: 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.' };
  if (status === 403) return { status, message: 'Tài khoản hiện tại không có quyền xem dữ liệu này.' };
  if (error instanceof TypeError) return { message: 'Không kết nối được API. Kiểm tra API Gateway và cấu hình dịch vụ.' };
  return { status, message: error instanceof Error ? error.message : 'Không tải được dữ liệu.' };
}

function useDirectorApi<T>(
  url: string | null,
  token: string | undefined,
  method: 'GET' | 'POST' = 'GET',
  body?: string,
): ApiResource<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ data: ApiEnvelope<T> | null; loading: boolean; error: ApiFailure | null }>({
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
    void requestDirectorApi<ApiEnvelope<T>>(url, token, controller.signal, method, body)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ data: null, loading: false, error: directorApiError(error) });
      });
    return () => controller.abort();
  }, [attempt, body, method, token, url]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, retry };
}

function useDirectorPagedApi<T>(base: string, path: string, token: string | undefined): PagedApiResource<T> {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ data: T[] | null; loading: boolean; error: ApiFailure | null }>({
    data: null,
    loading: false,
    error: null,
  });
  useEffect(() => {
    if (!token) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    const controller = new AbortController();
    setState({ data: null, loading: true, error: null });
    void (async () => {
      const rows: T[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const params = new URLSearchParams({ page: String(page), pageSize: '100' });
        const url = `${base.replace(/\/+$/, '')}${path}?${params.toString()}`;
        const result = await requestDirectorApi<ApiEnvelope<T[]>>(url, token, controller.signal);
        rows.push(...result.data);
        totalPages = Math.max(1, result.meta?.totalPages ?? 1);
        page += 1;
      } while (page <= totalPages && !controller.signal.aborted);
      if (!controller.signal.aborted) setState({ data: rows, loading: false, error: null });
    })().catch((error: unknown) => {
      if (!controller.signal.aborted) setState({ data: null, loading: false, error: directorApiError(error) });
    });
    return () => controller.abort();
  }, [attempt, base, path, token]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, retry };
}

function useDirectorBatchVehicleLookup(vins: string[], token: string | undefined): {
  data: Record<string, ApiVehicleDisplay> | null;
  loading: boolean;
  error: ApiFailure | null;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const uniqueVins = useMemo(() => [...new Set(vins.map((vin) => vin.trim().toUpperCase()).filter(Boolean))], [vins]);
  const [state, setState] = useState<{
    data: Record<string, ApiVehicleDisplay> | null;
    loading: boolean;
    error: ApiFailure | null;
  }>({ data: null, loading: false, error: null });
  useEffect(() => {
    if (!token || uniqueVins.length === 0) {
      setState({ data: {}, loading: false, error: null });
      return;
    }
    const controller = new AbortController();
    setState({ data: null, loading: true, error: null });
    void (async () => {
      const displayByVin: Record<string, ApiVehicleDisplay> = {};
      for (let index = 0; index < uniqueVins.length; index += 100) {
        const chunk = uniqueVins.slice(index, index + 100);
        const url = `${apiEndpoints.vehicle.replace(/\/+$/, '')}/api/v1/vehicles/batch-lookup`;
        const response = await requestDirectorApi<ApiEnvelope<Record<string, ApiVehicleDisplay>>>(
          url,
          token,
          controller.signal,
          'POST',
          JSON.stringify({ vins: chunk }),
        );
        Object.assign(displayByVin, response.data);
      }
      if (!controller.signal.aborted) setState({ data: displayByVin, loading: false, error: null });
    })().catch((error: unknown) => {
      if (!controller.signal.aborted) setState({ data: null, loading: false, error: directorApiError(error) });
    });
    return () => controller.abort();
  }, [attempt, token, uniqueVins]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, retry };
}

function directorApiUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}${path}`;
}

function formatDirectorApiDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium' }).format(date);
}

function directorApiDateKey(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function contractVehicleItemName(contract: ApiContract): string | null {
  return contract.items?.find((item) => item.itemType === 'VEHICLE')?.itemName ?? null;
}

function formatDirectorApiMoney(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount)
    : '—';
}

function directorContractStatusLabel(status: string): string {
  return ({
    DRAFT: 'Bản nháp',
    DEPOSITED: 'Đã đặt cọc',
    DISBURSED: 'Đã giải ngân',
    FULLY_PAID: 'Đã thanh toán đủ',
    CANCELLED: 'Đã hủy',
  } as Record<string, string>)[status] ?? status.replace(/_/g, ' ');
}

function directorInventoryStatusLabel(status: string): string {
  return ({
    INCOMING: 'Đang về',
    IN_WAREHOUSE: 'Trong kho',
    DISPLAY: 'Trưng bày',
    TEST_DRIVE: 'Lái thử',
    HOLD: 'Đang giữ VIN',
    SOLD: 'Đã bán',
    DELIVERED: 'Đã bàn giao',
  } as Record<string, string>)[status] ?? status.replace(/_/g, ' ');
}

function ApiErrorMessage({ error, retry }: { error: ApiFailure; retry: () => void }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
      {error.message}
      <button type="button" onClick={retry} className="ml-2 font-bold underline">Thử lại</button>
    </div>
  );
}

const toneClasses: Record<Tone, { icon: string; badge: string; text: string }> = {
  blue: { icon: 'bg-blue-50 text-blue-700', badge: 'bg-blue-50 text-blue-700', text: 'text-blue-700' },
  green: { icon: 'bg-emerald-50 text-emerald-700', badge: 'bg-emerald-50 text-emerald-700', text: 'text-emerald-700' },
  violet: { icon: 'bg-violet-50 text-violet-700', badge: 'bg-violet-50 text-violet-700', text: 'text-violet-700' },
  amber: { icon: 'bg-amber-50 text-amber-700', badge: 'bg-amber-50 text-amber-700', text: 'text-amber-700' },
  red: { icon: 'bg-red-50 text-red-700', badge: 'bg-red-50 text-red-700', text: 'text-red-700' },
  cyan: { icon: 'bg-cyan-50 text-cyan-700', badge: 'bg-cyan-50 text-cyan-700', text: 'text-cyan-700' },
};

function formatCompactMoney(amount: number): string {
  if (!Number.isFinite(amount) || amount === 0) return '0 đ';
  if (amount >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',')} tỷ`;
  }
  if (amount >= 1_000_000) {
    return `${Math.round(amount / 1_000_000).toLocaleString('vi-VN')} tr`;
  }
  return formatDirectorApiMoney(amount);
}

function resolvePeriodRange(period: PeriodPreset, fromDate: string, toDate: string): { from: string; to: string } {
  if (period === 'Tháng 11/2026') return { from: '2026-11-01', to: '2026-11-30' };
  if (period === 'Tùy chỉnh') return { from: fromDate, to: toDate };
  const todayKey = directorApiDateKey(new Date().toISOString());
  const [yearStr, monthStr] = todayKey.split('-');
  const year = Number(yearStr) || new Date().getFullYear();
  const month = Number(monthStr) || new Date().getMonth() + 1;
  const pad = (value: number) => String(value).padStart(2, '0');
  if (period === 'Tháng này') {
    const lastDay = new Date(year, month, 0).getDate();
    return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(lastDay)}` };
  }
  if (period === 'Quý này') {
    const startMonth = Math.floor((month - 1) / 3) * 3 + 1;
    const endMonth = startMonth + 2;
    const lastDay = new Date(year, endMonth, 0).getDate();
    return { from: `${year}-${pad(startMonth)}-01`, to: `${year}-${pad(endMonth)}-${pad(lastDay)}` };
  }
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

function isWithinDateRange(value: string | null | undefined, from: string, to: string): boolean {
  const key = directorApiDateKey(value);
  if (!key) return false;
  if (from && key < from) return false;
  if (to && key > to) return false;
  return true;
}

function PeriodFilter({
  idPrefix,
  value,
  onChange,
  fromDate = '2026-11-01',
  toDate = '2026-11-30',
  onFromChange,
  onToChange,
}: {
  idPrefix: string;
  value: PeriodPreset;
  onChange: (value: PeriodPreset) => void;
  fromDate?: string;
  toDate?: string;
  onFromChange?: (value: string) => void;
  onToChange?: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={`${idPrefix}-period`} className="sr-only">Khoảng thời gian</label>
      <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5">
        <CalendarDays size={15} className="text-muted" />
        <select
          id={`${idPrefix}-period`}
          value={value}
          onChange={(event) => onChange(event.target.value as PeriodPreset)}
          className="bg-transparent text-xs font-bold text-ink outline-none"
        >
          <option value="Tháng 11/2026">Tháng 11/2026</option>
          <option value="Tháng này">Tháng này</option>
          <option value="Quý này">Quý này</option>
          <option value="Năm nay">Năm nay</option>
          <option value="Tùy chỉnh">Tùy chỉnh khoảng ngày</option>
        </select>
      </div>
      {value === 'Tùy chỉnh' && (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
          <label htmlFor={`${idPrefix}-from`} className="sr-only">Từ ngày</label>
          <input
            id={`${idPrefix}-from`}
            type="date"
            value={fromDate}
            onChange={(event) => onFromChange?.(event.target.value)}
            className="w-[125px] text-xs text-ink outline-none"
          />
          <span className="text-xs text-muted">đến</span>
          <label htmlFor={`${idPrefix}-to`} className="sr-only">Đến ngày</label>
          <input
            id={`${idPrefix}-to`}
            type="date"
            value={toDate}
            onChange={(event) => onToChange?.(event.target.value)}
            className="w-[125px] text-xs text-ink outline-none"
          />
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  change,
  icon: Icon,
  tone,
  note,
}: {
  label: string;
  value: string;
  change?: string;
  icon: LucideIcon;
  tone: Tone;
  note?: string;
}) {
  return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold leading-5 text-muted">{label}</p>
        <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${toneClasses[tone].icon}`}>
          <Icon size={17} />
        </span>
      </div>
      <p className="mt-3 text-[26px] font-extrabold tracking-tight text-ink">{value}</p>
      {change ? (
        <p className={`mt-2 flex items-center gap-1 text-[11px] font-bold ${toneClasses[tone].text}`}>
          <ArrowUpRight size={14} /> {change}
          <span className="font-medium text-muted">so với kỳ trước</span>
        </p>
      ) : (
        <p className="mt-2 text-[11px] text-muted">{note ?? 'Trong kỳ đang xem'}</p>
      )}
    </article>
  );
}

type BusinessTab = 'overview' | 'sales' | 'contracts' | 'inventory' | 'pdi';

const businessTabs: { id: BusinessTab; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Tổng quan', icon: BarChart3 },
  { id: 'sales', label: 'Hiệu suất Sale', icon: Users },
  { id: 'contracts', label: 'Hợp đồng', icon: FileText },
  { id: 'inventory', label: 'Kho xe', icon: CarFront },
  { id: 'pdi', label: 'Tiến độ PDI & bàn giao', icon: ClipboardList },
];

export function DirectorBusinessPage() {
  const { accessToken, notice } = useDirectorDataAccess();
  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-extrabold tracking-[0.16em] text-brand-600 uppercase">GIÁM ĐỐC ĐẠI LÝ · KINH DOANH</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Quản lý kinh doanh</h1>
          <p className="mt-1 text-sm text-muted">Theo dõi doanh số, hiệu suất Sale, hợp đồng, kho xe và tiến độ PDI/bàn giao.</p>
        </div>
      </header>
      {accessToken ? (
        <DirectorBusinessTabs accessToken={accessToken} />
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}

function DirectorBusinessTabs({ accessToken }: { accessToken: string }) {
  const [tab, setTab] = useState<BusinessTab>('overview');
  return (
    <>
      <div
        className="flex w-fit max-w-full gap-1 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="tablist"
        aria-label="Các màn quản lý kinh doanh"
      >
        {businessTabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-xs font-extrabold transition sm:text-sm ${
                tab === item.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <Icon size={15} /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && <BusinessOverviewTab token={accessToken} />}
      {tab === 'sales' && <SalesEfficiencyTab token={accessToken} />}
      {tab === 'contracts' && <ContractsTab token={accessToken} />}
      {tab === 'inventory' && <VehicleInventoryTab token={accessToken} />}
      {tab === 'pdi' && <VehiclePdiHandoverTab token={accessToken} />}
    </>
  );
}

function BusinessOverviewTab({ token }: { token: string | undefined }) {
  const [period, setPeriod] = useState<PeriodPreset>('Tháng này');
  const [fromDate, setFromDate] = useState('2026-11-01');
  const [toDate, setToDate] = useState('2026-11-30');
  const [model, setModel] = useState('Tất cả dòng xe');
  const [sales, setSales] = useState('Tất cả nhân viên');
  const [status, setStatus] = useState('Tất cả trạng thái');

  const contractsResource = useDirectorPagedApi<ApiContract>(apiEndpoints.sales, '/api/v1/sales/contracts', token);
  const leadsResource = useDirectorPagedApi<ApiLead>(apiEndpoints.sales, '/api/v1/sales/leads', token);
  const staffResource = useDirectorApi<ApiSalesStaff[]>(
    token ? directorApiUrl(apiEndpoints.auth, '/api/v1/auth/internal/sales-staff') : null,
    token,
  );
  const contracts = useMemo(() => contractsResource.data ?? [], [contractsResource.data]);
  const leads = useMemo(() => leadsResource.data ?? [], [leadsResource.data]);
  const staffList = useMemo(() => staffResource.data?.data ?? [], [staffResource.data]);
  const vins = useMemo(
    () => contracts.map((contract) => contract.vin?.trim().toUpperCase()).filter((vin): vin is string => Boolean(vin)),
    [contracts],
  );
  const vehicleNames = useDirectorBatchVehicleLookup(vins, token);
  const vehicleByVin = vehicleNames.data ?? {};

  const modelOptions = useMemo(() => [...new Set(contracts.map((contract) => {
    const vin = contract.vin?.trim().toUpperCase();
    return (vin ? vehicleByVin[vin]?.modelName : null) ?? contractVehicleItemName(contract) ?? '';
  }).filter(Boolean))].sort(), [contracts, vehicleByVin]);

  const statusValueMap: Record<string, string> = {
    'Bản nháp': 'DRAFT',
    'Đã đặt cọc': 'DEPOSITED',
    'Đã giải ngân': 'DISBURSED',
    'Đã thanh toán đủ': 'FULLY_PAID',
    'Đã hủy': 'CANCELLED',
  };

  const range = useMemo(() => resolvePeriodRange(period, fromDate, toDate), [fromDate, period, toDate]);

  const filteredContracts = useMemo(() => contracts.filter((contract) => {
    const vin = contract.vin?.trim().toUpperCase() ?? '';
    const modelName = vehicleByVin[vin]?.modelName ?? contractVehicleItemName(contract) ?? '';
    const statusCode = statusValueMap[status];
    return isWithinDateRange(contract.createdAt, range.from, range.to)
      && (model === 'Tất cả dòng xe' || modelName === model)
      && (sales === 'Tất cả nhân viên' || contract.salesStaffId === sales)
      && (!statusCode || contract.contractStatus === statusCode);
  }), [contracts, model, range.from, range.to, sales, status, vehicleByVin]);

  const filteredLeads = useMemo(() => leads.filter((lead) =>
    isWithinDateRange(lead.createdAt, range.from, range.to)
    && (sales === 'Tất cả nhân viên' || lead.assignedSalesStaffId === sales),
  ), [leads, range.from, range.to, sales]);

  const validContracts = useMemo(
    () => filteredContracts.filter((contract) => ['DEPOSITED', 'DISBURSED', 'FULLY_PAID'].includes(contract.contractStatus)),
    [filteredContracts],
  );
  const nonCancelledContracts = useMemo(
    () => filteredContracts.filter((contract) => contract.contractStatus !== 'CANCELLED'),
    [filteredContracts],
  );
  const revenueTotal = useMemo(
    () => validContracts.reduce((sum, contract) => sum + Number(contract.totalPrice || 0), 0),
    [validContracts],
  );
  const activeContractValue = useMemo(
    () => nonCancelledContracts.reduce((sum, contract) => sum + Number(contract.totalPrice || 0), 0),
    [nonCancelledContracts],
  );
  const wonLeads = useMemo(
    () => filteredLeads.filter((lead) => lead.status === 'WON').length,
    [filteredLeads],
  );
  const conversionRate = filteredLeads.length > 0
    ? `${((wonLeads / filteredLeads.length) * 100).toFixed(1).replace(/\.0$/, '')}%`
    : '0%';

  const monthlyCounts = useMemo(() => {
    const counts = Array.from({ length: 12 }, (_, index) => ({ month: `T${index + 1}`, cars: 0 }));
    for (const contract of validContracts) {
      const key = directorApiDateKey(contract.createdAt);
      const monthIdx = Number(key.split('-')[1]) - 1;
      if (monthIdx >= 0 && monthIdx < 12) counts[monthIdx].cars += 1;
    }
    return counts;
  }, [validContracts]);

  const modelBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const contract of validContracts) {
      const vin = contract.vin?.trim().toUpperCase() ?? '';
      const modelName = vehicleByVin[vin]?.modelName ?? contractVehicleItemName(contract) ?? 'Chưa phân loại';
      map.set(modelName, (map.get(modelName) ?? 0) + 1);
    }
    const totalSold = validContracts.length;
    return [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([modelName, sold]) => {
        const pct = totalSold > 0 ? (sold / totalSold) * 100 : 0;
        return {
          model: modelName,
          sold,
          share: `${pct.toFixed(1).replace(/\.0$/, '').replace('.', ',')}%`,
          width: `${pct.toFixed(2)}%`,
        };
      });
  }, [validContracts, vehicleByVin]);

  const ready = Boolean(contractsResource.data && leadsResource.data);
  const kpis = [
    { label: 'Xe đã bán', value: ready ? String(validContracts.length) : '—', icon: CarFront, tone: 'green' as const, note: 'Hợp đồng đã cọc / thanh toán' },
    { label: 'Doanh thu xe', value: ready ? formatCompactMoney(revenueTotal) : '—', icon: CircleDollarSign, tone: 'blue' as const, note: 'Tổng giá trị xe đã bán' },
    { label: 'Lead mới', value: ready ? String(filteredLeads.length) : '—', icon: Users, tone: 'violet' as const, note: 'Trong kỳ đang xem' },
    { label: 'Lead chuyển đổi', value: ready ? String(wonLeads) : '—', icon: Check, tone: 'cyan' as const, note: 'Lead trạng thái WON' },
    { label: 'Tỷ lệ chuyển đổi', value: ready ? conversionRate : '—', icon: BarChart3, tone: 'amber' as const, note: 'Lead WON / Tổng Lead' },
    { label: 'Giá trị hợp đồng', value: ready ? formatCompactMoney(activeContractValue) : '—', icon: FileText, tone: 'blue' as const, note: 'Hợp đồng chưa hủy' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3">
        <span className="px-2 text-xs font-extrabold text-ink">Bộ lọc</span>
        <PeriodFilter
          idPrefix="business"
          value={period}
          onChange={setPeriod}
          fromDate={fromDate}
          toDate={toDate}
          onFromChange={setFromDate}
          onToChange={setToDate}
        />
        <FilterSelect value={model} onChange={setModel} options={['Tất cả dòng xe', ...modelOptions]} />
        <label className="relative">
          <span className="sr-only">Lọc nhân viên Sale</span>
          <select
            value={sales}
            onChange={(event) => setSales(event.target.value)}
            className="rounded-xl border border-line bg-white py-2.5 pr-8 pl-3 text-xs font-semibold text-ink outline-none focus:border-brand-600"
          >
            <option value="Tất cả nhân viên">Tất cả nhân viên</option>
            {staffList.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
          </select>
        </label>
        <FilterSelect value={status} onChange={setStatus} options={['Tất cả trạng thái', ...Object.keys(statusValueMap)]} />
      </div>
      {contractsResource.error && <ApiErrorMessage error={contractsResource.error} retry={contractsResource.retry} />}
      {leadsResource.error && <ApiErrorMessage error={leadsResource.error} retry={leadsResource.retry} />}
      {staffResource.error && <div className="text-xs text-amber-700">Không tải được danh bạ Sale: {staffResource.error.message}</div>}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="KPI kinh doanh">
        {kpis.map((kpi) => <KpiCard key={kpi.label} {...kpi} />)}
      </section>
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.8fr)]">
        <article className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-ink">Doanh số bán xe theo tháng</h2>
              <p className="mt-1 text-xs text-muted">
                {contractsResource.loading ? 'Đang tải dữ liệu...' : `Tổng ${validContracts.length} xe trong kỳ lọc`}
              </p>
            </div>
            <span className="rounded-lg bg-mist px-2.5 py-1.5 text-[10px] font-bold text-muted">{period}</span>
          </div>
          <SalesChart data={monthlyCounts} />
        </article>
        <ModelSalesTable items={modelBreakdown} totalSold={validContracts.length} loading={contractsResource.loading} />
      </section>
    </div>
  );
}

function FilterSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: string[] }) {
  return (
    <label className="relative">
      <span className="sr-only">Lọc dữ liệu</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="rounded-xl border border-line bg-white py-2.5 pr-8 pl-3 text-xs font-semibold text-ink outline-none focus:border-brand-600">
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}

function SalesChart({ data }: { data: { month: string; cars: number }[] }) {
  const maxCars = Math.max(4, ...data.map((entry) => entry.cars));
  const step = Math.ceil(maxCars / 4);
  const scaleMax = step * 4;
  return (
    <div className="mt-5 flex h-[250px]" aria-label="Biểu đồ cột doanh số bán xe theo tháng">
      <div className="flex h-[210px] flex-col justify-between pr-3 text-[10px] text-muted">
        <span>{scaleMax} xe</span><span>{step * 3} xe</span><span>{step * 2} xe</span><span>{step} xe</span><span>0</span>
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[210px] flex-col justify-between">
          {[0, 1, 2, 3, 4].map((line) => <div key={line} className="border-t border-dashed border-slate-200" />)}
        </div>
        <div className="relative grid h-full grid-cols-12 items-end gap-1 sm:gap-2">
          {data.map(({ month, cars }) => (
            <div key={month} className="flex h-full flex-col items-center justify-end">
              <div className="flex h-[210px] w-full items-end">
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-blue-700 to-cyan-400 shadow-sm transition-[height] duration-300 hover:from-blue-500 hover:to-cyan-300"
                  style={{ height: `${scaleMax > 0 ? Math.round((cars / scaleMax) * 100) : 0}%` }}
                  title={`${month}: ${cars} xe`}
                />
              </div>
              <span className="mt-2 text-[9px] font-semibold text-muted sm:text-[10px]">{month}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ModelSalesTable({
  items,
  totalSold,
  loading,
}: {
  items: { model: string; sold: number; share: string; width: string }[];
  totalSold: number;
  loading: boolean;
}) {
  return (
    <article className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-ink">Doanh số theo dòng xe</h2>
          <p className="mt-1 text-xs text-muted">Tỷ trọng trên tổng {totalSold} xe</p>
        </div>
        <span className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-[10px] font-extrabold text-blue-700">{items.length} dòng xe</span>
      </div>
      <div className="mt-5 space-y-5">
        {loading && <p className="text-xs text-muted">Đang tải dữ liệu theo dòng xe...</p>}
        {!loading && items.length === 0 && <p className="text-xs text-muted">Chưa có xe bán trong kỳ lọc.</p>}
        {!loading && items.map((item) => (
          <div key={item.model}>
            <div className="mb-2 flex justify-between text-xs"><span className="font-bold text-ink">{item.model}</span><span className="text-muted">{item.sold} xe · <b className="text-ink">{item.share}</b></span></div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-400" style={{ width: item.width }} /></div>
          </div>
        ))}
      </div>
    </article>
  );
}

type SalesRep = {
  code: string;
  name: string;
  leads: number;
  testDrives: number;
  quotes: number;
  contracts: number;
  carsSold: number;
  revenue: number;
  conversion: number;
};

function SalesEfficiencyTab({ token }: { token: string | undefined }) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'revenue' | 'carsSold'>('revenue');

  const staffResource = useDirectorApi<ApiSalesStaff[]>(
    token ? directorApiUrl(apiEndpoints.auth, '/api/v1/auth/internal/sales-staff') : null,
    token,
  );
  const leadsResource = useDirectorPagedApi<ApiLead>(apiEndpoints.sales, '/api/v1/sales/leads', token);
  const testDrivesResource = useDirectorPagedApi<ApiTestDrive>(apiEndpoints.sales, '/api/v1/sales/test-drives', token);
  const quotationsResource = useDirectorPagedApi<ApiQuotation>(apiEndpoints.sales, '/api/v1/sales/quotations', token);
  const contractsResource = useDirectorPagedApi<ApiContract>(apiEndpoints.sales, '/api/v1/sales/contracts', token);

  const reps = useMemo<SalesRep[]>(() => {
    const staffList = staffResource.data?.data ?? [];
    const leads = leadsResource.data ?? [];
    const testDrives = testDrivesResource.data ?? [];
    const quotations = quotationsResource.data ?? [];
    const contracts = contractsResource.data ?? [];
    return staffList.map((member) => {
      const leadCount = leads.filter((lead) => lead.assignedSalesStaffId === member.id).length;
      const testDriveCount = testDrives.filter((item) => item.salesStaffId === member.id && item.status !== 'CANCELLED').length;
      const quoteCount = quotations.filter((quote) => quote.salesStaffId === member.id).length;
      const signedContracts = contracts.filter(
        (contract) => contract.salesStaffId === member.id && ['DEPOSITED', 'DISBURSED', 'FULLY_PAID'].includes(contract.contractStatus),
      );
      const revenue = signedContracts.reduce((sum, contract) => sum + Number(contract.totalPrice || 0), 0);
      const conversion = leadCount > 0 ? Number(((signedContracts.length / leadCount) * 100).toFixed(1)) : 0;
      return {
        code: member.id.slice(0, 8).toUpperCase(),
        name: member.name,
        leads: leadCount,
        testDrives: testDriveCount,
        quotes: quoteCount,
        contracts: signedContracts.length,
        carsSold: signedContracts.length,
        revenue,
        conversion,
      };
    });
  }, [contractsResource.data, leadsResource.data, quotationsResource.data, staffResource.data, testDrivesResource.data]);

  const rows = useMemo(() => reps
    .filter((rep) => `${rep.code} ${rep.name}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => b[sortBy] - a[sortBy]), [reps, search, sortBy]);
  const topFive = useMemo(() => [...reps].sort((a, b) => b.carsSold - a.carsSold).slice(0, 5), [reps]);
  const maxCarsSold = Math.max(1, ...topFive.map((rep) => rep.carsSold));
  const topConversion = useMemo(() => [...reps].sort((a, b) => b.conversion - a.conversion).slice(0, 5), [reps]);
  const maxConversion = Math.max(1, ...topConversion.map((rep) => rep.conversion));

  const ready = Boolean(staffResource.data && leadsResource.data && contractsResource.data);
  const totalLeads = (leadsResource.data ?? []).length;
  const totalCarsSold = reps.reduce((sum, rep) => sum + rep.carsSold, 0);
  const repsWithContracts = reps.filter((rep) => rep.contracts > 0).length;
  const avgConversion = totalLeads > 0 ? `${((totalCarsSold / totalLeads) * 100).toFixed(1).replace(/\.0$/, '')}%` : '0%';
  const isLoading = staffResource.loading || leadsResource.loading || contractsResource.loading;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard label="Nhân viên kinh doanh" value={staffResource.data ? String(reps.length) : '—'} icon={Users} tone="blue" note="Toàn đội ngũ" />
        <KpiCard label="Có hợp đồng" value={ready ? String(repsWithContracts) : '—'} icon={FileText} tone="green" note="Nhân viên có giao dịch" />
        <KpiCard label="Lead tiếp nhận" value={leadsResource.data ? String(totalLeads) : '—'} icon={ClipboardList} tone="violet" note="Tổng Lead hệ thống" />
        <KpiCard label="Xe đã bán" value={ready ? String(totalCarsSold) : '—'} icon={CarFront} tone="cyan" note="Hợp đồng đã cọc / thanh toán" />
        <KpiCard label="Chuyển đổi trung bình" value={ready ? avgConversion : '—'} icon={BarChart3} tone="amber" note="Hợp đồng / Tổng Lead" />
      </div>
      {staffResource.error && <ApiErrorMessage error={staffResource.error} retry={staffResource.retry} />}
      {leadsResource.error && <ApiErrorMessage error={leadsResource.error} retry={leadsResource.retry} />}
      {contractsResource.error && <ApiErrorMessage error={contractsResource.error} retry={contractsResource.retry} />}
      {testDrivesResource.error && <div className="text-xs text-amber-700">Không tải được lịch lái thử: {testDrivesResource.error.message}</div>}
      {quotationsResource.error && <div className="text-xs text-amber-700">Không tải được báo giá: {quotationsResource.error.message}</div>}
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.7fr)]">
        <article className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/50">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
            <div><h2 className="text-base font-extrabold text-ink">Hiệu suất nhân viên Sale</h2><p className="mt-1 text-xs text-muted">Chỉ số thực tế từ hệ thống · không bao gồm thao tác phân công Lead</p></div>
            <div className="flex flex-wrap gap-2">
              <label className="relative">
                <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm mã / nhân viên" className="w-44 rounded-xl border border-line py-2.5 pr-3 pl-9 text-xs outline-none focus:border-brand-600" />
              </label>
              <FilterSelect value={sortBy === 'revenue' ? 'Sắp xếp: Doanh thu' : 'Sắp xếp: Số xe bán'} onChange={(value) => setSortBy(value === 'Sắp xếp: Doanh thu' ? 'revenue' : 'carsSold')} options={['Sắp xếp: Doanh thu', 'Sắp xếp: Số xe bán']} />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead className="bg-mist text-[10px] font-extrabold uppercase tracking-wide text-muted">
                <tr>{['Mã nhân viên', 'Họ tên', 'Lead', 'Lái thử', 'Báo giá', 'Hợp đồng ký', 'Xe giao', 'Doanh thu', 'Chuyển đổi'].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {isLoading && <tr><td colSpan={9} className="px-4 py-10 text-center text-muted">Đang tải hiệu suất nhân viên...</td></tr>}
                {!isLoading && rows.map((rep) => (
                  <tr key={rep.code} className="hover:bg-slate-50">
                    <td className="px-3 py-3 font-mono text-[10px] font-bold text-brand-700">{rep.code}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-bold text-ink">{rep.name}</td>
                    <td className="px-3 py-3">{rep.leads}</td><td className="px-3 py-3">{rep.testDrives}</td>
                    <td className="px-3 py-3">{rep.quotes}</td><td className="px-3 py-3">{rep.contracts}</td>
                    <td className="px-3 py-3 font-bold text-ink">{rep.carsSold}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-bold text-ink">{formatCompactMoney(rep.revenue)}</td>
                    <td className="px-3 py-3"><span className="rounded-full bg-emerald-50 px-2 py-1 font-bold text-emerald-700">{rep.conversion}%</span></td>
                  </tr>
                ))}
                {!isLoading && rows.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-muted">Không tìm thấy nhân viên phù hợp.</td></tr>}
              </tbody>
            </table>
          </div>
        </article>
        <article className="rounded-2xl border border-line bg-white p-5 shadow-sm shadow-slate-200/50">
          <h2 className="text-base font-extrabold text-ink">Top nhân viên theo xe bán</h2>
          <p className="mt-1 text-xs text-muted">Xếp hạng doanh số thực tế</p>
          <div className="mt-5 space-y-4">
            {topFive.map((rep, index) => (
              <div key={rep.code}>
                <div className="mb-1.5 flex items-center gap-2 text-xs">
                  <span className={`grid size-6 place-items-center rounded-lg text-[10px] font-extrabold ${index === 0 ? 'bg-amber-100 text-amber-800' : 'bg-mist text-muted'}`}>{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink">{rep.name}</span>
                  <span className="font-extrabold text-ink">{rep.carsSold} xe</span>
                </div>
                <div className="ml-8 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-400" style={{ width: `${(rep.carsSold / maxCarsSold) * 100}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <h3 className="text-xs font-extrabold text-ink">Tỷ lệ chuyển đổi theo Sale</h3>
            <div className="mt-3 space-y-3">
              {topConversion.map((rep) => (
                <div key={rep.code}>
                  <div className="mb-1 flex justify-between text-[10px]">
                    <span className="font-semibold text-muted">{rep.name}</span>
                    <span className="font-extrabold text-ink">{rep.conversion}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-violet-500" style={{ width: `${(rep.conversion / maxConversion) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}

function ContractsTab({ token }: { token: string | undefined }) {
  const [search, setSearch] = useState('');
  const [staff, setStaff] = useState('');
  const [model, setModel] = useState('');
  const [status, setStatus] = useState('');
  const [createdDate, setCreatedDate] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ApiContract | null>(null);
  const contractsResource = useDirectorPagedApi<ApiContract>(apiEndpoints.sales, '/api/v1/sales/contracts', token);
  const quotationsResource = useDirectorPagedApi<ApiQuotation>(apiEndpoints.sales, '/api/v1/sales/quotations', token);
  const staffResource = useDirectorApi<ApiSalesStaff[]>(
    token ? directorApiUrl(apiEndpoints.auth, '/api/v1/auth/internal/sales-staff') : null,
    token,
  );
  const contracts = useMemo(() => contractsResource.data ?? [], [contractsResource.data]);
  const staffById = useMemo(
    () => new Map((staffResource.data?.data ?? []).map((employee) => [employee.id, employee.name])),
    [staffResource.data],
  );
  const vins = useMemo(
    () => contracts.map((contract) => contract.vin?.trim().toUpperCase()).filter((vin): vin is string => Boolean(vin)),
    [contracts],
  );
  const vehicleNames = useDirectorBatchVehicleLookup(vins, token);
  const vehicleByVin = vehicleNames.data ?? {};
  const modelOptions = [...new Set(contracts.map((contract) => {
    const vin = contract.vin?.trim().toUpperCase();
    return (vin ? vehicleByVin[vin]?.modelName : null) ?? contractVehicleItemName(contract) ?? '';
  }).filter(Boolean))].sort();
  const filtered = contracts.filter((contract) => {
    const vin = contract.vin?.trim().toUpperCase() ?? '';
    const vehicle = vehicleByVin[vin];
    const modelName = vehicle?.modelName ?? contractVehicleItemName(contract) ?? '';
    const customerName = contract.customer?.fullName ?? '';
    const salesName = staffById.get(contract.salesStaffId) ?? '';
    return (!status || contract.contractStatus === status)
      && (!staff || contract.salesStaffId === staff)
      && (!model || modelName === model)
      && (!createdDate || directorApiDateKey(contract.createdAt) === createdDate)
      && `${contract.contractNumber} ${customerName} ${contract.customer?.phone ?? ''} ${vin} ${salesName}`.toLowerCase().includes(search.trim().toLowerCase());
  });
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleContracts = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => {
    setPage(1);
  }, [createdDate, model, search, staff, status]);
  const signedContracts = contracts.filter((contract) => ['DEPOSITED', 'DISBURSED', 'FULLY_PAID'].includes(contract.contractStatus)).length;
  const waitingApproval = (quotationsResource.data ?? []).filter((quotation) => quotation.approvalStatus === 'PENDING' && quotation.requiresManagerApproval).length;
  const contractKpis = [
    ['Tổng hợp đồng', contractsResource.data ? String(contracts.length) : '—', 'blue'],
    ['Đã ký hợp lệ', contractsResource.data ? String(signedContracts) : '—', 'green'],
    ['Chờ ký', contractsResource.data ? String(contracts.filter((contract) => contract.contractStatus === 'DRAFT').length) : '—', 'amber'],
    ['Chờ duyệt', quotationsResource.data ? String(waitingApproval) : '—', 'violet'],
    ['Đã hủy', contractsResource.data ? String(contracts.filter((contract) => contract.contractStatus === 'CANCELLED').length) : '—', 'red'],
  ] as const;
  const lookupStatusLabels: Record<string, string> = {
    DRAFT: 'Bản nháp',
    DEPOSITED: 'Đã đặt cọc',
    DISBURSED: 'Đã giải ngân',
    FULLY_PAID: 'Đã thanh toán đủ',
    CANCELLED: 'Đã hủy',
  };
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {contractKpis.map(([label, value, tone]) => (
          <div key={label} className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
            <p className="text-xs font-semibold text-muted">{label}</p><p className={`mt-2 text-2xl font-extrabold ${toneClasses[tone].text}`}>{value}</p>
          </div>
        ))}
      </div>
      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/50">
        <div className="flex flex-col gap-4 border-b border-line p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-base font-extrabold text-ink">Danh sách hợp đồng</h2><p className="mt-1 text-xs text-muted">{contractsResource.loading ? 'Đang tải dữ liệu...' : `${filtered.length} kết quả · bấm một dòng để xem chi tiết`}</p></div>
            <span className="flex items-center gap-1.5 rounded-lg bg-mist px-2.5 py-1.5 text-[10px] font-bold text-muted"><Eye size={13} /> Quyền Giám đốc: xem và giám sát</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="relative">
              <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm mã HĐ, khách hàng, VIN" className="w-60 rounded-xl border border-line py-2.5 pr-3 pl-9 text-xs outline-none focus:border-brand-600" />
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
              <span className="text-[10px] font-semibold text-muted">Ngày tạo</span>
              <input aria-label="Lọc hợp đồng theo ngày tạo" type="date" value={createdDate} onChange={(event) => setCreatedDate(event.target.value)} className="text-xs font-semibold text-ink outline-none" />
            </label>
            <label className="relative">
              <span className="sr-only">Lọc nhân viên Sale</span>
              <select value={staff} onChange={(event) => setStaff(event.target.value)} className="rounded-xl border border-line bg-white py-2.5 pr-8 pl-3 text-xs font-semibold text-ink outline-none focus:border-brand-600">
                <option value="">Tất cả nhân viên</option>
                {(staffResource.data?.data ?? []).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
              </select>
            </label>
            <FilterSelect value={model || 'Tất cả dòng xe'} onChange={(value) => setModel(value === 'Tất cả dòng xe' ? '' : value)} options={['Tất cả dòng xe', ...modelOptions]} />
            <label className="relative">
              <span className="sr-only">Lọc trạng thái hợp đồng</span>
              <select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-xl border border-line bg-white py-2.5 pr-8 pl-3 text-xs font-semibold text-ink outline-none focus:border-brand-600">
                <option value="">Tất cả trạng thái</option>
                {Object.entries(lookupStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
        </div>
        {contractsResource.error && <div className="p-4"><ApiErrorMessage error={contractsResource.error} retry={contractsResource.retry} /></div>}
        {staffResource.error && <div className="px-4 pb-3 text-xs text-amber-700">Không tải được danh bạ Sale: {staffResource.error.message}</div>}
        {quotationsResource.error && <div className="px-4 pb-3 text-xs text-amber-700">Không tải được số báo giá chờ duyệt: {quotationsResource.error.message}</div>}
        {vehicleNames.error && <div className="px-4 pb-3 text-xs text-amber-700">Không tải được tên dòng xe/phiên bản: {vehicleNames.error.message}</div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-xs">
            <thead className="bg-mist text-[10px] font-extrabold uppercase tracking-wide text-muted">
              <tr>{['Mã HĐ / ngày tạo', 'Khách hàng', 'Dòng xe', 'VIN', 'Sale', 'Giá trị', 'Trạng thái', ''].map((head, index) => <th key={`${head}-${index}`} className="px-4 py-3">{head}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {contractsResource.loading && <tr><td colSpan={8} className="px-4 py-12 text-center text-sm text-muted">Đang tải hợp đồng từ hệ thống...</td></tr>}
              {!contractsResource.loading && visibleContracts.map((contract) => {
                const vin = contract.vin?.trim().toUpperCase() ?? '';
                const vehicle = vehicleByVin[vin];
                return (
                <tr key={contract.id} className="cursor-pointer hover:bg-blue-50/40" onClick={() => setSelected(contract)}>
                  <td className="whitespace-nowrap px-4 py-3.5"><span className="font-extrabold text-brand-700">{contract.contractNumber}</span><span className="mt-1 block text-[10px] text-muted">{formatDirectorApiDate(contract.createdAt)}</span></td>
                  <td className="whitespace-nowrap px-4 py-3.5"><span className="font-bold text-ink">{contract.customer?.fullName ?? '—'}</span><span className="mt-1 block text-[10px] text-muted">{contract.customer?.phone ?? '—'}</span></td>
                  <td className="px-4 py-3.5"><span className="font-semibold text-ink">{vehicle?.modelName ?? contractVehicleItemName(contract) ?? '—'}</span><span className="mt-1 block text-[10px] text-muted">{vehicle?.variantName ?? '—'}</span></td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[10px] text-muted">{contract.vin ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-ink">{staffById.get(contract.salesStaffId) ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-extrabold text-ink">{formatDirectorApiMoney(contract.totalPrice)}</td>
                  <td className="px-4 py-3.5"><StatusBadge value={directorContractStatusLabel(contract.contractStatus)} /></td>
                  <td className="px-4 py-3.5"><button type="button" aria-label={`Xem ${contract.contractNumber}`} onClick={(event) => { event.stopPropagation(); setSelected(contract); }} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white hover:text-brand-700"><Eye size={15} /></button></td>
                </tr>
              );})}
              {!contractsResource.loading && !contractsResource.error && filtered.length === 0 && <tr><td colSpan={8} className="px-4 py-12 text-center text-sm text-muted">Không có hợp đồng phù hợp bộ lọc.</td></tr>}
            </tbody>
          </table>
        </div>
        {!contractsResource.loading && !contractsResource.error && filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
            <p className="text-xs text-muted">
              Hiển thị {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} trong {filtered.length} hợp đồng
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink enabled:hover:bg-mist disabled:opacity-40"
                aria-label="Trang trước"
              >
                <ChevronLeft size={14} /> Trước
              </button>
              <span className="text-xs text-muted">Trang {currentPage} / {totalPages}</span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink enabled:hover:bg-mist disabled:opacity-40"
                aria-label="Trang tiếp"
              >
                Tiếp <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
      {selected && <ContractDrawer contract={selected} token={token} vehicle={vehicleByVin[selected.vin?.trim().toUpperCase() ?? '']} salesName={staffById.get(selected.salesStaffId) ?? '—'} onClose={() => setSelected(null)} />}
    </>
  );
}

function ContractDrawer({
  contract,
  token,
  vehicle,
  salesName,
  onClose,
}: {
  contract: ApiContract;
  token: string | undefined;
  vehicle?: ApiVehicleDisplay;
  salesName: string;
  onClose: () => void;
}) {
  const detailUrl = token ? directorApiUrl(apiEndpoints.sales, `/api/v1/sales/contracts/${encodeURIComponent(contract.id)}`) : null;
  const details = useDirectorApi<ApiContract>(detailUrl, token);
  const actual = details.data?.data ?? contract;
  const discount = actual.items?.reduce((total, item) => total + Number(item.discountAmount || 0), 0);
  const history = [
    actual.createdAt ? `Tạo hợp đồng · ${formatDirectorApiDate(actual.createdAt)}` : null,
    actual.signedAt ? `Đã ký · ${formatDirectorApiDate(actual.signedAt)}` : null,
    actual.updatedAt && actual.updatedAt !== actual.createdAt ? `Cập nhật · ${formatDirectorApiDate(actual.updatedAt)}` : null,
  ].filter((item): item is string => Boolean(item));
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" onMouseDown={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="contract-drawer-title"
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between border-b border-line p-5">
          <div><p className="text-[10px] font-extrabold tracking-widest text-brand-600 uppercase">Chi tiết hợp đồng · chỉ xem</p><h2 id="contract-drawer-title" className="mt-1 text-xl font-extrabold text-ink">{actual.contractNumber}</h2><p className="mt-1 text-xs text-muted">Ngày tạo {formatDirectorApiDate(actual.createdAt)}</p></div>
          <button type="button" aria-label="Đóng chi tiết hợp đồng" onClick={onClose} className="grid size-9 place-items-center rounded-xl bg-mist text-muted hover:text-ink"><X size={17} /></button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <section className="rounded-2xl bg-mist p-4">
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-extrabold text-ink">Trạng thái</h3><StatusBadge value={directorContractStatusLabel(actual.contractStatus)} /></div>
            <p className="text-xs leading-5 text-muted">Giám đốc xem thông tin và lịch sử. Chỉ xử lý/phê duyệt khi được phân quyền; không sửa hoặc xóa hợp đồng đã ký.</p>
          </section>
          <DetailSection title="Khách hàng" icon={Users} rows={[['Họ tên', actual.customer?.fullName ?? '—'], ['Điện thoại', actual.customer?.phone ?? '—'], ['Nhân viên phụ trách', salesName]]} />
          <DetailSection title="Thông tin xe" icon={CarFront} rows={[          ['Dòng xe', vehicle?.modelName ?? contractVehicleItemName(actual) ?? '—'], ['Phiên bản', vehicle?.variantName ?? '—'], ['VIN', actual.vin ?? '—']]} />
                <DetailSection title="Giá trị & thanh toán" icon={CircleDollarSign} rows={ [['Giá trị hợp đồng', formatDirectorApiMoney(actual.totalPrice)], ['Đã thanh toán', formatDirectorApiMoney(actual.paidAmount)], ['Chiết khấu', discount === undefined ? '—' : formatDirectorApiMoney(discount)], ['Phương thức dự kiến', actual.paymentMethodExpected?.replace(/_/g, ' ') ?? '—']]} />
          {details.loading && <p className="text-xs text-muted">Đang tải chi tiết hợp đồng...</p>}
          {details.error && <ApiErrorMessage error={details.error} retry={details.retry} />}
          <section className="rounded-2xl border border-line p-4">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-ink"><Clock3 size={15} /> Lịch sử hợp đồng</h3>
            <ol className="mt-4 space-y-3 border-l border-blue-100 pl-4">
              {history.map((item) => <li key={item} className="relative text-xs leading-5 text-muted"><span className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-blue-600 ring-4 ring-white" />{item}</li>)}
              {history.length === 0 && <li className="text-xs text-muted">BE chưa có lịch sử trạng thái chi tiết cho hợp đồng này.</li>}
            </ol>
          </section>
          <div className="rounded-xl border border-dashed border-line p-3 text-xs text-muted"><FileText size={14} className="mr-2 inline" />Tài liệu và chữ ký số: BE hiện chưa trả dữ liệu tệp.</div>
        </div>
        <footer className="border-t border-line p-4"><button type="button" onClick={onClose} className="w-full rounded-xl bg-ink px-4 py-3 text-xs font-extrabold text-white hover:bg-slate-800">Đóng chi tiết</button></footer>
      </aside>
    </div>
  );
}

function DetailSection({ title, icon: Icon, rows }: { title: string; icon: LucideIcon; rows: [string, string][] }) {
  return (
    <section className="rounded-2xl border border-line p-4">
      <h3 className="flex items-center gap-2 text-sm font-extrabold text-ink"><Icon size={15} />{title}</h3>
      <dl className="mt-3 space-y-2.5">{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 text-xs"><dt className="text-muted">{label}</dt><dd className="max-w-[65%] text-right font-semibold text-ink">{value}</dd></div>)}</dl>
    </section>
  );
}

function VehicleInventoryTab({ token }: { token: string | undefined }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('Tất cả trạng thái');
  const [model, setModel] = useState('Tất cả dòng xe');
  const [variant, setVariant] = useState('Tất cả phiên bản');
  const [color, setColor] = useState('Tất cả màu sắc');
  const [page, setPage] = useState(1);
  const inventoryResource = useDirectorApi<ApiInventoryVehicle[]>(
    token ? directorApiUrl(apiEndpoints.vehicle, '/api/v1/vehicles/inventory') : null,
    token,
  );
  const reservationResource = useDirectorApi<ApiVinReservationInventory[]>(
    token ? directorApiUrl(apiEndpoints.sales, '/api/v1/sales/vin-reservations/inventory') : null,
    token,
  );
  const handoverResource = useDirectorPagedApi<ApiHandover>(apiEndpoints.sales, '/api/v1/sales/vehicle-handovers', token);
  const reservationsByVin = useMemo(
    () => new Map((reservationResource.data?.data ?? []).map((item) => [item.vin.trim().toUpperCase(), item])),
    [reservationResource.data],
  );
  const handoversByVin = useMemo(() => {
    const result = new Map<string, ApiHandover>();
    for (const handover of handoverResource.data ?? []) {
      const vin = handover.vin.trim().toUpperCase();
      const current = result.get(vin);
      if (!current || (handover.updatedAt ?? handover.createdAt ?? '') > (current.updatedAt ?? current.createdAt ?? '')) {
        result.set(vin, handover);
      }
    }
    return result;
  }, [handoverResource.data]);
  const vehicles = (inventoryResource.data?.data ?? []).map((item) => {
    const vin = item.vin.trim().toUpperCase();
    const reservation = reservationsByVin.get(vin);
    const handover = handoversByVin.get(vin);
    const pdi = ({ PENDING: 'Chờ kiểm tra', PASSED: 'Đạt', FAILED: 'Không đạt' } as Record<string, string>)[item.pdiStatus] ?? item.pdiStatus;
    return {
      vin,
      engine: '—',
      model: item.modelName,
      variant: item.variantName,
      color: item.color ?? '—',
      received: '—',
      source: '—',
      rawStatus: item.status,
      status: directorInventoryStatusLabel(item.status),
      rawPdi: item.pdiStatus,
      pdi,
      heldBy: reservationResource.data ? (reservation?.hasActiveReservation ? 'Đang giữ VIN' : '—') : '—',
      handoverStatus: handoverResource.data
        ? (handover?.status === 'COMPLETED' ? 'Đã bàn giao' : handover?.status === 'DRAFT' ? 'Chờ giao' : 'Chưa giao')
        : '—',
    };
  });
  const filtered = vehicles.filter((vehicle) =>
    (status === 'Tất cả trạng thái' || vehicle.status === status) &&
    (model === 'Tất cả dòng xe' || vehicle.model === model) &&
    (variant === 'Tất cả phiên bản' || vehicle.variant === variant) &&
    (color === 'Tất cả màu sắc' || vehicle.color === color) &&
    vehicle.vin.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleVehicles = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => {
    setPage(1);
  }, [color, model, search, status, variant]);
  const inventoryKpis = [
    ['Tổng xe tồn', inventoryResource.data ? String(vehicles.length) : '—', 'blue'],
    ['Sẵn sàng bán', inventoryResource.data ? String(vehicles.filter((vehicle) => vehicle.rawStatus === 'IN_WAREHOUSE' && vehicle.rawPdi === 'PASSED' && !reservationsByVin.get(vehicle.vin)?.hasActiveReservation).length) : '—', 'green'],
    ['Đang giữ VIN', reservationResource.data ? String([...reservationsByVin.values()].filter((item) => item.hasActiveReservation).length) : '—', 'violet'],
    ['Xe trưng bày', inventoryResource.data ? String(vehicles.filter((vehicle) => vehicle.rawStatus === 'DISPLAY').length) : '—', 'cyan'],
    ['Xe lái thử', inventoryResource.data ? String(vehicles.filter((vehicle) => vehicle.rawStatus === 'TEST_DRIVE').length) : '—', 'amber'],
    ['Đang về từ hãng', inventoryResource.data ? String(vehicles.filter((vehicle) => vehicle.rawStatus === 'INCOMING').length) : '—', 'blue'],
  ] as const;
  const modelOptions = [...new Set(vehicles.map((vehicle) => vehicle.model))].sort();
  const variantOptions = [...new Set(vehicles.map((vehicle) => vehicle.variant))].sort();
  const colorOptions = [...new Set(vehicles.map((vehicle) => vehicle.color).filter((value) => value !== '—'))].sort();
  const statusOptions = [...new Set(vehicles.map((vehicle) => vehicle.status))].sort();
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {inventoryKpis.map(([label, value, tone]) => (
          <div key={label} className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
            <p className="text-xs font-semibold text-muted">{label}</p><p className={`mt-2 text-2xl font-extrabold ${toneClasses[tone].text}`}>{value} <span className="text-xs font-semibold text-muted">xe</span></p>
          </div>
        ))}
      </div>
      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/50">
        <div className="flex flex-col gap-4 border-b border-line p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="text-base font-extrabold text-ink">Kho xe theo VIN</h2><p className="mt-1 text-xs text-muted">VIN · dòng xe · phiên bản · màu sắc · trạng thái</p></div>
            <span className="rounded-lg bg-mist px-2.5 py-1.5 text-[10px] font-bold text-muted">Có {filtered.length} / {vehicles.length} VIN phù hợp</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="relative">
              <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo VIN (17 ký tự)" className="w-60 rounded-xl border border-line py-2.5 pr-3 pl-9 text-xs outline-none focus:border-brand-600" />
            </label>
            <FilterSelect value={model} onChange={setModel} options={['Tất cả dòng xe', ...modelOptions]} />
            <FilterSelect value={variant} onChange={setVariant} options={['Tất cả phiên bản', ...variantOptions]} />
            <FilterSelect value={color} onChange={setColor} options={['Tất cả màu sắc', ...colorOptions]} />
            <FilterSelect value={status} onChange={setStatus} options={['Tất cả trạng thái', ...statusOptions]} />
          </div>
        </div>
        {inventoryResource.error && <div className="p-4"><ApiErrorMessage error={inventoryResource.error} retry={inventoryResource.retry} /></div>}
        {reservationResource.error && <div className="p-4"><ApiErrorMessage error={reservationResource.error} retry={reservationResource.retry} /></div>}
        {handoverResource.error && <div className="px-4 pb-3"><ApiErrorMessage error={handoverResource.error} retry={handoverResource.retry} /></div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1300px] text-left text-xs">
            <thead className="bg-mist text-[10px] font-extrabold uppercase tracking-wide text-muted">
              <tr>{['VIN / Số máy', 'Dòng xe / Phiên bản', 'Màu', 'Ngày nhập', 'Nguồn nhập', 'Trạng thái', 'PDI', 'Bàn giao', 'Đang giữ'].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {inventoryResource.loading && <tr><td colSpan={9} className="px-4 py-12 text-center text-sm text-muted">Đang tải kho xe từ hệ thống...</td></tr>}
              {!inventoryResource.loading && visibleVehicles.map((vehicle) => (
                <tr key={vehicle.vin} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3.5"><span className="font-mono font-extrabold text-brand-700">{vehicle.vin}</span><span className="mt-1 block font-mono text-[10px] text-muted">{vehicle.engine}</span></td>
                  <td className="px-3 py-3.5"><span className="font-bold text-ink">{vehicle.model}</span><span className="mt-1 block text-[10px] text-muted">{vehicle.variant}</span></td>
                  <td className="px-3 py-3.5 text-ink">{vehicle.color}</td><td className="whitespace-nowrap px-3 py-3.5 text-muted">{vehicle.received}</td>
                  <td className="px-3 py-3.5 text-muted">{vehicle.source}</td><td className="px-3 py-3.5"><StatusBadge value={vehicle.status} /></td>
                  <td className="px-3 py-3.5"><StatusBadge value={vehicle.pdi} /></td><td className="px-3 py-3.5"><StatusBadge value={vehicle.handoverStatus} /></td>
                  <td className="px-3 py-3.5 text-muted">{vehicle.heldBy}</td>
                </tr>
              ))}
              {!inventoryResource.loading && !inventoryResource.error && filtered.length === 0 && <tr><td colSpan={9} className="px-4 py-12 text-center text-sm text-muted">Không tìm thấy xe phù hợp bộ lọc.</td></tr>}
            </tbody>
          </table>
        </div>
        {!inventoryResource.loading && !inventoryResource.error && filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
            <p className="text-xs text-muted">
              Hiển thị {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} trong {filtered.length} xe
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink enabled:hover:bg-mist disabled:opacity-40"
                aria-label="Trang trước"
              >
                <ChevronLeft size={14} /> Trước
              </button>
              <span className="text-xs text-muted">Trang {currentPage} / {totalPages}</span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink enabled:hover:bg-mist disabled:opacity-40"
                aria-label="Trang tiếp"
              >
                Tiếp <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function VehiclePdiHandoverTab({ token }: { token: string | undefined }) {
  const [search, setSearch] = useState('');
  const [pdiStatus, setPdiStatus] = useState('Tất cả trạng thái PDI');
  const [handoverStatus, setHandoverStatus] = useState('Tất cả trạng thái bàn giao');
  const [page, setPage] = useState(1);
  const inventoryResource = useDirectorApi<ApiInventoryVehicle[]>(
    token ? directorApiUrl(apiEndpoints.vehicle, '/api/v1/vehicles/inventory') : null,
    token,
  );
  const handoverResource = useDirectorPagedApi<ApiHandover>(apiEndpoints.sales, '/api/v1/sales/vehicle-handovers', token);
  const contractsResource = useDirectorPagedApi<ApiContract>(apiEndpoints.sales, '/api/v1/sales/contracts', token);
  const contractsById = useMemo(
    () => new Map((contractsResource.data ?? []).map((contract) => [contract.id, contract])),
    [contractsResource.data],
  );
  const handoversByVin = useMemo(() => {
    const result = new Map<string, ApiHandover>();
    for (const handover of handoverResource.data ?? []) {
      const vin = handover.vin.trim().toUpperCase();
      const current = result.get(vin);
      if (!current || (handover.updatedAt ?? handover.createdAt ?? '') > (current.updatedAt ?? current.createdAt ?? '')) {
        result.set(vin, handover);
      }
    }
    return result;
  }, [handoverResource.data]);
  const vehicles = (inventoryResource.data?.data ?? []).map((vehicle) => {
    const vin = vehicle.vin.trim().toUpperCase();
    const handover = handoversByVin.get(vin);
    const contract = handover ? contractsById.get(handover.contractId) : undefined;
    return {
      vin,
      model: vehicle.modelName,
      variant: vehicle.variantName,
      rawPdi: vehicle.pdiStatus,
      pdi: ({ PENDING: 'Chờ kiểm tra', PASSED: 'Đạt', FAILED: 'Không đạt' } as Record<string, string>)[vehicle.pdiStatus] ?? vehicle.pdiStatus,
      rawHandover: handoverResource.data ? handover?.status ?? 'NONE' : 'UNKNOWN',
      handover: handoverResource.data
        ? (handover?.status === 'COMPLETED' ? 'Đã bàn giao' : handover?.status === 'DRAFT' ? 'Chờ giao' : 'Chưa giao')
        : '—',
      customer: contract?.customer?.fullName ?? '—',
      plannedHandover: formatDirectorApiDate(handover?.handoverDate),
    };
  });
  const filtered = vehicles.filter((vehicle) =>
    (pdiStatus === 'Tất cả trạng thái PDI' || vehicle.pdi === pdiStatus) &&
    (handoverStatus === 'Tất cả trạng thái bàn giao' || vehicle.handover === handoverStatus) &&
    vehicle.vin.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleVehicles = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => {
    setPage(1);
  }, [handoverStatus, pdiStatus, search]);
  const pdiKpis = [
    ['Chờ kiểm tra PDI', inventoryResource.data ? String(vehicles.filter((vehicle) => vehicle.rawPdi === 'PENDING').length) : '—', 'amber'],
    ['PDI không đạt', inventoryResource.data ? String(vehicles.filter((vehicle) => vehicle.rawPdi === 'FAILED').length) : '—', 'red'],
    ['Đạt PDI, chờ bàn giao', inventoryResource.data && handoverResource.data
      ? String(vehicles.filter((vehicle) => vehicle.rawPdi === 'PASSED' && vehicle.rawHandover !== 'COMPLETED').length)
      : '—', 'violet'],
    ['Đã bàn giao', handoverResource.data ? String(vehicles.filter((vehicle) => vehicle.rawHandover === 'COMPLETED').length) : '—', 'green'],
  ] as const;
  const isLoading = inventoryResource.loading || handoverResource.loading || contractsResource.loading;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {pdiKpis.map(([label, value, tone]) => (
          <div key={label} className="rounded-2xl border border-line bg-white p-4 shadow-sm shadow-slate-200/50">
            <p className="text-xs font-semibold text-muted">{label}</p>
            <p className={`mt-2 text-2xl font-extrabold ${toneClasses[tone].text}`}>{value} <span className="text-xs font-semibold text-muted">xe</span></p>
          </div>
        ))}
      </div>
      <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm shadow-slate-200/50">
        <div className="flex flex-col gap-4 border-b border-line p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-ink">Danh sách xe PDI & bàn giao</h2>
              <p className="mt-1 text-xs text-muted">Theo dõi trạng thái kiểm tra và lịch giao xe cho khách hàng</p>
            </div>
            <span className="rounded-lg bg-mist px-2.5 py-1.5 text-[10px] font-bold text-muted">Có {filtered.length} VIN phù hợp</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="relative">
              <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo VIN (17 ký tự)" className="w-60 rounded-xl border border-line py-2.5 pr-3 pl-9 text-xs outline-none focus:border-brand-600" />
            </label>
            <FilterSelect value={pdiStatus} onChange={setPdiStatus} options={['Tất cả trạng thái PDI', 'Chờ kiểm tra', 'Không đạt', 'Đạt']} />
            <FilterSelect value={handoverStatus} onChange={setHandoverStatus} options={['Tất cả trạng thái bàn giao', 'Chờ giao', 'Chưa giao', 'Đã bàn giao']} />
          </div>
        </div>
        {inventoryResource.error && <div className="p-4"><ApiErrorMessage error={inventoryResource.error} retry={inventoryResource.retry} /></div>}
        {handoverResource.error && <div className="px-4 pb-3"><ApiErrorMessage error={handoverResource.error} retry={handoverResource.retry} /></div>}
        {contractsResource.error && <div className="px-4 pb-3"><ApiErrorMessage error={contractsResource.error} retry={contractsResource.retry} /></div>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-xs">
            <thead className="bg-mist text-[10px] font-extrabold uppercase tracking-wide text-muted">
              <tr>{['VIN', 'Dòng xe / Phiên bản', 'Trạng thái PDI', 'Bàn giao', 'Khách hàng', 'Ngày bàn giao'].map((head) => <th key={head} className="px-3 py-3">{head}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isLoading && <tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-muted">Đang tải PDI và bàn giao từ hệ thống...</td></tr>}
              {!isLoading && visibleVehicles.map((vehicle) => (
                <tr key={vehicle.vin} className="hover:bg-slate-50">
                  <td className="whitespace-nowrap px-3 py-3.5 font-mono font-extrabold text-brand-700">{vehicle.vin}</td>
                  <td className="px-3 py-3.5"><span className="font-bold text-ink">{vehicle.model}</span><span className="mt-1 block text-[10px] text-muted">{vehicle.variant}</span></td>
                  <td className="px-3 py-3.5"><StatusBadge value={vehicle.pdi} /></td>
                  <td className="px-3 py-3.5"><StatusBadge value={vehicle.handover} /></td>
                  <td className="px-3 py-3.5 text-muted">{vehicle.customer}</td>
                  <td className="whitespace-nowrap px-3 py-3.5 text-muted">{vehicle.plannedHandover}</td>
                </tr>
              ))}
              {!isLoading && !inventoryResource.error && filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-muted">Không tìm thấy xe phù hợp bộ lọc.</td></tr>}
            </tbody>
          </table>
        </div>
        {!isLoading && !inventoryResource.error && filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
            <p className="text-xs text-muted">
              Hiển thị {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} trong {filtered.length} xe
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink enabled:hover:bg-mist disabled:opacity-40"
                aria-label="Trang trước"
              >
                <ChevronLeft size={14} /> Trước
              </button>
              <span className="text-xs text-muted">Trang {currentPage} / {totalPages}</span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink enabled:hover:bg-mist disabled:opacity-40"
                aria-label="Trang tiếp"
              >
                Tiếp <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function StatusBadge({ value }: { value: string }) {
  let tone: Tone = 'blue';
  if (['Đã ký', 'Đã đặt cọc', 'Đã giải ngân', 'Đã thanh toán đủ', 'Đạt', 'Sẵn sàng bán', 'Đã bán', 'Đã giao', 'Đã bàn giao'].includes(value)) tone = 'green';
  else if (['Bản nháp', 'Chờ ký', 'Chờ duyệt', 'Chờ PDI', 'Chờ kiểm tra', 'Đang về', 'Chờ giao', 'Chưa giao'].includes(value)) tone = 'amber';
  else if (['Đã hủy', 'Không đạt', 'PDI không đạt'].includes(value)) tone = 'red';
  else if (['Trưng bày', 'Đang giữ VIN', 'Đang kiểm tra', 'Lái thử'].includes(value)) tone = 'violet';
  else if (value === '—') tone = 'blue';
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${toneClasses[tone].badge}`}>{value}</span>;
}

function AdminDirectorSectionPage({
  section,
}: {
  section: 'service' | 'parts' | 'approvals' | 'reports';
}) {
  const { user } = useAuth();
  const isDirector = user?.roles.some((role) => normalizeRole(role) === 'GENERAL_MANAGER') ?? false;
  if (section === 'approvals') return <DirectorSalesApprovals />;
  const sections = {
    service: {
      title: 'Quản lý dịch vụ',
      description: 'Lượt xe vào xưởng, lệnh sửa chữa, bảo hành và triệu hồi.',
      items: ['Lượt xe vào xưởng', 'Lệnh đang sửa', 'Bảo hành và triệu hồi'],
    },
    parts: {
      title: 'Quản lý phụ tùng',
      description: 'Tồn kho, nhập xuất, đặt hàng hãng và hàng chờ.',
      items: ['Tồn kho phụ tùng', 'Nhập xuất', 'Đặt hàng hãng', 'Hàng chờ'],
    },
    reports: {
      title: 'Báo cáo',
      description: 'Báo cáo kinh doanh, dịch vụ, phụ tùng và tổng hợp 3S.',
      items: ['Báo cáo kinh doanh', 'Báo cáo dịch vụ', 'Báo cáo phụ tùng', 'Tổng hợp 3S'],
    },
  }[section];

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <header className="rounded-2xl border border-line bg-white p-6">
        <p className="text-[11px] font-extrabold tracking-[0.16em] text-brand-600 uppercase">GIÁM ĐỐC ĐẠI LÝ · CHỈ XEM</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">{sections.title}</h1>
        <p className="mt-2 text-sm text-muted">{sections.description}</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sections.items.map((item) => (
          <article key={item} className="rounded-2xl border border-line bg-white p-5">
            <p className="text-sm font-extrabold text-ink">{item}</p>
            <p className="mt-1 text-xs text-muted">Khu vực giám sát dành cho Giám đốc Đại lý</p>
          </article>
        ))}
      </div>
      {section === 'reports' && isDirector ? <SalesStaffReportPage /> : null}
    </div>
  );
}

const approvalStages: Record<string, string> = {
  DRAFT: 'Nháp',
  PENDING_REVIEW: 'Chờ quản lý duyệt',
  CHANGES_REQUESTED: 'Chờ nhân viên chỉnh sửa',
  APPROVED: 'Đã duyệt, chờ nộp bản ký',
  PENDING_SIGNATURE_VERIFICATION: 'Chờ quản lý xác minh bản ký',
  VERIFIED: 'Đã xác minh bản ký',
};

function DirectorSalesApprovals() {
  const { accessToken, notice } = useDirectorDataAccess();
  const contracts = useDirectorPagedApi<ApiContract>(apiEndpoints.sales, '/api/v1/sales/contracts', accessToken);
  const [params, setParams] = useSearchParams();
  const contractId = params.get('contractId') ?? '';
  const workflowUrl = contractId
    ? `${apiEndpoints.sales.replace(/\/+$/, '')}/api/v1/sales/contracts/${encodeURIComponent(contractId)}/workflow`
    : null;
  const workflow = useDirectorApi<{ status: string }>(workflowUrl, accessToken);
  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <SalesApprovalsView
        readOnly
        title="Theo dõi phê duyệt Sales"
        renderContractLink={(id) => (
          <Link className="font-semibold text-brand-700 hover:underline" to={`?contractId=${encodeURIComponent(id)}#contract-workflow`}>
            Xem tiến độ hợp đồng
          </Link>
        )}
      />
      {notice && <p role="status">{notice}</p>}
      {accessToken && (
          <section id="contract-workflow" className="space-y-3 rounded-2xl border border-line bg-white p-5">
            <h2 className="font-bold">Tiến độ duyệt hợp đồng</h2>
            {contracts.loading && <p role="status">Đang tải hợp đồng…</p>}
            {contracts.error && <p role="alert">{contracts.error.message} <button type="button" className="underline" onClick={contracts.retry}>Tải lại</button></p>}
            <label className="block space-y-1 text-sm">Chọn hợp đồng
              <select className="w-full rounded-lg border border-line p-2" value={contractId}
                onChange={(event) => setParams(event.target.value ? { contractId: event.target.value } : {})}>
                <option value="">Chọn mã hợp đồng</option>
                {contracts.data?.filter((contract) => contract.contractStatus !== 'CANCELLED').map((contract) => (
                  <option key={contract.id} value={contract.id}>{contract.contractNumber} · {contract.vin}</option>
                ))}
              </select>
            </label>
            {workflow.loading && <p role="status">Đang tải tiến độ…</p>}
            {workflow.error && <p role="alert">{workflow.error.message} <button type="button" className="underline" onClick={workflow.retry}>Tải lại</button></p>}
            {workflow.data && <p role="status">{approvalStages[workflow.data.data.status] ?? workflow.data.data.status}</p>}
          </section>
      )}
    </div>
  );
}

export { AdminDirectorSectionPage };
