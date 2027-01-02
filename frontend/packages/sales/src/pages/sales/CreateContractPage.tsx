import { useSalesBasePath } from './sales-navigation';
import { ContractDepositNotice } from './ContractDepositNotice';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Button, Card, PageHeader, buttonClass, formatVND } from '@mekong/ui';
import {
  ArrowLeft,
  CarFront,
  ChevronDown,
  CircleAlert,
  Eye,
  FileCheck2,
  Landmark,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { getCustomer } from '../../features/sales/services/customers';
import { listAllLeads } from '../../features/sales/services/leads';
import {
  contractAmountFromQuotation,
  contractErrorMessage,
  createContract,
  getContractLead,
  isContractDraftReservation,
  listContractCandidates,
  quotationDiscountBreakdown,
  type ContractCandidate,
  type SalesContractPaymentMethod,
} from '../../features/sales/services/contracts';
import { getVehicleModels, getVehicleVariants } from '../../features/sales/services/vehicle-models';
import { listVinInventory } from '../../features/sales/services/vin-reservations';
import { EMPTY_PRINT_DRAFT, contractPrintDraftKey, customerPrintFields, leadPrintFields, pickPrintSupplement, quotedAccessories, type ContractLegalPrintDraft, type ContractPrintDraftPatch } from '../../features/sales/lib/contract-print-draft';
import { formatVietnameseMoney, vietnameseMoneyWords } from '../../features/sales/lib/vietnamese-money-words';
import { saveSessionPrintFields } from './contract-print-storage';
import { isCurrentApprovedQuotation } from './sales-contract-links';

const fieldClass =
  'mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[13px] text-ink outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100';
const disabledFieldClass =
  'mt-1.5 h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 text-[12px] text-muted';
const EMPTY_CANDIDATES: ContractCandidate[] = [];
const BUYER_SOURCES = { CUSTOMER: 'Hồ sơ khách hàng', LEAD: 'Lead của báo giá', MANUAL: 'Nhập tay' } as const;
const PAYMENT_LABELS: Record<SalesContractPaymentMethod, string> = {
  CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản', FINANCING: 'Vay ngân hàng', OTHER: 'Khác',
};
type BuyerSource = keyof typeof BUYER_SOURCES;
const BUYER_FIELDS = [
  ['buyerName', 'Họ tên bên mua'], ['buyerPhone', 'Số điện thoại'], ['buyerEmail', 'Email'],
  ['identityNumber', 'Số CMND/CCCD'], ['birthYear', 'Năm sinh'], ['identityIssueDate', 'Ngày cấp', 'date'],
  ['identityIssuePlace', 'Nơi cấp'], ['permanentAddress', 'Hộ khẩu thường trú'],
] as const;
const VEHICLE_FIELDS = [
  ['make', 'Nhãn hiệu'], ['vehicleModel', 'Dòng xe'], ['vehicleVariant', 'Phiên bản'],
  ['plateNumber', 'Biển số'], ['modelCode', 'Số loại / mã kiểu xe'], ['vehicleType', 'Loại xe'],
  ['color', 'Màu sơn'], ['engineNumber', 'Số máy'], ['seats', 'Số chỗ ngồi'], ['manufactureYear', 'Năm sản xuất'],
] as const;
const CONTRACT_TERMS = [
  'Quyền và nghĩa vụ của bên mua',
  'Quyền và nghĩa vụ của bên bán',
  'Nguồn gốc và tình trạng xe',
  'Chính sách bảo hành',
  'Trách nhiệm khi chậm thanh toán',
  'Điều kiện giao nhận xe',
  'Sửa đổi, bổ sung hợp đồng',
  'Chấm dứt và hủy hợp đồng',
  'Giải quyết tranh chấp',
  'Hiệu lực hợp đồng',
];

interface PaymentInstallmentDraft {
  description: string;
  dueDate: string;
  amount: string;
}

interface SupplementalContractDraft {
  buyerType: 'INDIVIDUAL' | 'BUSINESS';
  companyName: string;
  companyTaxCode: string;
  companyAddress: string;
  companyRepresentative: string;
  companyRepresentativeTitle: string;
  signingLocation: string;
  deliveryDate: string;
  deliveryLocation: string;
  deliveryRecipient: string;
  deliveryConditions: string;
  deliveryItems: string;
  numberOfCopies: string;
}

const INITIAL_SUPPLEMENTAL_DRAFT: SupplementalContractDraft = {
  buyerType: 'INDIVIDUAL',
  companyName: '',
  companyTaxCode: '',
  companyAddress: '',
  companyRepresentative: '',
  companyRepresentativeTitle: '',
  signingLocation: '',
  deliveryDate: '',
  deliveryLocation: '',
  deliveryRecipient: '',
  deliveryConditions: '',
  deliveryItems: '',
  numberOfCopies: '2',
};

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
      <div className="flex items-center gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
        <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-700">{icon}</span>
        <h2 className="text-[13px] font-extrabold text-ink">{title}</h2>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </Card>
  );
}

function amount(value: number | string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function customerName(lead: Awaited<ReturnType<typeof getContractLead>>): string {
  return lead.customer?.fullName ?? lead.contactFullName ?? 'Chưa có tên khách hàng';
}

function customerPhone(lead: Awaited<ReturnType<typeof getContractLead>>): string {
  return lead.customer?.phone ?? lead.contactPhone ?? 'Chưa có số điện thoại';
}

function canCreateForLead(lead: Awaited<ReturnType<typeof getContractLead>>): boolean {
  return Boolean(
    lead.customerId &&
      lead.assignedSalesStaffId &&
      lead.status !== 'WON' &&
      lead.status !== 'LOST',
  );
}

function maskedIdentity(value: string | null): string {
  if (!value) return 'Chưa có trong CRM';
  return value.length <= 4 ? '••••' : `${'•'.repeat(Math.min(value.length - 4, 12))}${value.slice(-4)}`;
}

function formatDate(value: string | null): string {
  if (!value) return 'Không đặt hạn';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('vi-VN');
}

function ReadOnlyField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <label className="block min-w-0 text-[10px] font-bold text-ink">
      {label}
      <input readOnly value={value || 'Chưa có dữ liệu'} className={disabledFieldClass} />
    </label>
  );
}

function SupplementalInput({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className="block min-w-0 text-[10px] font-bold text-ink">
      {label}
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={fieldClass}
      />
    </label>
  );
}

function PreviewDialog({
  candidate,
  draft,
  paymentMethod,
  onClose,
}: {
  candidate: ContractCandidate;
  draft: ContractLegalPrintDraft;
  paymentMethod: SalesContractPaymentMethod;
  onClose: () => void;
}) {
  const discount = quotationDiscountBreakdown(candidate.quotation);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-sm sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="contract-preview-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">Mekong Auto</p>
            <h2 id="contract-preview-title" className="mt-1 text-lg font-extrabold text-ink">Xem trước hợp đồng nháp</h2>
          </div>
          <button type="button" aria-label="Đóng xem trước" onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-slate-100">
            <X size={18} />
          </button>
        </header>
        <div className="space-y-5 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Mã hợp đồng</p>
              <p className="mt-1 font-mono text-sm font-bold text-brand-700">Sinh tự động khi lưu</p>
            </div>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-[10px] font-bold text-amber-800">BẢN NHÁP</span>
          </div>
          <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Khách hàng</p>
              <p className="mt-1 text-[13px] font-bold text-ink">{draft.companyName || draft.buyerName || 'Chưa nhập'}</p>
              <p className="mt-1 text-[11px] text-muted">{draft.buyerPhone}</p>
              {draft.buyerEmail && <p className="mt-1 text-[11px] text-muted">{draft.buyerEmail}</p>}
              {draft.permanentAddress && <p className="mt-1 text-[11px] text-muted">{draft.permanentAddress}</p>}
              <p className="mt-1 text-[10px] text-muted">CCCD: {maskedIdentity(draft.identityNumber)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Xe & báo giá</p>
              <p className="mt-1 font-mono text-[12px] font-bold text-ink">VIN {candidate.reservation.vin}</p>
              <p className="mt-1 text-[11px] text-muted">
                {[candidate.quotation.quotationCode, draft.make, draft.vehicleModel, draft.vehicleVariant].filter(Boolean).join(' · ')}
              </p>
              {draft.accessoryDetails && <p className="mt-1 whitespace-pre-line text-[11px] text-muted">{draft.accessoryDetails}</p>}
            </div>
          </div>
          <div className="space-y-2.5">
            {[
              ['Giá xe', amount(candidate.quotation.basePrice)],
              ['Phụ kiện', amount(candidate.quotation.accessoriesAmount)],
              ['Chiết khấu đã duyệt', -discount.approvedDiscount],
              ['Khuyến mãi đã duyệt', -discount.promotionDiscount],
              ['Bảo hiểm theo báo giá', amount(candidate.quotation.insuranceEstimated)],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex justify-between gap-4 text-[12px]">
                <span className="text-muted">{label}</span>
                <span className="font-semibold tabular-nums text-ink">{formatVND(Number(value))}</span>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-t border-line pt-3">
              <span className="text-[13px] font-extrabold text-ink">Tổng hợp đồng</span>
              <span className="text-[16px] font-black tabular-nums text-brand-700">
                {formatVND(contractAmountFromQuotation(candidate.quotation))}
              </span>
            </div>
          </div>
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-5 text-amber-900">
            Kiểm tra thông tin bên mua, xe và phụ kiện trước khi lưu nháp hoặc in.
          </p>
          <p className="text-[11px] text-muted">
            Phương thức thanh toán dự kiến: <strong className="text-ink">{PAYMENT_LABELS[paymentMethod]}</strong>
          </p>
        </div>
      </section>
    </div>
  );
}

export function CreateContractPage() {
  const salesBasePath = useSalesBasePath();
  const { session, user } = useAuth();
  const navigate = useNavigate();
  const { key: locationKey } = useLocation();
  const [searchParams] = useSearchParams();
  const requestedQuotationId = searchParams.get('quotationId');
  const requestedReservationId = searchParams.get('reservationId');
  const attemptedPrefill = useRef<string | null>(null);
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;
  const canWrite = user?.roles.some((role) => ['CAR_SALES_STAFF', 'SALES_MANAGER'].includes(role.replace(/^ROLE_/, ''))) ?? false;
  const [customerId, setCustomerId] = useState('');
  const [quotationId, setQuotationId] = useState('');
  const [reservationId, setReservationId] = useState('');
  const [hasManualSelection, setHasManualSelection] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<SalesContractPaymentMethod>('BANK_TRANSFER');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [buyerSource, setBuyerSource] = useState<BuyerSource>('CUSTOMER');
  const [buyerEdits, setBuyerEdits] = useState<Record<BuyerSource, ContractPrintDraftPatch>>({ CUSTOMER: {}, LEAD: {}, MANUAL: {} });
  const [vehicleEdits, setVehicleEdits] = useState<ContractPrintDraftPatch>({});
  const [sellerDetails, setSellerDetails] = useState({ sellerName: '', sellerRepresentative: '', sellerAddress: '' });
  const [accessoryDescription, setAccessoryDescription] = useState<string>();
  const [signingDate, setSigningDate] = useState(() => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const [supplementalDraft, setSupplementalDraft] = useState(INITIAL_SUPPLEMENTAL_DRAFT);
  const [paymentSchedule, setPaymentSchedule] = useState<PaymentInstallmentDraft[]>([]);

  const updateSupplemental = <K extends keyof SupplementalContractDraft>(
    key: K,
    value: SupplementalContractDraft[K],
  ) => setSupplementalDraft((current) => ({ ...current, [key]: value }));

  const candidatesQuery = useQuery({
    queryKey: ['sales', 'contract-candidates', user?.id],
    enabled: Boolean(accessToken && canWrite),
    queryFn: () => {
      if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listContractCandidates(accessToken);
    },
  });
  const candidates = candidatesQuery.data ?? EMPTY_CANDIDATES;
  const candidateLeadsQuery = useQuery({
    queryKey: ['sales', 'contract-candidate-leads', user?.id],
    enabled: Boolean(accessToken && canWrite && candidates.length > 0),
    queryFn: () => {
      if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listAllLeads({
        page: 1,
        pageSize: 100,
        q: '',
        status: '',
        source: '',
        priority: '',
        overdue: false,
        sort: 'createdAt,desc',
      }, accessToken);
    },
  });
  const leadsById = useMemo(
    () => new Map((candidateLeadsQuery.data?.items ?? []).map((candidateLead) => [candidateLead.id, candidateLead])),
    [candidateLeadsQuery.data?.items],
  );
  const wantsPrefill = Boolean(requestedQuotationId || requestedReservationId);
  const canResolvePrefill = canWrite && wantsPrefill && candidatesQuery.isSuccess
    && (!candidates.length || candidateLeadsQuery.isSuccess) && !hasManualSelection;
  const now = Date.now();
  const unlinkedCandidates = candidates.flatMap(({ quotation, reservation }) => {
    const lead = leadsById.get(quotation.leadId);
    if (!lead || lead.customerId != null || !isCurrentApprovedQuotation(quotation, now)
      || !isContractDraftReservation(reservation, now)) return [];
    return [{ lead, quotation, reservation }];
  });
  const matchesRequestedSource = ({ quotation, reservation }: (typeof candidates)[number]) =>
    (!requestedReservationId || reservation.id === requestedReservationId)
    && (!requestedQuotationId || quotation.id === requestedQuotationId);
  const requestedCandidate = canResolvePrefill ? candidates.find(({ quotation, reservation }) => {
    if (!matchesRequestedSource({ quotation, reservation })) return false;
    if (!isCurrentApprovedQuotation(quotation, now) || !isContractDraftReservation(reservation, now)) return false;
    const lead = leadsById.get(quotation.leadId);
    return Boolean(lead && canCreateForLead(lead));
  }) : undefined;
  const prefilledCustomerId = requestedCandidate && leadsById.get(requestedCandidate.quotation.leadId)?.customerId;

  useEffect(() => {
    if (!canResolvePrefill || attemptedPrefill.current === locationKey) return;
    const matched = Boolean(requestedCandidate && prefilledCustomerId);
    const replacingPrevious = attemptedPrefill.current !== null;
    if (!matched && !replacingPrevious) return;

    attemptedPrefill.current = matched ? locationKey : null;
    setCustomerId(prefilledCustomerId || '');
    setQuotationId(requestedCandidate?.quotation.id ?? '');
    setReservationId(requestedCandidate?.reservation.id ?? '');
    setAccessoryDescription(undefined);
    setVehicleEdits({});
    if (replacingPrevious && prefilledCustomerId !== customerId) {
      setBuyerEdits({ CUSTOMER: {}, LEAD: {}, MANUAL: {} });
      setSupplementalDraft(INITIAL_SUPPLEMENTAL_DRAFT);
      setPaymentSchedule([]);
    }
  }, [canResolvePrefill, customerId, locationKey, prefilledCustomerId, requestedCandidate]);
  const customerOptions = useMemo(() => {
    const options = new Map<string, { id: string; fullName: string; phone: string }>();
    for (const candidate of candidates) {
      const candidateLead = leadsById.get(candidate.quotation.leadId);
      if (!candidateLead || !candidateLead.customerId || !canCreateForLead(candidateLead)) continue;
      options.set(candidateLead.customerId, {
        id: candidateLead.customerId,
        fullName: customerName(candidateLead),
        phone: customerPhone(candidateLead),
      });
    }
    return [...options.values()].sort((left, right) => left.fullName.localeCompare(right.fullName, 'vi'));
  }, [candidates, leadsById]);
  const customerCandidates = useMemo(
    () => candidates.filter((candidate) => {
      const candidateLead = leadsById.get(candidate.quotation.leadId);
      return Boolean(
        customerId
        && candidateLead
        && candidateLead.customerId === customerId
        && canCreateForLead(candidateLead),
      );
    }),
    [candidates, customerId, leadsById],
  );
  const quotations = useMemo(() => {
    const unique = new Map(
      customerCandidates.map(({ quotation }) => [quotation.id, quotation]),
    );
    return [...unique.values()].sort(
      (left, right) => new Date(right.approvedAt ?? right.createdAt).getTime() - new Date(left.approvedAt ?? left.createdAt).getTime(),
    );
  }, [customerCandidates]);
  const selectedQuotation = quotations.find((quotation) => quotation.id === quotationId) ?? null;
  const quoteReservations = useMemo(
    () => customerCandidates.filter((candidate) => candidate.quotation.id === quotationId),
    [customerCandidates, quotationId],
  );
  const selectedCandidate = useMemo(
    () => quoteReservations.find((candidate) => candidate.reservation.id === reservationId) ?? null,
    [quoteReservations, reservationId],
  );
  const selectedCandidateDiscount = selectedCandidate
    ? quotationDiscountBreakdown(selectedCandidate.quotation)
    : null;
  const selectedCustomerLead = useMemo(
    () => customerCandidates
      .map((candidate) => leadsById.get(candidate.quotation.leadId))
      .find((candidateLead) => candidateLead?.customerId === customerId) ?? null,
    [customerCandidates, customerId, leadsById],
  );
  const selectedLeadId = selectedQuotation?.leadId ?? selectedCustomerLead?.id ?? null;
  const leadQuery = useQuery({
    queryKey: ['sales', 'contract-candidate-lead', selectedLeadId],
    enabled: Boolean(accessToken && selectedLeadId),
    queryFn: () => {
      if (!accessToken || !selectedLeadId) throw new Error('Chưa chọn khách hàng hoặc báo giá hợp lệ.');
      return getContractLead(selectedLeadId, accessToken);
    },
  });
  const lead = leadQuery.data ?? null;
  const customerQuery = useQuery({
    queryKey: ['sales', 'contract-customer', customerId],
    enabled: Boolean(accessToken && customerId),
    queryFn: () => {
      if (!accessToken || !customerId) throw new Error('Chưa chọn hồ sơ khách hàng.');
      return getCustomer(customerId, accessToken);
    },
  });
  const customer = customerQuery.data;
  const vehicleVariantQuery = useQuery({
    queryKey: ['sales', 'contract-vehicle-variant', selectedQuotation?.variantId],
    enabled: Boolean(accessToken && selectedQuotation),
    queryFn: async ({ signal }) => {
      if (!accessToken || !selectedQuotation) throw new Error('Chưa chọn báo giá hợp lệ.');
      const models = await getVehicleModels(accessToken, signal);
      const variantsByModel = await Promise.all(
        models.map(async (model) => ({
          model,
          variants: await getVehicleVariants(accessToken, model.id, signal),
        })),
      );
      for (const { model, variants } of variantsByModel) {
        const variant = variants.find((item) => item.id === selectedQuotation.variantId);
        if (variant) return { model, variant };
      }
      return null;
    },
    staleTime: 5 * 60 * 1000,
  });
  const vehicleDetails = vehicleVariantQuery.data;
  const reservedVin = selectedCandidate?.reservation.vin;
  const vinInventoryQuery = useQuery({
    queryKey: ['sales', 'contract-vin-inventory', user?.id],
    enabled: Boolean(accessToken && reservedVin),
    queryFn: ({ signal }) => {
      if (!accessToken) throw new Error('Thiếu phiên đăng nhập để tải xe.');
      return listVinInventory(accessToken, signal);
    },
    retry: false,
    staleTime: 30_000,
  });
  const vehicleInStock = vinInventoryQuery.data?.find((item) => item.vin === reservedVin);
  const linkedLead = lead ?? (selectedLeadId ? leadsById.get(selectedLeadId) : null);
  const selectedCustomer = customerOptions.find((option) => option.id === customerId);
  const buyerDefaults = buyerSource === 'CUSTOMER'
    ? { buyerName: selectedCustomer?.fullName ?? '', buyerPhone: selectedCustomer?.phone ?? '', ...customerPrintFields(customer) }
    : buyerSource === 'LEAD' ? leadPrintFields(linkedLead) : {};
  const vehicleDefaults = {
    make: vehicleDetails?.model.manufacturer ?? '',
    vehicleModel: vehicleInStock?.modelName || vehicleDetails?.model.modelName || '',
    vehicleVariant: vehicleInStock?.variantName || vehicleDetails?.variant.name || '',
    color: vehicleInStock?.color ?? '',
  };
  const accessoryDetails = accessoryDescription ?? (selectedQuotation ? quotedAccessories(selectedQuotation.accessoriesAmount) : '');
  const printDraft: ContractLegalPrintDraft = {
    ...EMPTY_PRINT_DRAFT,
    ...buyerDefaults,
    ...buyerEdits[buyerSource],
    ...vehicleDefaults,
    ...vehicleEdits,
    ...sellerDetails,
    signingDate,
    signingLocation: supplementalDraft.signingLocation,
    ...(supplementalDraft.buyerType === 'BUSINESS' && {
      companyName: supplementalDraft.companyName,
      companyTaxCode: supplementalDraft.companyTaxCode,
      companyAddress: supplementalDraft.companyAddress,
      companyRepresentative: supplementalDraft.companyRepresentative,
      companyRepresentativeTitle: supplementalDraft.companyRepresentativeTitle,
    }),
    accessoryDetails,
    deliveryDate: supplementalDraft.deliveryDate,
    deliveryLocation: supplementalDraft.deliveryLocation,
    deliveryRecipient: supplementalDraft.deliveryRecipient,
    deliveryItems: supplementalDraft.deliveryItems,
    deliveryConditions: supplementalDraft.deliveryConditions,
    numberOfCopies: supplementalDraft.numberOfCopies,
    paymentSchedule: paymentSchedule.map(({ description, dueDate, amount }) => (
      [description.trim(), dueDate && formatDate(dueDate), formatVietnameseMoney(amount)].filter(Boolean).join(' · ')
    )).filter(Boolean).join('\n'),
  };
  const holdIsActive = selectedCandidate && isContractDraftReservation(selectedCandidate.reservation, now);
  const quotationIsValid = selectedCandidate && isCurrentApprovedQuotation(selectedCandidate.quotation, now);
  const leadIsEligible = Boolean(lead && canCreateForLead(lead));
  const isReady = Boolean(selectedCandidate && leadIsEligible && holdIsActive && quotationIsValid);
  const loadingPrintData = (buyerSource === 'CUSTOMER' && customerQuery.isFetching && !customer)
    || (buyerSource === 'LEAD' && leadQuery.isFetching && !linkedLead)
    || (vinInventoryQuery.isFetching && !vinInventoryQuery.data) || vehicleVariantQuery.isFetching;

  const createMutation = useMutation({
    mutationFn: (printSnapshot: ContractLegalPrintDraft) => {
      if (!accessToken || !selectedCandidate) throw new Error('Chưa chọn lượt giữ VIN hợp lệ.');
      if (!lead || !canCreateForLead(lead)) throw new Error('Lead chưa đủ điều kiện lập hợp đồng.');
      const submittedAt = Date.now();
      if (!isContractDraftReservation(selectedCandidate.reservation, submittedAt)) {
        throw new Error('Lượt giữ VIN không còn hiệu lực. Hãy chọn lượt giữ khác để tạo hợp đồng.');
      }
      if (!isCurrentApprovedQuotation(selectedCandidate.quotation, submittedAt)) {
        throw new Error('Báo giá không còn đủ điều kiện lập hợp đồng.');
      }
      const printSupplement = Object.fromEntries(Object.entries(pickPrintSupplement(printSnapshot))
        .filter(([, value]) => value.trim().length > 0));
      return createContract(
        { reservationId: selectedCandidate.reservation.id, paymentMethodExpected: paymentMethod, printSupplement },
        accessToken,
      );
    },
    onSuccess: async (contract, printSnapshot) => {
      saveSessionPrintFields(contractPrintDraftKey(user?.id, contract.id), printSnapshot);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales', 'contracts'] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'contract-candidates', user?.id] }),
        queryClient.invalidateQueries({ queryKey: ['sales', 'vin-reservations', user?.id] }),
      ]);
      navigate(`${salesBasePath}/contracts/${contract.id}`);
    },
  });
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canWrite && isReady && !loadingPrintData && !createMutation.isPending) createMutation.mutate(printDraft);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Hợp đồng"
        title="Tạo hợp đồng mua bán"
        sub="Chuẩn bị thông tin để in và liên kết hồ sơ giao dịch với báo giá đã duyệt, VIN đang giữ hợp lệ."
        actions={
          <Link to={`${salesBasePath}/contracts`} className={buttonClass('outline')}>
            <ArrowLeft size={15} /> Danh sách
          </Link>
        }
      />

      {!canWrite ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Tài khoản hiện tại chỉ được xem hợp đồng, không có quyền tạo hợp đồng.
        </div>
      ) : null}
      {candidatesQuery.isError ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          {contractErrorMessage(candidatesQuery.error)}
        </div>
      ) : null}
      {createMutation.isError ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          {contractErrorMessage(createMutation.error)}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Section title="01 · Nguồn dữ liệu" icon={<FileCheck2 size={17} />}>
            {unlinkedCandidates.length > 0 && (
              <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">Lead chưa được gắn Hồ sơ khách hàng nên chưa thể lập hợp đồng.</p>
                <ul className="my-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-4">
                  {unlinkedCandidates.map(({ lead, reservation }) => (
                    <li key={reservation.id}>{customerName(lead)} · {lead.leadCode} · VIN {reservation.vin}</li>
                  ))}
                </ul>
                <Link to={`${salesBasePath}/leads`} className="font-bold text-brand-700 hover:underline">
                  Mở danh sách Lead để gắn Hồ sơ khách hàng
                </Link>
              </div>
            )}
            {canResolvePrefill && !requestedCandidate && attemptedPrefill.current !== locationKey
              && !unlinkedCandidates.some(matchesRequestedSource) && (
              <p role="status" className="mb-3 rounded-xl bg-amber-50 p-3 text-[11px] text-amber-900">
                Không tìm thấy lượt giữ VIN còn hiệu lực khớp với liên kết. Vui lòng kiểm tra báo giá và lượt giữ VIN.
              </p>
            )}
            {candidatesQuery.isPending ? (
              <p role="status" className="text-[12px] text-muted">Đang kiểm tra báo giá và lượt giữ VIN…</p>
            ) : candidates.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="flex items-center gap-2 text-[12px] font-bold text-amber-900">
                  <CircleAlert size={15} /> Chưa có VIN đủ điều kiện tạo hợp đồng
                </p>
                <p className="mt-1.5 text-[11px] leading-5 text-amber-900/80">
                  Cần báo giá đã duyệt, chưa hết hạn, gắn với VIN đang giữ và chưa được dùng cho hợp đồng khác.
                </p>
                <Link to={`${salesBasePath}/vin-holds`} className="mt-3 inline-flex text-[11px] font-bold text-brand-700 hover:underline">
                  Kiểm tra danh sách giữ VIN
                </Link>
              </div>
            ) : (
              <>
                {candidateLeadsQuery.isError ? (
                  <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[11px] text-red-800">
                    Không tải được danh sách khách hàng gắn với báo giá/VIN đủ điều kiện: {contractErrorMessage(candidateLeadsQuery.error)}
                  </div>
                ) : null}
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <label className="block text-[11px] font-bold text-ink">
                  1. Chọn khách hàng
                  <select
                    required
                    value={customerId}
                    disabled={candidateLeadsQuery.isPending || candidateLeadsQuery.isError}
                    onChange={(event) => {
                      setHasManualSelection(true);
                      if (customerId) {
                        setBuyerEdits({ CUSTOMER: {}, LEAD: {}, MANUAL: {} });
                        setSupplementalDraft(INITIAL_SUPPLEMENTAL_DRAFT);
                        setPaymentSchedule([]);
                      }
                      if (reservationId) setVehicleEdits({});
                      if (quotationId) setAccessoryDescription(undefined);
                      setCustomerId(event.target.value);
                      setQuotationId('');
                      setReservationId('');
                      createMutation.reset();
                    }}
                    className={fieldClass}
                  >
                    <option value="">
                      {candidateLeadsQuery.isPending ? 'Đang tải khách hàng…' : 'Chọn khách có báo giá/VIN hợp lệ…'}
                    </option>
                    {customerOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.fullName} · {option.phone}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-[10.5px] font-normal text-muted">
                    Chỉ liệt kê khách có Lead đủ điều kiện và có VIN đang được giữ theo báo giá đã duyệt.
                  </span>
                </label>
                <label className="block text-[11px] font-bold text-ink">
                  2. Báo giá đã duyệt của khách
                  <select
                    required
                    value={quotationId}
                    disabled={!customerId || customerCandidates.length === 0}
                    onChange={(event) => {
                      setHasManualSelection(true);
                      if (quotationId) {
                        setBuyerEdits((current) => ({ ...current, LEAD: {} }));
                        setAccessoryDescription(undefined);
                      }
                      if (reservationId) setVehicleEdits({});
                      setQuotationId(event.target.value);
                      setReservationId('');
                      createMutation.reset();
                    }}
                    className={fieldClass}
                  >
                    <option value="">Chọn báo giá đã duyệt…</option>
                    {quotations.map((quotation) => (
                      <option key={quotation.id} value={quotation.id}>
                        {quotation.quotationCode} · phiên bản #{quotation.variantId}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-[10.5px] font-normal text-muted">
                    Chỉ hiện báo giá đã duyệt, còn hạn và thuộc khách vừa chọn.
                  </span>
                </label>
                <label className="block text-[11px] font-bold text-ink">
                  3. Chọn xe / VIN đang giữ
                  <select
                    required
                    value={reservationId}
                    disabled={!selectedQuotation || quoteReservations.length === 0}
                    onChange={(event) => {
                      setHasManualSelection(true);
                      if (reservationId) setVehicleEdits({});
                      setReservationId(event.target.value);
                      createMutation.reset();
                    }}
                    className={fieldClass}
                  >
                    <option value="">Chọn VIN còn hạn…</option>
                    {quoteReservations.map(({ reservation }) => (
                      <option key={reservation.id} value={reservation.id}>
                        {reservation.vin} · {reservation.status === 'PENDING_DEPOSIT' ? 'Chờ cọc' : 'Đã khóa cọc'} · hết hạn {new Date(reservation.expiresAt).toLocaleString('vi-VN')}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-[10.5px] font-normal text-muted">
                    VIN phải cùng báo giá, còn hạn giữ và chưa được gắn hợp đồng.
                  </span>
                </label>
              </div>
              {selectedCandidate?.reservation.status === 'PENDING_DEPOSIT' && <ContractDepositNotice />}
              </>
            )}

          </Section>

          <Section title="02 · Thông tin bên mua" icon={<UserRound size={17} />}>
            <div className="mb-4 flex flex-wrap items-end gap-3">
              <label className="block w-full text-[11px] font-bold text-ink sm:max-w-xs">
                Nguồn thông tin bên mua
                <select className={fieldClass} value={buyerSource} onChange={(event) => setBuyerSource(event.target.value as BuyerSource)}>
                  {Object.entries(BUYER_SOURCES).map(([source, label]) => <option key={source} value={source}>{label}</option>)}
                </select>
              </label>
              {customerId && (
                <Link to={`${salesBasePath}/customers/${encodeURIComponent(customerId)}`} className={buttonClass('ghost', 'sm')}>
                  Mở hồ sơ CRM
                </Link>
              )}
            </div>
            {buyerSource === 'CUSTOMER' && customerQuery.isFetching && <p role="status" className="mb-3 text-sm text-muted">Đang tải hồ sơ khách hàng…</p>}
            {buyerSource === 'CUSTOMER' && customerQuery.isError && <p role="alert" className="mb-3 text-sm text-amber-800">Chưa tải được hồ sơ CRM. Bạn có thể bổ sung trực tiếp.</p>}
            {buyerSource === 'LEAD' && leadQuery.isFetching && <p role="status" className="mb-3 text-sm text-muted">Đang tải Lead…</p>}
            {buyerSource !== 'MANUAL' && !customerId && (
              <p className="mb-3 text-sm text-muted">Chọn khách ở phần liên kết để lấy dữ liệu, hoặc nhập trực tiếp bên dưới.</p>
            )}

            <fieldset className="mb-4 flex flex-wrap gap-4 text-sm text-ink">
              <legend className="mb-2 text-[11px] font-bold">Loại bên mua</legend>
              {(['INDIVIDUAL', 'BUSINESS'] as const).map((type) => (
                <label key={type} className="inline-flex items-center gap-2">
                  <input type="radio" name="contract-buyer-type" checked={supplementalDraft.buyerType === type} onChange={() => updateSupplemental('buyerType', type)} />
                  {type === 'INDIVIDUAL' ? 'Cá nhân' : 'Doanh nghiệp'}
                </label>
              ))}
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {BUYER_FIELDS.map(([key, label, type]) => (
                <SupplementalInput
                  key={key}
                  label={label}
                  type={type}
                  value={printDraft[key]}
                  onChange={(value) => setBuyerEdits((current) => ({
                    ...current,
                    [buyerSource]: { ...current[buyerSource], [key]: value },
                  }))}
                />
              ))}
            </div>
            {buyerSource !== 'MANUAL' && printDraft.permanentAddress && !customer?.permanentAddress && buyerEdits[buyerSource].permanentAddress === undefined && (
              <p className="mt-3 text-xs text-muted">Đối chiếu địa chỉ liên hệ với thông tin thường trú trước khi in.</p>
            )}
            {supplementalDraft.buyerType === 'BUSINESS' && (
              <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
                <SupplementalInput label="Tên doanh nghiệp" value={supplementalDraft.companyName} onChange={(value) => updateSupplemental('companyName', value)} />
                <SupplementalInput label="Mã số thuế" value={supplementalDraft.companyTaxCode} onChange={(value) => updateSupplemental('companyTaxCode', value)} />
                <SupplementalInput label="Địa chỉ trụ sở bên mua" value={supplementalDraft.companyAddress} onChange={(value) => updateSupplemental('companyAddress', value)} />
                <SupplementalInput label="Người đại diện bên mua" value={supplementalDraft.companyRepresentative} onChange={(value) => updateSupplemental('companyRepresentative', value)} />
                <SupplementalInput label="Chức vụ người đại diện bên mua" value={supplementalDraft.companyRepresentativeTitle} onChange={(value) => updateSupplemental('companyRepresentativeTitle', value)} />
              </div>
            )}
          </Section>

          <Section title="04 · Xe và phụ kiện" icon={<CarFront size={17} />}>
            <div className="mb-4 max-w-sm">
              <ReadOnlyField label="VIN theo phiếu giữ xe" value={reservedVin ?? ''} />
            </div>
            {vinInventoryQuery.isFetching && <p role="status" className="mb-3 text-sm text-muted">Đang tải thông tin xe theo VIN…</p>}
            {vinInventoryQuery.isError && <p role="alert" className="mb-3 text-sm text-amber-800">Chưa tải được xe theo VIN. Bạn có thể bổ sung trực tiếp.</p>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {VEHICLE_FIELDS.map(([key, label]) => (
                <SupplementalInput
                  key={key}
                  label={label}
                  value={printDraft[key]}
                  onChange={(value) => setVehicleEdits((current) => ({
                    ...current,
                    [key]: value,
                  }))}
                />
              ))}
            </div>

            <div className="mt-5 space-y-2 border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="contract-print-accessories" className="text-[11px] font-bold text-ink">Phụ kiện ghi trên hợp đồng</label>
                <Button type="button" variant="outline" size="sm" disabled={!selectedQuotation || accessoryDescription === undefined} onClick={() => setAccessoryDescription(undefined)}>
                  Lấy theo báo giá
                </Button>
              </div>
              <textarea
                id="contract-print-accessories"
                className="block w-full rounded-xl border border-line px-3.5 py-2.5 text-sm text-ink focus:outline-brand-500"
                rows={3}
                value={accessoryDetails}
                placeholder="Nhập tên phụ kiện và số lượng"
                onChange={(event) => setAccessoryDescription(event.target.value)}
              />
              <p className="text-xs text-muted">Báo giá cung cấp tổng tiền phụ kiện. Ghi thêm tên và số lượng thực tế để đưa vào bản in.</p>
            </div>
          </Section>

          <Section title="05 · Giá bán & tổng giá trị hợp đồng" icon={<Landmark size={17} />}>
            {!selectedCandidate ? (
              <p className="text-[12px] text-muted">Giá trị sẽ được lấy tự động từ báo giá đã duyệt.</p>
            ) : (
              <div className="space-y-2.5">
                {[
                  ['Giá xe', amount(selectedCandidate.quotation.basePrice)],
                  ['Phụ kiện', amount(selectedCandidate.quotation.accessoriesAmount)],
                  ['Chiết khấu được duyệt', -(selectedCandidateDiscount?.approvedDiscount ?? 0)],
                  ['Khuyến mãi được duyệt', -(selectedCandidateDiscount?.promotionDiscount ?? 0)],
                  ['Bảo hiểm trong báo giá', amount(selectedCandidate.quotation.insuranceEstimated)],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex justify-between gap-4 text-[12px]">
                    <span className="text-muted">{label}</span>
                    <span className="font-semibold tabular-nums text-ink">{formatVND(Number(value))}</span>
                  </div>
                ))}
                <div className="flex justify-between gap-4 border-t border-line pt-3">
                  <span className="text-[13px] font-extrabold text-ink">Tổng giá trị hợp đồng</span>
                  <span className="text-[15px] font-black tabular-nums text-brand-700">
                    {formatVND(contractAmountFromQuotation(selectedCandidate.quotation))}
                  </span>
                </div>
                <div className="flex justify-between gap-4 text-[11px] text-muted">
                  <span>Phí đăng ký xe dự kiến (ngoài hợp đồng)</span>
                  <span className="tabular-nums">{formatVND(amount(selectedCandidate.quotation.registrationFeeEstimated))}</span>
                </div>
                <p className="border-t border-line pt-3 text-xs text-muted">
                  Bằng chữ: {vietnameseMoneyWords(contractAmountFromQuotation(selectedCandidate.quotation))}
                </p>
                <p className="text-[10.5px] leading-5 text-muted">
                  Đặt cọc không được cộng thêm lần nữa. Phí đăng ký xe hộ được quản lý ở hồ sơ riêng, không tính vào giá trị hợp đồng. Giá/chiết khấu chỉ thay đổi qua báo giá và phê duyệt.
                </p>
              </div>
            )}
          </Section>

          <Section title="Phương thức thanh toán dự kiến" icon={<Landmark size={17} />}>
            <label className="block max-w-md text-[11px] font-bold text-ink">
              Phương thức thanh toán dự kiến
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value as SalesContractPaymentMethod)}
                className={fieldClass}
              >
                <option value="CASH">Thanh toán một lần / tiền mặt</option>
                <option value="BANK_TRANSFER">Chuyển khoản</option>
                <option value="FINANCING">Vốn tự có kết hợp vay ngân hàng</option>
                <option value="OTHER">Phương thức khác</option>
              </select>
            </label>
          </Section>

          <Card className="overflow-hidden">
            <details className="group" onInvalidCapture={(event) => { event.currentTarget.open = true; }}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-bold text-ink">
                Thông tin bổ sung cho bản in (tùy chọn)
                <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-4 border-t border-line p-5">
                <p className="text-xs text-muted">
                  Pháp nhân, lịch thanh toán và điều kiện bàn giao được lưu cùng hợp đồng để người có quyền truy cập cùng xem.
                </p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <SupplementalInput label="Ngày lập hợp đồng" type="date" value={signingDate} onChange={setSigningDate} />
                  <SupplementalInput label="Địa điểm ký kết" value={supplementalDraft.signingLocation} onChange={(value) => updateSupplemental('signingLocation', value)} />
                  <SupplementalInput label="Số bản hợp đồng" type="number" value={supplementalDraft.numberOfCopies} onChange={(value) => updateSupplemental('numberOfCopies', value)} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <SupplementalInput label="Tên pháp nhân bên bán" value={sellerDetails.sellerName} onChange={(sellerName) => setSellerDetails({ ...sellerDetails, sellerName })} />
                  <SupplementalInput label="Đại diện bên bán" value={sellerDetails.sellerRepresentative} onChange={(sellerRepresentative) => setSellerDetails({ ...sellerDetails, sellerRepresentative })} />
                  <SupplementalInput label="Địa chỉ bên bán" value={sellerDetails.sellerAddress} onChange={(sellerAddress) => setSellerDetails({ ...sellerDetails, sellerAddress })} />
                </div>
                <p className="mt-3 text-xs text-muted">Điền theo hồ sơ pháp nhân đại lý đã được xác nhận.</p>
                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[11px] font-extrabold text-ink">Kế hoạch thanh toán</h3>
                      <p className="mt-1 text-[10px] text-muted">Thêm các đợt theo thỏa thuận thực tế; không có lịch mặc định.</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPaymentSchedule((current) => [...current, { description: '', dueDate: '', amount: '' }])}
                    >
                      <Plus size={13} /> Thêm đợt
                    </Button>
                  </div>
                  {paymentSchedule.length === 0 ? (
                    <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-center text-[10px] text-muted">
                      Chưa có đợt thanh toán. Chỉ bổ sung khi đã thống nhất với khách hàng.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-3">
                      {paymentSchedule.map((installment, index) => (
                        <div key={index} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1.2fr_1fr_1fr_auto]">
                          <SupplementalInput
                            label={`Đợt ${index + 1} · Nội dung`}
                            value={installment.description}
                            onChange={(value) => setPaymentSchedule((current) => current.map((item, itemIndex) => (
                              itemIndex === index ? { ...item, description: value } : item
                            )))}
                            placeholder="Ví dụ: Đặt cọc / thanh toán vốn tự có"
                          />
                          <SupplementalInput
                            label="Ngày đến hạn"
                            type="date"
                            value={installment.dueDate}
                            onChange={(value) => setPaymentSchedule((current) => current.map((item, itemIndex) => (
                              itemIndex === index ? { ...item, dueDate: value } : item
                            )))}
                          />
                          <SupplementalInput
                            label="Số tiền (đ)"
                            type="number"
                            value={installment.amount}
                            onChange={(value) => setPaymentSchedule((current) => current.map((item, itemIndex) => (
                              itemIndex === index ? { ...item, amount: value } : item
                            )))}
                            placeholder="Nhập số tiền"
                          />
                          <button
                            type="button"
                            aria-label={`Xóa đợt thanh toán ${index + 1}`}
                            onClick={() => setPaymentSchedule((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                            className="mt-5 rounded-lg p-2 text-red-700 hover:bg-red-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  <h3 className="flex items-center gap-2 text-[11px] font-extrabold text-ink"><MapPin size={14} /> Kế hoạch giao xe</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <SupplementalInput
                      label="Ngày giao xe dự kiến"
                      type="date"
                      value={supplementalDraft.deliveryDate}
                      onChange={(value) => updateSupplemental('deliveryDate', value)}
                    />
                    <SupplementalInput
                      label="Địa điểm giao xe"
                      value={supplementalDraft.deliveryLocation}
                      onChange={(value) => updateSupplemental('deliveryLocation', value)}
                      placeholder="Chi nhánh hoặc địa điểm đã thỏa thuận"
                    />
                    <SupplementalInput
                      label="Người nhận xe"
                      value={supplementalDraft.deliveryRecipient}
                      onChange={(value) => updateSupplemental('deliveryRecipient', value)}
                      placeholder="Họ tên người nhận"
                    />
                    <SupplementalInput
                      label="Giấy tờ / phụ kiện bàn giao"
                      value={supplementalDraft.deliveryItems}
                      onChange={(value) => updateSupplemental('deliveryItems', value)}
                      placeholder="Liệt kê theo hồ sơ bàn giao thực tế"
                    />
                  </div>
                  <label className="mt-3 block text-[10px] font-bold text-ink">
                    Điều kiện bàn giao
                    <textarea
                      rows={3}
                      value={supplementalDraft.deliveryConditions}
                      onChange={(event) => updateSupplemental('deliveryConditions', event.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[12px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      placeholder="Theo thỏa thuận và quy trình bàn giao được phê duyệt"
                    />
                  </label>
                </div>
                <div className="border-t border-line pt-4">
                  <h3 className="flex items-center gap-2 text-[11px] font-extrabold text-ink"><ShieldCheck size={14} /> Điều khoản theo mẫu</h3>
                  <ul className="mt-2 grid list-inside list-disc gap-1 text-xs text-muted sm:grid-cols-2">
                    {CONTRACT_TERMS.map((term) => <li key={term}>{term}</li>)}
                  </ul>
                </div>
              </div>
            </details>
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          <Card className="overflow-hidden">
            <div className="border-b border-line px-4 py-3.5">
              <h2 className="text-[13px] font-extrabold text-ink">Tóm tắt hợp đồng</h2>
              <p className="mt-1 text-[10.5px] text-muted">Hệ thống tạo trạng thái nháp để bạn kiểm tra trước khi ghi nhận ký.</p>
            </div>
            <div className="space-y-3 p-4">
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Khách hàng</span>
                <span className="text-right font-bold text-ink">{printDraft.companyName || printDraft.buyerName || 'Chưa nhập'}</span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">VIN</span>
                <span className="font-mono font-bold text-ink">{reservedVin ?? '—'}</span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">Báo giá</span>
                <span className="font-bold text-ink">{selectedCandidate?.quotation.quotationCode ?? '—'}</span>
              </div>
              <div className="border-t border-line pt-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Tổng giá trị</p>
                <p className="mt-1 text-[22px] font-black tracking-tight tabular-nums text-brand-700">
                  {selectedCandidate ? formatVND(contractAmountFromQuotation(selectedCandidate.quotation)) : '—'}
                </p>
              </div>
              <Button type="button" variant="outline" className="w-full" onClick={() => setPreviewOpen(true)} disabled={!selectedCandidate || loadingPrintData}>
                <Eye size={15} /> Xem trước
              </Button>
              <Button type="submit" className="w-full" disabled={!canWrite || !isReady || loadingPrintData || createMutation.isPending}>
                <FileCheck2 size={15} />
                {createMutation.isPending ? 'Đang tạo…' : 'Tạo hợp đồng'}
              </Button>
            </div>
          </Card>
        </aside>
      </form>

      {previewOpen && selectedCandidate ? (
        <PreviewDialog
          candidate={selectedCandidate}
          draft={printDraft}
          paymentMethod={paymentMethod}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </div>
  );
}
