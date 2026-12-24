import { useSalesBasePath } from './sales-navigation';
import { DropdownSelect } from '@mekong/ui';
import { useState, type FormEvent } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Database, RefreshCw } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, CardHead, PageHeader } from '@mekong/ui';
import { DatePicker } from '@mekong/ui';
import { demoCustomers } from '../../features/sales/data/demo-customers';
import { demoLeadActivities } from '../../features/sales/data/demo-lead-activities';
import { demoLeads } from '../../features/sales/data/demo-leads';
import { useCreateLeadActivity } from '../../features/sales/hooks/use-lead-activities';
import { useLeadAssignees, useLeadMetrics } from '../../features/sales/hooks/use-leads';
import { useCustomer, usePatchCustomer } from '../../features/sales/hooks/use-customers';
import { leadAssigneeLabel } from '../../features/sales/lead-assignee-label';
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
  LeadListFilters,
  LeadResponse,
  LeadStatus,
  PreferredContactMethod,
} from '../../features/sales/types';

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
  WON: 'Thành công',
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

const CONTACT_METHOD_LABELS: Record<PreferredContactMethod, string> = {
  PHONE: 'Điện thoại',
  EMAIL: 'Email',
  SMS: 'SMS',
  OTHER: 'Khác',
};

function formatDate(value: string | null): string {
  if (!value) return 'Chưa cập nhật';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Ngày không hợp lệ';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatCurrency(value: number | string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Chưa cập nhật';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

function maskIdentityNumber(value: string | null): string {
  if (!value) return 'Chưa cập nhật';
  return `${'•'.repeat(Math.max(value.length - 4, 0))}${value.slice(-4)}`;
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white px-3.5 py-3">
      <p className="text-[10.5px] font-bold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 break-words text-[13px] font-semibold text-ink">{value}</p>
    </div>
  );
}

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
    );
  };

  return (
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
            <DropdownSelect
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
            </DropdownSelect>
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
            <DatePicker
              mode="datetime"
              value={nextActionAt}
              onChange={setNextActionAt}
              required={activityType === 'FOLLOW_UP'}
              ariaLabel="Lịch nhắc tiếp theo"
              className="mt-1.5"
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
  const salesBasePath = useSalesBasePath();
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
  const leadAssigneesQuery = useLeadAssignees(managerView && !demoOnly);
  const customerLeads = demoOnly
    ? demoLeads.filter((lead) => lead.customerId === customerId)
    : (customerLeadsQuery.data?.items ?? []);
  const latestLead =
    [...customerLeads].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0] ?? null;
  const testDriveLead =
    [...customerLeads]
      .filter(
        (lead) =>
          lead.assignedSalesStaffId && lead.status !== 'WON' && lead.status !== 'LOST',
      )
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0] ?? null;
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

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · CRM"
        title={customer?.fullName ?? 'Hồ sơ khách hàng'}
        sub={customer ? `Mã hồ sơ ${customer.id}` : 'Thông tin chi tiết khách hàng.'}
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            {customer && canWrite && !demoOnly ? (
              <Button size="sm" variant="outline" onClick={() => setEditingCustomer(true)}>
                Chỉnh sửa hồ sơ
              </Button>
            ) : null}
            <Link
              to={`${salesBasePath}/customers`}
              className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-white px-3 text-[11.5px] font-bold text-ink hover:bg-mist-1"
            >
              <ArrowLeft size={14} /> Danh sách khách hàng
            </Link>
          </div>
        }
      />

      {demoOnly ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          <Database size={15} className="mt-0.5 shrink-0" />
          <p>Đang xem hồ sơ minh họa; dữ liệu không đến từ Backend.</p>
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
                            ? ` · NV phụ trách ${leadAssigneeLabel(lead.assignedSalesStaffId, leadAssigneesQuery.data)}`
                            : ''}
                        </p>
                        <p className="mt-1 text-[11px] text-muted">
                          Ngân sách{' '}
                          {lead.budgetMin == null
                            ? 'Chưa cập nhật'
                            : formatCurrency(lead.budgetMin)}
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
                    to={`${salesBasePath}/leads?customerId=${encodeURIComponent(customerId)}`}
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
                {canWrite && !demoOnly ? (
                  <Link
                    to={
                      testDriveLead
                        ? `${salesBasePath}/test-drives?leadId=${encodeURIComponent(testDriveLead.id)}&new=1`
                        : `${salesBasePath}/test-drives?new=1`
                    }
                    className="text-[11.5px] font-bold text-brand-700 hover:underline"
                  >
                    Đặt lịch lái thử
                  </Link>
                ) : null}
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
                  to={`${salesBasePath}/leads?customerId=${encodeURIComponent(customerId)}`}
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
      ) : null}

      {demoOnly && !customer ? (
        <Card>
          <div className="p-8 text-center">
            <p className="text-[13px] font-bold text-ink">Không tìm thấy hồ sơ minh họa</p>
            <Link
              to={`${salesBasePath}/customers`}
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
