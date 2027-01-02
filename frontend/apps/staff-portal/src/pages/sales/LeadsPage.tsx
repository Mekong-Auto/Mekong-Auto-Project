import { DropdownSelect } from '../../shared/components/dropdown-select';
import { useCallback, useDeferredValue, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '@mekong/auth';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  FileText,
  MessageSquareText,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Badge, Button, Card, PageHeader, SearchInput, StatCard } from '@mekong/ui';
import { DatePicker } from '../../shared/components/date-picker';
import {
  useLeadActivities,
  useCreateLeadActivity,
} from '@mekong/sales/features/hooks/use-lead-activities';
import {
  useCreateLead,
  useLead,
  useLeadMetrics,
  usePatchLead,
  useLeads,
  useUpdateLeadStatus,
} from '@mekong/sales/features/hooks/use-leads';
import { demoLeadActivities } from '@mekong/sales/features/data/demo-lead-activities';
import { demoLeads } from '@mekong/sales/features/data/demo-leads';
import { resolveLeadAiDisplay } from '@mekong/sales/features/lib/ai-scoring';
import { SalesApiError } from '@mekong/sales/features/services/leads';
import { LeadCreateDialog, type LeadCreateValues, type LeadUpdateValues } from '@mekong/sales/pages/LeadCreateDialog';
import { LeadWorkflowPanel } from './LeadWorkflowPanel';
import type {
  CreateLeadRequest,
  CreateLeadActivityRequest,
  LeadActivityResponse,
  LeadActivityType,
  LeadListFilters,
  LeadPriority,
  LeadResponse,
  LeadSort,
  LeadSource,
  LeadStatus,
} from '@mekong/sales/features/types';

const INITIAL_FILTERS: LeadListFilters = {
  page: 1,
  pageSize: 10,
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
  WON: 'Thành công',
  LOST: 'Không tiềm năng',
};

const SOURCE_LABELS: Record<LeadSource, string> = {
  WEB_PORTAL: 'Cổng web',
  SHOWROOM_DIRECT: 'Showroom trực tiếp',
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

const NEXT_LEAD_STATUS: Partial<Record<LeadStatus, LeadStatus>> = {
  NEW: 'CONTACTED',
  CONTACTED: 'TEST_DRIVEN',
  TEST_DRIVEN: 'NEGOTIATING',
};

const NEXT_STATUS_ACTION: Partial<Record<LeadStatus, string>> = {
  NEW: 'Bắt đầu chăm sóc',
  CONTACTED: 'Đánh dấu đã lái thử',
  TEST_DRIVEN: 'Bắt đầu thương lượng',
};

const LOST_REASON_OPTIONS = [
  { value: 'NO_NEED', label: 'Khách không còn nhu cầu' },
  { value: 'OTHER_DEALER', label: 'Khách chọn đại lý khác' },
  { value: 'BUDGET', label: 'Không phù hợp ngân sách' },
  { value: 'UNREACHABLE', label: 'Không liên hệ được sau quy trình theo dõi' },
  { value: 'OTHER', label: 'Lý do khác' },
] as const;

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
  {
    id: 'new',
    title: 'Mới',
    description: 'Lead vừa tiếp nhận',
    statuses: ['NEW'],
    tone: 'border-t-sky-500',
  },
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
    title: 'Kết quả Sales',
    description: 'Thành công theo hợp đồng hoặc thất bại',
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
const PRIORITY_LABELS: Record<LeadPriority, string> = {
  LOW: 'Thấp',
  NORMAL: 'Bình thường',
  HIGH: 'Cao',
  URGENT: 'Khẩn cấp',
};

const ACTIVITY_OPTIONS: { value: LeadActivityType; label: string }[] = [
  { value: 'CALL', label: 'Gọi điện' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'MEETING', label: 'Gặp khách' },
  { value: 'CONSULTATION', label: 'Tư vấn' },
  { value: 'TEST_DRIVE', label: 'Lái thử' },
  { value: 'NOTE', label: 'Ghi chú' },
  { value: 'FOLLOW_UP', label: 'Theo dõi' },
];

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

function formatCurrency(value: number | string | null): string {
  if (value === null) return 'Chưa cập nhật';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Chưa cập nhật';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

function toLocalDateTimeInput(value: Date): string {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function followUpLabel(value: string | null): { label: string; overdue: boolean } {
  if (!value) return { label: 'Chưa có lịch chăm sóc', overdue: false };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { label: 'Ngày không hợp lệ', overdue: false };
  const overdue = date.getTime() < Date.now();
  return { label: `${overdue ? 'Quá hạn' : 'Hẹn'} · ${formatDateTime(value)}`, overdue };
}

function isFollowUpToday(value: string | null): boolean {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toDateString() === new Date().toDateString();
}

function filterDemoLeads(
  filters: LeadListFilters,
  records: LeadResponse[],
): { items: LeadResponse[]; matching: LeadResponse[]; total: number; totalPages: number } {
  const query = filters.q.trim().toLocaleLowerCase('vi');
  const matching = records.filter((lead) => {
    const matchesText =
      !query ||
      [lead.customer?.fullName ?? lead.contactFullName, lead.customer?.phone ?? lead.contactPhone]
        .join(' ')
        .toLocaleLowerCase('vi')
        .includes(query);
    const matchesOverdue =
      !filters.overdue ||
      Boolean(lead.nextFollowUpDate && new Date(lead.nextFollowUpDate).getTime() < Date.now());
    return (
      matchesText &&
      (!filters.status || lead.status === filters.status) &&
      (!filters.source || lead.source === filters.source) &&
      (!filters.priority || lead.priority === filters.priority) &&
      matchesOverdue
    );
  });
  const ordered = [...matching].sort((a, b) => {
    if (filters.sort === 'createdAt,asc') return a.createdAt.localeCompare(b.createdAt);
    if (filters.sort === 'nextFollowUpDate,asc') {
      const timeA = a.nextFollowUpDate ? Date.parse(a.nextFollowUpDate) : Number.POSITIVE_INFINITY;
      const timeB = b.nextFollowUpDate ? Date.parse(b.nextFollowUpDate) : Number.POSITIVE_INFINITY;
      const validTimeA = Number.isNaN(timeA) ? Number.POSITIVE_INFINITY : timeA;
      const validTimeB = Number.isNaN(timeB) ? Number.POSITIVE_INFINITY : timeB;
      return validTimeA === validTimeB ? 0 : validTimeA < validTimeB ? -1 : 1;
    }
    if (filters.sort === 'aiScore,desc') return Number(b.score ?? 0) - Number(a.score ?? 0);
    return b.createdAt.localeCompare(a.createdAt);
  });
  const totalPages = Math.ceil(ordered.length / filters.pageSize);
  const start = (filters.page - 1) * filters.pageSize;
  return {
    items: ordered.slice(start, start + filters.pageSize),
    matching: ordered,
    total: ordered.length,
    totalPages,
  };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof SalesApiError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

type ActivityCommand = { id: number; type: LeadActivityType } | null;

function LeadActivityPanel({
  lead,
  activities,
  loading,
  error,
  demoMode,
  canCreate,
  canChangeStatus,
  activityCommand,
  onActivityCommandHandled,
  onRetry,
  onCreate,
  onAdvanceStatus,
  onMarkLost,
  creating,
  statusSaving,
  statusError,
  createError,
}: {
  lead: LeadResponse | null;
  activities: LeadActivityResponse[];
  loading: boolean;
  error: string | null;
  demoMode: boolean;
  canCreate: boolean;
  canChangeStatus: boolean;
  activityCommand: ActivityCommand;
  onActivityCommandHandled: (id: number) => void;
  onRetry: () => void;
  onCreate: (activity: CreateLeadActivityRequest, onSuccess: () => void) => void;
  onAdvanceStatus: () => void;
  onMarkLost: (reason: string, onSuccess: () => void) => void;
  creating: boolean;
  statusSaving: boolean;
  statusError: string | null;
  createError: string | null;
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [activityType, setActivityType] = useState<LeadActivityType>('NOTE');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [outcome, setOutcome] = useState('');
  const [nextActionAt, setNextActionAt] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [lostFormOpen, setLostFormOpen] = useState(false);
  const [lostReasonCode, setLostReasonCode] = useState('');
  const [lostReasonDetails, setLostReasonDetails] = useState('');

  const openActivityForm = useCallback((type: LeadActivityType) => {
    setActivityType(type);
    setSummary('');
    setDetails('');
    setOutcome('');
    setNextActionAt('');
    setFormError(null);
    setFormOpen(true);
  }, []);

  useEffect(() => {
    if (!activityCommand || !lead || demoMode || !canCreate) return;
    openActivityForm(activityCommand.type);
    onActivityCommandHandled(activityCommand.id);
  }, [activityCommand, canCreate, demoMode, lead, onActivityCommandHandled, openActivityForm]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!lead || !summary.trim()) return;
    const occurredAt = new Date();
    const nextActionDate = nextActionAt ? new Date(nextActionAt) : null;
    if (activityType === 'FOLLOW_UP' && !nextActionDate) {
      setFormError('Chọn ngày giờ để lưu lịch chăm sóc.');
      return;
    }
    if (
      nextActionDate &&
      (Number.isNaN(nextActionDate.getTime()) || nextActionDate <= occurredAt)
    ) {
      setFormError('Lịch chăm sóc tiếp theo phải sau thời điểm ghi nhận.');
      return;
    }
    setFormError(null);
    onCreate(
      {
        activityType,
        summary: summary.trim(),
        ...(details.trim() ? { details: details.trim() } : {}),
        ...(outcome.trim() ? { outcome: outcome.trim() } : {}),
        occurredAt: occurredAt.toISOString(),
        ...(nextActionDate ? { nextActionAt: nextActionDate.toISOString() } : {}),
      },
      () => {
        setSummary('');
        setDetails('');
        setOutcome('');
        setNextActionAt('');
        setFormOpen(false);
      },
    );
  };

  return (
    <Card className="min-w-0 overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-line p-4">
        <div className="flex items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <CalendarClock size={16} />
          </span>
          <h2 className="text-[14px] font-extrabold text-ink">Hoạt động gần đây</h2>
        </div>
        {lead && !demoMode && canCreate ? (
          <Button
            size="sm"
            onClick={() => {
              if (formOpen) setFormOpen(false);
              else openActivityForm('CONSULTATION');
            }}
          >
            <Plus size={14} /> Ghi hoạt động
          </Button>
        ) : null}
      </div>

      {lead ? (
        <div className="space-y-3 border-b border-line p-4">
          <h3 className="text-[11px] font-extrabold tracking-wide text-ink uppercase">
            Tóm tắt nhu cầu
          </h3>
          <div className="grid grid-cols-2 gap-2 text-[10.5px]">
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              <span className="block text-muted">Dòng xe quan tâm</span>
              <span className="mt-0.5 block font-bold text-ink">
                {lead.interestedModelId === null
                  ? 'Chưa chọn'
                  : `Mã dòng xe #${lead.interestedModelId}`}
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              <span className="block text-muted">Ngân sách</span>
              <span className="mt-0.5 block font-bold text-ink">
                {lead.budgetMin === null && lead.budgetMax === null
                  ? 'Chưa cập nhật'
                  : `${formatCurrency(lead.budgetMin)} – ${formatCurrency(lead.budgetMax)}`}
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              <span className="block text-muted">Nguồn khách</span>
              <span className="mt-0.5 block truncate font-bold text-ink">
                {SOURCE_LABELS[lead.source] ?? lead.source}
              </span>
            </div>
            <div className="rounded-lg bg-slate-50 px-2.5 py-2">
              <span className="block text-muted">Lịch chăm sóc</span>
              <span
                className={`mt-0.5 block font-bold ${followUpLabel(lead.nextFollowUpDate).overdue ? 'text-red-700' : 'text-ink'}`}
              >
                {lead.nextFollowUpDate ? formatDateTime(lead.nextFollowUpDate) : 'Chưa lên lịch'}
              </span>
            </div>
          </div>
          {canChangeStatus && !['WON', 'LOST'].includes(lead.status) ? (
            <div>
              {lead.status === 'NEGOTIATING' ? (
                <p className="mb-2 rounded-lg bg-emerald-50 px-3 py-2 text-[10.5px] leading-relaxed text-emerald-800">
                  Thành công được ghi nhận tự động sau khi hợp đồng được ký và tiền đặt cọc được xác
                  nhận.
                </p>
              ) : null}
              {NEXT_LEAD_STATUS[lead.status] ? (
                <Button
                  size="sm"
                  className="mb-2 w-full"
                  onClick={onAdvanceStatus}
                  disabled={statusSaving}
                >
                  {statusSaving ? 'Đang cập nhật…' : NEXT_STATUS_ACTION[lead.status]}
                </Button>
              ) : null}
              {!lostFormOpen ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={() => setLostFormOpen(true)}
                >
                  Đánh dấu không tiềm năng
                </Button>
              ) : (
                <form
                  className="space-y-2 rounded-xl border border-red-200 bg-red-50/70 p-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const selectedReason = LOST_REASON_OPTIONS.find(
                      (option) => option.value === lostReasonCode,
                    );
                    const reason =
                      lostReasonCode === 'OTHER'
                        ? `Khác: ${lostReasonDetails.trim()}`
                        : (selectedReason?.label ?? '');
                    if (reason && (lostReasonCode !== 'OTHER' || lostReasonDetails.trim())) {
                      onMarkLost(reason, () => {
                        setLostFormOpen(false);
                        setLostReasonCode('');
                        setLostReasonDetails('');
                      });
                    }
                  }}
                >
                  <label className="block text-[10.5px] font-bold text-ink">
                    Lý do không tiếp tục <span className="text-red-600">*</span>
                    <DropdownSelect
                      required
                      value={lostReasonCode}
                      onChange={(event) => setLostReasonCode(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-line bg-white px-2.5 py-2 text-[11px] font-medium outline-none focus:border-red-400"
                    >
                      <option value="">Chọn lý do</option>
                      {LOST_REASON_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </DropdownSelect>
                  </label>
                  {lostReasonCode === 'OTHER' ? (
                    <label className="block text-[10.5px] font-bold text-ink">
                      Mô tả lý do khác <span className="text-red-600">*</span>
                      <textarea
                        required
                        maxLength={450}
                        rows={2}
                        value={lostReasonDetails}
                        onChange={(event) => setLostReasonDetails(event.target.value)}
                        className="mt-1 w-full rounded-lg border border-line bg-white px-2.5 py-2 text-[11px] font-medium outline-none focus:border-red-400"
                      />
                    </label>
                  ) : null}
                  <p className="text-[10px] leading-relaxed text-muted">
                    Khách hoãn mua chưa xác định thời gian? Giữ Lead ở giai đoạn hiện tại và đặt
                    lịch chăm sóc, không đóng thất bại.
                  </p>
                  {statusError ? (
                    <p className="text-[10.5px] text-red-700" role="alert">
                      {statusError}
                    </p>
                  ) : null}
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setLostFormOpen(false)}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        statusSaving ||
                        !lostReasonCode ||
                        (lostReasonCode === 'OTHER' && !lostReasonDetails.trim())
                      }
                    >
                      {statusSaving ? 'Đang lưu…' : 'Xác nhận'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {formOpen && lead && !demoMode && canCreate ? (
        <form onSubmit={handleSubmit} className="space-y-3 border-b border-line bg-brand-50/40 p-4">
          <label className="block text-[11px] font-bold text-ink">
            Loại hoạt động
            <DropdownSelect
              value={activityType}
              onChange={(event) => setActivityType(event.target.value as LeadActivityType)}
              className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[12px] font-medium outline-none focus:border-brand-500"
            >
              {ACTIVITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </DropdownSelect>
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
            Lịch chăm sóc tiếp theo{' '}
            {activityType === 'FOLLOW_UP' ? (
              <span className="text-red-600">*</span>
            ) : (
              <span className="font-normal text-muted">(không bắt buộc)</span>
            )}
            <DatePicker
              mode="datetime"
              min={toLocalDateTimeInput(new Date())}
              value={nextActionAt}
              onChange={(value) => {
                setNextActionAt(value);
                setFormError(null);
              }}
              required={activityType === 'FOLLOW_UP'}
              ariaLabel="Lịch chăm sóc tiếp theo"
              className="mt-1"
            />
          </label>
          <label className="block text-[11px] font-bold text-ink">
            Kết quả <span className="font-normal text-muted">(không bắt buộc)</span>
            <input
              maxLength={300}
              value={outcome}
              onChange={(event) => setOutcome(event.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[12px] font-medium outline-none focus:border-brand-500"
              placeholder="Ví dụ: Khách hẹn phản hồi sau khi xem báo giá"
            />
          </label>
          {formError ? (
            <p className="text-[11px] text-red-700" role="alert">
              {formError}
            </p>
          ) : null}
          {createError ? (
            <p className="text-[11px] text-red-700" role="alert">
              {createError}
            </p>
          ) : null}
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
          <div
            className="flex min-h-32 items-center justify-center gap-2 text-[12px] text-muted"
            role="status"
          >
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
            <p className="mt-1 text-[11px] text-muted">
              Ghi lại cuộc gọi, buổi tư vấn hoặc ghi chú đầu tiên.
            </p>
          </div>
        ) : null}
        {!loading && !error
          ? activities.map((activity) => (
              <article key={activity.id} className="relative border-l-2 border-brand-100 pb-1 pl-3">
                <span className="absolute -left-[5px] top-1 size-2 rounded-full bg-brand-500 ring-2 ring-white" />
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <Badge tone="neutral">
                    {ACTIVITY_OPTIONS.find((option) => option.value === activity.activityType)
                      ?.label ?? activity.activityType}
                  </Badge>
                  <div className="text-right">
                    <time className="block text-[10px] text-muted">
                      {formatDateTime(activity.occurredAt ?? activity.createdAt)}
                    </time>
                    <span
                      className="mt-0.5 block text-[9px] text-muted"
                      title={`Mã nhân viên: ${activity.createdBy}`}
                    >
                      NV · {activity.createdBy.slice(0, 8)}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-[12px] font-bold leading-relaxed text-ink">
                  {activity.summary}
                </p>
                {activity.details ? (
                  <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-muted">
                    {activity.details}
                  </p>
                ) : null}
                {activity.outcome ? (
                  <p className="mt-1 text-[10.5px] font-medium text-emerald-700">
                    Kết quả: {activity.outcome}
                  </p>
                ) : null}
              </article>
            ))
          : null}
      </div>
    </Card>
  );
}

export function LeadsPage({ demoOnly = false }: { demoOnly?: boolean }) {
  const { session, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedLeadId = searchParams.get('leadId');
  const [filters, setFilters] = useState(() => ({
    ...INITIAL_FILTERS,
    ...(searchParams.get('customerId')
      ? { customerId: searchParams.get('customerId') ?? undefined }
      : {}),
  }));
  const demoMode = demoOnly;
  const [demoRecords, setDemoRecords] = useState(demoLeads);
  const [followUpToday, setFollowUpToday] = useState(false);
  const [activityCommand, setActivityCommand] = useState<ActivityCommand>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogLeadId, setEditDialogLeadId] = useState<string | null>(null);
  const [editingLeadSnapshot, setEditingLeadSnapshot] = useState<LeadResponse | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState(linkedLeadId);
  const [createdLeadFallback, setCreatedLeadFallback] = useState<LeadResponse | null>(null);
  const deferredQuery = useDeferredValue(filters.q);
  const requestFilters = { ...filters, q: deferredQuery };
  const leadsQuery = useLeads(requestFilters, !demoMode);
  const leadMetricsQuery = useLeadMetrics(requestFilters, !demoMode);
  const demoResult = useMemo(() => filterDemoLeads(filters, demoRecords), [filters, demoRecords]);
  const allMetricLeads = demoMode ? demoResult.matching : (leadMetricsQuery.data?.items ?? []);
  const metricLeads = followUpToday
    ? allMetricLeads.filter((lead) => isFollowUpToday(lead.nextFollowUpDate))
    : allMetricLeads;
  const pageRows = followUpToday
    ? metricLeads.slice((filters.page - 1) * filters.pageSize, filters.page * filters.pageSize)
    : demoMode
      ? demoResult.items
      : (leadsQuery.data?.items ?? []);
  const hasLeadFilters = Boolean(
    filters.customerId ||
    filters.status ||
    filters.source ||
    filters.priority ||
    filters.overdue ||
    filters.q.trim(),
  );
  const showCreatedLeadFallback = Boolean(
    !demoMode &&
    createdLeadFallback &&
    filters.page === 1 &&
    !hasLeadFilters &&
    !followUpToday &&
    !pageRows.some((lead) => lead.id === createdLeadFallback.id),
  );
  const rows =
    showCreatedLeadFallback && createdLeadFallback
      ? [createdLeadFallback, ...pageRows].slice(0, filters.pageSize)
      : pageRows;
  const total = followUpToday
    ? metricLeads.length
    : demoMode
      ? demoResult.total
      : (leadsQuery.data?.meta.total ?? 0) + (showCreatedLeadFallback ? 1 : 0);
  const totalPages = followUpToday
    ? Math.ceil(metricLeads.length / filters.pageSize)
    : demoMode
      ? demoResult.totalPages
      : showCreatedLeadFallback
        ? Math.ceil(total / filters.pageSize)
        : (leadsQuery.data?.meta.totalPages ?? 0);
  const selectedRow = rows.find((lead) => lead.id === selectedLeadId);
  const linkedSelection = selectedLeadId !== null && selectedLeadId === linkedLeadId;
  const leadDetailQuery = useLead(selectedRow?.id ?? (linkedSelection ? linkedLeadId : null), !demoMode);
  const linkedLead = demoMode ? demoRecords.find((lead) => lead.id === linkedLeadId) : leadDetailQuery.data;
  const selectedLead = selectedRow ?? (linkedSelection ? linkedLead : undefined) ?? null;
  const leadDetail = demoMode ? selectedLead : (leadDetailQuery.data ?? selectedLead);
  const activityQuery = useLeadActivities(selectedLead?.id ?? null, !demoMode);
  const createActivityMutation = useCreateLeadActivity(
    demoMode ? null : (selectedLead?.id ?? null),
  );
  const createLeadMutation = useCreateLead();
  const patchLeadMutation = usePatchLead(demoMode ? null : editDialogLeadId);
  const updateStatusMutation = useUpdateLeadStatus(demoMode ? null : (selectedLead?.id ?? null));
  useEffect(() => {
    if (
      createdLeadFallback &&
      leadsQuery.data?.items.some((lead) => lead.id === createdLeadFallback.id)
    ) {
      setCreatedLeadFallback(null);
    }
  }, [createdLeadFallback, leadsQuery.data?.items]);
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
  const canCreateActivity = user?.roles.includes('CAR_SALES_STAFF') ?? false;
  const canViewCustomer =
    demoMode ||
    (user
      ? user.permissions.includes('LEAD_VIEW') &&
        user.roles.some(
          (role) =>
            role === 'CAR_SALES_STAFF' || role === 'SALES_MANAGER' || role === 'GENERAL_MANAGER',
        )
      : false);
  const canCreateLead = demoMode || user?.roles.includes('CAR_SALES_STAFF') === true;
  const pageHotLeads = allMetricLeads.filter(
    (lead) => resolveLeadAiDisplay(lead).temperature === 'HOT',
  ).length;
  const overdueFollowUps = allMetricLeads.filter((lead) => {
    if (!lead.nextFollowUpDate || lead.status === 'WON' || lead.status === 'LOST') return false;
    return new Date(lead.nextFollowUpDate).getTime() < Date.now();
  }).length;
  const followUpsToHandle = allMetricLeads.filter((lead) => {
    if (!lead.nextFollowUpDate || lead.status === 'WON' || lead.status === 'LOST') return false;
    return (
      new Date(lead.nextFollowUpDate).getTime() < Date.now() ||
      isFollowUpToday(lead.nextFollowUpDate)
    );
  }).length;
  const negotiatingLeads = allMetricLeads.filter((lead) => lead.status === 'NEGOTIATING').length;
  const metricsLoading = !demoMode && leadMetricsQuery.isPending;
  const metricValue = (value: number) =>
    metricsLoading ? '…' : leadMetricsQuery.isError && !demoMode ? '—' : value;
  const statusError = updateStatusMutation.error
    ? getErrorMessage(updateStatusMutation.error, 'Không thể cập nhật trạng thái Lead.')
    : null;

  const handleCreateActivity = (activity: CreateLeadActivityRequest, onSuccess: () => void) => {
    createActivityMutation.mutate(activity, { onSuccess });
  };

  const handleCreateLead = async (values: LeadCreateValues) => {
    if (demoMode) {
      const now = new Date().toISOString();
      const leadId = `demo-lead-${Date.now()}`;
      const lead: LeadResponse = {
        id: leadId,
        customerId: null,
        customer: null,
        assignedSalesStaffId: null,
        interestedModelId: values.interestedModelId,
        source: values.source,
        status: 'NEW',
        score: 0,
        temperature: 'COLD',
        aiScoringStatus: 'NOT_SCORED',
        lastContactDate: null,
        nextFollowUpDate: null,
        createdAt: now,
        updatedAt: now,
        leadCode: `DEMO-LEAD-${String(demoRecords.length + 1201).padStart(4, '0')}`,
        budgetMin: values.budgetMin,
        budgetMax: values.budgetMax,
        priority: values.priority,
        lostReason: null,
        createdBy: user?.id ?? 'demo-user',
        customerConvertedAt: null,
        customerConvertedBy: null,
        contactFullName: values.fullName.trim(),
        contactPhone: values.phone.replace(/\s/g, ''),
        contactEmail: values.email.trim(),
        contactAddress: values.address.trim(),
      };
      setDemoRecords((current) => [lead, ...current]);
      setSelectedLeadId(lead.id);
      setFollowUpToday(false);
      setFilters({ ...INITIAL_FILTERS, sort: 'createdAt,desc' });
      setSearchParams(
        (current) => {
          current.delete('customerId');
          return current;
        },
        { replace: true },
      );
      return;
    }

    if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token hợp lệ.');
    const request: CreateLeadRequest = {
      contactFullName: values.fullName.trim(),
      contactPhone: values.phone.replace(/\s/g, ''),
      contactEmail: values.email.trim(),
      contactAddress: values.address.trim(),
      interestedModelId: values.interestedModelId,
      source: values.source,
      priority: values.priority,
      ...(values.budgetMin !== null ? { budgetMin: values.budgetMin } : {}),
      ...(values.budgetMax !== null ? { budgetMax: values.budgetMax } : {}),
    };
    const lead = await createLeadMutation.mutateAsync(request);
    setCreatedLeadFallback(lead);
    setSelectedLeadId(lead.id);
    setFollowUpToday(false);
    setFilters({ ...INITIAL_FILTERS, sort: 'createdAt,desc' });
    setSearchParams(
      (current) => {
        current.delete('customerId');
        return current;
      },
      { replace: true },
    );
  };

  const handleMarkLost = (reason: string, onSuccess: () => void) => {
    if (demoMode && selectedLead) {
      setDemoRecords((current) =>
        current.map((lead) =>
          lead.id === selectedLead.id ? { ...lead, status: 'LOST', lostReason: reason } : lead,
        ),
      );
      onSuccess();
      return;
    }
    updateStatusMutation.mutate({ status: 'LOST', lostReason: reason }, { onSuccess });
  };

  const handleAdvanceStatus = () => {
    if (!selectedLead) return;
    const status = NEXT_LEAD_STATUS[selectedLead.status];
    if (!status) return;
    if (demoMode) {
      setDemoRecords((current) =>
        current.map((lead) => (lead.id === selectedLead.id ? { ...lead, status } : lead)),
      );
      return;
    }
    updateStatusMutation.mutate({ status });
  };

  const handleUpdateLead = async (values: LeadUpdateValues) => {
    const editingLead =
      editingLeadSnapshot?.id === editDialogLeadId
        ? editingLeadSnapshot
        : rows.find((lead) => lead.id === editDialogLeadId);
    if (!editingLead) throw new Error('Không tìm thấy Lead cần cập nhật.');
    if (demoMode) {
      setDemoRecords((current) =>
        current.map((lead) =>
          lead.id === editingLead.id
            ? {
                ...lead,
                interestedModelId: values.interestedModelId,
                source: values.source,
                priority: values.priority,
                budgetMin: values.budgetMin,
                budgetMax: values.budgetMax,
                nextFollowUpDate: values.nextFollowUpDate,
                updatedAt: new Date().toISOString(),
              }
            : lead,
        ),
      );
      return;
    }
    await patchLeadMutation.mutateAsync({
      ...(values.interestedModelId !== null ? { interestedModelId: values.interestedModelId } : {}),
      source: values.source,
      priority: values.priority,
      budgetMin: values.budgetMin,
      budgetMax: values.budgetMax,
      nextFollowUpDate: values.nextFollowUpDate,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Bàn làm việc Sales"
        actions={
          <>
            <SearchInput
              value={filters.q}
              onChange={(value) => updateFilter('q', value)}
              placeholder="Tìm tên hoặc số điện thoại…"
              className="w-full sm:w-64"
            />
            {demoMode ? <Badge tone="warn">DEMO</Badge> : null}
            {!demoMode ? (
              <Button
                variant="outline"
                onClick={() => void leadsQuery.refetch()}
                disabled={leadsQuery.isFetching}
              >
                <RefreshCw
                  size={14}
                  className={leadsQuery.isFetching ? 'animate-spin' : undefined}
                />
                Làm mới
              </Button>
            ) : null}
            {canCreateLead ? (
              <Button onClick={() => setCreateDialogOpen(true)}>
                <Plus size={14} /> Thêm Lead
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Tổng Lead"
          value={metricValue(
            demoMode || followUpToday ? total : (leadMetricsQuery.data?.meta.total ?? total),
          )}
          icon={<Search size={15} />}
          tone="brand"
        />
        <StatCard
          label="Cần chăm sóc"
          value={metricValue(followUpsToHandle)}
          hint={`${metricValue(overdueFollowUps)} quá hạn`}
          tone="warn"
        />
        <StatCard label="Khách HOT" value={metricValue(pageHotLeads)} tone="danger" />
        <StatCard
          label="Đang thương lượng"
          value={metricValue(negotiatingLeads)}
          icon={<FileText size={15} />}
          tone="brand"
        />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[14px] font-extrabold text-ink">Khách hàng tiềm năng</h2>
            <span className="text-[11px] font-semibold text-muted">{total} kết quả</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownSelect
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
            </DropdownSelect>
            <DropdownSelect
              aria-label="Lọc trạng thái Lead"
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value as LeadStatus | '')}
              className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
            >
              <option value="">Tất cả trạng thái</option>
              {(Object.keys(STATUS_LABELS) as LeadStatus[]).map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </DropdownSelect>
            <DropdownSelect
              aria-label="Lọc theo mức ưu tiên"
              value={filters.priority}
              onChange={(event) =>
                updateFilter('priority', event.target.value as LeadPriority | '')
              }
              className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
            >
              <option value="">Mọi mức ưu tiên</option>
              {PRIORITY_OPTIONS.map((priority) => (
                <option key={priority} value={priority}>
                  {PRIORITY_LABELS[priority]}
                </option>
              ))}
            </DropdownSelect>
            <DropdownSelect
              aria-label="Sắp xếp danh sách"
              value={filters.sort}
              onChange={(event) => updateFilter('sort', event.target.value as LeadSort)}
              className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
            >
              <option value="createdAt,desc">Mới nhất</option>
              <option value="createdAt,asc">Cũ nhất</option>
              <option value="nextFollowUpDate,asc">Lịch chăm sóc gần nhất</option>
              <option value="aiScore,desc">Điểm AI cao nhất</option>
            </DropdownSelect>
            <label className="flex h-10 items-center gap-2 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink">
              <input
                type="checkbox"
                checked={filters.overdue}
                onChange={(event) => updateFilter('overdue', event.target.checked)}
                className="accent-brand-600"
              />
              Quá hạn chăm sóc
            </label>
            <label className="flex h-10 items-center gap-2 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink">
              <input
                type="checkbox"
                checked={followUpToday}
                onChange={(event) => {
                  setFollowUpToday(event.target.checked);
                  setFilters((current) => ({ ...current, page: 1 }));
                }}
                className="accent-brand-600"
              />
              Chăm sóc hôm nay
            </label>
            {filters.status ||
            filters.source ||
            filters.priority ||
            filters.overdue ||
            filters.q ||
            followUpToday ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setFollowUpToday(false);
                  setFilters((current) => ({
                    ...INITIAL_FILTERS,
                    pageSize: current.pageSize,
                  }));
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : null}
          </div>
        </div>

        {!demoMode && leadsQuery.isPending && !showCreatedLeadFallback ? (
          <div
            className="flex min-h-56 flex-col items-center justify-center gap-3 text-muted"
            role="status"
          >
            <span className="size-8 animate-spin rounded-full border-2 border-line border-t-brand-600" />
            <p className="text-[12px] font-semibold">Đang tải khách tiềm năng từ Sales API…</p>
          </div>
        ) : null}

        {!demoMode && leadsQuery.isError ? (
          <div
            className="m-4 flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4"
            role="alert"
          >
            <div className="flex items-start gap-2 text-red-800">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-[12.5px] font-extrabold">Không tải được dữ liệu Sales</p>
                <p className="mt-1 text-[12px] leading-relaxed">{errorMessage}</p>
                {requestError instanceof SalesApiError && requestError.status === 401 ? (
                  <p className="mt-1 text-[11.5px] text-red-700">
                    Cần đăng nhập bằng tài khoản Sales có quyền LEAD_VIEW; phiên Staff Portal hiện
                    tại là phiên demo.
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => void leadsQuery.refetch()}>
                Thử kết nối lại
              </Button>
            </div>
          </div>
        ) : null}

        {linkedSelection && !selectedLead && leadDetailQuery.isError ? (
          <p role="alert" className="px-4 py-3 text-sm text-red-700">
            Không thể mở khách tiềm năng. {leadDetailQuery.error.message}
          </p>
        ) : null}

        {demoMode || leadsQuery.isSuccess || showCreatedLeadFallback || (linkedSelection && selectedLead) ? (
          <>
            <div
              className={`grid gap-4 p-4 ${
                selectedLead ? 'xl:grid-cols-[minmax(0,1fr)_320px]' : ''
              }`}
            >
              <div className="min-w-0 overflow-x-auto pb-2">
                <div className="grid min-w-[820px] grid-cols-4 gap-3">
                  {BOARD_COLUMNS.map((column) => {
                    const columnLeads = rows.filter((lead) =>
                      column.statuses.includes(lead.status),
                    );
                    return (
                      <section
                        key={column.id}
                        aria-label={`${column.title}, ${columnLeads.length} khách`}
                        className={`flex min-h-[420px] min-w-0 flex-col rounded-xl border border-line border-t-[3px] bg-slate-50/70 ${column.tone}`}
                      >
                        <div className="flex items-start justify-between gap-2 px-3 pb-3 pt-3">
                          <div>
                            <h3 className="text-[12px] font-extrabold text-ink">{column.title}</h3>
                            <p className="mt-0.5 text-[10px] leading-relaxed text-muted">
                              {column.description}
                            </p>
                          </div>
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-[10px] font-extrabold text-ink shadow-sm">
                            {columnLeads.length}
                          </span>
                        </div>
                        <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
                          {columnLeads.map((lead) => {
                            const isSelected = selectedLead?.id === lead.id;
                            const followUp = followUpLabel(lead.nextFollowUpDate);
                            const ai = resolveLeadAiDisplay(lead);
                            return (
                              <button
                                key={lead.id}
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() =>
                                  setSelectedLeadId((current) =>
                                    current === lead.id ? null : lead.id,
                                  )
                                }
                                className={`w-full rounded-xl border bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow ${
                                  isSelected
                                    ? 'border-brand-500 ring-2 ring-brand-100'
                                    : 'border-line'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="line-clamp-2 text-[12px] font-extrabold leading-snug text-ink">
                                    {lead.customer?.fullName ??
                                      lead.contactFullName ??
                                      'Chưa có thông tin khách'}
                                  </p>
                                  {ai.isScored && ai.temperature === 'HOT' ? (
                                    <Badge tone={TEMPERATURE_TONES[ai.temperature]}>
                                      {ai.temperature}
                                    </Badge>
                                  ) : !ai.isScored && ai.tone === 'warn' ? (
                                    <Badge tone="warn">{ai.badgeLabel}</Badge>
                                  ) : null}
                                </div>
                                <p className="mt-1 truncate text-[10.5px] text-muted">
                                  {lead.customer?.phone ??
                                    lead.contactPhone ??
                                    'Chưa có số điện thoại'}
                                </p>
                                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                  <Badge tone={STATUS_TONES[lead.status]}>
                                    {STATUS_LABELS[lead.status]}
                                  </Badge>
                                  <Badge tone="neutral">
                                    {SOURCE_LABELS[lead.source] ?? lead.source}
                                  </Badge>
                                </div>
                                <p className="mt-2 truncate text-[10px] font-semibold text-ink">
                                  {lead.interestedModelId === null
                                    ? 'Chưa chọn dòng xe'
                                    : `Dòng xe #${lead.interestedModelId}`}
                                  {lead.budgetMin !== null || lead.budgetMax !== null
                                    ? ` · ${formatCurrency(lead.budgetMin)} – ${formatCurrency(lead.budgetMax)}`
                                    : ''}
                                </p>
                                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2">
                                  <span className="truncate font-mono text-[9.5px] text-muted">
                                    {lead.leadCode}
                                  </span>
                                  <span className="shrink-0 text-[10px] font-semibold text-ink">
                                    {ai.scoreLabel}
                                    {ai.isScored && ai.modelVersion ? ` · ${ai.modelVersion}` : ''}
                                  </span>
                                </div>
                                <p
                                  className={`mt-2 flex items-center gap-1 text-[10px] ${followUp.overdue ? 'font-bold text-red-700' : 'text-muted'}`}
                                >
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

              {selectedLead ? (
                <aside className="space-y-3">
                  <LeadWorkflowPanel
                    key={`workflow-${selectedLead.id}-${demoMode}`}
                    lead={leadDetail}
                    demoMode={demoMode}
                    canWrite={canCreateActivity}
                    canViewCustomer={canViewCustomer}
                    onStartActivity={(type) =>
                      setActivityCommand((current) => ({ id: (current?.id ?? 0) + 1, type }))
                    }
                    onEdit={() => {
                      const leadToEdit = leadDetail ?? selectedLead;
                      if (!leadToEdit) return;
                      setEditingLeadSnapshot(leadToEdit);
                      setEditDialogLeadId(leadToEdit.id);
                    }}
                  />
                  <LeadActivityPanel
                    key={`${selectedLead.id}-${demoMode}`}
                    lead={leadDetail}
                    activities={activities}
                    loading={!demoMode && activityQuery.isPending}
                    error={demoMode ? null : activityError}
                    demoMode={demoMode}
                    canCreate={canCreateActivity}
                    canChangeStatus={canCreateActivity}
                    activityCommand={activityCommand}
                    onActivityCommandHandled={(id) =>
                      setActivityCommand((current) => (current?.id === id ? null : current))
                    }
                    onRetry={() => void activityQuery.refetch()}
                    onCreate={handleCreateActivity}
                    onAdvanceStatus={handleAdvanceStatus}
                    onMarkLost={handleMarkLost}
                    creating={createActivityMutation.isPending}
                    statusSaving={updateStatusMutation.isPending}
                    statusError={statusError}
                    createError={demoMode ? null : createActivityError}
                  />
                </aside>
              ) : null}
            </div>

            {total === 0 ? (
              <div className="border-t border-line px-4 py-10 text-center">
                <FileText size={22} className="mx-auto text-muted" />
                <p className="mt-2 text-[13px] font-bold text-ink">
                  Không tìm thấy khách hàng phù hợp
                </p>
                <p className="mt-1 text-[12px] text-muted">
                  Thử đổi từ khóa hoặc bộ lọc đang chọn.
                </p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <span className="text-[11.5px] font-semibold text-muted">
                {filters.pageSize} khách/trang
              </span>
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
      {createDialogOpen ? (
        <LeadCreateDialog
          key="create-lead"
          demoMode={demoMode}
          accessToken={session?.accessToken}
          onClose={() => setCreateDialogOpen(false)}
          onCreate={handleCreateLead}
        />
      ) : null}
      {editDialogLeadId ? (
        <LeadCreateDialog
          key={`edit-${editDialogLeadId}`}
          demoMode={demoMode}
          accessToken={session?.accessToken}
          initialLead={
            editingLeadSnapshot?.id === editDialogLeadId
              ? editingLeadSnapshot
              : (rows.find((lead) => lead.id === editDialogLeadId) ?? undefined)
          }
          onClose={() => {
            setEditDialogLeadId(null);
            setEditingLeadSnapshot(null);
          }}
          onUpdate={handleUpdateLead}
        />
      ) : null}
    </div>
  );
}
