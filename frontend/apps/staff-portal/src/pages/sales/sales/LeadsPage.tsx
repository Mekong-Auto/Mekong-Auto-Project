import { useDeferredValue, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '@mekong/auth';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Database,
  FileText,
  MessageSquareText,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Users,
  Wifi,
} from 'lucide-react';
import { Badge, Button, Card, PageHeader, SearchInput, StatCard } from '@mekong/ui';
import { useLeadActivities, useCreateLeadActivity } from '../../../features/sales/hooks/use-lead-activities';
import { useLeads } from '../../../features/sales/hooks/use-leads';
import { demoLeadActivities } from '../../../features/sales/data/demo-lead-activities';
import { demoLeads } from '../../../features/sales/data/demo-leads';
import { SalesApiError } from '../../../features/sales/services/leads';
import type {
  CreateLeadActivityRequest,
  LeadActivityResponse,
  LeadActivityType,
  LeadListFilters,
  LeadPriority,
  LeadResponse,
  LeadSort,
  LeadSource,
  LeadStatus,
} from '../../../features/sales/types';

const INITIAL_FILTERS: LeadListFilters = {
  page: 1,
  pageSize: 50,
  q: '',
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

const STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: 'Mới',
  CONTACTED: 'Đang chăm sóc',
  TEST_DRIVEN: 'Đã lái thử',
  NEGOTIATING: 'Thương lượng',
  WON: 'Đã chốt',
  LOST: 'Đã thất bại',
};

const SOURCE_LABELS: Record<LeadSource, string> = {
  WEB_PORTAL: 'Cổng web',
  SHOWROOM_DIRECT: 'Showroom',
  HOTLINE: 'Hotline',
  FACEBOOK: 'Facebook',
  EVENT: 'Sự kiện',
  SHOWROOM: 'Showroom',
  WEBSITE: 'Website',
  PHONE: 'Điện thoại',
  REFERRAL: 'Giới thiệu',
  OTHER: 'Khác',
};

const STATUS_TONES: Record<LeadStatus, 'neutral' | 'brand' | 'success' | 'warn' | 'danger'> = {
  NEW: 'brand',
  CONTACTED: 'warn',
  TEST_DRIVEN: 'brand',
  NEGOTIATING: 'warn',
  WON: 'success',
  LOST: 'danger',
};

const TEMPERATURE_TONES = {
  HOT: 'danger',
  WARM: 'warn',
  COLD: 'neutral',
} as const;

const BOARD_COLUMNS: {
  id: string;
  title: string;
  description: string;
  statuses: LeadStatus[];
  tone: string;
}[] = [
  { id: 'new', title: 'Mới', description: 'Lead vừa tiếp nhận', statuses: ['NEW'], tone: 'border-t-sky-500' },
  {
    id: 'contacted',
    title: 'Đang chăm sóc',
    description: 'Đã bắt đầu tư vấn',
    statuses: ['CONTACTED'],
    tone: 'border-t-amber-500',
  },
  {
    id: 'considering',
    title: 'Đang cân nhắc',
    description: 'Lái thử hoặc thương lượng',
    statuses: ['TEST_DRIVEN', 'NEGOTIATING'],
    tone: 'border-t-violet-500',
  },
  {
    id: 'closed',
    title: 'Kết quả',
    description: 'Đã chốt hoặc không tiếp tục',
    statuses: ['WON', 'LOST'],
    tone: 'border-t-emerald-500',
  },
];

const SOURCE_OPTIONS: LeadSource[] = [
  'WEB_PORTAL',
  'SHOWROOM_DIRECT',
  'HOTLINE',
  'FACEBOOK',
  'EVENT',
  'SHOWROOM',
  'WEBSITE',
  'PHONE',
  'REFERRAL',
  'OTHER',
];
const PRIORITY_OPTIONS: LeadPriority[] = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

const ACTIVITY_OPTIONS: { value: LeadActivityType; label: string }[] = [
  { value: 'CALL', label: 'Gọi điện' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'MEETING', label: 'Gặp khách' },
  { value: 'CONSULTATION', label: 'Tư vấn' },
  { value: 'TEST_DRIVE', label: 'Lái thử' },
  { value: 'NOTE', label: 'Ghi chú' },
  { value: 'FOLLOW_UP', label: 'Theo dõi' },
];

function formatDate(value: string | null): string {
  if (!value) return 'Chưa lên lịch';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Ngày không hợp lệ';
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

function formatDateTime(value: string | null): string {
  if (!value) return 'Chưa có thời gian';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Thời gian không hợp lệ';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function toLocalDateTimeInput(value: Date): string {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function followUpLabel(value: string | null): { label: string; overdue: boolean } {
  if (!value) return { label: 'Chưa có lịch chăm sóc', overdue: false };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { label: 'Ngày không hợp lệ', overdue: false };
  const overdue = date.getTime() < Date.now();
  return { label: `${overdue ? 'Quá hạn' : 'Hẹn'} · ${formatDate(value)}`, overdue };
}

function filterDemoLeads(filters: LeadListFilters): { items: LeadResponse[]; total: number; totalPages: number } {
  const query = filters.q.trim().toLocaleLowerCase('vi');
  const matching = demoLeads.filter((lead) => {
    const matchesText =
      !query ||
      [lead.customer?.fullName, lead.customer?.phone]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(query);
    const matchesOverdue =
      !filters.overdue ||
      Boolean(lead.nextFollowUpDate && new Date(lead.nextFollowUpDate).getTime() < Date.now());
    return (
      matchesText &&
      (!filters.source || lead.source === filters.source) &&
      (!filters.priority || lead.priority === filters.priority) &&
      matchesOverdue
    );
  });
  const ordered = [...matching].sort((a, b) => {
    if (filters.sort === 'createdAt,asc') return a.createdAt.localeCompare(b.createdAt);
    if (filters.sort === 'nextFollowUpDate,asc') {
      return (a.nextFollowUpDate ?? '').localeCompare(b.nextFollowUpDate ?? '');
    }
    if (filters.sort === 'aiScore,desc') return Number(b.score ?? 0) - Number(a.score ?? 0);
    return b.createdAt.localeCompare(a.createdAt);
  });
  const totalPages = Math.ceil(ordered.length / filters.pageSize);
  const start = (filters.page - 1) * filters.pageSize;
  return { items: ordered.slice(start, start + filters.pageSize), total: ordered.length, totalPages };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof SalesApiError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

function LeadActivityPanel({
  lead,
  activities,
  loading,
  error,
  demoMode,
  canCreate,
  onRetry,
  onCreate,
  creating,
  createError,
}: {
  lead: LeadResponse | null;
  activities: LeadActivityResponse[];
  loading: boolean;
  error: string | null;
  demoMode: boolean;
  canCreate: boolean;
  onRetry: () => void;
  onCreate: (activity: CreateLeadActivityRequest, onSuccess: () => void) => void;
  creating: boolean;
  createError: string | null;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [activityType, setActivityType] = useState<LeadActivityType>('NOTE');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [nextActionAt, setNextActionAt] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!lead || !summary.trim()) return;
    const occurredAt = new Date();
    const nextActionDate = nextActionAt ? new Date(nextActionAt) : null;
    if (nextActionDate && (Number.isNaN(nextActionDate.getTime()) || nextActionDate <= occurredAt)) {
      setFormError('Lịch chăm sóc tiếp theo phải sau thời điểm ghi nhận.');
      return;
    }
    setFormError(null);
    onCreate(
      {
        activityType,
        summary: summary.trim(),
        ...(details.trim() ? { details: details.trim() } : {}),
        occurredAt: occurredAt.toISOString(),
        ...(nextActionDate ? { nextActionAt: nextActionDate.toISOString() } : {}),
      },
      () => {
        setSummary('');
        setDetails('');
        setNextActionAt('');
        setFormOpen(false);
      },
    );
  };

  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-line p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <CalendarClock size={16} />
            </span>
            <div>
              <h2 className="text-[14px] font-extrabold text-ink">Hoạt động</h2>
              <p className="text-[11px] text-muted">Nhật ký chăm sóc khách hàng</p>
            </div>
          </div>
        </div>
        {lead && !demoMode && canCreate ? (
          <Button size="sm" onClick={() => setFormOpen((open) => !open)}>
            <Plus size={14} /> Ghi nhận
          </Button>
        ) : null}
      </div>

      {lead ? (
        <div className="border-b border-line bg-slate-50/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <Users size={14} className="shrink-0 text-muted" />
            <p className="truncate text-[12px] font-bold text-ink">
              {lead.customer?.fullName ?? 'Chưa có thông tin khách hàng'}
            </p>
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 pl-[22px]">
            <span className="font-mono text-[10px] text-muted">{lead.leadCode}</span>
            {lead.customer?.phone ? (
              <a
                href={`tel:${lead.customer.phone.replace(/\s/g, '')}`}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:text-brand-900"
              >
                <Phone size={12} /> {lead.customer.phone}
              </a>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="border-b border-line px-4 py-5 text-center text-[12px] text-muted">
          Chọn một khách hàng để xem hoạt động.
        </div>
      )}

      {formOpen && lead && !demoMode && canCreate ? (
        <form onSubmit={handleSubmit} className="space-y-3 border-b border-line bg-brand-50/40 p-4">
          <label className="block text-[11px] font-bold text-ink">
            Loại hoạt động
            <select
              value={activityType}
              onChange={(event) => setActivityType(event.target.value as LeadActivityType)}
              className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[12px] font-medium outline-none focus:border-brand-500"
            >
              {ACTIVITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[11px] font-bold text-ink">
            Nội dung
            <input
              required
              maxLength={300}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="Ví dụ: Đã gọi tư vấn phiên bản xe"
              className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[12px] font-medium outline-none focus:border-brand-500"
            />
          </label>
          <label className="block text-[11px] font-bold text-ink">
            Ghi chú thêm
            <textarea
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              rows={2}
              className="mt-1 w-full resize-y rounded-lg border border-line bg-white px-2.5 py-2 text-[12px] font-medium outline-none focus:border-brand-500"
            />
          </label>
          <label className="block text-[11px] font-bold text-ink">
            Lịch chăm sóc tiếp theo <span className="font-normal text-muted">(không bắt buộc)</span>
            <input
              type="datetime-local"
              min={toLocalDateTimeInput(new Date())}
              value={nextActionAt}
              onChange={(event) => {
                setNextActionAt(event.target.value);
                setFormError(null);
              }}
              className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[12px] font-medium outline-none focus:border-brand-500"
            />
          </label>
          {formError ? <p className="text-[11px] text-red-700" role="alert">{formError}</p> : null}
          {createError ? <p className="text-[11px] text-red-700" role="alert">{createError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setFormOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" size="sm" disabled={creating || !summary.trim()}>
              {creating ? 'Đang lưu…' : 'Lưu hoạt động'}
            </Button>
          </div>
        </form>
      ) : null}

      <div className="max-h-[510px] space-y-3 overflow-y-auto p-4">
        {loading ? (
          <div className="flex min-h-32 items-center justify-center gap-2 text-[12px] text-muted" role="status">
            <span className="size-4 animate-spin rounded-full border-2 border-line border-t-brand-600" />
            Đang tải hoạt động…
          </div>
        ) : null}
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3" role="alert">
            <p className="text-[11.5px] font-semibold text-red-800">{error}</p>
            <Button className="mt-2" size="sm" variant="outline" onClick={onRetry}>
              Thử tải lại
            </Button>
          </div>
        ) : null}
        {!loading && !error && lead && activities.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line px-3 py-8 text-center">
            <MessageSquareText size={20} className="mx-auto text-muted" />
            <p className="mt-2 text-[12px] font-bold text-ink">Chưa có hoạt động</p>
            <p className="mt-1 text-[11px] text-muted">Ghi lại cuộc gọi, buổi tư vấn hoặc ghi chú đầu tiên.</p>
          </div>
        ) : null}
        {!loading && !error
          ? activities.map((activity) => (
              <article key={activity.id} className="relative border-l-2 border-brand-100 pb-1 pl-3">
                <span className="absolute -left-[5px] top-1 size-2 rounded-full bg-brand-500 ring-2 ring-white" />
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <Badge tone="neutral">
                    {ACTIVITY_OPTIONS.find((option) => option.value === activity.activityType)?.label ??
                      activity.activityType}
                  </Badge>
                  <time className="text-[10px] text-muted">
                    {formatDateTime(activity.occurredAt ?? activity.createdAt)}
                  </time>
                </div>
                <p className="mt-2 text-[12px] font-bold leading-relaxed text-ink">{activity.summary}</p>
                {activity.details ? (
                  <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-muted">{activity.details}</p>
                ) : null}
                {activity.outcome ? (
                  <p className="mt-1 text-[10.5px] font-medium text-emerald-700">Kết quả: {activity.outcome}</p>
                ) : null}
              </article>
            ))
          : null}
      </div>
      {demoMode ? (
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-[10.5px] text-amber-900">
          Hoạt động trong chế độ minh họa chỉ phục vụ xem thử.
        </div>
      ) : null}
    </Card>
  );
}

export function LeadsPage({ demoOnly = false }: { demoOnly?: boolean }) {
  const { user } = useAuth();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [demoMode, setDemoMode] = useState(demoOnly);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(filters.q);
  const requestFilters = { ...filters, q: deferredQuery };
  const leadsQuery = useLeads(requestFilters, !demoOnly && !demoMode);
  const demoResult = useMemo(() => filterDemoLeads(filters), [filters]);
  const rows = demoMode ? demoResult.items : (leadsQuery.data?.items ?? []);
  const total = demoMode ? demoResult.total : (leadsQuery.data?.meta.total ?? 0);
  const totalPages = demoMode ? demoResult.totalPages : (leadsQuery.data?.meta.totalPages ?? 0);
  const selectedLead = rows.find((lead) => lead.id === selectedLeadId) ?? rows[0] ?? null;
  const activityQuery = useLeadActivities(selectedLead?.id ?? null, !demoMode);
  const createActivityMutation = useCreateLeadActivity(demoMode ? null : selectedLead?.id ?? null);
  const activities = demoMode
    ? demoLeadActivities.filter((activity) => activity.leadId === selectedLead?.id)
    : (activityQuery.data?.items ?? []);

  const updateFilter = <K extends keyof LeadListFilters>(key: K, value: LeadListFilters[K]) => {
    setFilters((current) => ({ ...current, [key]: value, page: 1 }));
  };

  const requestError = leadsQuery.error;
  const errorMessage = getErrorMessage(requestError, 'Không thể tải dữ liệu khách tiềm năng.');
  const activityError = activityQuery.isError
    ? getErrorMessage(activityQuery.error, 'Không thể tải hoạt động của khách tiềm năng.')
    : null;
  const createActivityError = createActivityMutation.isError
    ? getErrorMessage(createActivityMutation.error, 'Không thể lưu hoạt động.')
    : null;
  const canCreateActivity =
    user?.roles.some((role) => role === 'CAR_SALES_STAFF' || role === 'SALES_MANAGER') ?? false;
  const pageHotLeads = rows.filter((lead) => lead.temperature === 'HOT').length;
  const pageFollowUps = rows.filter((lead) => lead.nextFollowUpDate !== null).length;

  const handleCreateActivity = (activity: CreateLeadActivityRequest, onSuccess: () => void) => {
    createActivityMutation.mutate(activity, { onSuccess });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Khách tiềm năng"
        sub="Theo dõi tiến độ tư vấn và lịch sử chăm sóc khách hàng trên cùng một bảng."
        actions={
          <>
            <Badge tone={demoMode ? 'warn' : leadsQuery.isSuccess ? 'success' : 'neutral'}>
              {demoMode ? (
                <>
                  <Database size={12} /> DỮ LIỆU MINH HỌA
                </>
              ) : leadsQuery.isSuccess ? (
                <>
                  <Wifi size={12} /> SALES API
                </>
              ) : (
                'CHƯA KẾT NỐI'
              )}
            </Badge>
            {!demoOnly ? (
              <Button variant="outline" onClick={() => setDemoMode((current) => !current)} aria-pressed={demoMode}>
                {demoMode ? 'Quay lại Sales API' : 'Xem dữ liệu minh họa'}
              </Button>
            ) : null}
            {!demoMode && !demoOnly ? (
              <Button variant="outline" onClick={() => void leadsQuery.refetch()} disabled={leadsQuery.isFetching}>
                <RefreshCw size={14} className={leadsQuery.isFetching ? 'animate-spin' : undefined} />
                Làm mới
              </Button>
            ) : null}
          </>
        }
      />

      {demoMode ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          <Database size={15} className="mt-0.5 shrink-0" />
          <p>
            Đang xem dữ liệu minh họa tĩnh. Các bản ghi này không đến từ Backend và mọi thay đổi không được lưu.
          </p>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Khách tiềm năng" value={total} hint="theo bộ lọc hiện tại" icon={<Search size={15} />} tone="brand" />
        <StatCard label="Khách nóng" value={pageHotLeads} hint="trong trang đang xem" tone="danger" />
        <StatCard label="Có lịch chăm sóc" value={pageFollowUps} hint="trong trang đang xem" tone="warn" />
        <StatCard
          label="Đang hiển thị"
          value={rows.length}
          hint={totalPages ? `Trang ${filters.page}/${totalPages}` : 'Chưa có trang dữ liệu'}
          tone="success"
        />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-extrabold text-ink">Bảng theo dõi khách tiềm năng</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Chọn một khách để xem lịch sử hoạt động; các cột gom nhóm trạng thái backend.
              </p>
            </div>
            <span className="text-[11px] font-semibold text-muted">{total} kết quả</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={filters.q}
              onChange={(value) => updateFilter('q', value)}
              placeholder="Tìm tên hoặc số điện thoại…"
              className="w-full sm:w-72"
            />
            <select
              aria-label="Lọc theo nguồn"
              value={filters.source}
              onChange={(event) => updateFilter('source', event.target.value as LeadSource | '')}
              className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
            >
              <option value="">Tất cả nguồn</option>
              {SOURCE_OPTIONS.map((source) => (
                <option key={source} value={source}>
                  {SOURCE_LABELS[source]}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc theo mức ưu tiên"
              value={filters.priority}
              onChange={(event) => updateFilter('priority', event.target.value as LeadPriority | '')}
              className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
            >
              <option value="">Mọi mức ưu tiên</option>
              {PRIORITY_OPTIONS.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>
            <select
              aria-label="Sắp xếp danh sách"
              value={filters.sort}
              onChange={(event) => updateFilter('sort', event.target.value as LeadSort)}
              className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
            >
              <option value="createdAt,desc">Mới nhất</option>
              <option value="createdAt,asc">Cũ nhất</option>
              <option value="nextFollowUpDate,asc">Lịch chăm sóc gần nhất</option>
              <option value="aiScore,desc">Điểm AI cao nhất</option>
            </select>
            <label className="flex h-10 items-center gap-2 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink">
              <input
                type="checkbox"
                checked={filters.overdue}
                onChange={(event) => updateFilter('overdue', event.target.checked)}
                className="accent-brand-600"
              />
              Quá hạn chăm sóc
            </label>
          </div>
        </div>

        {!demoMode && leadsQuery.isPending ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-muted" role="status">
            <span className="size-8 animate-spin rounded-full border-2 border-line border-t-brand-600" />
            <p className="text-[12px] font-semibold">Đang tải khách tiềm năng từ Sales API…</p>
          </div>
        ) : null}

        {!demoMode && leadsQuery.isError ? (
          <div className="m-4 flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
            <div className="flex items-start gap-2 text-red-800">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-[12.5px] font-extrabold">Không tải được dữ liệu Sales</p>
                <p className="mt-1 text-[12px] leading-relaxed">{errorMessage}</p>
                {requestError instanceof SalesApiError && requestError.status === 401 ? (
                  <p className="mt-1 text-[11.5px] text-red-700">
                    Cần đăng nhập bằng tài khoản Sales có quyền LEAD_VIEW; phiên Staff Portal hiện tại là phiên demo.
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => void leadsQuery.refetch()}>
                Thử kết nối lại
              </Button>
              <Button variant="outline" size="sm" onClick={() => setDemoMode(true)}>
                Xem dữ liệu minh họa
              </Button>
            </div>
          </div>
        ) : null}

        {demoMode || leadsQuery.isSuccess ? (
          <>
            <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <div className="min-w-0 overflow-x-auto pb-2">
                <div className="grid min-w-[820px] grid-cols-4 gap-3">
                  {BOARD_COLUMNS.map((column) => {
                    const columnLeads = rows.filter((lead) => column.statuses.includes(lead.status));
                    return (
                      <section
                        key={column.id}
                        aria-label={`${column.title}, ${columnLeads.length} khách`}
                        className={`flex min-h-[420px] min-w-0 flex-col rounded-xl border border-line border-t-[3px] bg-slate-50/70 ${column.tone}`}
                      >
                        <div className="flex items-start justify-between gap-2 px-3 pb-3 pt-3">
                          <div>
                            <h3 className="text-[12px] font-extrabold text-ink">{column.title}</h3>
                            <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{column.description}</p>
                          </div>
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-ink shadow-sm">
                            {columnLeads.length}
                          </span>
                        </div>
                        <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
                          {columnLeads.map((lead) => {
                            const isSelected = selectedLead?.id === lead.id;
                            const followUp = followUpLabel(lead.nextFollowUpDate);
                            return (
                              <button
                                key={lead.id}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => setSelectedLeadId(lead.id)}
                                className={`w-full rounded-xl border bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow ${
                                  isSelected ? 'border-brand-500 ring-2 ring-brand-100' : 'border-line'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="line-clamp-2 text-[12px] font-extrabold leading-snug text-ink">
                                    {lead.customer?.fullName ?? 'Chưa có thông tin khách'}
                                  </p>
                                  {lead.temperature === 'HOT' ? (
                                    <Badge tone={TEMPERATURE_TONES[lead.temperature]}>{lead.temperature}</Badge>
                                  ) : null}
                                </div>
                                <p className="mt-1 truncate text-[10.5px] text-muted">
                                  {lead.customer?.phone ?? 'Chưa có số điện thoại'}
                                </p>
                                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                  <Badge tone={STATUS_TONES[lead.status]}>{STATUS_LABELS[lead.status]}</Badge>
                                  <Badge tone="neutral">{SOURCE_LABELS[lead.source] ?? lead.source}</Badge>
                                </div>
                                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2">
                                  <span className="truncate font-mono text-[9.5px] text-muted">{lead.leadCode}</span>
                                  <span className="shrink-0 text-[10px] font-semibold text-ink">
                                    Điểm {lead.score ?? '—'}
                                  </span>
                                </div>
                                <p className={`mt-2 flex items-center gap-1 text-[10px] ${followUp.overdue ? 'font-bold text-red-700' : 'text-muted'}`}>
                                  <CalendarClock size={11} />
                                  {followUp.label}
                                </p>
                                {lead.status === 'LOST' && lead.lostReason ? (
                                  <p className="mt-1 line-clamp-2 text-[10px] text-red-700">
                                    Lý do: {lead.lostReason}
                                  </p>
                                ) : null}
                              </button>
                            );
                          })}
                          {columnLeads.length === 0 ? (
                            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-line bg-white/70 px-2 text-center text-[10.5px] text-muted">
                              Chưa có khách hàng ở giai đoạn này
                            </div>
                          ) : null}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>

              <LeadActivityPanel
                key={`${selectedLead?.id ?? 'none'}-${demoMode}`}
                lead={selectedLead}
                activities={activities}
                loading={!demoMode && activityQuery.isPending}
                error={demoMode ? null : activityError}
                demoMode={demoMode}
                canCreate={canCreateActivity}
                onRetry={() => void activityQuery.refetch()}
                onCreate={handleCreateActivity}
                creating={createActivityMutation.isPending}
                createError={demoMode ? null : createActivityError}
              />
            </div>

            {total === 0 ? (
              <div className="border-t border-line px-4 py-10 text-center">
                <FileText size={22} className="mx-auto text-muted" />
                <p className="mt-2 text-[13px] font-bold text-ink">Không tìm thấy khách hàng phù hợp</p>
                <p className="mt-1 text-[12px] text-muted">Thử đổi từ khóa hoặc bộ lọc đang chọn.</p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <label className="flex items-center gap-2 text-[11.5px] font-semibold text-muted">
                Số khách mỗi trang
                <select
                  aria-label="Số khách mỗi trang"
                  value={filters.pageSize}
                  onChange={(event) => updateFilter('pageSize', Number(event.target.value))}
                  className="h-8 rounded-lg border border-line bg-white px-2 text-ink"
                >
                  {[20, 50, 100].map((pageSize) => (
                    <option key={pageSize} value={pageSize}>
                      {pageSize}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11.5px] text-muted">
                  {total === 0
                    ? '0 kết quả'
                    : `${(filters.page - 1) * filters.pageSize + 1}–${Math.min(filters.page * filters.pageSize, total)} / ${total}`}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filters.page <= 1}
                  onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}
                >
                  <ArrowDown size={13} className="rotate-90" /> Trước
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!totalPages || filters.page >= totalPages}
                  onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}
                >
                  Sau <ArrowUp size={13} className="rotate-90" />
                </Button>
              </div>
            </div>
          </>
        ) : null}
      </Card>
    </div>
  );
}
