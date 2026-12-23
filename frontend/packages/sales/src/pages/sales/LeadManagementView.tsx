import { useSalesBasePath } from './sales-navigation';
import { DropdownSelect } from '@mekong/ui';
import { LeadAssignmentHistory } from './LeadAssignmentHistory';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  CalendarClock,
  Check,
  Clock3,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { Badge, Button, Card, PageHeader, SearchInput, StatCard } from '@mekong/ui';
import { DatePicker } from '@mekong/ui';
import { demoLeadActivities } from '../../features/sales/data/demo-lead-activities';
import { demoLeads } from '../../features/sales/data/demo-leads';
import { leadAssigneeLabel } from '../../features/sales/lead-assignee-label';
import {
  AI_SCORING_SNAPSHOT_NOTE,
  resolveLeadAiDisplay,
} from '../../features/sales/lib/ai-scoring';
import {
  useCreateLeadActivity,
  useLeadActivities,
} from '../../features/sales/hooks/use-lead-activities';
import {
  useCreateLead,
  useLeadAssignees,
  useLeadMetrics,
} from '../../features/sales/hooks/use-leads';
import { assignLead } from '../../features/sales/services/leads';
import {
  getLeadClassification,
  listStaffConversions,
  type StaffConversionItem,
} from '../../features/sales/services/sales-analytics';
import type {
  CreateLeadActivityRequest,
  LeadActivityResponse,
  LeadActivityType,
  LeadListFilters,
  LeadResponse,
  LeadSource,
  LeadStatus,
  LeadTemperature,
} from '../../features/sales/types';
import { LeadCreateDialog, type LeadCreateValues } from './LeadCreateDialog';
import { LeadCustomerConversionDialog } from './LeadCustomerConversionDialog';

const STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: 'Mới',
  CONTACTED: 'Đang chăm sóc',
  TEST_DRIVEN: 'Đã lái thử',
  NEGOTIATING: 'Thương lượng',
  WON: 'Thành công',
  LOST: 'Không tiềm năng',
};

const STATUS_TONES: Record<LeadStatus, 'neutral' | 'brand' | 'success' | 'warn' | 'danger'> = {
  NEW: 'brand',
  CONTACTED: 'warn',
  TEST_DRIVEN: 'brand',
  NEGOTIATING: 'warn',
  WON: 'success',
  LOST: 'danger',
};

const SOURCE_LABELS: Record<LeadSource, string> = {
  WEB_PORTAL: 'Cổng website',
  SHOWROOM_DIRECT: 'Showroom trực tiếp',
  HOTLINE: 'Hotline',
  FACEBOOK: 'Facebook / Zalo',
  EVENT: 'Sự kiện',
  SHOWROOM: 'Showroom',
  WEBSITE: 'Website',
  PHONE: 'Điện thoại',
  REFERRAL: 'Giới thiệu',
  OTHER: 'Sales tự khai thác',
};

const TEMPERATURE_LABELS: Record<LeadTemperature, string> = {
  HOT: 'Hot',
  WARM: 'Warm',
  COLD: 'Cold',
};

const TEMPERATURE_TONES: Record<LeadTemperature, 'danger' | 'warn' | 'neutral'> = {
  HOT: 'danger',
  WARM: 'warn',
  COLD: 'neutral',
};

const TEAM = [
  { id: 'demo-sales-1', name: 'Tư vấn viên 01' },
  { id: 'demo-sales-2', name: 'Tư vấn viên 02' },
];

const EMPTY_LEADS: LeadResponse[] = [];
const MONITORED_LEADS_PAGE_SIZE = 10;
const ACTIVITY_TYPES: LeadActivityType[] = [
  'CALL',
  'EMAIL',
  'MEETING',
  'CONSULTATION',
  'TEST_DRIVE',
  'NOTE',
  'FOLLOW_UP',
  'STATUS_CHANGE',
];
const ACTIVITY_LABELS: Record<LeadActivityType, string> = {
  CALL: 'Gọi điện',
  EMAIL: 'Email',
  MEETING: 'Gặp khách',
  CONSULTATION: 'Tư vấn',
  TEST_DRIVE: 'Lái thử',
  NOTE: 'Ghi chú',
  FOLLOW_UP: 'Chăm sóc',
  STATUS_CHANGE: 'Đổi trạng thái',
};

const MANAGER_LEAD_FILTERS: LeadListFilters = {
  page: 1,
  pageSize: 100,
  q: '',
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

const DEMO_LEADS: LeadResponse[] = demoLeads.map((lead, index) => {
  const now = Date.now();
  return {
    ...lead,
    assignedSalesStaffId: index === 4 ? null : lead.assignedSalesStaffId,
    createdAt: new Date(now - (demoLeads.length - index) * 60 * 60 * 1000).toISOString(),
    lastContactDate:
      index === 2 ? new Date(now - 4 * 24 * 60 * 60 * 1000).toISOString() : lead.lastContactDate,
    nextFollowUpDate:
      index === 0
        ? new Date(now - 15 * 60 * 1000).toISOString()
        : index === 1
          ? new Date(now + 24 * 60 * 60 * 1000).toISOString()
          : lead.nextFollowUpDate,
  };
});

function isTerminal(lead: LeadResponse): boolean {
  return lead.status === 'WON' || lead.status === 'LOST';
}

function isOverdue(lead: LeadResponse): boolean {
  if (!lead.nextFollowUpDate || isTerminal(lead)) return false;
  const timestamp = Date.parse(lead.nextFollowUpDate);
  return Number.isFinite(timestamp) && timestamp < Date.now();
}

function formatDate(value: string | null): string {
  if (!value) return 'Chưa lên lịch';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Thời gian không hợp lệ';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function dateTimeLocal(value: Date): string {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function isInactive(lead: LeadResponse): boolean {
  if (!lead.assignedSalesStaffId || isTerminal(lead)) return false;
  if (!lead.lastContactDate) return true;
  const lastContact = Date.parse(lead.lastContactDate);
  return Number.isFinite(lastContact) && Date.now() - lastContact > 3 * 24 * 60 * 60 * 1000;
}

function getActivityLabel(activity: LeadActivityResponse): string {
  return ACTIVITY_LABELS[activity.activityType];
}

function AssignmentDialog({
  count,
  team,
  workload,
  teamNotice,
  onClose,
  onAssign,
}: {
  count: number;
  team: { id: string; name: string }[];
  workload: Record<string, number>;
  teamNotice?: string;
  onClose: () => void;
  onAssign: (staffId: string, reason: string) => Promise<void>;
}) {
  const [staffId, setStaffId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submitAssignment = async () => {
    if (!staffId || !team.some((member) => member.id === staffId) || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await onAssign(staffId, reason.trim());
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Không thể phân công Lead.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-assignment-title"
        className="w-full max-w-md rounded-2xl border border-line bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-line p-5">
          <div>
            <h2 id="lead-assignment-title" className="text-[16px] font-extrabold text-ink">
              Phân công Lead
            </h2>
            <p className="mt-1 text-[12px] text-muted">
              Giao {count} Lead đã chọn cho nhân viên phù hợp với khối lượng hiện tại.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại phân công"
            className="grid size-8 place-items-center rounded-lg text-muted hover:bg-slate-100"
          >
            <X size={16} />
          </button>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submitAssignment();
          }}
          className="space-y-4 p-5"
        >
          <label className="block text-[12px] font-bold text-ink">
            Nhân viên phụ trách
            <DropdownSelect
              value={staffId}
              onChange={(event) => setStaffId(event.target.value)}
              disabled={!team.length}
              className="mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3 text-[13px] font-medium outline-none focus:border-brand-500"
            >
              <option value="">Chọn nhân viên</option>
              {team.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} · {workload[member.id] ?? 0} Lead đang phụ trách
                </option>
              ))}
            </DropdownSelect>
          </label>
          {team.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {team.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => {
                    setStaffId(member.id);
                  }}
                  className={`rounded-xl border p-3 text-left transition ${
                    staffId === member.id
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-line bg-white hover:border-brand-300'
                  }`}
                >
                  <span className="block text-[12px] font-extrabold text-ink">{member.name}</span>
                  <span className="mt-1 block text-[10px] text-muted">
                    {workload[member.id] ?? 0} Lead đang phụ trách
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="rounded-lg bg-amber-50 p-3 text-[11px] text-amber-900">
              {teamNotice ?? 'Chưa có nhân viên Sales đang hoạt động để phân công.'}
            </p>
          )}
          {team.length && teamNotice ? (
            <p className="text-[10px] leading-relaxed text-muted">{teamNotice}</p>
          ) : null}
          <label className="block text-[12px] font-bold text-ink">
            Lý do phân công
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Ví dụ: phân bổ lại khối lượng chăm sóc"
              className="mt-1.5 w-full resize-none rounded-xl border border-line bg-white p-3 text-[13px] font-medium outline-none focus:border-brand-500"
            />
          </label>
          {error ? (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-[11px] text-red-800">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button
              type="submit"
              disabled={!staffId || !team.some((member) => member.id === staffId) || submitting}
            >
              <Check size={14} /> {submitting ? 'Đang phân công…' : 'Xác nhận phân công'}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function LeadManagementView({
  demoOnly = false,
  readOnly = false,
}: {
  demoOnly?: boolean;
  readOnly?: boolean;
}) {
  const salesBasePath = useSalesBasePath();
  const [searchParams, setSearchParams] = useSearchParams();
  const customerIdFilter = searchParams.get('customerId');
  const { session, user } = useAuth();
  const canAssign = !readOnly;
  const queryClient = useQueryClient();
  const leadsQuery = useLeadMetrics(
    { ...MANAGER_LEAD_FILTERS, ...(customerIdFilter ? { customerId: customerIdFilter } : {}) },
    !demoOnly,
  );
  const createLeadMutation = useCreateLead();
  const leadAssigneesQuery = useLeadAssignees(!demoOnly);
  const [analyticsRange] = useState(() => {
    const to = new Date();
    const from = new Date(to.getTime() - 365 * 24 * 60 * 60 * 1000);
    return { from: from.toISOString(), to: to.toISOString() };
  });
  const staffConversionQuery = useQuery({
    queryKey: ['sales', 'manager-staff-conversion', user?.id, analyticsRange],
    enabled: !demoOnly && Boolean(session?.accessToken),
    queryFn: () => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listStaffConversions(analyticsRange.from, analyticsRange.to, session.accessToken);
    },
  });
  const classificationQuery = useQuery({
    queryKey: ['sales', 'manager-lead-classification', user?.id, analyticsRange],
    enabled: !demoOnly && Boolean(session?.accessToken),
    queryFn: () => {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return getLeadClassification(analyticsRange.from, analyticsRange.to, session.accessToken);
    },
  });
  const [demoRecords, setDemoRecords] = useState(DEMO_LEADS);
  const leads = demoOnly ? demoRecords : (leadsQuery.data?.items ?? EMPTY_LEADS);
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<LeadSource | ''>('');
  const [temperatureFilter, setTemperatureFilter] = useState<LeadTemperature | ''>('');
  const [statusFilter, setStatusFilter] = useState<LeadStatus | ''>('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [monitoredPage, setMonitoredPage] = useState(1);
  const [showAllMonitored, setShowAllMonitored] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(
    DEMO_LEADS.find((lead) => !lead.assignedSalesStaffId)?.id ?? DEMO_LEADS[0]?.id ?? null,
  );
  const [conversionLeadId, setConversionLeadId] = useState<string | null>(null);
  const [assignmentIds, setAssignmentIds] = useState<string[] | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [activityFormOpen, setActivityFormOpen] = useState(false);
  const [activityType, setActivityType] = useState<LeadActivityType>('NOTE');
  const [activitySummary, setActivitySummary] = useState('');
  const [activityDetails, setActivityDetails] = useState('');
  const [activityOutcome, setActivityOutcome] = useState('');
  const [activityOccurredAt, setActivityOccurredAt] = useState(() => dateTimeLocal(new Date()));
  const [activityNextActionAt, setActivityNextActionAt] = useState('');
  const [activityFormError, setActivityFormError] = useState('');
  const [assignmentHistory, setAssignmentHistory] = useState<
    { leadId: string; from: string; to: string; reason: string; at: string }[]
  >([]);

  useEffect(() => {
    if (!leads.length) {
      if (selectedLeadId) setSelectedLeadId(null);
      return;
    }
    if (!leads.some((lead) => lead.id === selectedLeadId)) {
      setSelectedLeadId(
        leads.find((lead) => !lead.assignedSalesStaffId)?.id ?? leads[0]?.id ?? null,
      );
    }
  }, [leads, selectedLeadId]);

  const selectedLead = leads.find((lead) => lead.id === selectedLeadId) ?? null;
  const conversionLead = conversionLeadId
    ? (leads.find((lead) => lead.id === conversionLeadId) ?? null)
    : null;
  const activityQuery = useLeadActivities(selectedLead?.id ?? null, !demoOnly);
  const createActivityMutation = useCreateLeadActivity(selectedLead?.id ?? null);
  const selectedActivities = useMemo(
    () =>
      (demoOnly
        ? demoLeadActivities.filter((activity) => activity.leadId === selectedLead?.id)
        : (activityQuery.data?.items ?? [])
      ).sort(
        (a, b) =>
          Date.parse(b.occurredAt ?? b.createdAt ?? '') -
          Date.parse(a.occurredAt ?? a.createdAt ?? ''),
      ),
    [activityQuery.data?.items, demoOnly, selectedLead?.id],
  );

  const assignableStaff = useMemo(
    () => (demoOnly ? TEAM : (leadAssigneesQuery.data ?? [])),
    [demoOnly, leadAssigneesQuery.data],
  );
  const team = assignableStaff;

  const matchesSearch = (lead: LeadResponse) => {
    const searchText =
      `${lead.customer?.fullName ?? lead.contactFullName ?? ''} ${lead.customer?.phone ?? lead.contactPhone ?? ''} ${lead.leadCode}`.toLowerCase();
    return !query.trim() || searchText.includes(query.trim().toLowerCase());
  };
  const unassignedLeads = useMemo(
    () => leads.filter((lead) => !lead.assignedSalesStaffId && !isTerminal(lead)),
    [leads],
  );
  const filteredUnassignedLeads = unassignedLeads.filter(
    (lead) =>
      matchesSearch(lead) &&
      (!sourceFilter || lead.source === sourceFilter) &&
      (!temperatureFilter || resolveLeadAiDisplay(lead).temperature === temperatureFilter),
  );
  const visibleSelectedIds = selectedIds.filter((id) =>
    filteredUnassignedLeads.some((lead) => lead.id === id),
  );
  const monitoredLeads = leads.filter(
    (lead) =>
      lead.assignedSalesStaffId &&
      matchesSearch(lead) &&
      (!statusFilter || lead.status === statusFilter) &&
      (!ownerFilter || lead.assignedSalesStaffId === ownerFilter) &&
      (!attentionOnly || isOverdue(lead) || isInactive(lead)),
  );
  const monitoredPageCount = Math.max(
    1,
    Math.ceil(monitoredLeads.length / MONITORED_LEADS_PAGE_SIZE),
  );
  const currentMonitoredPage = Math.min(monitoredPage, monitoredPageCount);
  const visibleMonitoredLeads = showAllMonitored
    ? monitoredLeads
    : monitoredLeads.slice(
        (currentMonitoredPage - 1) * MONITORED_LEADS_PAGE_SIZE,
        currentMonitoredPage * MONITORED_LEADS_PAGE_SIZE,
      );
  const selectableLeads = filteredUnassignedLeads;

  const totalLeads = leads.length;
  const newCount = leads.filter((lead) => lead.status === 'NEW').length;
  const unassignedCount = unassignedLeads.length;
  const activeCount = leads.filter(
    (lead) =>
      lead.status === 'CONTACTED' || lead.status === 'TEST_DRIVEN' || lead.status === 'NEGOTIATING',
  ).length;
  const overdueCount = leads.filter(isOverdue).length;
  const wonCount = leads.filter((lead) => lead.status === 'WON').length;
  useEffect(() => {
    setMonitoredPage(1);
  }, [query, statusFilter, ownerFilter, attentionOnly]);

  const toggleLead = (leadId: string) => {
    setSelectedIds((current) =>
      current.includes(leadId) ? current.filter((id) => id !== leadId) : [...current, leadId],
    );
  };

  const invalidateAssignmentViews = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sales', 'lead-assignments', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'leads', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'lead-metrics', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'customers', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'customer', user?.id] }),
      queryClient.invalidateQueries({
        queryKey: ['sales', 'customer-linked-leads', user?.id],
      }),
      queryClient.invalidateQueries({
        queryKey: ['sales', 'manager-staff-conversion', user?.id],
      }),
    ]);
  };

  const assignLeads = async (staffId: string, reason: string) => {
    if (!canAssign) throw new Error('Tài khoản hiện tại chỉ có quyền xem Lead.');
    const assignedAt = new Date().toISOString();
    const changedLeads = leads.filter(
      (lead) =>
        assignmentIds?.includes(lead.id) &&
        !isTerminal(lead) &&
        lead.assignedSalesStaffId !== staffId,
    );
    const changedLeadIds = new Set(changedLeads.map((lead) => lead.id));
    const historyEntries = changedLeads.map((lead) => ({
      leadId: lead.id,
      from: leadAssigneeLabel(lead.assignedSalesStaffId, team),
      to: leadAssigneeLabel(staffId, team),
      reason,
      at: assignedAt,
    }));
    if (demoOnly) {
      setDemoRecords((current) =>
        current.map((lead) =>
          changedLeadIds.has(lead.id)
            ? {
                ...lead,
                assignedSalesStaffId: staffId,
                updatedAt: assignedAt,
              }
            : lead,
        ),
      );
    } else {
      if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
      const completedLeadIds: string[] = [];
      try {
        for (const lead of changedLeads) {
          await assignLead(
            lead.id,
            { assignedSalesStaffId: staffId, ...(reason ? { reason } : {}) },
            session.accessToken,
          );
          completedLeadIds.push(lead.id);
        }
      } catch (error) {
        if (completedLeadIds.length) {
          const completedIds = new Set(completedLeadIds);
          setAssignmentHistory((current) => [
            ...historyEntries.filter((entry) => completedIds.has(entry.leadId)),
            ...current,
          ]);
        }
        await invalidateAssignmentViews();
        if (completedLeadIds.length) {
          throw new Error(
            `Đã phân công ${completedLeadIds.length}/${changedLeads.length} Lead trước khi API lỗi: ${
              error instanceof Error ? error.message : 'Lỗi không xác định.'
            }`,
          );
        }
        throw error;
      }
      await invalidateAssignmentViews();
    }
    setAssignmentHistory((current) => [...historyEntries, ...current]);
    setAssignmentIds(null);
    setSelectedIds([]);
  };

  const createLead = async (values: LeadCreateValues) => {
    if (!session?.accessToken) throw new Error('Phiên đăng nhập không có access token.');
    const assignedSalesStaffId = values.assignedSalesStaffId?.trim();

    const lead = await createLeadMutation.mutateAsync({
      contactFullName: values.fullName.trim(),
      contactPhone: values.phone.replace(/\s/g, ''),
      contactEmail: values.email.trim(),
      contactAddress: values.address.trim(),
      interestedModelId: values.interestedModelId,
      source: values.source,
      priority: values.priority,
      ...(assignedSalesStaffId ? { assignedSalesStaffId } : {}),
      ...(values.budgetMin !== null ? { budgetMin: values.budgetMin } : {}),
      ...(values.budgetMax !== null ? { budgetMax: values.budgetMax } : {}),
    });
    setSearchParams(
      (current) => {
        current.delete('customerId');
        return current;
      },
      { replace: true },
    );
    setSelectedLeadId(lead.id);
    setSelectedIds([]);
  };

  const submitActivity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedLead) return;
    const occurredAt = new Date(activityOccurredAt);
    const nextActionAt = activityNextActionAt ? new Date(activityNextActionAt) : null;
    if (Number.isNaN(occurredAt.getTime())) {
      setActivityFormError('Nhập thời gian hoạt động hợp lệ.');
      return;
    }
    if (nextActionAt && Number.isNaN(nextActionAt.getTime())) {
      setActivityFormError('Nhập thời gian hành động tiếp theo hợp lệ.');
      return;
    }
    if (nextActionAt && nextActionAt.getTime() <= occurredAt.getTime()) {
      setActivityFormError('Hành động tiếp theo phải sau thời gian hoạt động.');
      return;
    }
    setActivityFormError('');
    const request: CreateLeadActivityRequest = {
      activityType,
      summary: activitySummary.trim(),
      ...(activityDetails.trim() ? { details: activityDetails.trim() } : {}),
      ...(activityOutcome.trim() ? { outcome: activityOutcome.trim() } : {}),
      occurredAt: occurredAt.toISOString(),
      ...(nextActionAt ? { nextActionAt: nextActionAt.toISOString() } : {}),
    };
    createActivityMutation.mutate(request, {
      onSuccess: () => {
        setActivityFormOpen(false);
        setActivitySummary('');
        setActivityDetails('');
        setActivityOutcome('');
        setActivityNextActionAt('');
        setActivityOccurredAt(dateTimeLocal(new Date()));
      },
    });
  };

  const performance = team.map((member) => {
    const assigned = leads.filter((lead) => {
      if (lead.assignedSalesStaffId !== member.id) return false;
      if (demoOnly) return true;
      const createdAt = Date.parse(lead.createdAt);
      return (
        createdAt >= Date.parse(analyticsRange.from) && createdAt <= Date.parse(analyticsRange.to)
      );
    });
    const apiMetrics: StaffConversionItem | undefined = staffConversionQuery.data?.items.find(
      (item) => item.salesStaffId === member.id,
    );
    const closed = demoOnly
      ? assigned.filter((lead) => lead.status === 'WON').length
      : Number(apiMetrics?.closedLeads ?? 0);
    const contacted = assigned.filter((lead) => Boolean(lead.lastContactDate)).length;
    return {
      ...member,
      total: demoOnly ? assigned.length : Number(apiMetrics?.totalLeads ?? 0),
      closed,
      handedOver: Number(apiMetrics?.handedOverLeads ?? 0),
      overdue: assigned.filter(isOverdue).length,
      contacted,
      contactRate: assigned.length ? Math.round((contacted / assigned.length) * 100) : 0,
      conversion: demoOnly
        ? assigned.length
          ? Math.round((closed / assigned.length) * 100)
          : 0
        : Number(apiMetrics?.conversionRate ?? 0),
    };
  });
  const workload = Object.fromEntries(
    team.map((member) => [
      member.id,
      leads.filter((lead) => lead.assignedSalesStaffId === member.id && !isTerminal(lead)).length,
    ]),
  );
  const sourcePerformance = Object.keys(SOURCE_LABELS)
    .map((source) => {
      const sourceLeads = leads.filter((lead) => lead.source === source);
      const converted = sourceLeads.filter((lead) => lead.status === 'WON').length;
      return {
        source: source as LeadSource,
        total: sourceLeads.length,
        converted,
        conversion: sourceLeads.length ? Math.round((converted / sourceLeads.length) * 100) : 0,
      };
    })
    .filter((source) => source.total > 0);
  const selectedAssignmentHistory = assignmentHistory
    .filter((entry) => entry.leadId === selectedLead?.id)
    .slice(0, 4);
  const metricValue = (value: number) =>
    demoOnly ? value : leadsQuery.isPending ? '…' : leadsQuery.isError ? '—' : value;
  const apiStatus = demoOnly
    ? 'DỮ LIỆU MINH HỌA'
    : leadsQuery.isPending
      ? 'ĐANG TẢI'
      : leadsQuery.isError
        ? 'LỖI SALES API'
        : 'DỮ LIỆU SALES API';
  const classificationRows = demoOnly
    ? (['HOT', 'WARM', 'COLD'] as LeadTemperature[]).map((classification) => {
        const bucket = leads.filter((lead) => lead.temperature === classification);
        const closed = bucket.filter((lead) => lead.status === 'WON').length;
        return {
          classification,
          totalLeads: bucket.length,
          closedLeads: closed,
          handedOverLeads: 0,
          conversionRate: bucket.length ? Math.round((closed / bucket.length) * 100) : 0,
        };
      })
    : (classificationQuery.data?.classifications ?? []);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · CRM"
        title="Khách tiềm năng"
        sub="Phân công công việc, theo dõi chăm sóc và nắm hiệu suất toàn đội Sales."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={demoOnly ? 'warn' : leadsQuery.isError ? 'danger' : 'neutral'}>
              {apiStatus}
            </Badge>
            {canAssign && !demoOnly ? (
              <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
                <Plus size={14} /> Tạo Lead
              </Button>
            ) : null}
          </div>
        }
      />

      {demoOnly ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <p>
            Đây là giao diện minh họa. Thao tác phân công chỉ thay đổi dữ liệu trên màn hình; chưa
            gửi yêu cầu đến Sales API.
          </p>
        </div>
      ) : leadsQuery.isError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-900"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <p>
            Không thể tải Lead từ Sales API:{' '}
            {leadsQuery.error instanceof Error ? leadsQuery.error.message : 'Lỗi không xác định.'}
          </p>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Tổng Lead"
          value={metricValue(totalLeads)}
          icon={<Users size={15} />}
          tone="brand"
        />
        <StatCard
          label="Lead mới tiếp nhận"
          value={metricValue(newCount)}
          hint="Vừa vào kho Lead"
          tone="brand"
        />
        <StatCard
          label="Chưa phân công"
          value={metricValue(unassignedCount)}
          hint="Đang chờ quản lý giao"
          tone="warn"
        />
        <StatCard
          label="Đang chăm sóc"
          value={metricValue(activeCount)}
          hint="Đã giao cho Sales"
          tone="brand"
        />
        <StatCard
          label="Quá hạn chăm sóc"
          value={metricValue(overdueCount)}
          icon={<Clock3 size={15} />}
          tone="danger"
        />
        <StatCard
          label="Đã chuyển đổi"
          value={metricValue(wonCount)}
          hint="Đã trở thành Customer"
          tone="success"
        />
      </div>

      <>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.8fr)]">
          <Card className="min-w-0 overflow-hidden">
            <div className="space-y-3 border-b border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-extrabold text-ink">Kho Lead chưa phân công</h2>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Lead mới từ mọi nguồn chờ quản lý kiểm tra và giao cho Sales.
                  </p>
                </div>
                <Badge tone="warn">{filteredUnassignedLeads.length} Lead chờ giao</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                  value={query}
                  onChange={setQuery}
                  placeholder="Tìm tên, số điện thoại, mã Lead…"
                  className="w-full sm:max-w-xs"
                />
                <DropdownSelect
                  aria-label="Lọc nguồn tiếp nhận"
                  value={sourceFilter}
                  onChange={(event) => setSourceFilter(event.target.value as LeadSource | '')}
                  className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
                >
                  <option value="">Tất cả nguồn</option>
                  {(Object.keys(SOURCE_LABELS) as LeadSource[]).map((source) => (
                    <option key={source} value={source}>
                      {SOURCE_LABELS[source]}
                    </option>
                  ))}
                </DropdownSelect>
                <DropdownSelect
                  aria-label="Lọc mức độ ưu tiên"
                  value={temperatureFilter}
                  onChange={(event) =>
                    setTemperatureFilter(event.target.value as LeadTemperature | '')
                  }
                  className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
                >
                  <option value="">Tất cả mức ưu tiên</option>
                  {(Object.keys(TEMPERATURE_LABELS) as LeadTemperature[]).map((temperature) => (
                    <option key={temperature} value={temperature}>
                      {TEMPERATURE_LABELS[temperature]}
                    </option>
                  ))}
                </DropdownSelect>
              </div>
              {!demoOnly && leadAssigneesQuery.isError ? (
                <p className="text-[11px] text-red-700" role="alert">
                  Không tải được danh sách nhân viên từ Identity: {leadAssigneesQuery.error.message}
                </p>
              ) : !demoOnly && !leadAssigneesQuery.isPending && team.length === 0 ? (
                <p className="text-[11px] text-amber-800">
                  Identity chưa có nhân viên Sales đang hoạt động để phân công.
                </p>
              ) : null}
              {canAssign && visibleSelectedIds.length ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-2">
                  <span className="text-[12px] font-bold text-brand-900">
                    Đã chọn {visibleSelectedIds.length} Lead
                  </span>
                  <Button
                    size="sm"
                    onClick={() => {
                      setAssignmentIds(visibleSelectedIds);
                      setSelectedLeadId(visibleSelectedIds[0] ?? null);
                    }}
                  >
                    <ArrowRightLeft size={14} /> Phân công hàng loạt
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-muted">
                    {canAssign ? (
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label="Chọn tất cả Lead chưa phân công đang hiển thị"
                          checked={
                            selectableLeads.length > 0 &&
                            selectableLeads.every((lead) => selectedIds.includes(lead.id))
                          }
                          onChange={(event) =>
                            setSelectedIds(
                              event.target.checked ? selectableLeads.map((lead) => lead.id) : [],
                            )
                          }
                          disabled={selectableLeads.length === 0}
                          className="accent-brand-600"
                        />
                      </th>
                    ) : null}
                    <th className="px-3 py-3">Mã Lead</th>
                    <th className="px-3 py-3">Khách hàng</th>
                    <th className="px-3 py-3">Số điện thoại</th>
                    <th className="px-3 py-3">Nguồn</th>
                    <th className="px-3 py-3">Nhu cầu</th>
                    <th className="px-3 py-3">Ưu tiên</th>
                    <th className="px-3 py-3">Tiếp nhận</th>
                    <th className="px-3 py-3">Trạng thái</th>
                    {canAssign ? <th className="px-3 py-3 text-right">Thao tác</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {filteredUnassignedLeads.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => setSelectedLeadId(lead.id)}
                      className={`cursor-pointer border-b border-line last:border-0 hover:bg-brand-50/40 ${
                        selectedLead?.id === lead.id ? 'bg-brand-50/60' : 'bg-white'
                      }`}
                    >
                      {canAssign ? (
                        <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Chọn Lead ${lead.leadCode}`}
                            checked={selectedIds.includes(lead.id)}
                            onChange={() => toggleLead(lead.id)}
                            className="accent-brand-600"
                          />
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-3 py-3 text-[10px] font-bold text-muted">
                        {lead.leadCode}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[12px] font-extrabold text-ink">
                        {lead.customer?.fullName ?? lead.contactFullName ?? 'Chưa có tên khách'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[11px] text-muted">
                        {lead.customer?.phone ?? lead.contactPhone ?? 'Chưa có số điện thoại'}
                      </td>
                      <td className="px-3 py-3 text-[11px] text-ink">
                        {SOURCE_LABELS[lead.source]}
                      </td>
                      <td className="px-3 py-3 text-[11px] text-ink">
                        {lead.interestedModelId === null
                          ? 'Chưa ghi nhận'
                          : `Dòng xe #${lead.interestedModelId}`}
                      </td>
                      <td className="px-3 py-3">
                        {(() => {
                          const ai = resolveLeadAiDisplay(lead);
                          return ai.isScored && ai.temperature ? (
                            <Badge tone={TEMPERATURE_TONES[ai.temperature]}>
                              {TEMPERATURE_LABELS[ai.temperature]} ({ai.scoreText})
                            </Badge>
                          ) : (
                            <Badge tone={ai.tone}>{ai.badgeLabel}</Badge>
                          );
                        })()}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-[11px] text-muted">
                        {formatDate(lead.createdAt)}
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={STATUS_TONES[lead.status]}>{STATUS_LABELS[lead.status]}</Badge>
                      </td>
                      {canAssign ? (
                        <td className="px-3 py-3" onClick={(event) => event.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedLeadId(lead.id)}
                            >
                              Xem
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedLeadId(lead.id);
                                setAssignmentIds([lead.id]);
                              }}
                            >
                              Phân công
                            </Button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                  {filteredUnassignedLeads.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canAssign ? 10 : 8}
                        className="px-4 py-12 text-center text-[12px] text-muted"
                      >
                        {!demoOnly && leadsQuery.isPending
                          ? 'Đang tải Lead từ Sales API…'
                          : !demoOnly && leadsQuery.isError
                            ? 'Không tải được Lead từ Sales API.'
                            : 'Không có Lead chưa phân công phù hợp bộ lọc.'}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <div className="border-b border-line p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl bg-brand-50 text-brand-700">
                  <CalendarClock size={16} />
                </span>
                <div>
                  <h2 className="text-[14px] font-extrabold text-ink">Giám sát Lead</h2>
                  <p className="text-[10.5px] text-muted">Thông tin và hoạt động gần đây</p>
                </div>
              </div>
            </div>
            {selectedLead ? (
              <>
                <div className="space-y-3 border-b border-line p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-[14px] font-extrabold text-ink">
                        {selectedLead.customer?.fullName ??
                          selectedLead.contactFullName ??
                          'Chưa có tên khách'}
                      </h3>
                      <p className="mt-0.5 text-[10px] text-muted">{selectedLead.leadCode}</p>
                    </div>
                    <Badge tone={STATUS_TONES[selectedLead.status]}>
                      {STATUS_LABELS[selectedLead.status]}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted">
                    {selectedLead.customer?.phone ??
                      selectedLead.contactPhone ??
                      'Chưa có số điện thoại'}{' '}
                    · {SOURCE_LABELS[selectedLead.source]}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <span className="block text-muted">Nhân viên phụ trách</span>
                      <span className="mt-0.5 block font-bold text-ink">
                        {leadAssigneeLabel(selectedLead.assignedSalesStaffId, team)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <span className="block text-muted">Điểm tiềm năng AI</span>
                      {(() => {
                        const ai = resolveLeadAiDisplay(selectedLead);
                        return (
                          <>
                            <span className="mt-0.5 block font-bold text-ink">
                              {ai.isScored && ai.temperature
                                ? `${ai.scoreText} · ${TEMPERATURE_LABELS[ai.temperature]}`
                                : ai.scoreLabel}
                            </span>
                            {ai.isScored && (ai.modelVersion || ai.scoredAt) ? (
                              <span className="mt-0.5 block text-[9.5px] text-muted">
                                {ai.modelVersion ? `Model: ${ai.modelVersion}` : ''}
                                {ai.modelVersion && ai.scoredAt ? ' · ' : ''}
                                {ai.scoredAt ? formatDate(ai.scoredAt) : ''}
                              </span>
                            ) : null}
                            <span className="mt-0.5 block text-[9.5px] text-muted">
                              {AI_SCORING_SNAPSHOT_NOTE}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <span className="block text-muted">Dòng xe quan tâm</span>
                      <span className="mt-0.5 block font-bold text-ink">
                        {selectedLead.interestedModelId === null
                          ? 'Chưa ghi nhận'
                          : `Dòng xe #${selectedLead.interestedModelId}`}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <span className="block text-muted">Thời điểm tiếp nhận</span>
                      <span className="mt-0.5 block font-bold text-ink">
                        {formatDate(selectedLead.createdAt)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <span className="block text-muted">Lịch tiếp theo</span>
                      <span className="mt-0.5 block font-bold text-ink">
                        {formatDate(selectedLead.nextFollowUpDate)}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-2.5">
                      <span className="block text-muted">Liên hệ gần nhất</span>
                      <span className="mt-0.5 block font-bold text-ink">
                        {selectedLead.lastContactDate
                          ? formatDate(selectedLead.lastContactDate)
                          : 'Chưa có hoạt động'}
                      </span>
                    </div>
                  </div>
                  {canAssign ? (
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={isTerminal(selectedLead)}
                      onClick={() => setAssignmentIds([selectedLead.id])}
                    >
                      <ArrowRightLeft size={14} />{' '}
                      {selectedLead.assignedSalesStaffId ? 'Điều chuyển Lead' : 'Phân công Lead'}
                    </Button>
                  ) : null}
                  {canAssign && !demoOnly ? (
                    selectedLead.customerId && selectedLead.customerConvertedAt ? (
                      <Link
                        to={`${salesBasePath}/customers/${encodeURIComponent(selectedLead.customerId)}`}
                        className="inline-flex h-9 w-full items-center justify-center rounded-xl border border-brand-200 bg-brand-50 px-3 text-[11px] font-bold text-brand-800"
                      >
                        Mở hồ sơ Customer
                      </Link>
                    ) : selectedLead.status !== 'LOST' ? (
                      <div className="space-y-2">
                        <Button
                          size="sm"
                          className="w-full"
                          onClick={() => setConversionLeadId(selectedLead.id)}
                        >
                          Chuyển Lead thành Customer
                        </Button>
                        <p className="text-center text-[10px] text-muted">
                          Kiểm tra trùng số điện thoại/email trước khi liên kết hoặc tạo Customer.
                        </p>
                      </div>
                    ) : null
                  ) : null}
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-ink">
                      Lịch sử chăm sóc
                    </h3>
                    {canAssign && !demoOnly ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          createActivityMutation.reset();
                          setActivityFormError('');
                          setActivityFormOpen((open) => !open);
                        }}
                      >
                        <Plus size={13} /> Ghi nhận
                      </Button>
                    ) : null}
                  </div>
                  {activityFormOpen && canAssign && !demoOnly ? (
                    <form
                      onSubmit={submitActivity}
                      className="mt-3 space-y-3 rounded-xl border border-line bg-slate-50 p-3"
                    >
                      <label className="block text-[11px] font-bold text-ink">
                        Loại hoạt động
                        <DropdownSelect
                          value={activityType}
                          onChange={(event) =>
                            setActivityType(event.target.value as LeadActivityType)
                          }
                          className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2 text-[12px]"
                        >
                          {ACTIVITY_TYPES.map((type) => (
                            <option key={type} value={type}>
                              {ACTIVITY_LABELS[type]}
                            </option>
                          ))}
                        </DropdownSelect>
                      </label>
                      <label className="block text-[11px] font-bold text-ink">
                        Nội dung <span className="text-red-600">*</span>
                        <input
                          required
                          maxLength={300}
                          value={activitySummary}
                          onChange={(event) => setActivitySummary(event.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2 text-[12px]"
                        />
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-[11px] font-bold text-ink">
                          Thời gian hoạt động
                          <DatePicker
                            mode="datetime"
                            value={activityOccurredAt}
                            onChange={setActivityOccurredAt}
                            required
                            ariaLabel="Thời gian hoạt động"
                            className="mt-1"
                          />
                        </label>
                        <label className="block text-[11px] font-bold text-ink">
                          Hành động tiếp theo
                          <DatePicker
                            mode="datetime"
                            value={activityNextActionAt}
                            onChange={setActivityNextActionAt}
                            ariaLabel="Hành động tiếp theo"
                            className="mt-1"
                          />
                        </label>
                      </div>
                      <label className="block text-[11px] font-bold text-ink">
                        Chi tiết
                        <textarea
                          rows={2}
                          value={activityDetails}
                          onChange={(event) => setActivityDetails(event.target.value)}
                          className="mt-1 w-full rounded-lg border border-line bg-white p-2 text-[12px]"
                        />
                      </label>
                      <label className="block text-[11px] font-bold text-ink">
                        Kết quả
                        <input
                          maxLength={300}
                          value={activityOutcome}
                          onChange={(event) => setActivityOutcome(event.target.value)}
                          className="mt-1 h-9 w-full rounded-lg border border-line bg-white px-2 text-[12px]"
                        />
                      </label>
                      {activityFormError || createActivityMutation.isError ? (
                        <p role="alert" className="text-[11px] text-red-700">
                          {activityFormError ||
                            (createActivityMutation.error instanceof Error
                              ? createActivityMutation.error.message
                              : 'Không thể lưu hoạt động.')}
                        </p>
                      ) : null}
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setActivityFormOpen(false)}
                          disabled={createActivityMutation.isPending}
                        >
                          Hủy
                        </Button>
                        <Button type="submit" size="sm" disabled={createActivityMutation.isPending}>
                          {createActivityMutation.isPending ? 'Đang lưu…' : 'Lưu hoạt động'}
                        </Button>
                      </div>
                    </form>
                  ) : null}
                  {!demoOnly && activityQuery.isPending ? (
                    <p className="mt-3 rounded-lg bg-slate-50 p-3 text-[11px] text-muted">
                      Đang tải lịch sử chăm sóc…
                    </p>
                  ) : !demoOnly && activityQuery.isError ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-lg bg-red-50 p-3 text-[11px] text-red-800"
                    >
                      Không tải được hoạt động: {activityQuery.error.message}
                    </p>
                  ) : selectedActivities.length ? (
                    <div className="mt-3 space-y-3">
                      {selectedActivities.map((activity) => (
                        <article key={activity.id} className="border-l-2 border-brand-200 pl-3">
                          <div className="flex items-center justify-between gap-2">
                            <Badge tone="neutral">{getActivityLabel(activity)}</Badge>
                            <time className="text-[9.5px] text-muted">
                              {formatDate(activity.occurredAt ?? activity.createdAt)}
                            </time>
                          </div>
                          <p className="mt-1.5 text-[11px] font-bold text-ink">
                            {activity.summary}
                          </p>
                          {activity.outcome ? (
                            <p className="mt-1 text-[10px] text-muted">{activity.outcome}</p>
                          ) : null}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-lg bg-slate-50 p-3 text-[11px] text-muted">
                      Chưa có hoạt động chăm sóc được ghi nhận.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="p-6 text-center text-[12px] text-muted">
                Chọn một Lead để xem chi tiết.
              </div>
            )}
          </Card>
        </div>

        <Card className="overflow-hidden">
          <div className="space-y-3 border-b border-line p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-extrabold text-ink">Theo dõi Lead đã phân công</h2>
                <p className="mt-0.5 text-[11px] text-muted">
                  Theo dõi người phụ trách, lịch sử chăm sóc và các Lead cần quản lý hỗ trợ.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <DropdownSelect
                aria-label="Lọc trạng thái Lead đã giao"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as LeadStatus | '')}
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
                aria-label="Lọc nhân viên phụ trách"
                value={ownerFilter}
                onChange={(event) => setOwnerFilter(event.target.value)}
                className="h-10 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink outline-none focus:border-brand-500"
              >
                <option value="">Toàn đội</option>
                {team.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </DropdownSelect>
              <label className="flex h-10 items-center gap-2 rounded-full border border-line bg-white px-3 text-[12px] font-semibold text-ink">
                <input
                  type="checkbox"
                  checked={attentionOnly}
                  onChange={(event) => setAttentionOnly(event.target.checked)}
                  className="accent-brand-600"
                />
                Quá hạn / lâu chưa có hoạt động
              </label>
            </div>
            {monitoredLeads.length > MONITORED_LEADS_PAGE_SIZE ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <span className="text-[11px] text-muted">
                  {showAllMonitored
                    ? `Đang xem toàn bộ ${monitoredLeads.length} Lead`
                    : `Hiển thị ${(currentMonitoredPage - 1) * MONITORED_LEADS_PAGE_SIZE + 1}–${Math.min(
                        currentMonitoredPage * MONITORED_LEADS_PAGE_SIZE,
                        monitoredLeads.length,
                      )} / ${monitoredLeads.length} Lead`}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setShowAllMonitored((current) => !current);
                      setMonitoredPage(1);
                    }}
                  >
                    {showAllMonitored ? 'Thu gọn danh sách' : 'Xem toàn bộ Lead'}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3">Lead / Khách hàng</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-3 py-3">Nhân viên</th>
                  <th className="px-3 py-3">Phân công lúc</th>
                  <th className="px-3 py-3">Chăm sóc gần nhất</th>
                  <th className="px-3 py-3">Lịch tiếp theo</th>
                  <th className="px-3 py-3">Theo dõi</th>
                  {canAssign ? <th className="px-3 py-3 text-right">Thao tác</th> : null}
                </tr>
              </thead>
              <tbody>
                {visibleMonitoredLeads.map((lead) => {
                  const latestAssignment = assignmentHistory.find(
                    (entry) => entry.leadId === lead.id,
                  );
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => setSelectedLeadId(lead.id)}
                      className={`cursor-pointer border-b border-line last:border-0 hover:bg-brand-50/40 ${
                        selectedLead?.id === lead.id ? 'bg-brand-50/60' : 'bg-white'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="text-[11px] font-extrabold text-ink">
                          {lead.customer?.fullName ?? lead.contactFullName ?? 'Chưa có tên khách'}
                        </p>
                        <p className="mt-0.5 text-[10px] text-muted">
                          {lead.leadCode} ·{' '}
                          {lead.customer?.phone ?? lead.contactPhone ?? 'Chưa có số điện thoại'}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={STATUS_TONES[lead.status]}>{STATUS_LABELS[lead.status]}</Badge>
                      </td>
                      <td className="px-3 py-3 text-[11px] font-semibold text-ink">
                        {leadAssigneeLabel(lead.assignedSalesStaffId, team)}
                      </td>
                      <td className="px-3 py-3 text-[10px] text-muted">
                        {demoOnly && latestAssignment
                          ? formatDate(latestAssignment.at)
                          : 'Xem lịch sử Lead'}
                      </td>
                      <td className="px-3 py-3 text-[10px] text-muted">
                        {lead.lastContactDate
                          ? formatDate(lead.lastContactDate)
                          : 'Chưa có hoạt động'}
                      </td>
                      <td
                        className={`px-3 py-3 text-[10px] font-semibold ${
                          isOverdue(lead) ? 'text-red-700' : 'text-muted'
                        }`}
                      >
                        {isOverdue(lead) ? 'Quá hạn · ' : ''}
                        {formatDate(lead.nextFollowUpDate)}
                      </td>
                      <td className="px-3 py-3">
                        {isOverdue(lead) ? (
                          <Badge tone="danger">Quá hạn</Badge>
                        ) : isInactive(lead) ? (
                          <Badge tone="warn">Ít hoạt động</Badge>
                        ) : (
                          <Badge tone="success">Đang theo dõi</Badge>
                        )}
                      </td>
                      {canAssign ? (
                        <td
                          className="px-3 py-3 text-right"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isTerminal(lead)}
                            onClick={() => {
                              setSearchParams(
                                (current) => {
                                  current.delete('customerId');
                                  return current;
                                },
                                { replace: true },
                              );
                              setSelectedLeadId(lead.id);
                              setAssignmentIds([lead.id]);
                            }}
                          >
                            Điều chuyển
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
                {monitoredLeads.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canAssign ? 8 : 7}
                      className="px-4 py-10 text-center text-[12px] text-muted"
                    >
                      Không có Lead đã phân công phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {monitoredLeads.length > MONITORED_LEADS_PAGE_SIZE && !showAllMonitored ? (
            <div className="flex justify-end border-t border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={currentMonitoredPage <= 1}
                  onClick={() => setMonitoredPage((page) => Math.max(1, page - 1))}
                >
                  <ArrowLeft size={14} /> Trước
                </Button>
                <span className="min-w-16 text-center text-[11px] font-semibold text-muted">
                  {currentMonitoredPage} / {monitoredPageCount}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={currentMonitoredPage >= monitoredPageCount}
                  onClick={() => setMonitoredPage((page) => Math.min(monitoredPageCount, page + 1))}
                >
                  Tiếp <ArrowRight size={14} />
                </Button>
              </div>
            </div>
          ) : null}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <div>
              <h2 className="text-[14px] font-extrabold text-ink">Hiệu suất nhân viên</h2>
              <p className="mt-0.5 text-[11px] text-muted">
                {demoOnly
                  ? 'Số liệu liên hệ, chuyển đổi và Lead cần theo dõi trong nhóm phụ trách.'
                  : `Hợp đồng và xe bàn giao theo Lead tạo từ ${formatDate(analyticsRange.from)} đến ${formatDate(analyticsRange.to)}.`}
              </p>
            </div>
            <Badge tone="neutral">Toàn đội</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3">Nhân viên</th>
                  <th className="px-4 py-3">Lead phụ trách</th>
                  <th className="px-4 py-3">Đã liên hệ</th>
                  <th className="px-4 py-3">Tỷ lệ liên hệ</th>
                  <th className="px-4 py-3">Quá hạn</th>
                  <th className="px-4 py-3">Có hợp đồng</th>
                  <th className="px-4 py-3">Xe đã bàn giao</th>
                  <th className="px-4 py-3">Tỷ lệ hợp đồng</th>
                </tr>
              </thead>
              <tbody>
                {!demoOnly && staffConversionQuery.isPending ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-[12px] text-muted">
                      Đang tải analytics nhân viên…
                    </td>
                  </tr>
                ) : !demoOnly && staffConversionQuery.isError ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-[12px] text-red-700">
                      Không tải được analytics nhân viên:{' '}
                      {staffConversionQuery.error instanceof Error
                        ? staffConversionQuery.error.message
                        : 'Lỗi không xác định.'}
                    </td>
                  </tr>
                ) : (
                  performance.map((member) => (
                    <tr key={member.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 text-[12px] font-bold text-ink">{member.name}</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{member.total}</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{member.contacted}</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{member.contactRate}%</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{member.overdue}</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{member.closed}</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{member.handedOver}</td>
                      <td className="px-4 py-3 text-[12px] font-extrabold text-ink">
                        {member.conversion}%
                      </td>
                    </tr>
                  ))
                )}
                {!demoOnly &&
                !staffConversionQuery.isPending &&
                !staffConversionQuery.isError &&
                !performance.length ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-[12px] text-muted">
                      Không có dữ liệu hiệu suất trong khoảng thời gian này.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <div>
              <h2 className="text-[14px] font-extrabold text-ink">Hiệu quả theo nguồn Lead</h2>
              <p className="mt-0.5 text-[11px] text-muted">
                So sánh lượng Lead tiếp nhận và số Lead chuyển thành Customer.
              </p>
            </div>
            <Badge tone="neutral">Theo nguồn</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3">Nguồn tiếp nhận</th>
                  <th className="px-4 py-3">Tổng Lead</th>
                  <th className="px-4 py-3">Chuyển Customer</th>
                  <th className="px-4 py-3">Tỷ lệ chuyển đổi</th>
                </tr>
              </thead>
              <tbody>
                {sourcePerformance.map((source) => (
                  <tr key={source.source} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 text-[12px] font-bold text-ink">
                      {SOURCE_LABELS[source.source]}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-muted">{source.total}</td>
                    <td className="px-4 py-3 text-[12px] text-muted">{source.converted}</td>
                    <td className="px-4 py-3 text-[12px] font-extrabold text-ink">
                      {source.conversion}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <div>
              <h2 className="text-[14px] font-extrabold text-ink">Chuyển đổi theo mức tiềm năng</h2>
              <p className="mt-0.5 text-[11px] text-muted">
                {demoOnly
                  ? 'Dữ liệu minh họa theo mức Hot, Warm và Cold.'
                  : `Analytics backend từ ${formatDate(analyticsRange.from)} đến ${formatDate(analyticsRange.to)}.`}
              </p>
            </div>
            <Badge tone="neutral">Lead classification</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left">
              <thead>
                <tr className="border-b border-line bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3">Mức tiềm năng</th>
                  <th className="px-4 py-3">Tổng Lead</th>
                  <th className="px-4 py-3">Có hợp đồng</th>
                  <th className="px-4 py-3">Xe đã bàn giao</th>
                  <th className="px-4 py-3">Tỷ lệ hợp đồng</th>
                </tr>
              </thead>
              <tbody>
                {!demoOnly && classificationQuery.isPending ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[12px] text-muted">
                      Đang tải phân loại Lead…
                    </td>
                  </tr>
                ) : !demoOnly && classificationQuery.isError ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[12px] text-red-700">
                      Không tải được analytics phân loại:{' '}
                      {classificationQuery.error instanceof Error
                        ? classificationQuery.error.message
                        : 'Lỗi không xác định.'}
                    </td>
                  </tr>
                ) : (
                  classificationRows.map((bucket) => (
                    <tr key={bucket.classification} className="border-b border-line last:border-0">
                      <td className="px-4 py-3 text-[12px] font-bold text-ink">
                        {TEMPERATURE_LABELS[bucket.classification]}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-muted">{bucket.totalLeads}</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{bucket.closedLeads}</td>
                      <td className="px-4 py-3 text-[12px] text-muted">{bucket.handedOverLeads}</td>
                      <td className="px-4 py-3 text-[12px] font-extrabold text-ink">
                        {bucket.conversionRate === null ? '—' : `${bucket.conversionRate}%`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-line p-4">
            <h2 className="text-[14px] font-extrabold text-ink">Lịch sử thay đổi phân công</h2>
            <p className="mt-0.5 text-[11px] text-muted">
              {demoOnly
                ? 'Các thao tác trong phiên minh họa hiện tại.'
                : 'Lịch sử được lưu trên hệ thống theo từng Lead.'}
            </p>
          </div>
          {!demoOnly ? (
            selectedLead ? (
              <LeadAssignmentHistory key={selectedLead.id} leadId={selectedLead.id} team={team} />
            ) : (
              <p className="p-4">Chọn Lead để xem lịch sử phân công.</p>
            )
          ) : selectedAssignmentHistory.length ? (
            <ul className="divide-y divide-line">
              {selectedAssignmentHistory.map((entry, index) => (
                <li
                  key={`${entry.leadId}-${entry.at}-${index}`}
                  className="flex flex-wrap items-start justify-between gap-2 px-4 py-3"
                >
                  <div>
                    <p className="text-[11.5px] font-bold text-ink">
                      {entry.from} <span className="text-muted">→</span> {entry.to}
                    </p>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {entry.reason || 'Không ghi lý do'}
                    </p>
                  </div>
                  <time className="text-[10px] text-muted">{formatDate(entry.at)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-5 text-[11px] text-muted">
              Chọn Lead và thực hiện phân công để xem lịch sử thay đổi tại đây.
            </p>
          )}
        </Card>
      </>

      {assignmentIds && canAssign ? (
        <AssignmentDialog
          count={assignmentIds.length}
          team={assignableStaff}
          workload={workload}
          teamNotice={
            demoOnly
              ? undefined
              : leadAssigneesQuery.isError
                ? `Không tải được danh sách nhân viên: ${leadAssigneesQuery.error.message}`
                : leadAssigneesQuery.isPending
                  ? 'Đang tải danh sách nhân viên Sales…'
                  : undefined
          }
          onClose={() => setAssignmentIds(null)}
          onAssign={assignLeads}
        />
      ) : null}
      {createDialogOpen && canAssign && !demoOnly ? (
        <LeadCreateDialog
          demoMode={false}
          accessToken={session?.accessToken}
          assigneeOptions={assignableStaff}
          assigneeNotice={
            leadAssigneesQuery.isError
              ? `Không tải được danh sách nhân viên: ${leadAssigneesQuery.error.message}`
              : leadAssigneesQuery.isPending
                ? 'Đang tải danh sách nhân viên Sales…'
                : undefined
          }
          onClose={() => setCreateDialogOpen(false)}
          onCreate={createLead}
        />
      ) : null}
      {conversionLeadId && canAssign && !demoOnly ? (
        conversionLead ? (
          <LeadCustomerConversionDialog
            key={conversionLead.id}
            lead={conversionLead}
            open
            onClose={() => setConversionLeadId(null)}
          />
        ) : null
      ) : null}
    </div>
  );
}
