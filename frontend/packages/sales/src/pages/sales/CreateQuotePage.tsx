import { useSalesBasePath } from './sales-navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  useCreateLeadQuotation,
  useSubmitLeadQuotation,
} from '../../features/sales/hooks/use-lead-workflows';
import { useLead, useLeads } from '../../features/sales/hooks/use-leads';
import { getVehicleModels, getVehicleVariants } from '../../features/sales/services/vehicle-models';
import { getQuotation, setQuotationPromotion, updateDraftQuotation, type PatchQuotationRequest } from '../../features/sales/services/quotations';
import { estimatedPromotionDiscount, listActivePromotions } from '../../features/sales/services/promotions';
import { quotationDiscountBreakdown } from '../../features/sales/services/contracts';
import { SalesApiError } from '../../features/sales/services/sales-api';
import { readQuotationAccessories, saveQuotationAccessories } from '../../features/sales/lib/quotation-accessories';
import { fetchParts } from '@mekong/api-client';
import type {
  CreateQuotationRequest,
  LeadListFilters,
  LeadResponse,
  QuotationResponse,
} from '../../features/sales/types';
import type { PartSummaryDTO } from '@mekong/types';

const MAX_AMOUNT = 9_999_999_999_999.99;
const MAX_VARIANT_ID = 2_147_483_647;
const fieldClass =
  'mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[13px] text-ink outline-none transition placeholder:text-muted/70 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-slate-50';
const EMPTY_LEADS: LeadResponse[] = [];

type AccessoryLine = {
  part: Pick<PartSummaryDTO, 'partId' | 'partNumber' | 'partName' | 'retailPrice' | 'unit'>;
  quantity: string;
};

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

function isSelectableLead(lead: LeadResponse): boolean {
  return Boolean(lead.assignedSalesStaffId) && lead.status !== 'WON' && lead.status !== 'LOST';
}

function apiError(error: unknown): string {
  if (error instanceof SalesApiError) {
    if (error.code === 'QUOTATION_NOT_EDITABLE') return 'Báo giá đã đổi trạng thái và không còn chỉnh sửa được.';
    if (error.code === 'QUOTATION_EXPIRED') return 'Báo giá đã hết hiệu lực. Hãy cập nhật ngày hết hiệu lực.';
    if (error.code === 'QUOTATION_PROMOTION_LOCKED') return 'Báo giá đã áp dụng khuyến mại. Phiên bản, giá xe và chiết khấu đang được khóa.';
    if (error.code === 'MANUAL_DISCOUNT_PRESENT') return 'Đưa chiết khấu nhập tay về 0 trước khi áp dụng khuyến mãi.';
    if (error.code === 'PROMOTION_NOT_ACTIVE' || error.code === 'PROMOTION_EXPIRED') return 'Chương trình khuyến mãi đã hết hiệu lực. Chọn chương trình khác hoặc gỡ khuyến mãi.';
    if (error.code === 'PROMOTION_NOT_APPLICABLE') return 'Phiên bản xe này không thuộc chương trình khuyến mãi.';
    if (error.code === 'DISCOUNT_EXCEEDS_BASE_PRICE') return 'Mức giảm của chương trình vượt giá xe.';
  }
  return error instanceof Error ? error.message : 'Không thể lưu báo giá. Vui lòng thử lại.';
}

function defaultExpiry() {
  return localDateTime(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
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
          <h2 className="text-[14px] font-extrabold text-ink">{title}</h2>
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
  readOnly = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: string;
  readOnly?: boolean;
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
          readOnly={readOnly}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`${fieldClass} pr-10 text-right font-semibold tabular-nums ${
            readOnly ? 'cursor-default bg-slate-50' : ''
          }`}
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
  variantName,
  basePrice,
  discountAmount,
  promotionDiscount,
  accessoriesAmount,
  insuranceEstimated,
  registrationFeeEstimated,
  total,
  onClose,
}: {
  lead: LeadResponse | null;
  modelName: string;
  variantId: string;
  variantName: string;
  basePrice: number;
  discountAmount: number;
  promotionDiscount: number;
  accessoriesAmount: number;
  insuranceEstimated: number;
  registrationFeeEstimated: number;
  total: number;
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
                {variantName || (variantId ? `Mã phiên bản: ${variantId}` : 'Chưa chọn mẫu xe')}
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {[
              ['Giá niêm yết', basePrice],
              ['Chiết khấu', -discountAmount],
              ['Khuyến mãi', -promotionDiscount],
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
        </div>
      </section>
    </div>
  );
}

export function CreateQuotePage() {
  const [params] = useSearchParams();
  const editId = params.get('quotationId');
  const copyId = params.get('copyFrom');
  const sourceId = editId ?? copyId;
  const { session, user } = useAuth();
  const salesBasePath = useSalesBasePath();
  const token = session?.accessToken ?? '';
  const roles = user?.roles?.map((role) => role.replace(/^ROLE_/, '')) ?? [];
  const manager = roles.includes('SALES_MANAGER');
  const canLoadSource = Boolean(token && !token.startsWith('demo.') && (manager || roles.includes('CAR_SALES_STAFF')));
  const source = useQuery({
    queryKey: ['sales', 'quote-form-source', user?.id, sourceId],
    queryFn: () => getQuotation(sourceId!, token),
    enabled: Boolean(sourceId && canLoadSource),
    staleTime: Infinity,
    gcTime: 0,
  });

  if (!sourceId) return <QuoteForm key="new" />;
  if (canLoadSource && source.isPending) return <p role="status">Đang tải báo giá…</p>;
  if (!canLoadSource || source.isError || !source.data || (!manager && source.data.salesStaffId !== user?.id)
      || source.data.approvalStatus !== (editId ? 'DRAFT' : 'REJECTED')) {
    return (
      <div className="space-y-3">
        <p role="alert">{source.isError ? apiError(source.error) : 'Báo giá không còn ở trạng thái phù hợp hoặc bạn không có quyền thao tác.'}</p>
        {source.isError && <Button variant="outline" onClick={() => void source.refetch()}>Thử lại</Button>}
        <Link to={`${salesBasePath}/quotes`}>Quay lại danh sách báo giá</Link>
      </div>
    );
  }
  return <QuoteForm key={`${editId ? 'edit' : 'copy'}:${sourceId}`} sourceQuote={source.data} editing={Boolean(editId)} />;
}

function QuoteForm({ sourceQuote, editing = false }: { sourceQuote?: QuotationResponse; editing?: boolean }) {
  const salesBasePath = useSalesBasePath();
  const { session, user } = useAuth();
  const queryClient = useQueryClient();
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
  const hydratedLeadIdRef = useRef<string | null>(null);
  const leadIdFromUrl = sourceQuote?.leadId ?? searchParams.get('leadId');
  const linkedLeadQuery = useLead(leadIdFromUrl, apiReady);
  const vehicleModelsQuery = useQuery({
    queryKey: ['vehicle-catalog', 'models'],
    queryFn: ({ signal }) => getVehicleModels(session?.accessToken ?? '', signal),
    enabled: apiReady,
    staleTime: 5 * 60 * 1000,
  });
  const today = localDateTime(new Date()).slice(0, 10);
  const [modelSelection, setSelectedModelId] = useState<string | null>(null);
  const [variantId, setVariantId] = useState(sourceQuote ? String(sourceQuote.variantId) : '');
  const [basePrice, setBasePrice] = useState(sourceQuote ? String(sourceQuote.basePrice) : '');
  const [discountAmount, setDiscountAmount] = useState(sourceQuote ? String(quotationDiscountBreakdown(sourceQuote).approvedDiscount) : '0');
  const [promotionId, setPromotionId] = useState(sourceQuote?.promotionId ?? '');
  const [persistedDraft, setPersistedDraft] = useState(editing ? sourceQuote : undefined);
  const saving = useRef(false);
  const [registrationFeeEstimated, setRegistrationFeeEstimated] = useState(sourceQuote ? String(sourceQuote.registrationFeeEstimated) : '0');
  const [insuranceEstimated, setInsuranceEstimated] = useState(sourceQuote ? String(sourceQuote.insuranceEstimated) : '0');
  const [originalAccessories] = useState(() => readQuotationAccessories(sourceQuote?.id, sourceQuote?.accessoriesAmount));
  const [savedAccessoriesAmount, setSavedAccessoriesAmount] = useState(() => {
    const itemTotal = originalAccessories.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    return String(Number(Math.max(0, Number(sourceQuote?.accessoriesAmount ?? 0) - itemTotal).toFixed(2)));
  });
  const [partSearch, setPartSearch] = useState('');
  const [accessories, setAccessories] = useState<AccessoryLine[]>(() => originalAccessories.map((line) => ({
    part: { partId: line.partId, partNumber: line.partNumber, partName: line.itemName, retailPrice: line.unitPrice, unit: line.unit },
    quantity: String(line.quantity),
  })));
  const [validUntil, setValidUntil] = useState(() => editing
    ? (sourceQuote?.validUntil ? localDateTime(new Date(sourceQuote.validUntil)) : '')
    : defaultExpiry());
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [completedQuote, setCompletedQuote] = useState<QuotationResponse | null>(null);
  const savedModelQuery = useQuery({
    queryKey: ['vehicle-catalog', 'quote-variant-model', sourceQuote?.variantId, vehicleModelsQuery.data?.map((model) => model.id)],
    queryFn: async ({ signal }) => {
      const modelVariants = await Promise.all((vehicleModelsQuery.data ?? []).map(async (model) => ({
        model, variants: await getVehicleVariants(session?.accessToken ?? '', model.id, signal),
      })));
      return modelVariants.find(({ variants }) => variants.some(({ id }) => id === sourceQuote?.variantId))?.model ?? null;
    },
    enabled: apiReady && Boolean(sourceQuote && vehicleModelsQuery.isSuccess),
    staleTime: 5 * 60 * 1000,
  });
  const selectedModelId = modelSelection ?? String(savedModelQuery.data?.id ?? '');
  const selectedModelIdNumber = Number(selectedModelId);
  const vehicleVariantsQuery = useQuery({
    queryKey: ['vehicle-catalog', 'models', selectedModelId, 'variants'],
    queryFn: ({ signal }) => getVehicleVariants(session?.accessToken ?? '', selectedModelIdNumber, signal),
    enabled: apiReady && Number.isInteger(selectedModelIdNumber) && selectedModelIdNumber > 0,
    staleTime: 5 * 60 * 1000,
  });
  const partsQuery = useQuery({
    queryKey: ['quote-parts-catalog', partSearch.trim()],
    queryFn: () =>
      fetchParts({
        keyword: partSearch.trim(),
        status: 'ACTIVE',
        page: 0,
        size: 8,
      }),
    enabled: apiReady && (!partSearch.trim() || partSearch.trim().length >= 2),
    staleTime: 30 * 1000,
  });

  const leads = leadsQuery.data?.items ?? EMPTY_LEADS;
  const vehicleModels = vehicleModelsQuery.data ?? [];
  const vehicleVariants = vehicleVariantsQuery.data ?? [];
  const parts = partsQuery.data?.content ?? [];
  const selectedVariant = vehicleVariants.find((variant) => String(variant.id) === variantId);
  const modelName = vehicleModels.find((model) => String(model.id) === selectedModelId)?.modelName ?? '';
  const preservingVariant = Boolean(sourceQuote && variantId === String(sourceQuote.variantId) && modelSelection === null);
  const usingAppliedPromotion = Boolean(persistedDraft?.promotionCodeSnapshot && promotionId && promotionId === persistedDraft.promotionId);
  const promotionsQuery = useQuery({
    queryKey: ['sales', 'active-promotions', user?.id],
    queryFn: ({ signal }) => listActivePromotions(session?.accessToken ?? '', signal),
    enabled: apiReady && Boolean(variantId),
    staleTime: 30_000,
  });
  const eligiblePromotions = (promotionsQuery.data ?? []).filter(({ terms }) =>
    Array.isArray(terms.applicable_variants) && terms.applicable_variants.includes(Number(variantId))
    && (!terms.applicable_models || (Array.isArray(terms.applicable_models) && terms.applicable_models.includes(selectedModelIdNumber))));
  const selectedPromotion = eligiblePromotions.find((promotion) => promotion.id === promotionId);
  const selectableLeads = useMemo(
    () => leads.filter(isSelectableLead),
    [leads],
  );
  useEffect(() => {
    if (!leadIdFromUrl) {
      hydratedLeadIdRef.current = null;
      return;
    }
    if (hydratedLeadIdRef.current === leadIdFromUrl) return;

    const linkedLead =
      selectableLeads.find((lead) => lead.id === leadIdFromUrl) ??
      (linkedLeadQuery.data?.id === leadIdFromUrl && (editing || isSelectableLead(linkedLeadQuery.data))
        ? linkedLeadQuery.data
        : null);
    if (linkedLead) {
      hydratedLeadIdRef.current = leadIdFromUrl;
      setSelectedLead(linkedLead);
    } else if (leadsQuery.isFetched && linkedLeadQuery.isFetched) {
      hydratedLeadIdRef.current = leadIdFromUrl;
    }
  }, [
    leadIdFromUrl,
    editing,
    leadsQuery.isFetched,
    linkedLeadQuery.data,
    linkedLeadQuery.isFetched,
    selectableLeads,
  ]);

  const createMutation = useCreateLeadQuotation(selectedLead?.id ?? null);
  const quoteLeadId = editing ? sourceQuote?.leadId : selectedLead?.id;
  const submitMutation = useSubmitLeadQuotation(quoteLeadId ?? null);
  const refreshQuoteLists = (quote: QuotationResponse) => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['sales', 'quotations', user?.id] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'lead-quotations', user?.id, quote.leadId] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'vin-hold-approved-quotes', user?.id] }),
  ]);
  const editMutation = useMutation({
    mutationFn: ({ id, fields }: { id: string; fields: PatchQuotationRequest }) => updateDraftQuotation(id, fields, session?.accessToken ?? ''),
    onSuccess: refreshQuoteLists,
  });
  const promotionMutation = useMutation({
    mutationFn: ({ id, selected }: { id: string; selected: string | null }) => setQuotationPromotion(id, selected, session?.accessToken ?? ''),
    onSuccess: refreshQuoteLists,
  });
  const accessoriesAmount = Number(
    accessories
      .reduce((sum, line) => sum + currency(line.quantity) * line.part.retailPrice, currency(savedAccessoriesAmount))
      .toFixed(2),
  );
  const price = currency(basePrice);
  const discount = currency(discountAmount);
  const promotionDiscount = usingAppliedPromotion && persistedDraft
    ? quotationDiscountBreakdown(persistedDraft).promotionDiscount
    : selectedPromotion ? estimatedPromotionDiscount(selectedPromotion, price) : 0;
  const registration = currency(registrationFeeEstimated);
  const insurance = currency(insuranceEstimated);
  const amountValues = [
    basePrice,
    discountAmount,
    registrationFeeEstimated,
    insuranceEstimated,
    savedAccessoriesAmount,
  ];
  const amountInputsValid = amountValues.every((value) => {
    const amount = Number(value);
    return (
      (value.trim() === '' || /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) &&
      Number.isFinite(amount) &&
      amount >= 0 &&
      amount <= MAX_AMOUNT
    );
  });
  const vehicleAfterDiscount = Math.max(0, price - discount - promotionDiscount);
  const total = vehicleAfterDiscount + accessoriesAmount + registration + insurance;
  const accessoryLinesValid = accessories.every(
    (line) => Number.isInteger(Number(line.quantity)) && Number(line.quantity) > 0,
  );
  const isPending = createMutation.isPending || editMutation.isPending || promotionMutation.isPending || submitMutation.isPending;
  const canSave =
    Boolean(quoteLeadId) &&
    Number.isInteger(Number(variantId)) &&
    Number(variantId) > 0 &&
    Number(variantId) <= MAX_VARIANT_ID &&
    price > 0 &&
    discount + promotionDiscount <= price &&
    (!promotionId || (discount === 0 && (usingAppliedPromotion || Boolean(selectedPromotion)))) &&
    amountInputsValid &&
    accessoryLinesValid &&
    [price, discount, registration, insurance, accessoriesAmount].every(
      (amount) => Number.isFinite(amount) && amount <= MAX_AMOUNT,
    ) &&
    total <= MAX_AMOUNT;

  const createRequest = (): CreateQuotationRequest => {
    const expiry = validUntil ? new Date(validUntil) : null;
    if (expiry && (Number.isNaN(expiry.getTime()) || expiry <= new Date())) {
      throw new Error('Ngày hết hiệu lực phải nằm trong tương lai.');
    }
    if (!quoteLeadId) throw new Error('Vui lòng chọn Lead đang được phụ trách.');
    if (
      !Number.isInteger(Number(variantId)) ||
      Number(variantId) < 1 ||
      Number(variantId) > MAX_VARIANT_ID
    ) {
      throw new Error('Vui lòng nhập mã phiên bản xe hợp lệ.');
    }
    if (price <= 0 || discount + promotionDiscount > price) {
      throw new Error('Giá xe phải lớn hơn 0 và chiết khấu không được vượt giá xe.');
    }
    if (promotionId && (discount > 0 || (!usingAppliedPromotion && !selectedPromotion))) {
      throw new Error('Chọn khuyến mãi phù hợp hoặc sử dụng chiết khấu nhập tay.');
    }
    if (!amountInputsValid) {
      throw new Error('Các khoản tiền phải là số hợp lệ, không âm và nằm trong giới hạn cho phép.');
    }
    if (!accessoryLinesValid) {
      throw new Error('Số lượng phụ tùng phải là số nguyên lớn hơn 0.');
    }
    if (![price, discount, registration, insurance, accessoriesAmount].every(
      (amount) => Number.isFinite(amount) && amount <= MAX_AMOUNT,
    )) {
      throw new Error('Một hoặc nhiều khoản tiền vượt giới hạn cho phép.');
    }
    if (total > MAX_AMOUNT) {
      throw new Error('Tổng báo giá vượt giới hạn cho phép.');
    }
    const savedExpiry = editing ? sourceQuote?.validUntil : null;
    const expiryValue = savedExpiry && validUntil === localDateTime(new Date(savedExpiry)) ? savedExpiry : expiry?.toISOString();
    return {
      leadId: quoteLeadId,
      variantId: Number(variantId),
      basePrice: price,
      discountAmount: discount,
      accessoriesAmount,
      registrationFeeEstimated: registration,
      insuranceEstimated: insurance,
      ...(expiryValue ? { validUntil: expiryValue } : {}),
    };
  };

  const saveQuote = async (sendForApproval: boolean) => {
    if (saving.current || isPending || completedQuote) return;
    setError('');
    setSubmitError('');
    let request: CreateQuotationRequest;
    try {
      request = createRequest();
    } catch (cause) {
      setError(apiError(cause));
      return;
    }
    let saved = persistedDraft;
    saving.current = true;
    try {
      if (saved && saved.leadId !== request.leadId) throw new Error('Lead đã được cố định khi lưu nháp. Mở báo giá mới để chọn Lead khác.');
      if (saved?.promotionCodeSnapshot && !usingAppliedPromotion) {
        if (saved.validUntil && Date.parse(saved.validUntil) <= Date.now()) {
          saved = await editMutation.mutateAsync({ id: saved.id, fields: { validUntil: request.validUntil ?? null } });
          setPersistedDraft(saved);
        }
        saved = await promotionMutation.mutateAsync({ id: saved.id, selected: null });
        setPersistedDraft(saved);
      }
      saved = saved ? await editMutation.mutateAsync({ id: saved.id, fields: {
        variantId: request.variantId, basePrice: request.basePrice,
        discountAmount: usingAppliedPromotion ? Number(saved.discountAmount) : request.discountAmount,
        accessoriesAmount: request.accessoriesAmount, registrationFeeEstimated: request.registrationFeeEstimated,
        insuranceEstimated: request.insuranceEstimated, validUntil: request.validUntil ?? null,
      } }) : await createMutation.mutateAsync(request);
      setPersistedDraft(saved);
      saveQuotationAccessories(saved.id, Number(saved.accessoriesAmount), accessories.map(({ part, quantity }) => ({
        partId: part.partId,
        partNumber: part.partNumber,
        itemName: part.partName,
        unitPrice: part.retailPrice,
        unit: part.unit,
        quantity: Number(quantity),
      })));
      if (promotionId && promotionId !== saved.promotionId) {
        saved = await promotionMutation.mutateAsync({ id: saved.id, selected: promotionId });
        setPersistedDraft(saved);
      }
      setCompletedQuote(saved);
      if (sendForApproval) await submitSavedDraft(saved);
    } catch (cause) {
      setError(saved ? `Báo giá ${saved.quotationCode} vẫn ở trạng thái nháp. ${apiError(cause)}` : apiError(cause));
    } finally {
      saving.current = false;
    }
  };

  const submitSavedDraft = async (draft: QuotationResponse) => {
    setSubmitError('');
    try {
      setCompletedQuote(await submitMutation.mutateAsync(draft.id));
    } catch (cause) {
      setSubmitError(`Báo giá ${draft.quotationCode} đã được lưu nháp, nhưng chưa trình duyệt được: ${apiError(cause)}`);
    }
  };

  const onSaveDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void saveQuote(false);
  };

  const addAccessory = (part: PartSummaryDTO) => {
    setAccessories((current) => {
      const selected = current.find((line) => line.part.partId === part.partId);
      if (selected) {
        const quantity = Number(selected.quantity);
        const nextQuantity =
          Number.isFinite(quantity) && quantity > 0 ? Math.floor(quantity) + 1 : 1;
        return current.map((line) =>
          line.part.partId === part.partId
            ? { ...line, quantity: String(nextQuantity) }
            : line,
        );
      }
      return [...current, { part, quantity: '1' }];
    });
  };

  const updateAccessoryQuantity = (partId: string, quantity: string) => {
    setAccessories((current) =>
      current.map((line) => (line.part.partId === partId ? { ...line, quantity } : line)),
    );
  };

  const startAnotherQuote = () => {
    setCompletedQuote(null);
    setError('');
    setSubmitError('');
    setSelectedLead(null);
    setLeadSearch('');
    setSelectedModelId('');
    setVariantId('');
    setBasePrice('');
    setDiscountAmount('0');
    setRegistrationFeeEstimated('0');
    setInsuranceEstimated('0');
    setPartSearch('');
    setAccessories([]);
    setSavedAccessoriesAmount('0');
    setPromotionId('');
    setPersistedDraft(undefined);
    setValidUntil(defaultExpiry());
    setPreviewOpen(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 pb-8">
      <PageHeader
        eyebrow="Kinh doanh · Báo giá"
        title={editing ? `Chỉnh sửa báo giá ${sourceQuote?.quotationCode}` : 'Tạo báo giá mới'}
        actions={
          <>
            <Link
              to={`${salesBasePath}/quotes`}
              className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[11.5px] font-bold text-ink transition hover:bg-slate-50"
            >
              <ArrowLeft size={14} /> Quay lại
            </Link>
            {completedQuote && !sourceQuote ? (
              <Button onClick={startAnotherQuote}>
                <FilePlus2 size={14} /> Tạo báo giá khác
              </Button>
            ) : null}
          </>
        }
      />

      {!editing && sourceQuote && (
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          Tạo bản mới từ báo giá {sourceQuote.quotationCode}. Lý do từ chối: {sourceQuote.rejectionReason || 'Chưa có ghi chú.'}
        </p>
      )}
      {editing && sourceQuote?.revisionNote && (
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Quản lý yêu cầu điều chỉnh: {sourceQuote.revisionNote}</p>
      )}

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
          <div className="flex flex-wrap gap-2">
            {completedQuote.approvalStatus === 'DRAFT' && (
              <Button type="button" size="sm" disabled={isPending} onClick={() => void submitSavedDraft(completedQuote)}>
                Gửi duyệt bản nháp
              </Button>
            )}
            {sourceQuote ? <Link to={`${salesBasePath}/quotes`} className="self-center text-xs font-bold text-brand-700">Về danh sách báo giá</Link>
              : <Button size="sm" variant="outline" onClick={startAnotherQuote}>Tạo báo giá khác</Button>}
          </div>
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
            title="Thông tin khách hàng"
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
                {!persistedDraft && <button
                  type="button"
                  onClick={() => {
                    setSelectedLead(null);
                    setLeadSearch('');
                    setError('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-brand-800 transition hover:bg-white"
                >
                  Đổi Lead <ChevronDown size={13} />
                </button>}
              </div>
            ) : editing ? (
              <p className="text-xs text-muted">{linkedLeadQuery.isError
                ? `Lead của báo giá: ${sourceQuote?.leadId}. Chưa tải được hồ sơ Lead.` : 'Đang tải Lead của báo giá…'}</p>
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
              </>
            )}
          </Section>

          <Section
            title="Thông tin xe"
            icon={<CarFront size={18} />}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[11.5px] font-bold text-ink">
                Dòng xe <span className="text-red-600">*</span>
                <span className="relative block">
                  <select
                  required={!preservingVariant}
                  value={selectedModelId}
                  disabled={usingAppliedPromotion || !apiReady || vehicleModelsQuery.isPending || vehicleModels.length === 0}
                  onChange={(event) => {
                    setSelectedModelId(event.target.value);
                    setVariantId('');
                    setBasePrice('');
                    setPromotionId('');
                  }}
                  className={`${fieldClass} appearance-none pr-10`}
                  >
                  <option value="">
                    {vehicleModelsQuery.isPending ? 'Đang tải dòng xe...' : 'Chọn dòng xe'}
                  </option>
                  {vehicleModels.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.modelName}
                    </option>
                  ))}
                  </select>
                  <ChevronDown
                  size={15}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                  />
                </span>
              </label>
              <label className="block text-[11.5px] font-bold text-ink">
                Mẫu xe / phiên bản <span className="text-red-600">*</span>
                <span className="relative block">
                  <select
                  required
                  value={variantId}
                  disabled={
                    usingAppliedPromotion || !selectedModelId ||
                    vehicleVariantsQuery.isPending ||
                    vehicleVariants.length === 0
                  }
                  onChange={(event) => {
                    const variant = vehicleVariants.find(
                      (item) => String(item.id) === event.target.value,
                    );
                    setVariantId(event.target.value);
                    setBasePrice(variant ? String(variant.price) : '');
                    setPromotionId('');
                  }}
                  className={`${fieldClass} appearance-none pr-10`}
                  >
                  <option value="">
                    {!selectedModelId
                      ? 'Chọn dòng xe trước'
                      : vehicleVariantsQuery.isPending
                        ? 'Đang tải mẫu xe...'
                        : 'Chọn mẫu xe'}
                  </option>
                  {preservingVariant && !selectedVariant && <option value={variantId}>Phiên bản đã lưu #{variantId}</option>}
                  {vehicleVariants.map((variant) => (
                    <option key={variant.id} value={variant.id}>
                      {variant.name} · {formatVND(variant.price)}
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
              <p role="alert" className="mt-2 text-[11px] text-red-700">
                Cần đăng nhập Sales API để tải danh mục xe.
              </p>
            ) : vehicleModelsQuery.isError ? (
              <p role="alert" className="mt-2 text-[11px] text-red-700">
                {apiError(vehicleModelsQuery.error)}{' '}
                <button
                  type="button"
                  className="font-bold underline"
                  onClick={() => void vehicleModelsQuery.refetch()}
                >
                  Thử lại
                </button>
              </p>
            ) : vehicleModelsQuery.isSuccess && vehicleModels.length === 0 ? (
              <p role="alert" className="mt-2 text-[11px] text-muted">
                CSDL chưa có dòng xe đang hoạt động.
              </p>
            ) : null}
            {selectedModelId && vehicleVariantsQuery.isError ? (
              <p role="alert" className="mt-2 text-[11px] text-red-700">
                {apiError(vehicleVariantsQuery.error)}{' '}
                <button
                  type="button"
                  className="font-bold underline"
                  onClick={() => void vehicleVariantsQuery.refetch()}
                >
                  Thử lại
                </button>
              </p>
            ) : selectedModelId &&
              vehicleVariantsQuery.isSuccess &&
              vehicleVariants.length === 0 ? (
              <p role="alert" className="mt-2 text-[11px] text-muted">
                Dòng xe này chưa có mẫu xe đang hoạt động.
              </p>
            ) : null}
          </Section>

          <Section
            title="Chi tiết giá bán và chi phí"
            icon={<Calculator size={17} />}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <MoneyField
                label="Giá niêm yết"
                value={basePrice}
                onChange={setBasePrice}
                required
                readOnly
                hint="Tự động lấy theo mẫu xe đã chọn."
              />
              <MoneyField
                label="Chiết khấu"
                value={discountAmount}
                onChange={setDiscountAmount}
                readOnly={Boolean(promotionId)}
                hint="Backend xác định hạn mức và yêu cầu duyệt."
              />
            </div>
            <div className="mt-3 space-y-1">
              <label className="block text-[11.5px] font-bold text-ink">
                Khuyến mãi
                <select className={fieldClass} value={promotionId} disabled={!variantId || isPending || discount > 0}
                  onChange={(event) => setPromotionId(event.target.value)}>
                  <option value="">Không áp dụng</option>
                  {promotionId && !selectedPromotion && (
                    <option value={promotionId}>{persistedDraft?.promotionCodeSnapshot ?? sourceQuote?.promotionCodeSnapshot ?? 'Khuyến mãi đã chọn'}
                      {usingAppliedPromotion ? ' (đã áp dụng)' : ' (chưa xác nhận hiệu lực)'}</option>
                  )}
                  {eligiblePromotions.map((promotion) => (
                    <option key={promotion.id} value={promotion.id}>{promotion.promotionCode} · {promotion.promotionName}</option>
                  ))}
                </select>
              </label>
              {discount > 0 && <p className="text-xs text-muted">Đưa chiết khấu về 0 để chọn khuyến mãi.</p>}
              {promotionsQuery.isLoading && <p className="text-xs text-muted">Đang tải khuyến mãi…</p>}
              {promotionsQuery.isError && <p role="alert" className="text-xs text-red-800">{apiError(promotionsQuery.error)}{' '}
                <button type="button" className="underline" onClick={() => void promotionsQuery.refetch()}>Tải lại khuyến mãi</button></p>}
              {promotionId && <p className="text-xs text-muted">{usingAppliedPromotion ? 'Đã áp dụng' : 'Mức giảm dự kiến'}: {formatVND(promotionDiscount)}</p>}
            </div>
            <div className="my-4 rounded-xl bg-slate-50 p-3.5">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="text-muted">Giá xe sau chiết khấu</span>
                <span className="font-extrabold tabular-nums text-brand-700">{formatVND(vehicleAfterDiscount)}</span>
              </div>
            </div>

            <div className="mt-4 space-y-3 border-t border-line pt-4">
              {sourceQuote && <MoneyField label="Tiền phụ kiện từ báo giá trước" value={savedAccessoriesAmount}
                onChange={setSavedAccessoriesAmount} hint="Các phụ tùng chọn thêm được cộng vào số tiền này." />}
              <label className="block text-[11.5px] font-bold text-ink">
                Chọn phụ tùng
                <span className="relative block">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                  />
                  <input
                    value={partSearch}
                    onChange={(event) => setPartSearch(event.target.value)}
                    className={`${fieldClass} pl-9`}
                    placeholder="Tìm theo mã hoặc tên phụ tùng..."
                    autoComplete="off"
                  />
                </span>
              </label>
              {partSearch.trim().length === 1 ? (
                <p className="text-[10.5px] text-muted">Nhập thêm ít nhất một ký tự để tìm phụ tùng.</p>
              ) : !apiReady ? (
                <p role="alert" className="text-[10.5px] text-red-700">
                  Đăng nhập Sales API để tải danh mục phụ tùng.
                </p>
              ) : partsQuery.isFetching ? (
                <p className="text-[10.5px] text-muted">Đang tải danh mục phụ tùng...</p>
              ) : partsQuery.isError ? (
                <p role="alert" className="text-[10.5px] text-red-700">
                  {apiError(partsQuery.error)}{' '}
                  <button
                    type="button"
                    className="font-bold underline"
                    onClick={() => void partsQuery.refetch()}
                  >
                    Thử lại
                  </button>
                </p>
              ) : parts.length ? (
                <div className="max-h-44 overflow-y-auto rounded-xl border border-line">
                  {parts.map((part) => (
                    <button
                      type="button"
                      key={part.partId}
                      disabled={part.quantityAvailable <= 0}
                      onClick={() => addAccessory(part)}
                      className="flex w-full items-center justify-between gap-3 border-b border-line/70 px-3 py-2.5 text-left last:border-0 hover:bg-brand-50/60 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] font-bold text-ink">
                          {part.partName}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-muted">
                          {part.partNumber} · Còn {part.quantityAvailable} {part.unit}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-bold tabular-nums text-brand-800">
                        {formatVND(part.retailPrice)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : partsQuery.isSuccess ? (
                <p className="text-[10.5px] text-muted">
                  {partSearch.trim()
                    ? 'Không tìm thấy phụ tùng phù hợp.'
                    : 'Danh mục chưa có phụ tùng đang kinh doanh.'}
                </p>
              ) : null}
              {accessories.length ? (
                <div className="space-y-2">
                  {accessories.map((line) => (
                    <div
                      key={line.part.partId}
                      className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_72px_auto_32px] sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-bold text-ink">{line.part.partName}</p>
                        <p className="mt-0.5 truncate text-[10px] text-muted">
                          {line.part.partNumber} · {formatVND(line.part.retailPrice)} / {line.part.unit}
                        </p>
                      </div>
                      <label className="sr-only" htmlFor={`quote-part-quantity-${line.part.partId}`}>
                        Số lượng {line.part.partName}
                      </label>
                      <input
                        id={`quote-part-quantity-${line.part.partId}`}
                        type="number"
                        min="1"
                        step="1"
                        value={line.quantity}
                        onChange={(event) =>
                          updateAccessoryQuantity(line.part.partId, event.target.value)
                        }
                        className={`${fieldClass} h-9 px-2 text-center`}
                      />
                      <span className="text-right text-[11px] font-bold tabular-nums text-ink">
                        {formatVND(currency(line.quantity) * line.part.retailPrice)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Xóa ${line.part.partName}`}
                        onClick={() =>
                          setAccessories((current) =>
                            current.filter((item) => item.part.partId !== line.part.partId),
                          )
                        }
                        className="flex h-9 items-center justify-center rounded-lg text-muted transition hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[10.5px] text-muted">Chưa chọn phụ tùng.</p>
              )}
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-[11px]">
                <span className="font-semibold text-muted">Tổng phụ kiện</span>
                <span className="font-extrabold tabular-nums text-brand-700">
                  {formatVND(accessoriesAmount)}
                </span>
              </div>
            </div>
            <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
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
          </Section>

          <Section
            title="Hiệu lực và xác nhận"
            icon={<FileCheck2 size={17} />}
          >
            <div className="grid gap-4">
              <label className="block max-w-[240px] text-[11.5px] font-bold text-ink">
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
              </label>
            </div>
          </Section>
        </div>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
          <Card className="overflow-hidden">
            <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-brand-900 px-5 py-5 text-white">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-200">Mekong Auto</p>
              <h2 className="mt-1 text-lg font-extrabold">Tổng kết báo giá</h2>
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
                    ? `${modelName || 'Xe'}${selectedVariant ? ` · ${selectedVariant.name}` : variantId ? ` · ${variantId}` : ''}`
                    : 'Chưa chọn'}
                </span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Giá xe sau giảm</span>
                <span className="font-bold tabular-nums text-ink">{formatVND(vehicleAfterDiscount)}</span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Chiết khấu</span>
                <span className="font-bold tabular-nums text-ink">{formatVND(discount ? -discount : 0)}</span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Khuyến mãi</span>
                <span className="font-bold tabular-nums text-ink">{formatVND(promotionDiscount ? -promotionDiscount : 0)}</span>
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
                {createMutation.isPending || editMutation.isPending ? 'Đang lưu nháp…' : editing ? 'Lưu thay đổi' : 'Lưu bản nháp'}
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
          </Card>
        </aside>
      </form>

      {previewOpen ? (
        <QuotePreview
          lead={selectedLead}
          modelName={modelName}
          variantId={variantId}
          variantName={selectedVariant?.name ?? ''}
          basePrice={price}
          discountAmount={discount}
          promotionDiscount={promotionDiscount}
          accessoriesAmount={accessoriesAmount}
          insuranceEstimated={insurance}
          registrationFeeEstimated={registration}
          total={total}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </div>
  );
}
