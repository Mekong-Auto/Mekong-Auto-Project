import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '@mekong/auth';
import { Badge, Button, Card, PageHeader, formatVND } from '@mekong/ui';
import {
  ArrowLeft,
  BadgeCheck,
  Calculator,
  CarFront,
  ChevronDown,
  CircleAlert,
  FileCheck2,
  FilePlus2,
  Info,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  useCreateLeadQuotation,
  useSubmitLeadQuotation,
} from '../../features/sales/hooks/use-lead-workflows';
import { useLead, useLeads } from '../../features/sales/hooks/use-leads';
import type {
  CreateQuotationRequest,
  LeadListFilters,
  LeadResponse,
  QuotationResponse,
} from '../../features/sales/types';

const MAX_AMOUNT = 9_999_999_999_999.99;
const MAX_VARIANT_ID = 2_147_483_647;
const fieldClass =
  'mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[13px] text-ink outline-none transition placeholder:text-muted/70 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-slate-50';
const EMPTY_LEADS: LeadResponse[] = [];

function localDateTime(value: Date): string {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function currency(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function leadName(lead: LeadResponse): string {
  return lead.customer?.fullName ?? lead.contactFullName ?? 'Chưa có tên khách hàng';
}

function leadPhone(lead: LeadResponse): string {
  return lead.customer?.phone ?? lead.contactPhone ?? 'Chưa có số điện thoại';
}

function apiError(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể lưu báo giá. Vui lòng thử lại.';
}

function Section({
  step,
  title,
  description,
  icon,
  children,
}: {
  step: number;
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-start gap-3 border-b border-line/70 px-4 py-4 sm:px-5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          {icon}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-700 text-[10px] font-extrabold text-white">
              {step}
            </span>
            <h2 className="text-[14px] font-extrabold text-ink">{title}</h2>
          </div>
          <p className="mt-1 text-[11px] leading-5 text-muted">{description}</p>
        </div>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </Card>
  );
}

function MoneyField({
  label,
  value,
  onChange,
  required = false,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: string;
}) {
  return (
    <label className="block min-w-0 text-[11.5px] font-bold text-ink">
      {label}
      {required ? <span className="ml-1 text-red-600">*</span> : null}
      <div className="relative">
        <input
          required={required}
          type="number"
          min="0"
          max={MAX_AMOUNT}
          step="0.01"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`${fieldClass} pr-10 text-right font-semibold tabular-nums`}
          placeholder="0"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted">
          ₫
        </span>
      </div>
      {hint ? <span className="mt-1 block text-[10.5px] font-normal text-muted">{hint}</span> : null}
    </label>
  );
}

function QuotePreview({
  lead,
  modelName,
  variantId,
  basePrice,
  discountAmount,
  accessoriesAmount,
  insuranceEstimated,
  registrationFeeEstimated,
  total,
  validUntil,
  onClose,
}: {
  lead: LeadResponse | null;
  modelName: string;
  variantId: string;
  basePrice: number;
  discountAmount: number;
  accessoriesAmount: number;
  insuranceEstimated: number;
  registrationFeeEstimated: number;
  total: number;
  validUntil: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="quote-preview-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">Mekong Auto</p>
            <h2 id="quote-preview-title" className="mt-1 text-lg font-extrabold text-ink">
              Xem trước báo giá
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng xem trước"
            onClick={onClose}
            className="rounded-lg p-2 text-muted transition hover:bg-slate-100 hover:text-ink"
          >
            <X size={18} />
          </button>
        </header>
        <div className="space-y-5 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] text-muted">Mã báo giá</p>
              <p className="mt-1 font-mono text-sm font-bold text-brand-700">Sinh tự động khi lưu</p>
            </div>
            <Badge tone="brand">Bản xem trước</Badge>
          </div>
          <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Khách hàng</p>
              <p className="mt-1 text-[13px] font-bold text-ink">{lead ? leadName(lead) : 'Chưa chọn Lead'}</p>
              <p className="mt-1 text-[11px] text-muted">{lead ? leadPhone(lead) : ''}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Xe báo giá</p>
              <p className="mt-1 text-[13px] font-bold text-ink">{modelName || 'Chưa nhập dòng xe'}</p>
              <p className="mt-1 text-[11px] text-muted">
                {variantId ? `Mã phiên bản: ${variantId}` : 'Chưa nhập mã phiên bản'}
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {[
              ['Giá niêm yết', basePrice],
              ['Chiết khấu', -discountAmount],
              ['Phụ kiện', accessoriesAmount],
              ['Bảo hiểm dự kiến', insuranceEstimated],
              ['Lệ phí đăng ký dự kiến', registrationFeeEstimated],
            ].map(([label, amount]) => (
              <div key={label} className="flex justify-between gap-4 text-[12px]">
                <span className="text-muted">{label}</span>
                <span className="font-semibold tabular-nums text-ink">
                  {Number(amount) < 0 ? `−${formatVND(Math.abs(Number(amount)))}` : formatVND(Number(amount))}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
              <span className="text-[13px] font-extrabold text-ink">Tổng dự kiến</span>
              <span className="text-xl font-black tabular-nums text-brand-700">{formatVND(total)}</span>
            </div>
          </div>
          <div className="rounded-xl border border-brand-100 bg-brand-50/70 p-3 text-[11px] leading-5 text-brand-900">
            Báo giá có hiệu lực đến {validUntil || 'ngày được xác nhận khi tạo'}. Các khoản đăng ký là ước tính;
            tình trạng xe và VIN cần được xác nhận riêng.
          </div>
          <p className="text-[10.5px] leading-5 text-muted">
            Đây là bản xem trước trên màn hình. API hiện tại chưa lưu ghi chú/điều khoản tùy chỉnh và chưa gửi báo giá
            trực tiếp cho khách hàng.
          </p>
        </div>
      </section>
    </div>
  );
}

export function CreateQuotePage() {
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const apiReady = Boolean(session?.accessToken && !session.accessToken.startsWith('demo.'));
  const [leadSearch, setLeadSearch] = useState('');
  const filters = useMemo<LeadListFilters>(
    () => ({
      page: 1,
      pageSize: 100,
      q: leadSearch.trim(),
      status: '',
      source: '',
      priority: '',
      overdue: false,
      sort: 'createdAt,desc',
    }),
    [leadSearch],
  );
  const leadsQuery = useLeads(filters, apiReady);
  const [selectedLead, setSelectedLead] = useState<LeadResponse | null>(null);
  const leadIdFromUrl = searchParams.get('leadId');
  const linkedLeadQuery = useLead(leadIdFromUrl, apiReady);
  const today = localDateTime(new Date()).slice(0, 10);
  const [variantId, setVariantId] = useState('');
  const [modelName, setModelName] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [registrationFeeEstimated, setRegistrationFeeEstimated] = useState('0');
  const [insuranceEstimated, setInsuranceEstimated] = useState('0');
  const [accessoriesAmountInput, setAccessoriesAmountInput] = useState('0');
  const [validUntil, setValidUntil] = useState(() =>
    localDateTime(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
  );
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [completedQuote, setCompletedQuote] = useState<QuotationResponse | null>(null);

  const leads = leadsQuery.data?.items ?? EMPTY_LEADS;
  const selectableLeads = useMemo(
    () =>
      leads.filter(
        (lead) =>
          lead.assignedSalesStaffId &&
          lead.status !== 'WON' &&
          lead.status !== 'LOST',
      ),
    [leads],
  );
  useEffect(() => {
    if (!leadIdFromUrl || selectedLead) return;
    const linkedLead = leads.find((lead) => lead.id === leadIdFromUrl);
    if (linkedLead) setSelectedLead(linkedLead);
  }, [leadIdFromUrl, leads, selectedLead]);
  useEffect(() => {
    if (!selectedLead && linkedLeadQuery.data) setSelectedLead(linkedLeadQuery.data);
  }, [linkedLeadQuery.data, selectedLead]);

  const createMutation = useCreateLeadQuotation(selectedLead?.id ?? null);
  const submitMutation = useSubmitLeadQuotation(selectedLead?.id ?? null);
  const accessoriesAmount = currency(accessoriesAmountInput);
  const price = currency(basePrice);
  const discount = currency(discountAmount);
  const registration = currency(registrationFeeEstimated);
  const insurance = currency(insuranceEstimated);
  const amountInputsValid = [
    basePrice,
    discountAmount,
    registrationFeeEstimated,
    insuranceEstimated,
    accessoriesAmountInput,
  ]
    .map(Number)
    .every((amount) => Number.isFinite(amount) && amount >= 0 && amount <= MAX_AMOUNT);
  const vehicleAfterDiscount = Math.max(0, price - discount);
  const total = vehicleAfterDiscount + accessoriesAmount + registration + insurance;
  const isPending = createMutation.isPending || submitMutation.isPending;
  const canSave =
    Boolean(selectedLead) &&
    Number.isInteger(Number(variantId)) &&
    Number(variantId) > 0 &&
    Number(variantId) <= MAX_VARIANT_ID &&
    price > 0 &&
    discount <= price &&
    amountInputsValid &&
    [price, discount, registration, insurance, accessoriesAmount].every(
      (amount) => Number.isFinite(amount) && amount <= MAX_AMOUNT,
    ) &&
    total <= MAX_AMOUNT;

  const createRequest = (): CreateQuotationRequest => {
    const expiry = validUntil ? new Date(validUntil) : null;
    if (expiry && (Number.isNaN(expiry.getTime()) || expiry <= new Date())) {
      throw new Error('Ngày hết hiệu lực phải nằm trong tương lai.');
    }
    if (!selectedLead) throw new Error('Vui lòng chọn Lead đang được phụ trách.');
    if (
      !Number.isInteger(Number(variantId)) ||
      Number(variantId) < 1 ||
      Number(variantId) > MAX_VARIANT_ID
    ) {
      throw new Error('Vui lòng nhập mã phiên bản xe hợp lệ.');
    }
    if (price <= 0 || discount > price) {
      throw new Error('Giá xe phải lớn hơn 0 và chiết khấu không được vượt giá xe.');
    }
    if (!amountInputsValid) {
      throw new Error('Các khoản tiền phải là số hợp lệ, không âm và nằm trong giới hạn cho phép.');
    }
    if (![price, discount, registration, insurance, accessoriesAmount].every(
      (amount) => Number.isFinite(amount) && amount <= MAX_AMOUNT,
    )) {
      throw new Error('Một hoặc nhiều khoản tiền vượt giới hạn cho phép.');
    }
    if (total > MAX_AMOUNT) {
      throw new Error('Tổng báo giá vượt giới hạn cho phép.');
    }
    return {
      leadId: selectedLead.id,
      variantId: Number(variantId),
      basePrice: price,
      discountAmount: discount,
      accessoriesAmount,
      registrationFeeEstimated: registration,
      insuranceEstimated: insurance,
      ...(expiry ? { validUntil: expiry.toISOString() } : {}),
    };
  };

  const saveQuote = async (sendForApproval: boolean) => {
    setError('');
    setSubmitError('');
    let request: CreateQuotationRequest;
    try {
      request = createRequest();
    } catch (cause) {
      setError(apiError(cause));
      return;
    }
    try {
      const created = await createMutation.mutateAsync(request);
      if (!sendForApproval) {
        setCompletedQuote(created);
        return;
      }
      try {
        const submitted = await submitMutation.mutateAsync(created.id);
        setCompletedQuote(submitted);
      } catch (cause) {
        setCompletedQuote(created);
        setSubmitError(
          `Báo giá ${created.quotationCode} đã được lưu nháp, nhưng chưa trình duyệt được: ${apiError(cause)}`,
        );
      }
    } catch (cause) {
      setError(apiError(cause));
    }
  };

  const onSaveDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void saveQuote(false);
  };

  const startAnotherQuote = () => {
    setCompletedQuote(null);
    setError('');
    setSubmitError('');
    setSelectedLead(null);
    setLeadSearch('');
    setVariantId('');
    setModelName('');
    setBasePrice('');
    setDiscountAmount('0');
    setRegistrationFeeEstimated('0');
    setInsuranceEstimated('0');
    setAccessoriesAmountInput('0');
  };

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 pb-8">
      <PageHeader
        eyebrow="Kinh doanh · Báo giá"
        title="Tạo báo giá mới"
        sub="Chọn khách hàng, cấu hình xe và kiểm tra tổng chi phí dự kiến trước khi lưu."
        actions={
          <>
            <Link
              to="/staff/sales/quotes"
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[11.5px] font-bold text-ink transition hover:bg-slate-50"
            >
              <ArrowLeft size={14} /> Quay lại
            </Link>
            {completedQuote ? (
              <Button onClick={startAnotherQuote}>
                <FilePlus2 size={14} /> Tạo báo giá khác
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-line bg-white p-2 sm:grid-cols-4">
        {[
          ['01', 'Khách hàng'],
          ['02', 'Thông tin xe'],
          ['03', 'Chi tiết giá'],
          ['04', 'Xác nhận'],
        ].map(([step, title], index) => (
          <div
            key={step}
            className={`flex items-center gap-2 rounded-xl px-3 py-2.5 ${
              index === 0 ? 'bg-brand-50 text-brand-800' : 'text-muted'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-extrabold ${
                index === 0 ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {step}
            </span>
            <span className="text-[11px] font-bold">{title}</span>
          </div>
        ))}
      </div>

      {completedQuote ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3"
        >
          <div className="flex items-start gap-3">
            <BadgeCheck size={19} className="mt-0.5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-[13px] font-extrabold text-emerald-900">
                Báo giá {completedQuote.quotationCode} đã được{' '}
                {completedQuote.approvalStatus === 'DRAFT' ? 'lưu nháp' : 'trình xử lý'}.
              </p>
              <p className="mt-1 text-[11px] text-emerald-800">
                Trạng thái: {completedQuote.approvalStatus}
                {completedQuote.requiresManagerApproval ? ' · Cần quản lý phê duyệt' : ''}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={startAnotherQuote}>
            Tạo báo giá khác
          </Button>
        </div>
      ) : null}

      {error || submitError ? (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] leading-5 text-red-800">
          <CircleAlert size={16} className="mt-0.5 shrink-0" />
          <span>{error || submitError}</span>
        </div>
      ) : null}

      <form onSubmit={onSaveDraft} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Section
            step={1}
            title="Thông tin khách hàng"
            description="Chọn khách hàng, thông tin sẽ được tự động lấy từ hồ sơ."
            icon={<UserRound size={17} />}
          >
            {selectedLead ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-3.5">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-brand-700 shadow-sm">
                    <UserRound size={16} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[13px] font-extrabold text-ink">{leadName(selectedLead)}</p>
                      <Badge tone="brand">{selectedLead.leadCode}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-muted">
                      {leadPhone(selectedLead)}
                      {selectedLead.customer?.email || selectedLead.contactEmail
                        ? ` · ${selectedLead.customer?.email ?? selectedLead.contactEmail}`
                        : ''}
                    </p>
                    {selectedLead.contactAddress ? (
                      <p className="mt-1 text-[11px] text-muted">{selectedLead.contactAddress}</p>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLead(null);
                    setLeadSearch('');
                    setError('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-brand-800 transition hover:bg-white"
                >
                  Đổi Lead <ChevronDown size={13} />
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <label className="relative block text-[11.5px] font-bold text-ink">
                    Tìm khách hàng / Lead
                    <Search size={15} className="absolute left-3 top-[37px] text-muted" />
                    <input
                      value={leadSearch}
                      onChange={(event) => setLeadSearch(event.target.value)}
                      className={`${fieldClass} pl-9`}
                      placeholder="Tên, số điện thoại hoặc mã Lead..."
                      autoComplete="off"
                    />
                  </label>
                  <label className="block text-[11.5px] font-bold text-ink">
                    Khách hàng / Lead <span className="text-red-600">*</span>
                    <span className="relative block">
                      <select
                        required
                        value=""
                        disabled={!apiReady || leadsQuery.isLoading || selectableLeads.length === 0}
                        onChange={(event) => {
                          const lead = selectableLeads.find((item) => item.id === event.target.value);
                          if (lead) {
                            setSelectedLead(lead);
                            setError('');
                          }
                        }}
                        className={`${fieldClass} appearance-none pr-10`}
                      >
                        <option value="">
                          {leadsQuery.isLoading ? 'Đang tải danh sách Lead...' : 'Chọn Lead đang phụ trách'}
                        </option>
                        {selectableLeads.map((lead) => (
                          <option key={lead.id} value={lead.id}>
                            {leadName(lead)} · {lead.leadCode} · {leadPhone(lead)}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={15}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                      />
                    </span>
                  </label>
                </div>
                {!apiReady ? (
                  <p className="mt-2 text-[10.5px] text-muted">Đăng nhập Sales API để tìm Lead.</p>
                ) : leadIdFromUrl && linkedLeadQuery.isError ? (
                  <p role="alert" className="mt-2 text-[11px] text-red-700">
                    Không tải được Lead được liên kết: {apiError(linkedLeadQuery.error)}
                  </p>
                ) : leadsQuery.isError ? (
                  <p role="alert" className="mt-2 text-[11px] text-red-700">
                    {apiError(leadsQuery.error)}
                  </p>
                ) : selectableLeads.length === 0 && !leadsQuery.isLoading ? (
                  <p className="mt-2 text-[10.5px] text-muted">
                    {leadSearch.trim()
                      ? 'Không tìm thấy Lead phù hợp trong phạm vi được cấp.'
                      : 'Không có Lead đang hoạt động được giao cho bạn.'}
                  </p>
                ) : null}
                <p className="mt-2 text-[10.5px] text-muted">
                  Chỉ hiển thị Lead đang hoạt động và đã được phân công; backend sẽ kiểm tra lại quyền sở hữu khi lưu.
                </p>
              </>
            )}
          </Section>

          <Section
            step={2}
            title="Thông tin xe"
            description="Nhập dòng xe quan tâm và mã phiên bản để lập báo giá."
            icon={<CarFront size={18} />}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[11.5px] font-bold text-ink">
                Dòng xe quan tâm
                <input
                  value={modelName}
                  onChange={(event) => setModelName(event.target.value)}
                  className={fieldClass}
                  placeholder="Chọn dòng xe"
                />
              </label>
              <label className="block text-[11.5px] font-bold text-ink">
                Mã phiên bản xe <span className="text-red-600">*</span>
                <input
                  required
                  type="number"
                  min="1"
                  max={MAX_VARIANT_ID}
                  step="1"
                  value={variantId}
                  onChange={(event) => setVariantId(event.target.value)}
                  className={fieldClass}
                  placeholder="ID phiên bản trong danh mục"
                />
              </label>
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-[10.5px] leading-5 text-blue-900">
              <Info size={15} className="mt-0.5 shrink-0 text-brand-700" />
              Danh mục xe và phiên bản chưa được cung cấp trong Sales API; nhập mã phiên bản theo danh mục hiện có.
            </div>
          </Section>

          <Section
            step={3}
            title="Chi tiết giá bán và chi phí"
            description="Nhập các khoản dự kiến để hệ thống tự động tính tổng báo giá."
            icon={<Calculator size={17} />}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <MoneyField
                label="Giá niêm yết"
                value={basePrice}
                onChange={setBasePrice}
                required
              />
              <MoneyField
                label="Chiết khấu"
                value={discountAmount}
                onChange={setDiscountAmount}
                hint="Backend xác định hạn mức và yêu cầu duyệt."
              />
            </div>
            <div className="my-4 rounded-xl bg-slate-50 p-3.5">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="text-muted">Giá xe sau chiết khấu</span>
                <span className="font-extrabold tabular-nums text-brand-700">{formatVND(vehicleAfterDiscount)}</span>
              </div>
            </div>

            <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
              <MoneyField
                label="Tổng phụ kiện"
                value={accessoriesAmountInput}
                onChange={setAccessoriesAmountInput}
              />
              <MoneyField
                label="Bảo hiểm dự kiến"
                value={insuranceEstimated}
                onChange={setInsuranceEstimated}
              />
              <MoneyField
                label="Lệ phí đăng ký dự kiến"
                value={registrationFeeEstimated}
                onChange={setRegistrationFeeEstimated}
              />
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50/70 p-3 text-[10.5px] leading-5 text-amber-900">
              <Info size={15} className="mt-0.5 shrink-0" />
              Phí đăng ký và bảo hiểm là ước tính do nhân viên nhập; xác nhận số tiền thực tế theo địa phương và lựa chọn của khách.
            </div>
          </Section>

          <Section
            step={4}
            title="Hiệu lực và xác nhận"
            description="Kiểm tra thời hạn áp dụng của báo giá trước khi lưu hoặc trình duyệt."
            icon={<FileCheck2 size={17} />}
          >
            <div className="grid gap-4 sm:grid-cols-[minmax(0,240px)_1fr]">
              <label className="block text-[11.5px] font-bold text-ink">
                Ngày hết hiệu lực
                <input
                  type="date"
                  min={today}
                  value={validUntil.slice(0, 10)}
                  onChange={(event) =>
                    setValidUntil(event.target.value ? `${event.target.value}T23:59` : '')
                  }
                  className={fieldClass}
                />
                <span className="mt-1 block text-[10px] font-normal text-muted">
                  Báo giá hết hiệu lực sau ngày đã chọn.
                </span>
              </label>
              <div className="rounded-xl border border-line bg-slate-50/80 p-3.5">
                <p className="flex items-center gap-2 text-[11px] font-extrabold text-ink">
                  <ShieldCheck size={15} className="text-brand-700" /> Lưu ý trước khi gửi
                </p>
                <ul className="mt-2 space-y-1.5 text-[10.5px] leading-5 text-muted">
                  <li>• Giá và chương trình có thể thay đổi theo chính sách.</li>
                  <li>• Lệ phí đăng ký là tạm tính.</li>
                  <li>• Chính sách chiết khấu sẽ được kiểm tra khi trình duyệt.</li>
                </ul>
              </div>
            </div>
          </Section>
        </div>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-brand-900 px-5 py-5 text-white">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-200">Mekong Auto</p>
              <h2 className="mt-1 text-lg font-extrabold">Tổng kết báo giá</h2>
              <p className="mt-1 text-[11px] text-slate-300">Dự toán cập nhật theo thông tin bên trái</p>
            </div>
            <div className="space-y-3 p-4">
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Khách hàng</span>
                <span className="max-w-[65%] truncate text-right font-semibold text-ink">
                  {selectedLead ? leadName(selectedLead) : 'Chưa chọn'}
                </span>
              </div>
              <div className="flex justify-between gap-3 border-b border-line pb-3 text-[11px]">
                <span className="text-muted">Xe / phiên bản</span>
                <span className="max-w-[65%] truncate text-right font-semibold text-ink">
                  {modelName || variantId
                    ? `${modelName || 'Xe'}${variantId ? ` · ${variantId}` : ''}`
                    : 'Chưa chọn'}
                </span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Giá xe sau chiết khấu</span>
                <span className="font-bold tabular-nums text-ink">{formatVND(vehicleAfterDiscount)}</span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Phụ kiện</span>
                <span className="font-bold tabular-nums text-ink">{formatVND(accessoriesAmount)}</span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Bảo hiểm</span>
                <span className="font-bold tabular-nums text-ink">{formatVND(insurance)}</span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Lệ phí đăng ký</span>
                <span className="font-bold tabular-nums text-ink">{formatVND(registration)}</span>
              </div>
              <div className="rounded-xl border border-brand-100 bg-brand-50 px-3.5 py-3">
                <p className="text-[10px] font-bold text-brand-800">TỔNG DỰ KIẾN KHÁCH THANH TOÁN</p>
                <p className="mt-1 text-right text-2xl font-black tabular-nums tracking-tight text-brand-800">
                  {formatVND(total)}
                </p>
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-[10px] leading-5 text-muted">
                <Info size={14} className="mt-0.5 shrink-0 text-brand-700" />
                Tổng trên là dự kiến. Backend tính và lưu giá xe, chiết khấu, phụ kiện, bảo hiểm và lệ phí.
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <h2 className="mb-3 text-[12px] font-extrabold text-ink">Thao tác báo giá</h2>
            <div className="space-y-2">
              <Button
                type="button"
                variant="outline"
                className="w-full justify-center"
                disabled={!selectedLead || !price}
                onClick={() => setPreviewOpen(true)}
              >
                Xem trước báo giá
              </Button>
              <Button
                type="submit"
                className="w-full justify-center"
                disabled={isPending || Boolean(completedQuote) || !canSave}
              >
                <FilePlus2 size={15} />
                {createMutation.isPending ? 'Đang lưu nháp…' : 'Lưu bản nháp'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-center"
                disabled={isPending || Boolean(completedQuote) || !canSave}
                onClick={() => void saveQuote(true)}
              >
                <ShieldCheck size={15} />
                {submitMutation.isPending ? 'Đang trình duyệt…' : 'Trình duyệt báo giá'}
              </Button>
            </div>
            <p className="mt-3 text-center text-[10px] leading-4 text-muted">
              Yêu cầu phê duyệt được xác định theo chính sách chiết khấu của hệ thống.
            </p>
          </Card>
        </aside>
      </form>

      {previewOpen ? (
        <QuotePreview
          lead={selectedLead}
          modelName={modelName}
          variantId={variantId}
          basePrice={price}
          discountAmount={discount}
          accessoriesAmount={accessoriesAmount}
          insuranceEstimated={insurance}
          registrationFeeEstimated={registration}
          total={total}
          validUntil={validUntil ? new Date(validUntil).toLocaleDateString('vi-VN') : ''}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </div>
  );
}