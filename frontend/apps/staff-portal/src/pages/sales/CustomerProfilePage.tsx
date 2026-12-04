<<<<<<< Updated upstream
import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CarFront,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  FileText,
  Mail,
  MapPin,
  MessageSquareText,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react';
=======
import { useState, type FormEvent } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Database, RefreshCw } from 'lucide-react';
import { useAuth } from '@mekong/auth';
>>>>>>> Stashed changes
import { Link } from 'react-router-dom';
import { Badge, Button, Card, CardHead, PageHeader } from '@mekong/ui';
import { useAuth } from '@mekong/auth';
import { demoCustomers } from '../../features/sales/data/demo-customers';
import { demoLeadActivities } from '../../features/sales/data/demo-lead-activities';
import { demoLeads } from '../../features/sales/data/demo-leads';
<<<<<<< Updated upstream
import { useLeadActivities, useCreateLeadActivity } from '../../features/sales/hooks/use-lead-activities';
import { useCustomerContracts, useCustomerHandovers } from '../../features/sales/hooks/use-customer-sales';
import { useLeads } from '../../features/sales/hooks/use-leads';
import { useLeadQuotations, useLeadTestDrives } from '../../features/sales/hooks/use-lead-workflows';
import { useCustomer } from '../../features/sales/hooks/use-customers';
import type { CustomerSalesContract } from '../../features/sales/services/customer-sales';
import { SalesApiError } from '../../features/sales/services/sales-api';
import type {
  CustomerResponse,
  LeadActivityResponse,
  LeadActivityType,
=======
import { useCreateLeadActivity } from '../../features/sales/hooks/use-lead-activities';
import { useLeadMetrics } from '../../features/sales/hooks/use-leads';
import { useCustomer, usePatchCustomer } from '../../features/sales/hooks/use-customers';
import {
  listContractHandovers,
  listCustomerContracts,
} from '../../features/sales/services/customer-workflows';
import { listLeadActivities } from '../../features/sales/services/lead-activities';
import { listLeadQuotations } from '../../features/sales/services/quotations';
import { SalesApiError } from '../../features/sales/services/sales-api';
import { listLeadTestDrives } from '../../features/sales/services/test-drives';
import type {
  CustomerContractResponse,
  CustomerHandoverResponse,
  CustomerResponse,
  LeadActivityResponse,
>>>>>>> Stashed changes
  LeadListFilters,
  LeadResponse,
  LeadStatus,
  PreferredContactMethod,
} from '../../features/sales/types';
<<<<<<< Updated upstream
=======

const CUSTOMER_PROFILE_LEADS: LeadListFilters = {
  page: 1,
  pageSize: 100,
  q: '',
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: 'Mới',
  CONTACTED: 'Đang chăm sóc',
  TEST_DRIVEN: 'Đã lái thử',
  NEGOTIATING: 'Thương lượng',
  WON: 'Đã mua xe',
  LOST: 'Đã đóng',
};

const LEAD_STATUS_TONES: Record<LeadStatus, 'neutral' | 'brand' | 'success' | 'warn' | 'danger'> = {
  NEW: 'brand',
  CONTACTED: 'warn',
  TEST_DRIVEN: 'brand',
  NEGOTIATING: 'warn',
  WON: 'success',
  LOST: 'neutral',
};
>>>>>>> Stashed changes

const CONTACT_METHOD_LABELS: Record<PreferredContactMethod, string> = {
  PHONE: 'Điện thoại',
  EMAIL: 'Email',
  SMS: 'SMS',
  OTHER: 'Khác',
};

const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: 'Mới',
  CONTACTED: 'Đang liên hệ',
  TEST_DRIVEN: 'Đã lái thử',
  NEGOTIATING: 'Đang thương lượng',
  WON: 'Đã mua xe',
  LOST: 'Không còn nhu cầu',
};

const LEAD_SOURCE_LABELS: Record<LeadResponse['source'], string> = {
  WEB_PORTAL: 'Cổng khách hàng',
  SHOWROOM_DIRECT: 'Khách tại showroom',
  HOTLINE: 'Hotline',
  FACEBOOK: 'Facebook',
  EVENT: 'Sự kiện',
  SHOWROOM: 'Showroom',
  WEBSITE: 'Website',
  PHONE: 'Điện thoại',
  REFERRAL: 'Giới thiệu',
  OTHER: 'Khác',
};

const ACTIVITY_LABELS: Record<LeadActivityType, string> = {
  CALL: 'Cuộc gọi',
  EMAIL: 'Email',
  MEETING: 'Gặp mặt',
  CONSULTATION: 'Tư vấn',
  TEST_DRIVE: 'Lái thử',
  NOTE: 'Ghi chú',
  FOLLOW_UP: 'Chăm sóc',
  STATUS_CHANGE: 'Cập nhật trạng thái',
};

const ACTIVITY_OPTIONS: LeadActivityType[] = [
  'CALL',
  'CONSULTATION',
  'MEETING',
  'TEST_DRIVE',
  'FOLLOW_UP',
  'NOTE',
];

const CONTRACT_STATUS_LABELS: Record<CustomerSalesContract['contractStatus'], string> = {
  DRAFT: 'Đang soạn',
  DEPOSITED: 'Đã đặt cọc',
  DISBURSED: 'Đã giải ngân',
  FULLY_PAID: 'Đã thanh toán đủ',
  CANCELLED: 'Đã hủy',
};

const PAYMENT_METHOD_LABELS: Record<CustomerSalesContract['paymentMethodExpected'], string> = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  FINANCING: 'Trả góp / tài chính',
  OTHER: 'Khác',
};

const LEAD_FILTERS: Omit<LeadListFilters, 'q'> = {
  page: 1,
  pageSize: 100,
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

function formatDate(value: string | null, withTime = false): string {
  if (!value) return 'Chưa cập nhật';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Thời gian không hợp lệ';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date);
}

<<<<<<< Updated upstream
function formatCurrency(value: number | string | null): string {
  if (value === null) return 'Chưa cập nhật';
=======
function formatCurrency(value: number | string): string {
>>>>>>> Stashed changes
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Chưa cập nhật';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

<<<<<<< Updated upstream
function formatBudget(lead: LeadResponse | undefined): string {
  if (!lead || (lead.budgetMin === null && lead.budgetMax === null)) return 'Chưa cập nhật';
  if (lead.budgetMin !== null && lead.budgetMax !== null) {
    return `${formatCurrency(lead.budgetMin)} – ${formatCurrency(lead.budgetMax)}`;
  }
  return formatCurrency(lead.budgetMin ?? lead.budgetMax);
}

function getPaymentProgress(contract: CustomerSalesContract): number {
  const total = Number(contract.totalPrice);
  const paid = Number(contract.paidAmount);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(paid)) return 0;
  return Math.min(100, Math.max(0, (paid / total) * 100));
}

=======
>>>>>>> Stashed changes
function maskIdentityNumber(value: string | null): string {
  if (!value) return 'Chưa cập nhật';
  return `${'•'.repeat(Math.max(value.length - 4, 0))}${value.slice(-4)}`;
}

function toLocalDateTimeInput(value: Date): string {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof SalesApiError || error instanceof Error) return error.message;
  return fallback;
}

function initials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0]?.toLocaleUpperCase('vi') ?? '')
    .join('');
}

function staffLabel(staffId: string | null, demoOnly: boolean): string {
  if (!staffId) return 'Chưa phân công';
  if (demoOnly && staffId === 'demo-sales-1') return 'Tư vấn viên 01';
  if (demoOnly && staffId === 'demo-sales-2') return 'Tư vấn viên 02';
  return `Nhân viên · ${staffId.slice(0, 8)}`;
}

function getFollowUpHealth(lead: LeadResponse | undefined): {
  label: string;
  detail: string;
  tone: 'danger' | 'warn' | 'success' | 'neutral';
} {
  if (!lead) return { label: 'Chưa có Lead', detail: 'Chưa có dữ liệu theo dõi chăm sóc.', tone: 'neutral' };
  if (lead.status === 'WON' || lead.status === 'LOST') {
    return { label: 'Đã kết thúc', detail: 'Lead đã ở trạng thái kết thúc.', tone: 'success' };
  }
  if (!lead.assignedSalesStaffId) {
    return { label: 'Chưa phân công', detail: 'Cần phân công nhân viên phụ trách Lead.', tone: 'warn' };
  }
  const nextFollowUp = lead.nextFollowUpDate ? Date.parse(lead.nextFollowUpDate) : null;
  if (nextFollowUp !== null && Number.isFinite(nextFollowUp) && nextFollowUp < Date.now()) {
    return { label: 'Quá hạn chăm sóc', detail: `Lịch hẹn ${formatDate(lead.nextFollowUpDate, true)} chưa hoàn tất.`, tone: 'danger' };
  }
  const lastContact = lead.lastContactDate ? Date.parse(lead.lastContactDate) : null;
  if (lastContact === null || !Number.isFinite(lastContact) || Date.now() - lastContact > 3 * 24 * 60 * 60 * 1000) {
    return { label: 'Cần theo dõi', detail: 'Đã hơn 3 ngày hoặc chưa có lần chăm sóc gần nhất.', tone: 'warn' };
  }
  if (nextFollowUp !== null) {
    const now = new Date();
    const due = new Date(nextFollowUp);
    if (now.toDateString() === due.toDateString()) {
      return { label: 'Đến hạn hôm nay', detail: `Lịch chăm sóc ${formatDate(lead.nextFollowUpDate, true)}.`, tone: 'warn' };
    }
  }
  return { label: 'Đang theo dõi', detail: 'Chưa ghi nhận dấu hiệu chăm sóc quá hạn.', tone: 'success' };
}

function ProfileField({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-line bg-white px-3.5 py-3">
      {icon ? <span className="mt-0.5 text-muted">{icon}</span> : null}
      <div className="min-w-0">
        <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-1 break-words text-[13px] font-semibold text-ink">{value}</p>
      </div>
    </div>
  );
}

<<<<<<< Updated upstream
function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-mist-1/60 px-4 py-6 text-center text-[12px] leading-relaxed text-muted">
      {children}
    </div>
  );
}

function ActivityForm({
  leadId,
  onSaved,
}: {
  leadId: string;
  onSaved: () => void;
}) {
  const mutation = useCreateLeadActivity(leadId);
  const [activityType, setActivityType] = useState<LeadActivityType>('CONSULTATION');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [outcome, setOutcome] = useState('');
  const [nextActionAt, setNextActionAt] = useState('');
  const [formError, setFormError] = useState('');
  const fieldClass =
    'mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-[12px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const occurredAt = new Date();
    const nextAction = nextActionAt ? new Date(nextActionAt) : null;
    if (activityType === 'FOLLOW_UP' && !nextAction) {
      setFormError('Chọn ngày giờ để lưu lịch chăm sóc.');
      return;
    }
    if (nextAction && (Number.isNaN(nextAction.getTime()) || nextAction <= occurredAt)) {
      setFormError('Lịch chăm sóc tiếp theo phải sau thời điểm ghi nhận.');
      return;
    }
    setFormError('');
    mutation.mutate(
      {
        activityType,
        summary: summary.trim(),
        ...(details.trim() ? { details: details.trim() } : {}),
        ...(outcome.trim() ? { outcome: outcome.trim() } : {}),
        occurredAt: occurredAt.toISOString(),
        ...(nextAction ? { nextActionAt: nextAction.toISOString() } : {}),
      },
      { onSuccess: onSaved },
=======
function CustomerEditDialog({
  customer,
  onClose,
}: {
  customer: CustomerResponse;
  onClose: () => void;
}) {
  const mutation = usePatchCustomer(customer.id);
  const [fullName, setFullName] = useState(customer.fullName);
  const [phone, setPhone] = useState(customer.phone);
  const [email, setEmail] = useState(customer.email ?? '');
  const [address, setAddress] = useState(customer.address ?? '');
  const fieldClass =
    'mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    mutation.mutate(
      {
        fullName: fullName.trim(),
        phone: phone.replace(/\s/g, ''),
        email: email.trim() || null,
        address: address.trim() || null,
      },
      { onSuccess: onClose },
>>>>>>> Stashed changes
    );
  };

  return (
<<<<<<< Updated upstream
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-[11px] font-bold text-ink">
          Loại hoạt động
          <select
            value={activityType}
            onChange={(event) => setActivityType(event.target.value as LeadActivityType)}
            className={fieldClass}
          >
            {ACTIVITY_OPTIONS.map((type) => (
              <option key={type} value={type}>{ACTIVITY_LABELS[type]}</option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] font-bold text-ink">
          Lịch chăm sóc tiếp theo {activityType === 'FOLLOW_UP' ? <span className="text-red-600">*</span> : null}
          <input
            type="datetime-local"
            min={toLocalDateTimeInput(new Date(Date.now() + 60_000))}
            value={nextActionAt}
            onChange={(event) => setNextActionAt(event.target.value)}
            className={fieldClass}
          />
        </label>
      </div>
      <label className="block text-[11px] font-bold text-ink">
        Nội dung ghi nhận
        <input
          required
          maxLength={240}
          value={summary}
          onChange={(event) => setSummary(event.target.value)}
          className={fieldClass}
          placeholder="Ví dụ: Tư vấn phiên bản và thời gian giao xe"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-[11px] font-bold text-ink">
          Ghi chú
          <textarea
            rows={2}
            maxLength={2000}
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-[12px] text-ink outline-none focus:border-brand-500"
          />
        </label>
        <label className="block text-[11px] font-bold text-ink">
          Phản hồi khách hàng
          <textarea
            rows={2}
            maxLength={1000}
            value={outcome}
            onChange={(event) => setOutcome(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-[12px] text-ink outline-none focus:border-brand-500"
          />
        </label>
      </div>
      {formError || mutation.isError ? (
        <p role="alert" className="text-[11.5px] font-semibold text-red-700">
          {formError || getErrorMessage(mutation.error, 'Không thể lưu hoạt động.')}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onSaved}>Hủy</Button>
        <Button type="submit" size="sm" disabled={mutation.isPending}>
          {mutation.isPending ? 'Đang lưu…' : 'Lưu hoạt động'}
        </Button>
      </div>
    </form>
  );
}

function ActivityTimeline({ activities }: { activities: LeadActivityResponse[] }) {
  if (activities.length === 0) {
    return <EmptyState>Chưa có hoạt động chăm sóc nào được ghi nhận cho khách hàng này.</EmptyState>;
  }
  return (
    <ol className="space-y-0">
      {activities.map((activity, index) => (
        <li key={activity.id} className="relative flex gap-3 pb-5 last:pb-0">
          {index < activities.length - 1 ? (
            <span className="absolute left-[13px] top-7 h-[calc(100%-16px)] w-px bg-line" />
          ) : null}
          <span className="relative z-10 grid size-7 shrink-0 place-items-center rounded-full border border-brand-100 bg-brand-50 text-brand-700">
            {activity.activityType === 'CALL' ? <Phone size={13} /> : <MessageSquareText size={13} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <p className="text-[12px] font-extrabold text-ink">{activity.summary}</p>
              <time className="text-[10.5px] text-muted">{formatDate(activity.occurredAt, true)}</time>
            </div>
            <p className="mt-1 text-[10.5px] font-bold text-brand-700">{ACTIVITY_LABELS[activity.activityType]}</p>
            {activity.details ? <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{activity.details}</p> : null}
            {activity.outcome ? (
              <p className="mt-1 text-[11px] text-ink"><span className="font-bold">Phản hồi:</span> {activity.outcome}</p>
            ) : null}
            {activity.nextActionAt ? (
              <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[10.5px] font-semibold text-amber-800">
                <CalendarClock size={12} /> Hẹn chăm sóc {formatDate(activity.nextActionAt, true)}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
=======
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px]">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-edit-title"
        className="w-full max-w-xl rounded-2xl border border-line bg-white shadow-2xl"
      >
        <form onSubmit={submit} className="space-y-4 p-5">
          <h2 id="customer-edit-title" className="text-[17px] font-extrabold text-ink">
            Chỉnh sửa hồ sơ khách hàng
          </h2>
          <label className="block text-[11px] font-bold text-ink">
            Họ và tên
            <input
              required
              maxLength={160}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={fieldClass}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-[11px] font-bold text-ink">
              Số điện thoại
              <input
                required
                type="tel"
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="block text-[11px] font-bold text-ink">
              Email
              <input
                type="email"
                maxLength={128}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={fieldClass}
              />
            </label>
          </div>
          <label className="block text-[11px] font-bold text-ink">
            Địa chỉ
            <textarea
              maxLength={500}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={`${fieldClass} h-20 py-2`}
            />
          </label>
          {mutation.isError ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11.5px] text-red-800">
              {mutation.error instanceof Error
                ? mutation.error.message
                : 'Không thể cập nhật hồ sơ.'}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}

function CustomerActivityDialog({ lead, onClose }: { lead: LeadResponse; onClose: () => void }) {
  const mutation = useCreateLeadActivity(lead.id);
  const [activityType, setActivityType] = useState<'CALL' | 'NOTE' | 'FOLLOW_UP'>('NOTE');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [nextActionAt, setNextActionAt] = useState('');
  const [validationError, setValidationError] = useState('');
  const fieldClass =
    'mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextAction = nextActionAt ? new Date(nextActionAt) : null;
    if (!summary.trim()) {
      setValidationError('Vui lòng nhập nội dung tương tác.');
      return;
    }
    if (activityType === 'FOLLOW_UP' && !nextAction) {
      setValidationError('Vui lòng chọn thời gian nhắc chăm sóc.');
      return;
    }
    if (nextAction && (Number.isNaN(nextAction.getTime()) || nextAction <= new Date())) {
      setValidationError('Lịch nhắc phải ở thời điểm trong tương lai.');
      return;
    }
    setValidationError('');
    mutation.mutate(
      {
        activityType,
        summary: summary.trim(),
        details: details.trim() || undefined,
        occurredAt: new Date().toISOString(),
        ...(nextAction ? { nextActionAt: nextAction.toISOString() } : {}),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px]">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-activity-title"
        className="w-full max-w-xl rounded-2xl border border-line bg-white shadow-2xl"
      >
        <form onSubmit={submit} className="space-y-4 p-5">
          <h2 id="customer-activity-title" className="text-[17px] font-extrabold text-ink">
            Ghi nhận chăm sóc khách hàng
          </h2>
          <label className="block text-[11px] font-bold text-ink">
            Loại tương tác
            <select
              value={activityType}
              onChange={(event) => {
                const value = event.target.value;
                if (value === 'CALL' || value === 'NOTE' || value === 'FOLLOW_UP') {
                  setActivityType(value);
                }
              }}
              className={fieldClass}
            >
              <option value="NOTE">Ghi chú</option>
              <option value="CALL">Gọi điện</option>
              <option value="FOLLOW_UP">Nhắc chăm sóc</option>
            </select>
          </label>
          <label className="block text-[11px] font-bold text-ink">
            Nội dung
            <input
              required
              maxLength={300}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block text-[11px] font-bold text-ink">
            Chi tiết
            <textarea
              maxLength={2000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className={`${fieldClass} h-20 py-2`}
            />
          </label>
          <label className="block text-[11px] font-bold text-ink">
            Lịch nhắc tiếp theo <span className="font-normal text-muted">(không bắt buộc)</span>
            <input
              required={activityType === 'FOLLOW_UP'}
              type="datetime-local"
              value={nextActionAt}
              onChange={(e) => setNextActionAt(e.target.value)}
              className={fieldClass}
            />
          </label>
          {validationError ? (
            <p role="alert" className="text-[11px] text-red-700">
              {validationError}
            </p>
          ) : null}
          {mutation.isError ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11.5px] text-red-800">
              {mutation.error instanceof Error
                ? mutation.error.message
                : 'Không thể lưu tương tác.'}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Đang lưu…' : 'Lưu tương tác'}
            </Button>
          </div>
        </form>
      </section>
    </div>
>>>>>>> Stashed changes
  );
}

export function CustomerProfilePage({
  customerId,
  demoOnly = false,
  managerView = false,
}: {
  customerId: string;
  demoOnly?: boolean;
  managerView?: boolean;
}) {
<<<<<<< Updated upstream
  const { user } = useAuth();
  const [activityFormOpen, setActivityFormOpen] = useState(false);
  const [identityVisible, setIdentityVisible] = useState(false);
  const isManager = user?.roles.some((role) => role === 'SALES_MANAGER' || role === 'GENERAL_MANAGER') ?? false;
  const canManageTeam = user?.roles.includes('SALES_MANAGER') ?? false;
  const customerQuery = useCustomer(customerId, !demoOnly);
  const customer: CustomerResponse | undefined = demoOnly
    ? demoCustomers.find((item) => item.id === customerId)
    : customerQuery.data;
  const leadLookup = useLeads(
    { ...LEAD_FILTERS, q: customer?.fullName ?? '' },
    !demoOnly && Boolean(customer),
  );
  const customerLeads = useMemo(() => {
    if (demoOnly) return demoLeads.filter((lead) => lead.customerId === customer?.id);
    return (leadLookup.data?.items ?? []).filter((lead) => lead.customerId === customer?.id);
  }, [customer?.id, demoOnly, leadLookup.data?.items]);
  const lead = customerLeads[0];
  const activitiesQuery = useLeadActivities(lead?.id ?? null, !demoOnly);
  const quotationsQuery = useLeadQuotations(lead?.id ?? null, !demoOnly);
  const testDrivesQuery = useLeadTestDrives(lead?.id ?? null, !demoOnly);
  const contractsQuery = useCustomerContracts(customerId, !demoOnly);
  const contractIds = useMemo(
    () => contractsQuery.data?.items.map((contract) => contract.id) ?? [],
    [contractsQuery.data?.items],
  );
  const handoversQuery = useCustomerHandovers(contractIds, !demoOnly);
  const activities = demoOnly
    ? demoLeadActivities.filter((activity) => activity.leadId === lead?.id)
    : [...(activitiesQuery.data?.items ?? [])].sort((a, b) =>
        (b.occurredAt ?? '').localeCompare(a.occurredAt ?? ''),
      );
  const leadStatusTone = lead?.status === 'WON' ? 'success' : lead?.status === 'LOST' ? 'neutral' : 'brand';
  const followUpHealth = getFollowUpHealth(lead);
  const errorMessage = getErrorMessage(customerQuery.error, 'Không thể tải hồ sơ khách hàng.');
=======
  const { session, user } = useAuth();
  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'interactions'
    | 'needs'
    | 'test-drives'
    | 'quotations'
    | 'contracts'
    | 'payments'
    | 'handover'
    | 'care'
  >('overview');
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [recordingActivity, setRecordingActivity] = useState(false);
  const canWrite =
    user?.roles.includes('CAR_SALES_STAFF') === true ||
    user?.roles.includes('SALES_MANAGER') === true;
  const accessToken = session?.accessToken;
  const apiReady = Boolean(!demoOnly && accessToken && !accessToken.startsWith('demo.'));
  const customerQuery = useCustomer(customerId, !demoOnly);
  const customer = demoOnly
    ? demoCustomers.find((item) => item.id === customerId)
    : customerQuery.data;
  const customerLeadsQuery = useLeadMetrics(
    { ...CUSTOMER_PROFILE_LEADS, customerId },
    !demoOnly && Boolean(customerId),
  );
  const customerLeads = demoOnly
    ? demoLeads.filter((lead) => lead.customerId === customerId)
    : (customerLeadsQuery.data?.items ?? []);
  const latestLead =
    [...customerLeads].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0] ?? null;
  const activityQueries = useQueries({
    queries: customerLeads.map((lead) => ({
      queryKey: ['sales', 'lead-activities', user?.id, lead.id],
      enabled: apiReady && (activeTab === 'interactions' || activeTab === 'care'),
      queryFn: () => {
        if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
        return listLeadActivities(lead.id, accessToken);
      },
    })),
  });
  const testDriveQueries = useQueries({
    queries: customerLeads.map((lead) => ({
      queryKey: ['sales', 'lead-test-drives', user?.id, lead.id],
      enabled: apiReady && activeTab === 'test-drives',
      queryFn: () => {
        if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
        return listLeadTestDrives(lead.id, accessToken);
      },
    })),
  });
  const quotationQueries = useQueries({
    queries: customerLeads.map((lead) => ({
      queryKey: ['sales', 'lead-quotations', user?.id, lead.id],
      enabled: apiReady && activeTab === 'quotations',
      queryFn: () => {
        if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
        return listLeadQuotations(lead.id, accessToken);
      },
    })),
  });
  const contractsQuery = useQuery({
    queryKey: ['sales', 'customer-contracts', user?.id, customerId],
    enabled:
      apiReady && Boolean(customerId) && ['contracts', 'payments', 'handover'].includes(activeTab),
    queryFn: () => {
      if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listCustomerContracts(customerId, accessToken);
    },
  });
  const contracts: CustomerContractResponse[] = demoOnly ? [] : (contractsQuery.data ?? []);
  const handoverQueries = useQueries({
    queries: contracts.map((contract) => ({
      queryKey: ['sales', 'contract-handovers', user?.id, contract.id],
      enabled: apiReady && activeTab === 'handover',
      queryFn: () => {
        if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
        return listContractHandovers(contract.id, accessToken);
      },
    })),
  });
  const activities: LeadActivityResponse[] = demoOnly
    ? demoLeadActivities.filter((activity) =>
        customerLeads.some((lead) => lead.id === activity.leadId),
      )
    : activityQueries.flatMap((query) => query.data?.items ?? []);
  const testDrives = testDriveQueries.flatMap((query) => query.data?.items ?? []);
  const quotations = quotationQueries.flatMap((query) => query.data?.items ?? []);
  const handovers: CustomerHandoverResponse[] = handoverQueries.flatMap(
    (query) => query.data ?? [],
  );
  const allActivitiesPending = !demoOnly && activityQueries.some((query) => query.isPending);
  const allActivitiesError = demoOnly
    ? undefined
    : activityQueries.find((query) => query.isError)?.error;
  const testDrivesError = demoOnly
    ? undefined
    : testDriveQueries.find((query) => query.isError)?.error;
  const quotationsError = demoOnly
    ? undefined
    : quotationQueries.find((query) => query.isError)?.error;
  const handoversError = demoOnly
    ? undefined
    : handoverQueries.find((query) => query.isError)?.error;
  const orderedActivities = [...activities].sort(
    (left, right) =>
      Date.parse(right.occurredAt ?? right.createdAt ?? '') -
      Date.parse(left.occurredAt ?? left.createdAt ?? ''),
  );
  const tabs = [
    ['overview', 'Tổng quan'],
    ['interactions', 'Lịch sử tương tác'],
    ['needs', 'Nhu cầu mua xe'],
    ['test-drives', 'Lịch lái thử'],
    ['quotations', 'Báo giá'],
    ['contracts', 'Hợp đồng'],
    ['payments', 'Đặt cọc / Thanh toán'],
    ['handover', 'Bàn giao xe'],
    ['care', 'Chăm sóc khách hàng'],
  ] as const;
  const errorMessage =
    customerQuery.error instanceof SalesApiError
      ? customerQuery.error.message
      : customerQuery.error instanceof Error
        ? customerQuery.error.message
        : 'Không thể tải hồ sơ khách hàng.';
>>>>>>> Stashed changes

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={isManager ? 'Quản lý · Kinh doanh' : 'Kinh doanh · CRM'}
        title="Hồ sơ khách hàng"
        sub={
          isManager
            ? 'Theo dõi phân công, chất lượng chăm sóc và cơ hội bán hàng của khách hàng.'
            : 'Customer 360 · Thông tin, nhu cầu mua xe và lịch sử chăm sóc.'
        }
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            {customer && canWrite && !demoOnly ? (
              <Button size="sm" variant="outline" onClick={() => setEditingCustomer(true)}>
                Chỉnh sửa hồ sơ
              </Button>
            ) : null}
            <Link
              to="/staff/sales/customers"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-white px-3 text-[11.5px] font-bold text-ink hover:bg-mist-1"
            >
              <ArrowLeft size={14} /> Danh sách khách hàng
            </Link>
          </div>
        }
      />

      {demoOnly ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <p>Đang xem dữ liệu minh họa. Hoạt động và thông tin bán hàng không được lưu vào Backend.</p>
        </div>
      ) : null}

      {!demoOnly && customerQuery.isPending ? (
        <Card>
          <div className="flex items-center gap-2 p-6 text-[12px] text-muted" role="status">
            <RefreshCw size={15} className="animate-spin" /> Đang tải hồ sơ khách hàng…
          </div>
        </Card>
      ) : null}

      {!demoOnly && customerQuery.isError ? (
        <Card>
          <div className="flex items-start gap-2 p-5 text-[12px] text-red-700" role="alert">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Không thể tải hồ sơ khách hàng</p>
              <p className="mt-1">{errorMessage}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => void customerQuery.refetch()}
                disabled={customerQuery.isFetching}
              >
                Thử lại
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {customer ? (
        <>
<<<<<<< Updated upstream
          <Card className="overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-brand-700 via-brand-500 to-amber-400" />
            <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-brand-50 text-[20px] font-extrabold text-brand-800 ring-1 ring-brand-100">
                  {initials(customer.fullName)}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-[21px] font-extrabold tracking-tight text-ink">{customer.fullName}</h1>
                    {lead ? <Badge tone={leadStatusTone}>{LEAD_STATUS_LABELS[lead.status]}</Badge> : <Badge tone="neutral">Chưa có Lead</Badge>}
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-muted">Mã hồ sơ · {customer.id}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted">
                    <span className="inline-flex items-center gap-1.5"><Phone size={13} /> {customer.phone}</span>
                    {customer.email ? <span className="inline-flex items-center gap-1.5"><Mail size={13} /> {customer.email}</span> : null}
                    {lead?.leadCode ? <span className="font-mono">{lead.leadCode}</span> : null}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {isManager ? (
                  <>
                    <Badge tone={canManageTeam ? 'brand' : 'neutral'}>
                      {canManageTeam ? 'Quản lý phân công' : 'Quyền xem tổng quan'}
                    </Badge>
                    <Link
                      to="/staff/sales/lead-management"
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand-700 px-4 text-[11.5px] font-bold text-white transition hover:bg-brand-800"
                    >
                      <Users size={14} /> Mở điều phối đội Sale
                    </Link>
                  </>
                ) : (
                  <>
                    <a
                      href={`tel:${customer.phone.replace(/\s/g, '')}`}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand-700 px-4 text-[11.5px] font-bold text-white transition hover:bg-brand-800"
                    >
                      <Phone size={14} /> Gọi khách hàng
                    </a>
                    {customer.email ? (
                  <a
                    href={`mailto:${customer.email}`}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line bg-white px-4 text-[11.5px] font-bold text-ink hover:bg-mist-1"
                  >
                    <Mail size={14} /> Gửi email
                  </a>
                    ) : null}
                  </>
                )}
                {lead && !demoOnly && !isManager ? (
                  <Button variant="outline" onClick={() => setActivityFormOpen((open) => !open)}>
                    <MessageSquareText size={14} /> Ghi nhận chăm sóc
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="grid border-t border-line bg-mist-1/50 sm:grid-cols-2 lg:grid-cols-4">
              <div className="border-b border-line px-5 py-3 lg:border-b-0 lg:border-r">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Nhu cầu xe</p>
                <p className="mt-1 text-[12.5px] font-extrabold text-ink">
                  {lead?.interestedModelId ? `Đang tìm hiểu mẫu xe #${lead.interestedModelId}` : 'Chưa cập nhật'}
                </p>
              </div>
              <div className="border-b border-line px-5 py-3 sm:border-l lg:border-b-0 lg:border-r">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Ngân sách dự kiến</p>
                <p className="mt-1 text-[12.5px] font-extrabold text-ink">{formatBudget(lead)}</p>
              </div>
              <div className="border-b border-line px-5 py-3 lg:border-b-0 lg:border-r">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Chăm sóc gần nhất</p>
                <p className="mt-1 text-[12.5px] font-extrabold text-ink">{formatDate(lead?.lastContactDate ?? null, true)}</p>
              </div>
              <div className="px-5 py-3 sm:border-l lg:border-l-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Lịch chăm sóc tiếp theo</p>
                <p className="mt-1 text-[12.5px] font-extrabold text-ink">{formatDate(lead?.nextFollowUpDate ?? null, true)}</p>
              </div>
            </div>
          </Card>

          {!demoOnly && leadLookup.isError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[11.5px] text-red-800" role="alert">
              Không thể tải liên kết khách tiềm năng: {getErrorMessage(leadLookup.error, 'Lỗi Sales API.')}
            </div>
          ) : null}

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.8fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <Card>
                <CardHead
                  title={isManager ? 'Dữ liệu hồ sơ Customer' : 'Thông tin cá nhân'}
                  sub={
                    isManager
                      ? 'Các trường hồ sơ được Sales API trả về từ dữ liệu Customer.'
                      : 'Thông tin liên hệ và nhận diện khách hàng.'
                  }
                />
                <div className="grid gap-3 p-4 sm:grid-cols-2">
                  <ProfileField label="Họ và tên" value={customer.fullName} icon={<UserRound size={15} />} />
                  <ProfileField label="Số điện thoại" value={customer.phone} icon={<Phone size={15} />} />
                  <ProfileField label="Email" value={customer.email ?? 'Chưa cập nhật'} icon={<Mail size={15} />} />
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <ProfileField
                        label="CCCD / Mã số thuế"
                        value={
                          isManager && identityVisible && customer.identityNumber
                            ? customer.identityNumber
                            : maskIdentityNumber(customer.identityNumber)
                        }
                        icon={<ShieldCheck size={15} />}
                      />
                    </div>
                    {isManager && customer.identityNumber ? (
                      <button
                        type="button"
                        aria-label={identityVisible ? 'Ẩn số giấy tờ' : 'Hiện số giấy tờ'}
                        aria-pressed={identityVisible}
                        onClick={() => setIdentityVisible((visible) => !visible)}
                        className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-white text-muted hover:bg-mist-1 hover:text-ink"
                      >
                        {identityVisible ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    ) : null}
                  </div>
                  {isManager ? (
                    <ProfileField
                      label="Tài khoản liên kết (user_id)"
                      value={customer.userId ?? 'Chưa liên kết tài khoản Customer Portal'}
                    />
                  ) : null}
                  <div className="sm:col-span-2">
                    <ProfileField label="Địa chỉ" value={customer.address ?? 'Chưa cập nhật'} icon={<MapPin size={15} />} />
                  </div>
                  <ProfileField
                    label="Kênh liên hệ ưu tiên"
                    value={customer.preferredContactMethod ? CONTACT_METHOD_LABELS[customer.preferredContactMethod] : 'Chưa thiết lập'}
                  />
                  <ProfileField
                    label="Nhân viên phụ trách"
                    value={isManager ? staffLabel(lead?.assignedSalesStaffId ?? null, demoOnly) : lead?.assignedSalesStaffId ? 'Đã phân công nhân viên Sale' : 'Chưa có thông tin phân công'}
                  />
                  <div className="rounded-xl border border-line bg-white px-3.5 py-3 sm:col-span-2">
                    <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">Đồng ý nhận thông tin</p>
                    <div className="mt-1.5">
                      <Badge tone={customer.consentMarketing ? 'success' : 'neutral'}>
                        {customer.consentMarketing ? 'Đã đồng ý nhận thông tin marketing' : 'Chưa đồng ý nhận thông tin marketing'}
                      </Badge>
                    </div>
                  </div>
                </div>
              </Card>

              <Card>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
                  <CardHead title="Lịch sử tương tác" sub="Cuộc gọi, tư vấn, gặp mặt và lịch chăm sóc." />
                  {lead && !demoOnly && !isManager ? (
                    <Button size="sm" variant="outline" onClick={() => setActivityFormOpen((open) => !open)}>
                      <MessageSquareText size={13} /> {activityFormOpen ? 'Đóng biểu mẫu' : 'Ghi hoạt động'}
                    </Button>
                  ) : null}
                </div>
                {activityFormOpen && lead && !demoOnly && !isManager ? (
                  <div className="border-b border-line p-4">
                    <ActivityForm leadId={lead.id} onSaved={() => setActivityFormOpen(false)} />
                  </div>
                ) : null}
                {!demoOnly && activitiesQuery.isPending && lead ? (
                  <div className="flex items-center gap-2 p-5 text-[11.5px] text-muted" role="status">
                    <RefreshCw size={14} className="animate-spin" /> Đang tải lịch sử tương tác…
                  </div>
                ) : null}
                {!demoOnly && activitiesQuery.isError ? (
                  <div className="m-4 rounded-lg border border-red-200 bg-red-50 p-3 text-[11px] text-red-800" role="alert">
                    Không tải được lịch sử tương tác: {getErrorMessage(activitiesQuery.error, 'Lỗi Sales API.')}
                  </div>
                ) : null}
                <div className="p-4">
                  {lead ? (
                    <ActivityTimeline activities={activities} />
                  ) : (
                    <EmptyState>
                      {leadLookup.isPending && !demoOnly
                        ? 'Đang tìm khách tiềm năng liên kết…'
                        : 'Chưa có khách tiềm năng liên kết để hiển thị lịch sử chăm sóc.'}
                    </EmptyState>
                  )}
                </div>
              </Card>

              <Card>
                <CardHead
                  title="Hợp đồng, thanh toán & bàn giao"
                  sub="Dữ liệu hợp đồng và VIN từ Sales API; tình trạng bàn giao nếu đã được ghi nhận."
                />
                <div className="space-y-3 p-4">
                  {!demoOnly && contractsQuery.isPending ? (
                    <p className="text-[11px] text-muted" role="status">Đang tải hợp đồng của khách hàng…</p>
                  ) : null}
                  {!demoOnly && contractsQuery.isError ? (
                    <p className="text-[11px] text-red-700" role="alert">
                      Không tải được hợp đồng: {getErrorMessage(contractsQuery.error, 'Lỗi Sales API.')}
                    </p>
                  ) : null}
                  {!demoOnly && handoversQuery.isPending && contractIds.length > 0 ? (
                    <p className="text-[11px] text-muted" role="status">Đang tải tiến độ bàn giao…</p>
                  ) : null}
                  {!demoOnly && handoversQuery.isError ? (
                    <p className="text-[11px] text-red-700" role="alert">
                      Không tải được thông tin bàn giao: {getErrorMessage(handoversQuery.error, 'Lỗi Sales API.')}
                    </p>
                  ) : null}
                  {(contractsQuery.data?.items ?? []).map((contract) => {
                    const handover = handoversQuery.data?.find((item) => item.contractId === contract.id);
                    const progress = getPaymentProgress(contract);
                    const contractTone =
                      contract.contractStatus === 'FULLY_PAID'
                        ? 'success'
                        : contract.contractStatus === 'CANCELLED'
                          ? 'neutral'
                          : 'warn';
                    return (
                      <article key={contract.id} className="rounded-xl border border-line bg-white p-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[12px] font-extrabold text-ink">{contract.contractNumber}</p>
                            <p className="mt-1 font-mono text-[10px] text-muted">VIN {contract.vin || 'Chưa gán VIN'}</p>
                          </div>
                          <Badge tone={contractTone}>{CONTRACT_STATUS_LABELS[contract.contractStatus]}</Badge>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted">
                          <span>{PAYMENT_METHOD_LABELS[contract.paymentMethodExpected]}</span>
                          <span>Ký {formatDate(contract.signedAt)}</span>
                        </div>
                        <div className="mt-3">
                          <div className="flex justify-between gap-2 text-[10.5px]">
                            <span className="font-semibold text-ink">Tiến độ thanh toán</span>
                            <span className="text-muted">{Math.round(progress)}%</span>
                          </div>
                          <div
                            className="mt-1.5 h-2 overflow-hidden rounded-full bg-mist-1"
                            role="progressbar"
                            aria-label={`Tiến độ thanh toán ${contract.contractNumber}`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(progress)}
                          >
                            <div className="h-full rounded-full bg-brand-600" style={{ width: `${progress}%` }} />
                          </div>
                          <p className="mt-1.5 text-[10.5px] text-muted">
                            {formatCurrency(contract.paidAmount)} / {formatCurrency(contract.totalPrice)}
                          </p>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[10.5px]">
                          <span className="font-semibold text-muted">
                            Bàn giao: {handover?.status === 'COMPLETED' ? 'Đã hoàn tất' : handover ? 'Đang xử lý' : 'Chưa ghi nhận'}
                          </span>
                          {handover?.handoverDate ? (
                            <span className="text-muted">{formatDate(handover.handoverDate, true)}</span>
                          ) : null}
                        </div>
                        {handover?.odometerReading !== null && handover?.odometerReading !== undefined ? (
                          <p className="mt-1 text-[10px] text-muted">Odometer: {handover.odometerReading.toLocaleString('vi-VN')} km</p>
                        ) : null}
                      </article>
                    );
                  })}
                  {!demoOnly && !contractsQuery.isPending && !contractsQuery.isError && contractsQuery.data?.items.length === 0 ? (
                    <EmptyState>
                      <CarFront size={20} className="mx-auto mb-2 text-muted" />
                      Chưa có hợp đồng mua xe liên kết với khách hàng này.
                    </EmptyState>
                  ) : null}
                  {demoOnly ? (
                    <EmptyState>Hợp đồng và bàn giao chỉ tải được trong phiên Sales API đã xác thực.</EmptyState>
                  ) : null}
                </div>
              </Card>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              {isManager ? (
                <Card>
                  <CardHead title="Theo dõi của quản lý" sub="Phân công và tình hình chăm sóc Lead." />
                  <div className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3 rounded-xl border border-line bg-white p-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Tình hình chăm sóc</p>
                        <p className="mt-1 text-[12px] font-bold text-ink">{followUpHealth.detail}</p>
                      </div>
                      <Badge tone={followUpHealth.tone}>{followUpHealth.label}</Badge>
                    </div>
                    {lead ? (
                      <>
                        <ProfileField label="Sale phụ trách" value={staffLabel(lead.assignedSalesStaffId, demoOnly)} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <ProfileField label="Nguồn khách" value={LEAD_SOURCE_LABELS[lead.source]} />
                          <ProfileField label="Mức ưu tiên" value={lead.priority === 'URGENT' ? 'Khẩn cấp' : lead.priority === 'HIGH' ? 'Cao' : lead.priority === 'LOW' ? 'Thấp' : 'Bình thường'} />
                          <ProfileField label="Tiềm năng" value={`${lead.score ?? '—'} điểm`} />
                          <ProfileField label="Nhiệt độ Lead" value={lead.temperature === 'HOT' ? 'Nóng' : lead.temperature === 'WARM' ? 'Ấm' : 'Lạnh'} />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <ProfileField label="Chăm sóc gần nhất" value={formatDate(lead.lastContactDate, true)} />
                          <ProfileField label="Lịch tiếp theo" value={formatDate(lead.nextFollowUpDate, true)} />
                        </div>
                      </>
                    ) : (
                      <EmptyState>
                        {leadLookup.isPending && !demoOnly
                          ? 'Đang tải dữ liệu phân công…'
                          : 'Chưa có Lead liên kết để theo dõi phân công và chăm sóc.'}
                      </EmptyState>
                    )}
                    <div className="rounded-lg bg-brand-50 px-3 py-2 text-[10.5px] leading-relaxed text-brand-900">
                      {canManageTeam
                        ? 'Cần đổi nhân viên phụ trách? Thực hiện trong màn hình điều phối để giữ đúng quy trình phân công.'
                        : 'Tài khoản quản lý cấp cao đang ở chế độ chỉ xem; thao tác phân công thuộc quyền Trưởng phòng Kinh doanh.'}
                    </div>
                  </div>
                </Card>
              ) : null}

              <Card>
                <CardHead title="Nhu cầu mua xe" sub="Thông tin từ hồ sơ khách tiềm năng được liên kết." />
                <div className="space-y-3 p-4">
                  {lead ? (
                    <>
                      <ProfileField label="Trạng thái" value={LEAD_STATUS_LABELS[lead.status]} />
                      <ProfileField label="Mã khách tiềm năng" value={lead.leadCode} />
                      <ProfileField label="Mã dòng xe quan tâm" value={lead.interestedModelId ? `#${lead.interestedModelId}` : 'Chưa cập nhật'} />
                      <ProfileField label="Khoảng ngân sách" value={formatBudget(lead)} />
                      <ProfileField label="Mức độ ưu tiên" value={lead.priority === 'URGENT' ? 'Khẩn cấp' : lead.priority === 'HIGH' ? 'Cao' : lead.priority === 'LOW' ? 'Thấp' : 'Bình thường'} />
                    </>
                  ) : (
                    <EmptyState>
                      {leadLookup.isPending && !demoOnly
                        ? 'Đang tìm dữ liệu nhu cầu mua xe…'
                        : 'Chưa có thông tin nhu cầu hoặc ngân sách được liên kết.'}
                    </EmptyState>
                  )}
                </div>
              </Card>

              <Card>
                <CardHead title="Báo giá" sub="Báo giá và trạng thái phê duyệt." />
                <div className="space-y-3 p-4">
                  {!demoOnly && quotationsQuery.isPending && lead ? (
                    <p className="text-[11px] text-muted" role="status">Đang tải báo giá…</p>
                  ) : null}
                  {!demoOnly && quotationsQuery.isError ? (
                    <p className="text-[11px] text-red-700" role="alert">
                      Không tải được báo giá: {getErrorMessage(quotationsQuery.error, 'Lỗi Sales API.')}
                    </p>
                  ) : null}
                  {(quotationsQuery.data?.items ?? []).length > 0 ? (
                    quotationsQuery.data?.items.map((quotation) => (
                      <div key={quotation.id} className="flex items-start justify-between gap-3 rounded-xl border border-line p-3">
                        <div className="min-w-0">
                          <p className="text-[12px] font-extrabold text-ink">{quotation.quotationCode}</p>
                          <p className="mt-1 text-[10.5px] text-muted">Phiên bản #{quotation.versionNo} · {formatDate(quotation.createdAt)}</p>
                          <Badge tone={quotation.approvalStatus === 'APPROVED' ? 'success' : 'warn'}>{quotation.approvalStatus}</Badge>
                        </div>
                        <p className="whitespace-nowrap text-[11.5px] font-extrabold text-ink">{formatCurrency(quotation.totalAmount)}</p>
                      </div>
                    ))
                  ) : demoOnly || (!quotationsQuery.isPending && !quotationsQuery.isError) ? (
                    <EmptyState>Chưa có báo giá được ghi nhận.</EmptyState>
                  ) : null}
                  {lead && !demoOnly ? (
                    <Link to="/staff/sales/quotes" className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:text-brand-900">
                      <FileText size={13} /> Mở quản lý báo giá
                    </Link>
                  ) : null}
                </div>
              </Card>

              <Card>
                <CardHead title="Lịch lái thử" sub="Lịch hẹn và kết quả trải nghiệm xe." />
                <div className="space-y-3 p-4">
                  {!demoOnly && testDrivesQuery.isPending && lead ? (
                    <p className="text-[11px] text-muted" role="status">Đang tải lịch lái thử…</p>
                  ) : null}
                  {!demoOnly && testDrivesQuery.isError ? (
                    <p className="text-[11px] text-red-700" role="alert">
                      Không tải được lịch lái thử: {getErrorMessage(testDrivesQuery.error, 'Lỗi Sales API.')}
                    </p>
                  ) : null}
                  {(testDrivesQuery.data?.items ?? []).length > 0 ? (
                    testDrivesQuery.data?.items.map((testDrive) => (
                      <div key={testDrive.id} className="rounded-xl border border-line p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-ink">
                            <CalendarClock size={13} className="text-brand-700" /> {formatDate(testDrive.appointmentDate, true)}
                          </p>
                          <Badge tone={testDrive.status === 'COMPLETED' ? 'success' : testDrive.status === 'CANCELLED' ? 'neutral' : 'brand'}>
                            {testDrive.status === 'COMPLETED' ? 'Hoàn tất' : testDrive.status === 'CANCELLED' ? 'Đã hủy' : 'Sắp diễn ra'}
                          </Badge>
                        </div>
                        <p className="mt-1 font-mono text-[10px] text-muted">VIN {testDrive.vin}</p>
                        {testDrive.feedbackNotes ? <p className="mt-2 text-[11px] text-muted">{testDrive.feedbackNotes}</p> : null}
                      </div>
                    ))
                  ) : demoOnly || (!testDrivesQuery.isPending && !testDrivesQuery.isError) ? (
                    <EmptyState>Chưa có lịch lái thử được ghi nhận.</EmptyState>
                  ) : null}
                  {lead && !demoOnly ? (
                    <Link to="/staff/sales/test-drives" className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:text-brand-900">
                      <CalendarClock size={13} /> Mở lịch lái thử
                    </Link>
                  ) : null}
                </div>
              </Card>

              <Card>
                <CardHead title="Theo dõi hồ sơ" sub="Thời gian tạo và cập nhật." />
                <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-1">
                  <ProfileField label="Ngày tạo hồ sơ" value={formatDate(customer.createdAt)} icon={<Clock3 size={15} />} />
                  <ProfileField label="Cập nhật gần nhất" value={formatDate(customer.updatedAt)} icon={<CheckCircle2 size={15} />} />
                </div>
              </Card>
            </div>
          </div>
        </>
=======
          <div
            role="tablist"
            aria-label="Các phần trong hồ sơ khách hàng"
            className="flex gap-2 overflow-x-auto rounded-2xl border border-line bg-white p-2"
          >
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`shrink-0 rounded-xl px-3 py-2 text-[11px] font-bold transition ${
                  activeTab === id
                    ? 'bg-brand-700 text-white'
                    : 'text-muted hover:bg-mist-1 hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' ? (
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHead
                  title="Thông tin cá nhân"
                  sub="Thông tin nhận diện trong hồ sơ khách hàng."
                />
                <div className="grid gap-3 p-4 sm:grid-cols-2">
                  <ProfileField label="Họ và tên" value={customer.fullName} />
                  <ProfileField label="Số điện thoại" value={customer.phone} />
                  <ProfileField label="Email" value={customer.email ?? 'Chưa cập nhật'} />
                  <ProfileField
                    label="Số giấy tờ"
                    value={maskIdentityNumber(customer.identityNumber)}
                  />
                  <div className="sm:col-span-2">
                    <ProfileField label="Địa chỉ" value={customer.address ?? 'Chưa cập nhật'} />
                  </div>
                </div>
              </Card>

              <Card>
                <CardHead
                  title="Liên hệ và chăm sóc"
                  sub="Tùy chọn liên hệ và lịch sử cập nhật hồ sơ."
                />
                <div className="grid gap-3 p-4">
                  <ProfileField
                    label="Kênh liên hệ ưu tiên"
                    value={
                      customer.preferredContactMethod
                        ? CONTACT_METHOD_LABELS[customer.preferredContactMethod]
                        : 'Chưa thiết lập'
                    }
                  />
                  <div className="rounded-xl border border-line bg-white px-3.5 py-3">
                    <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">
                      Thông tin marketing
                    </p>
                    <div className="mt-1.5">
                      <Badge tone={customer.consentMarketing ? 'success' : 'neutral'}>
                        {customer.consentMarketing
                          ? 'Đã đồng ý nhận thông tin'
                          : 'Chưa đồng ý nhận thông tin'}
                      </Badge>
                    </div>
                  </div>
                  <ProfileField label="Ngày tạo hồ sơ" value={formatDate(customer.createdAt)} />
                  <ProfileField label="Cập nhật lần cuối" value={formatDate(customer.updatedAt)} />
                </div>
              </Card>
            </div>
          ) : null}

          {activeTab === 'needs' ? (
            <Card>
              <CardHead
                title="Nhu cầu và tiến trình bán hàng"
                sub="Lead là nguồn dữ liệu phân công và theo dõi chăm sóc của Customer trong hệ thống hiện tại."
              />
              {customerLeadsQuery.isError && !demoOnly ? (
                <div
                  className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-800"
                  role="alert"
                >
                  Không tải được tiến trình Lead:{' '}
                  {customerLeadsQuery.error instanceof Error
                    ? customerLeadsQuery.error.message
                    : 'Lỗi không xác định.'}
                </div>
              ) : null}
              {customerLeadsQuery.isPending && !demoOnly ? (
                <div className="p-4 text-[12px] text-muted" role="status">
                  Đang tải nhu cầu mua xe…
                </div>
              ) : customerLeads.length ? (
                <div className="divide-y divide-line">
                  {customerLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center"
                    >
                      <div>
                        <p className="text-[12px] font-bold text-ink">
                          {lead.leadCode} · Model {lead.interestedModelId ?? 'Chưa xác định'}
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          Nguồn {lead.source} · Tạo {formatDate(lead.createdAt)}
                          {managerView
                            ? ` · NV phụ trách ${lead.assignedSalesStaffId?.slice(0, 8) ?? 'Chưa phân công'}`
                            : ''}
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          Ngân sách {
                            lead.budgetMin == null
                              ? 'Chưa cập nhật'
                              : formatCurrency(lead.budgetMin)
                          }
                          {lead.budgetMax != null ? ` – ${formatCurrency(lead.budgetMax)}` : ''}
                          {' · '}Lần liên hệ gần nhất: {formatDate(lead.lastContactDate)} · Hẹn tiếp
                          theo: {formatDate(lead.nextFollowUpDate)}
                        </p>
                      </div>
                      <Badge tone={LEAD_STATUS_TONES[lead.status]}>
                        {LEAD_STATUS_LABELS[lead.status]}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-[12px] text-muted">
                  Chưa có Lead hoặc nhu cầu mua xe được liên kết với hồ sơ này.
                </div>
              )}
              {customerLeads.length ? (
                <div className="border-t border-line p-4">
                  <Link
                    to={`/staff/sales/leads?customerId=${encodeURIComponent(customerId)}`}
                    className="text-[11.5px] font-bold text-brand-700 hover:underline"
                  >
                    Mở Lead để cập nhật nhu cầu, hoạt động và lịch bán hàng
                  </Link>
                </div>
              ) : null}
            </Card>
          ) : null}

          {activeTab === 'interactions' ? (
            <Card>
              <CardHead
                title="Lịch sử tương tác"
                sub={
                  customerLeads.length
                    ? `Tổng hợp tương tác của ${customerLeads.length} Lead liên kết với hồ sơ này.`
                    : 'Chưa có Lead để hiển thị lịch sử tương tác.'
                }
              />
              {allActivitiesError && !demoOnly ? (
                <div
                  className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-800"
                  role="alert"
                >
                  Không tải được lịch sử tương tác:{' '}
                  {allActivitiesError instanceof Error
                    ? allActivitiesError.message
                    : 'Lỗi không xác định.'}
                </div>
              ) : null}
              {allActivitiesPending && !demoOnly ? (
                <div className="p-4 text-[12px] text-muted" role="status">
                  Đang tải lịch sử tương tác…
                </div>
              ) : orderedActivities.length ? (
                <div className="divide-y divide-line">
                  {orderedActivities.map((activity) => (
                    <div key={activity.id} className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[12px] font-bold text-ink">{activity.summary}</p>
                        <span className="text-[10.5px] text-muted">
                          {formatDate(activity.occurredAt ?? activity.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-muted">
                        {activity.activityType}
                        {activity.outcome ? ` · ${activity.outcome}` : ''}
                        {customerLeads.find((lead) => lead.id === activity.leadId)
                          ? ` · ${customerLeads.find((lead) => lead.id === activity.leadId)?.leadCode}`
                          : ''}
                      </p>
                      {activity.details ? (
                        <p className="mt-1 text-[11.5px] text-ink">{activity.details}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-[12px] text-muted">
                  Chưa ghi nhận tương tác cho khách hàng này.
                </div>
              )}
            </Card>
          ) : null}

          {activeTab === 'test-drives' ? (
            <Card>
              <CardHead
                title="Lịch lái thử"
                sub="Lịch của tất cả Lead đang liên kết với khách hàng."
              />
              {!demoOnly && testDriveQueries.some((query) => query.isError) ? (
                <p
                  className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-800"
                  role="alert"
                >
                  {testDrivesError instanceof Error
                    ? testDrivesError.message
                    : 'Không tải được lịch lái thử.'}
                </p>
              ) : null}
              {!demoOnly && testDriveQueries.some((query) => query.isPending) ? (
                <p className="p-4 text-[12px] text-muted" role="status">
                  Đang tải lịch lái thử…
                </p>
              ) : testDrives.length ? (
                <div className="divide-y divide-line">
                  {testDrives.map((drive) => (
                    <div
                      key={drive.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <p className="text-[12px] font-bold text-ink">VIN {drive.vin}</p>
                        <p className="mt-1 text-[11px] text-muted">
                          {formatDate(drive.appointmentDate)}
                        </p>
                        {drive.feedbackNotes ? (
                          <p className="mt-1 text-[11px] text-ink">{drive.feedbackNotes}</p>
                        ) : null}
                      </div>
                      <Badge
                        tone={
                          drive.status === 'COMPLETED'
                            ? 'success'
                            : drive.status === 'CANCELLED'
                              ? 'danger'
                              : 'brand'
                        }
                      >
                        {drive.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-4 text-[12px] text-muted">Chưa có lịch lái thử.</p>
              )}
              <div className="border-t border-line p-4">
                <Link
                  to={`/staff/sales/leads?customerId=${encodeURIComponent(customerId)}`}
                  className="text-[11.5px] font-bold text-brand-700 hover:underline"
                >
                  Mở Lead để đặt lịch lái thử
                </Link>
              </div>
            </Card>
          ) : null}

          {activeTab === 'quotations' ? (
            <Card>
              <CardHead title="Báo giá" sub="Các báo giá đã tạo cho khách hàng." />
              {!demoOnly && quotationQueries.some((query) => query.isError) ? (
                <p
                  className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-800"
                  role="alert"
                >
                  {quotationsError instanceof Error
                    ? quotationsError.message
                    : 'Không tải được báo giá.'}
                </p>
              ) : null}
              {!demoOnly && quotationQueries.some((query) => query.isPending) ? (
                <p className="p-4 text-[12px] text-muted" role="status">
                  Đang tải báo giá…
                </p>
              ) : quotations.length ? (
                <div className="divide-y divide-line">
                  {quotations.map((quotation) => (
                    <div
                      key={quotation.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <p className="text-[12px] font-bold text-ink">{quotation.quotationCode}</p>
                        <p className="mt-1 text-[11px] text-muted">
                          Phiên bản #{quotation.variantId} · {formatDate(quotation.createdAt)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[12px] font-bold text-ink">
                          {formatCurrency(quotation.totalAmount)}
                        </p>
                        <Badge
                          tone={quotation.approvalStatus === 'APPROVED' ? 'success' : 'neutral'}
                        >
                          {quotation.approvalStatus}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-4 text-[12px] text-muted">Chưa có báo giá.</p>
              )}
              <div className="border-t border-line p-4">
                <Link
                  to={`/staff/sales/leads?customerId=${encodeURIComponent(customerId)}`}
                  className="text-[11.5px] font-bold text-brand-700 hover:underline"
                >
                  Mở Lead để tạo báo giá
                </Link>
              </div>
            </Card>
          ) : null}

          {activeTab === 'contracts' ? (
            <Card>
              <CardHead title="Hợp đồng" sub="Hợp đồng liên kết với hồ sơ Customer." />
              {contractsQuery.isError ? (
                <p
                  className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-800"
                  role="alert"
                >
                  {contractsQuery.error instanceof Error
                    ? contractsQuery.error.message
                    : 'Không tải được hợp đồng.'}
                </p>
              ) : null}
              {contractsQuery.isPending && !demoOnly ? (
                <p className="p-4 text-[12px] text-muted" role="status">
                  Đang tải hợp đồng…
                </p>
              ) : contracts.length ? (
                <div className="divide-y divide-line">
                  {contracts.map((contract) => (
                    <div
                      key={contract.id}
                      className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center"
                    >
                      <div>
                        <p className="text-[12px] font-bold text-ink">
                          {contract.contractNumber} · VIN {contract.vin}
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          {formatDate(contract.createdAt)} · Thanh toán{' '}
                          {contract.paymentMethodExpected}
                        </p>
                      </div>
                      <Badge tone={contract.contractStatus === 'SIGNED' ? 'success' : 'neutral'}>
                        {contract.contractStatus}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-4 text-[12px] text-muted">Chưa có hợp đồng.</p>
              )}
            </Card>
          ) : null}

          {activeTab === 'payments' ? (
            <Card>
              <CardHead
                title="Đặt cọc / Thanh toán"
                sub="Theo dõi số tiền đã ghi nhận trên hợp đồng; xác nhận tiền thuộc quyền của Finance."
              />
              {contractsQuery.isError ? (
                <p
                  className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-800"
                  role="alert"
                >
                  {contractsQuery.error instanceof Error
                    ? contractsQuery.error.message
                    : 'Không tải được dữ liệu thanh toán.'}
                </p>
              ) : null}
              {contractsQuery.isPending && !demoOnly ? (
                <p className="p-4 text-[12px] text-muted" role="status">
                  Đang tải thông tin thanh toán…
                </p>
              ) : contracts.length ? (
                <div className="divide-y divide-line">
                  {contracts.map((contract) => {
                    const total = Number(contract.totalPrice);
                    const paid = Number(contract.paidAmount);
                    return (
                      <div
                        key={contract.id}
                        className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-center"
                      >
                        <div>
                          <p className="text-[12px] font-bold text-ink">
                            {contract.contractNumber}
                          </p>
                          <p className="mt-1 text-[11px] text-muted">
                            Đã ghi nhận {formatCurrency(contract.paidAmount)} /{' '}
                            {formatCurrency(contract.totalPrice)}
                          </p>
                        </div>
                        <Badge tone={Number.isFinite(total) && paid >= total ? 'success' : 'warn'}>
                          {Number.isFinite(total)
                            ? `Còn lại ${formatCurrency(Math.max(total - paid, 0))}`
                            : 'Chưa cập nhật'}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="p-4 text-[12px] text-muted">
                  Chưa có hợp đồng hoặc khoản thanh toán được ghi nhận.
                </p>
              )}
              <p className="border-t border-line p-4 text-[10.5px] text-muted">
                Hiển thị tổng đã thanh toán từ hợp đồng. Lịch sử từng giao dịch chưa có trong
                Customer 360; xác nhận tiền đã vào quỹ chỉ dành cho Finance.
              </p>
            </Card>
          ) : null}

          {activeTab === 'handover' ? (
            <Card>
              <CardHead title="Bàn giao xe" sub="Tiến độ bàn giao theo hợp đồng của khách hàng." />
              {(!demoOnly && contractsQuery.isError) || handoversError ? (
                <p
                  className="m-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-800"
                  role="alert"
                >
                  {handoversError instanceof Error
                    ? handoversError.message
                    : contractsQuery.error instanceof Error
                      ? contractsQuery.error.message
                      : 'Không tải được tiến độ bàn giao.'}
                </p>
              ) : null}
              {!demoOnly &&
              (contractsQuery.isPending || handoverQueries.some((query) => query.isPending)) ? (
                <p className="p-4 text-[12px] text-muted" role="status">
                  Đang tải tiến độ bàn giao…
                </p>
              ) : handovers.length ? (
                <div className="divide-y divide-line">
                  {handovers.map((handover) => (
                    <div
                      key={handover.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <p className="text-[12px] font-bold text-ink">VIN {handover.vin}</p>
                        <p className="mt-1 text-[11px] text-muted">
                          {handover.handoverDate
                            ? formatDate(handover.handoverDate)
                            : 'Chưa đặt lịch bàn giao'}
                          {handover.odometerReading != null
                            ? ` · ODO ${handover.odometerReading.toLocaleString('vi-VN')} km`
                            : ''}
                        </p>
                      </div>
                      <Badge tone={handover.status === 'COMPLETED' ? 'success' : 'warn'}>
                        {handover.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-4 text-[12px] text-muted">Chưa có lịch hoặc hồ sơ bàn giao xe.</p>
              )}
            </Card>
          ) : null}

          {activeTab === 'care' ? (
            <Card>
              <CardHead
                title="Chăm sóc khách hàng"
                sub="Theo dõi lịch liên hệ tiếp theo và ghi nhận phản hồi."
              />
              {canWrite && !demoOnly && latestLead ? (
                <div className="border-b border-line p-4">
                  <Button size="sm" onClick={() => setRecordingActivity(true)}>
                    Thêm ghi chú / nhắc chăm sóc
                  </Button>
                </div>
              ) : null}
              {!latestLead ? (
                <p className="p-4 text-[12px] text-muted">
                  Cần có Lead liên kết để ghi nhận lịch chăm sóc.
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {customerLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <p className="text-[12px] font-bold text-ink">{lead.leadCode}</p>
                        <p className="mt-1 text-[11px] text-muted">
                          Lần liên hệ gần nhất: {formatDate(lead.lastContactDate)}
                        </p>
                      </div>
                      <Badge
                        tone={
                          lead.nextFollowUpDate && new Date(lead.nextFollowUpDate) < new Date()
                            ? 'danger'
                            : 'brand'
                        }
                      >
                        {lead.nextFollowUpDate
                          ? `Hẹn ${formatDate(lead.nextFollowUpDate)}`
                          : 'Chưa có lịch nhắc'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ) : null}
        </>
      ) : null}

      {editingCustomer && customer ? (
        <CustomerEditDialog customer={customer} onClose={() => setEditingCustomer(false)} />
      ) : null}
      {recordingActivity && latestLead ? (
        <CustomerActivityDialog lead={latestLead} onClose={() => setRecordingActivity(false)} />
>>>>>>> Stashed changes
      ) : null}

      {demoOnly && !customer ? (
        <Card>
          <div className="p-8 text-center">
            <p className="text-[13px] font-bold text-ink">Không tìm thấy hồ sơ minh họa</p>
            <Link
              to="/staff/sales/customers"
              className="mt-2 inline-block text-[12px] font-bold text-brand-700"
            >
              Quay lại danh sách khách hàng
            </Link>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
