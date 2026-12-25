import { useSalesBasePath } from './sales-navigation';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Button, Card, PageHeader, buttonClass, formatVND } from '@mekong/ui';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CarFront,
  CircleAlert,
  Eye,
  FileCheck2,
  Landmark,
  MapPin,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { getCustomer, patchCustomer } from '../../features/sales/services/customers';
import { listAllLeads } from '../../features/sales/services/leads';
import {
  contractAmountFromQuotation,
  contractErrorMessage,
  createContract,
  getContractLead,
  listContractCandidates,
  quotationDiscountBreakdown,
  type ContractCandidate,
  type SalesContractPaymentMethod,
} from '../../features/sales/services/contracts';
import { getVehicleModels, getVehicleVariants } from '../../features/sales/services/vehicle-models';
import type { CustomerResponse, PatchCustomerRequest } from '../../features/sales/types';

const fieldClass =
  'mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[13px] text-ink outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100';
const disabledFieldClass =
  'mt-1.5 h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 text-[12px] text-muted';
const EMPTY_CANDIDATES: ContractCandidate[] = [];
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
  dateOfBirth: string;
  identityIssueDate: string;
  identityIssuePlace: string;
  permanentAddress: string;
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
  dateOfBirth: '',
  identityIssueDate: '',
  identityIssuePlace: '',
  permanentAddress: '',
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

function CustomerField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 break-words text-[12px] font-semibold text-ink">{value || 'Chưa có trong CRM'}</p>
    </div>
  );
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
  customer,
  paymentMethod,
  onClose,
}: {
  candidate: ContractCandidate;
  customer: CustomerResponse;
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
              <p className="mt-1 text-[13px] font-bold text-ink">{customer.fullName}</p>
              <p className="mt-1 text-[11px] text-muted">{customer.phone}</p>
              {customer.email ? <p className="mt-1 text-[11px] text-muted">{customer.email}</p> : null}
              {customer.address ? <p className="mt-1 text-[11px] text-muted">{customer.address}</p> : null}
              <p className="mt-1 text-[10px] text-muted">CCCD: {maskedIdentity(customer.identityNumber)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Xe & báo giá</p>
              <p className="mt-1 font-mono text-[12px] font-bold text-ink">VIN {candidate.reservation.vin}</p>
              <p className="mt-1 text-[11px] text-muted">
                {candidate.quotation.quotationCode} · Phiên bản #{candidate.quotation.variantId}
              </p>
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
            Đây là bản xem trước dữ liệu nghiệp vụ, chưa phải mẫu hợp đồng pháp lý. Mẫu điều khoản và ký điện tử chưa được cung cấp bởi API hiện tại.
          </p>
          <p className="text-[11px] text-muted">
            Phương thức thanh toán dự kiến: <strong className="text-ink">{paymentMethod}</strong>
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
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;
  const canWrite = user?.roles.some((role) => ['CAR_SALES_STAFF', 'SALES_MANAGER'].includes(role.replace(/^ROLE_/, ''))) ?? false;
  const [customerId, setCustomerId] = useState('');
  const [quotationId, setQuotationId] = useState('');
  const [reservationId, setReservationId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<SalesContractPaymentMethod>('BANK_TRANSFER');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [customerDraft, setCustomerDraft] = useState<PatchCustomerRequest | null>(null);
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
    queryKey: ['sales', 'contract-customer', lead?.customerId],
    enabled: Boolean(accessToken && lead?.customerId),
    queryFn: () => {
      if (!accessToken || !lead?.customerId) throw new Error('Lead chưa liên kết hồ sơ khách CRM.');
      return getCustomer(lead.customerId, accessToken);
    },
  });
  const customer = customerQuery.data;
  useEffect(() => {
    if (!customer) return;
    setCustomerDraft({
      fullName: customer.fullName,
      phone: customer.phone,
      email: customer.email,
      identityNumber: customer.identityNumber,
      address: customer.address,
    });
  }, [customer]);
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
  const holdIsActive = Boolean(
    selectedCandidate &&
      new Date(selectedCandidate.reservation.expiresAt).getTime() > Date.now(),
  );
  const quotationIsValid = Boolean(
    selectedCandidate &&
      (!selectedCandidate.quotation.validUntil ||
        new Date(selectedCandidate.quotation.validUntil).getTime() > Date.now()),
  );
  const leadIsEligible = Boolean(lead && canCreateForLead(lead));
  const isReady = Boolean(selectedCandidate && leadIsEligible && holdIsActive && quotationIsValid);

  const createMutation = useMutation({
    mutationFn: () => {
      if (!accessToken || !selectedCandidate) throw new Error('Chưa chọn lượt giữ VIN hợp lệ.');
      if (!lead || !canCreateForLead(lead)) throw new Error('Lead chưa đủ điều kiện lập hợp đồng.');
      if (new Date(selectedCandidate.reservation.expiresAt).getTime() <= Date.now()) {
        throw new Error('Lượt giữ VIN đã hết hạn. Hãy tạo hợp đồng từ một VIN đang được giữ hợp lệ.');
      }
      return createContract(
        { reservationId: selectedCandidate.reservation.id, paymentMethodExpected: paymentMethod },
        accessToken,
      );
    },
    onSuccess: async (contract) => {
      await queryClient.invalidateQueries({ queryKey: ['sales', 'contracts'] });
      navigate(`${salesBasePath}/contracts/${contract.id}`);
    },
  });
  const updateCustomerMutation = useMutation({
    mutationFn: () => {
      if (!accessToken || !customer || !customerDraft) throw new Error('Không có hồ sơ CRM để cập nhật.');
      if (!customerDraft.fullName.trim() || !customerDraft.phone.trim()) {
        throw new Error('Họ tên và số điện thoại không được để trống.');
      }
      return patchCustomer(customer.id, {
        ...customerDraft,
        fullName: customerDraft.fullName.trim(),
        phone: customerDraft.phone.trim(),
        email: customerDraft.email?.trim() || null,
        identityNumber: customerDraft.identityNumber?.trim() || null,
        address: customerDraft.address?.trim() || null,
      }, accessToken);
    },
    onSuccess: async (updatedCustomer: CustomerResponse) => {
      queryClient.setQueryData(['sales', 'contract-customer', updatedCustomer.id], updatedCustomer);
      setEditingCustomer(false);
      await queryClient.invalidateQueries({ queryKey: ['sales', 'contract-customer'] });
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isReady && !createMutation.isPending) createMutation.mutate();
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Hợp đồng"
        title="Tạo hợp đồng mua bán"
        sub="Thông tin khách, xe và giá trị được lấy từ báo giá đã duyệt và VIN đang giữ hợp lệ."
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
      {updateCustomerMutation.isError ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          {contractErrorMessage(updateCustomerMutation.error)}
        </div>
      ) : null}
      <div role="note" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[11px] leading-5 text-amber-950">
        <p className="font-extrabold">Lưu ý về các trường bổ sung trong biểu mẫu</p>
        <p className="mt-1">
          Theo phạm vi FE hiện tại, các trường bổ sung về bên mua doanh nghiệp, bên bán, thông số xe, lịch thanh toán,
          giao xe và ký kết chỉ phục vụ nhập/xem trên màn hình, chưa được gửi hoặc lưu qua API. Khi tạo hợp đồng,
          hệ thống hiện chỉ lưu báo giá, VIN và phương thức thanh toán; không dùng nội dung chưa lưu làm hồ sơ ký chính thức.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Section title="01 · Thông tin hợp đồng & nguồn dữ liệu" icon={<FileCheck2 size={17} />}>
            <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <ReadOnlyField label="Mã hợp đồng" value="Hệ thống tự sinh khi tạo nháp" />
              <ReadOnlyField label="Loại hợp đồng" value="Hợp đồng mua bán xe ô tô" />
              <ReadOnlyField label="Ngày lập hợp đồng" value={new Date().toLocaleDateString('vi-VN')} />
              <ReadOnlyField label="Nhân viên Sale phụ trách" value={user?.id ?? ''} />
              <SupplementalInput
                label="Địa điểm ký kết"
                value={supplementalDraft.signingLocation}
                onChange={(value) => updateSupplemental('signingLocation', value)}
                placeholder="Nhập địa điểm thỏa thuận"
              />
              <ReadOnlyField label="Báo giá liên kết" value={selectedCandidate?.quotation.quotationCode ?? ''} />
              <ReadOnlyField label="Phiếu giữ VIN" value={selectedCandidate?.reservation.id ?? ''} />
            </div>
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
                      setCustomerId(event.target.value);
                      setQuotationId('');
                      setReservationId('');
                      setCustomerDraft(null);
                      setEditingCustomer(false);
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
                      setQuotationId(event.target.value);
                      setReservationId('');
                      setCustomerDraft(null);
                      setEditingCustomer(false);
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
                      setReservationId(event.target.value);
                      createMutation.reset();
                    }}
                    className={fieldClass}
                  >
                    <option value="">Chọn VIN còn hạn…</option>
                    {quoteReservations.map(({ reservation }) => (
                      <option key={reservation.id} value={reservation.id}>
                        {reservation.vin} · hết hạn {new Date(reservation.expiresAt).toLocaleString('vi-VN')}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-[10.5px] font-normal text-muted">
                    VIN phải cùng báo giá, còn hạn giữ và chưa được gắn hợp đồng.
                  </span>
                </label>
              </div>
              </>
            )}

            {selectedQuotation ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-line bg-slate-50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Mã báo giá</p>
                  <p className="mt-1 text-[12px] font-extrabold text-ink">{selectedQuotation.quotationCode}</p>
                </div>
                <div className="rounded-xl border border-line bg-slate-50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Ngày duyệt</p>
                  <p className="mt-1 text-[12px] font-bold text-ink">{formatDate(selectedQuotation.approvedAt)}</p>
                </div>
                <div className={`rounded-xl border p-3 ${quotationIsValid ? 'border-line bg-slate-50' : 'border-red-200 bg-red-50'}`}>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Hạn báo giá</p>
                  <p className={`mt-1 text-[12px] font-bold ${quotationIsValid ? 'text-ink' : 'text-red-700'}`}>
                    {formatDate(selectedQuotation.validUntil)}
                  </p>
                </div>
              </div>
            ) : null}

            {selectedCandidate ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line bg-slate-50 p-3.5">
                  <div className="flex items-center gap-2 text-brand-700">
                    <CarFront size={16} />
                    <p className="text-[10px] font-extrabold uppercase tracking-wide">Xe & giữ VIN</p>
                  </div>
                  <p className="mt-3 font-mono text-[13px] font-extrabold text-ink">{selectedCandidate.reservation.vin}</p>
                  <p className="mt-1 text-[11px] text-muted">
                    {vehicleDetails
                      ? `${vehicleDetails.model.manufacturer} ${vehicleDetails.model.modelName} · ${vehicleDetails.variant.name}`
                      : `Phiên bản #${selectedCandidate.quotation.variantId}`}
                  </p>
                  <p className="mt-1 text-[10px] text-muted">
                    Trạng thái giữ: {selectedCandidate.reservation.status === 'LOCKED' ? 'Đã khóa' : 'Chờ đặt cọc'}
                  </p>
                  <p className="mt-2 text-[10px] text-muted">
                    Mã phiếu giữ: <span className="font-mono">{selectedCandidate.reservation.id}</span>
                  </p>
                  <p className="mt-1 text-[10px] text-muted">
                    Hạn giữ đến {new Date(selectedCandidate.reservation.expiresAt).toLocaleString('vi-VN')}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-slate-50 p-3.5">
                  <div className="flex items-center gap-2 text-brand-700">
                    <BadgeCheck size={16} />
                    <p className="text-[10px] font-extrabold uppercase tracking-wide">Báo giá đã duyệt</p>
                  </div>
                  <p className="mt-3 text-[13px] font-extrabold text-ink">{selectedCandidate.quotation.quotationCode}</p>
                  <p className="mt-1 text-[11px] text-muted">Khách hàng lấy từ Lead của báo giá</p>
                  <p className="mt-2 text-[10px] text-muted">Ngày duyệt: {formatDate(selectedCandidate.quotation.approvedAt)}</p>
                  <p className="mt-1 text-[10px] text-muted">Hạn báo giá: {formatDate(selectedCandidate.quotation.validUntil)}</p>
                  {vehicleVariantQuery.isError ? (
                    <p role="alert" className="mt-2 text-[10px] text-amber-800">Không tải được thông tin dòng xe từ danh mục.</p>
                  ) : vehicleDetails ? (
                    <p className="mt-2 text-[10px] font-semibold text-ink">
                      {vehicleDetails.model.manufacturer} {vehicleDetails.model.modelName} · {vehicleDetails.variant.name}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </Section>

          <Section title="02 · Thông tin bên mua" icon={<UserRound size={17} />}>
            {!customerId ? (
              <p className="text-[12px] text-muted">Chọn khách hàng ở nhóm 01 để tải hồ sơ CRM.</p>
            ) : leadQuery.isPending ? (
              <p role="status" className="text-[12px] text-muted">Đang tải Lead và hồ sơ khách hàng…</p>
            ) : leadQuery.isError ? (
              <p role="alert" className="text-[12px] text-red-700">{contractErrorMessage(leadQuery.error)}</p>
            ) : lead ? (
              <>
                {customerQuery.isPending && lead.customerId ? (
                  <p role="status" className="mb-3 text-[11px] text-muted">Đang tải hồ sơ CRM…</p>
                ) : null}
                {customerQuery.isError ? (
                  <p role="alert" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                    Không tải được hồ sơ chi tiết CRM. Các trường hợp đồng vẫn lấy từ hồ sơ khách liên kết với Lead.
                  </p>
                ) : null}
                {customer ? (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Mã khách hàng CRM</p>
                      <p className="mt-1 font-mono text-[11px] font-bold text-ink">{customer.id}</p>
                    </div>
                    {canWrite && !editingCustomer ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setCustomerDraft({
                            fullName: customer.fullName,
                            phone: customer.phone,
                            email: customer.email,
                            identityNumber: customer.identityNumber,
                            address: customer.address,
                          });
                          setEditingCustomer(true);
                        }}
                      >
                        <Pencil size={13} /> Sửa hồ sơ CRM
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {editingCustomer && customerDraft ? (
                  <div className="space-y-3">
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-brand-700">Thông tin cá nhân</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-[10px] font-bold text-ink">
                        Họ và tên
                        <input
                          required
                          value={customerDraft.fullName}
                          onChange={(event) => setCustomerDraft({ ...customerDraft, fullName: event.target.value })}
                          className={fieldClass}
                        />
                      </label>
                      <label className="text-[10px] font-bold text-ink">
                        Số điện thoại
                        <input
                          required
                          value={customerDraft.phone}
                          onChange={(event) => setCustomerDraft({ ...customerDraft, phone: event.target.value })}
                          className={fieldClass}
                        />
                      </label>
                      <label className="text-[10px] font-bold text-ink">
                        Email
                        <input
                          type="email"
                          value={customerDraft.email ?? ''}
                          onChange={(event) => setCustomerDraft({ ...customerDraft, email: event.target.value })}
                          className={fieldClass}
                        />
                      </label>
                      <label className="text-[10px] font-bold text-ink">
                        CCCD / giấy tờ tùy thân
                        <input
                          value={customerDraft.identityNumber ?? ''}
                          onChange={(event) => setCustomerDraft({ ...customerDraft, identityNumber: event.target.value })}
                          className={fieldClass}
                        />
                      </label>
                    </div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-brand-700">Thông tin bên mua</p>
                    <label className="block text-[10px] font-bold text-ink">
                      Địa chỉ liên hệ
                      <textarea
                        rows={2}
                        value={customerDraft.address ?? ''}
                        onChange={(event) => setCustomerDraft({ ...customerDraft, address: event.target.value })}
                        className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[12px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={updateCustomerMutation.isPending || !customerDraft.fullName.trim() || !customerDraft.phone.trim()}
                        onClick={() => updateCustomerMutation.mutate()}
                      >
                        <Save size={13} /> {updateCustomerMutation.isPending ? 'Đang lưu CRM…' : 'Lưu hồ sơ CRM'}
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setEditingCustomer(false)}>
                        Hủy chỉnh sửa
                      </Button>
                    </div>
                  </div>
                ) : customer ? (
                  <div className="space-y-4">
                    <div>
                      <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wide text-brand-700">Thông tin cá nhân</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <CustomerField label="Họ và tên" value={customer.fullName} />
                        <CustomerField label="Số điện thoại" value={customer.phone} />
                        <CustomerField label="Email" value={customer.email ?? ''} />
                        <CustomerField label="CCCD / giấy tờ tùy thân" value={maskedIdentity(customer.identityNumber)} />
                      </div>
                    </div>
                    <div>
                      <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wide text-brand-700">Thông tin bên mua</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <CustomerField label="Địa chỉ" value={customer.address ?? ''} />
                        <CustomerField label="Loại khách hàng" value="CRM hiện chưa lưu cá nhân / doanh nghiệp" />
                      </div>
                    </div>
                    <p className="text-[10px] text-muted">CCCD được che một phần để hạn chế lộ dữ liệu cá nhân.</p>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <CustomerField label="Họ và tên" value={customerName(lead)} />
                    <CustomerField label="Số điện thoại" value={customerPhone(lead)} />
                    <CustomerField label="Địa chỉ" value={lead.contactAddress ?? ''} />
                  </div>
                )}
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-brand-700">Loại khách hàng trên hợp đồng</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {([
                      ['INDIVIDUAL', 'Cá nhân'],
                      ['BUSINESS', 'Doanh nghiệp'],
                    ] as const).map(([type, label]) => (
                      <label key={type} className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold ${
                        supplementalDraft.buyerType === type ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-line text-muted'
                      }`}>
                        <input
                          type="radio"
                          name="contract-buyer-type"
                          value={type}
                          checked={supplementalDraft.buyerType === type}
                          onChange={() => updateSupplemental('buyerType', type)}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  {supplementalDraft.buyerType === 'INDIVIDUAL' ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <SupplementalInput
                        label="Ngày sinh"
                        type="date"
                        value={supplementalDraft.dateOfBirth}
                        onChange={(value) => updateSupplemental('dateOfBirth', value)}
                      />
                      <SupplementalInput
                        label="Ngày cấp CCCD / hộ chiếu"
                        type="date"
                        value={supplementalDraft.identityIssueDate}
                        onChange={(value) => updateSupplemental('identityIssueDate', value)}
                      />
                      <SupplementalInput
                        label="Nơi cấp giấy tờ"
                        value={supplementalDraft.identityIssuePlace}
                        onChange={(value) => updateSupplemental('identityIssuePlace', value)}
                        placeholder="Theo thông tin trên giấy tờ"
                      />
                      <SupplementalInput
                        label="Địa chỉ thường trú"
                        value={supplementalDraft.permanentAddress}
                        onChange={(value) => updateSupplemental('permanentAddress', value)}
                        placeholder="Nhập địa chỉ thường trú"
                      />
                    </div>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <SupplementalInput
                        label="Tên doanh nghiệp"
                        value={supplementalDraft.companyName}
                        onChange={(value) => updateSupplemental('companyName', value)}
                        placeholder="Tên pháp lý trên giấy đăng ký"
                      />
                      <SupplementalInput
                        label="Mã số thuế"
                        value={supplementalDraft.companyTaxCode}
                        onChange={(value) => updateSupplemental('companyTaxCode', value)}
                        placeholder="Nhập mã số thuế"
                      />
                      <SupplementalInput
                        label="Địa chỉ trụ sở"
                        value={supplementalDraft.companyAddress}
                        onChange={(value) => updateSupplemental('companyAddress', value)}
                        placeholder="Địa chỉ đăng ký kinh doanh"
                      />
                      <SupplementalInput
                        label="Người đại diện"
                        value={supplementalDraft.companyRepresentative}
                        onChange={(value) => updateSupplemental('companyRepresentative', value)}
                        placeholder="Họ tên người đại diện"
                      />
                      <SupplementalInput
                        label="Chức vụ người đại diện"
                        value={supplementalDraft.companyRepresentativeTitle}
                        onChange={(value) => updateSupplemental('companyRepresentativeTitle', value)}
                        placeholder="Chức vụ theo hồ sơ doanh nghiệp"
                      />
                      <ReadOnlyField label="Điện thoại / email bên mua" value={customer ? `${customer.phone} · ${customer.email ?? 'Chưa có email'}` : ''} />
                    </div>
                  )}
                  <p className="mt-2 text-[10px] leading-4 text-amber-800">
                    Thông tin ngày sinh, giấy tờ và doanh nghiệp hiện chỉ là dữ liệu nhập trên giao diện; CRM/API chưa lưu các trường này.
                  </p>
                </div>
                {!canCreateForLead(lead) ? (
                  <p role="alert" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-5 text-amber-900">
                    Lead cần được chuyển thành hồ sơ khách hàng, phân công nhân viên và chưa ở trạng thái thắng/thua trước khi tạo hợp đồng.
                  </p>
                ) : (
                  <p className="mt-3 text-[10.5px] text-emerald-700">Hồ sơ được lấy từ CRM theo khách hàng liên kết với báo giá.</p>
                )}
              </>
            ) : null}
          </Section>

          <Section title="03 · Thông tin bên bán" icon={<Building2 size={17} />}>
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10.5px] leading-5 text-amber-900">
              Thông tin bên bán phải được cấu hình tập trung theo pháp nhân đại lý; Sale không thể tự sửa. Dự án hiện chưa có API cấu hình pháp nhân nên các giá trị được để trống, không dùng dữ liệu giả.
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <ReadOnlyField label="Tên pháp nhân đại lý" value="" />
              <ReadOnlyField label="Mã số thuế đại lý" value="" />
              <ReadOnlyField label="Địa chỉ trụ sở" value="" />
              <ReadOnlyField label="Người đại diện bên bán" value="" />
              <ReadOnlyField label="Chức vụ người đại diện" value="" />
              <ReadOnlyField label="Điện thoại liên hệ" value="" />
              <ReadOnlyField label="Tài khoản ngân hàng chính thức" value="" />
            </div>
          </Section>

          <Section title="04 · Thông tin chi tiết xe" icon={<CarFront size={17} />}>
            {!selectedCandidate ? (
              <p className="text-[12px] text-muted">Chọn báo giá và VIN hợp lệ để hiển thị thông tin xe.</p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <ReadOnlyField label="Nhãn hiệu" value={vehicleDetails?.model.manufacturer ?? ''} />
                  <ReadOnlyField label="Dòng xe" value={vehicleDetails?.model.modelName ?? ''} />
                  <ReadOnlyField label="Phiên bản" value={vehicleDetails?.variant.name ?? `Mã phiên bản ${selectedCandidate.quotation.variantId}`} />
                  <ReadOnlyField label="Số VIN" value={selectedCandidate.reservation.vin} />
                  <ReadOnlyField label="Mã phiếu giữ VIN" value={selectedCandidate.reservation.id} />
                  <ReadOnlyField label="Trạng thái giữ VIN" value={selectedCandidate.reservation.status === 'LOCKED' ? 'Đã khóa' : 'Chờ đặt cọc'} />
                  <ReadOnlyField label="Năm sản xuất" value="" />
                  <ReadOnlyField label="Năm model" value="" />
                  <ReadOnlyField label="Màu ngoại thất" value="" />
                  <ReadOnlyField label="Màu nội thất" value="" />
                  <ReadOnlyField label="Số động cơ" value="" />
                  <ReadOnlyField label="Số loại / mã kiểu xe" value="" />
                  <ReadOnlyField label="Dung tích động cơ" value="" />
                  <ReadOnlyField label="Nhiên liệu" value="" />
                  <ReadOnlyField label="Hộp số" value="" />
                  <ReadOnlyField label="Số chỗ ngồi" value="" />
                  <ReadOnlyField label="Xuất xứ" value="" />
                  <ReadOnlyField label="Tình trạng xe / đăng ký" value="" />
                </div>
                <p className="mt-3 text-[10px] leading-4 text-muted">
                  Danh mục hiện chỉ cung cấp nhãn hiệu, dòng xe và phiên bản. Các thông số còn lại cần lấy từ hồ sơ VIN thực tế; không cho Sale tự khai thay dữ liệu xe.
                </p>
              </>
            )}
          </Section>

          <Section title="05 · Giá bán & giá trị hợp đồng" icon={<Landmark size={17} />}>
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
                <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                  <ReadOnlyField label="Chi tiết phụ kiện" value="Báo giá hiện chỉ cung cấp tổng tiền phụ kiện" />
                  <ReadOnlyField label="Thuế GTGT / giá đã gồm thuế" value="Chưa có dữ liệu thuế trong API báo giá" />
                  <ReadOnlyField label="Số tiền bằng chữ" value="Chưa có chức năng chuyển số tiền thành chữ" />
                  <ReadOnlyField label="Ưu đãi được duyệt" value={formatVND(amount(selectedCandidate.quotation.discountAmount))} />
                </div>
                <p className="text-[10.5px] leading-5 text-muted">
                  Đặt cọc không được cộng thêm lần nữa. Phí đăng ký xe hộ được quản lý ở hồ sơ riêng, không tính vào giá trị hợp đồng. Giá/chiết khấu chỉ thay đổi qua báo giá và phê duyệt.
                </p>
              </div>
            )}
          </Section>

          <Section title="06 · Thanh toán & giao xe" icon={<Truck size={17} />}>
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
          </Section>

          <Section title="07 · Điều khoản & ký kết" icon={<ShieldCheck size={17} />}>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10.5px] leading-5 text-amber-950">
              Chỉ sử dụng điều khoản từ mẫu pháp lý do đại lý phê duyệt. Mẫu hợp đồng chưa được cấu hình trong hệ thống nên Sale không thể soạn hoặc sửa điều khoản tại đây.
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {CONTRACT_TERMS.map((term, index) => (
                <div key={term} className="flex items-center gap-2 rounded-lg border border-line bg-slate-50 px-3 py-2.5 text-[10px]">
                  <span className="font-mono font-bold text-brand-700">{String(index + 1).padStart(2, '0')}</span>
                  <span className="font-semibold text-ink">{term}</span>
                  <span className="ml-auto text-[9px] text-muted">Theo mẫu</span>
                </div>
              ))}
            </div>
            <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
              <ReadOnlyField
                label="Bên mua ký tên"
                value={supplementalDraft.buyerType === 'BUSINESS'
                  ? supplementalDraft.companyRepresentative
                  : customer?.fullName ?? ''}
              />
              <ReadOnlyField label="Đại diện bên bán ký tên" value="" />
              <ReadOnlyField
                label="Chức vụ bên mua / người đại diện"
                value={supplementalDraft.buyerType === 'BUSINESS' ? supplementalDraft.companyRepresentativeTitle : 'Cá nhân'}
              />
              <ReadOnlyField label="Chức vụ người ký bên bán" value="" />
              <ReadOnlyField label="Ngày ký" value="Chưa ký" />
              <SupplementalInput
                label="Số bản hợp đồng"
                type="number"
                value={supplementalDraft.numberOfCopies}
                onChange={(value) => updateSupplemental('numberOfCopies', value)}
                placeholder="Theo mẫu được duyệt"
              />
            </div>
            <p className="mt-3 text-[10px] leading-4 text-muted">
              Chữ ký, chức danh người đại diện, con dấu, số bản và giá trị pháp lý phải tuân theo thẩm quyền ký và mẫu được đại lý phê duyệt.
            </p>
          </Section>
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
                <span className="text-right font-bold text-ink">{customer?.fullName ?? (lead ? customerName(lead) : 'Chưa chọn')}</span>
              </div>
              <div className="flex justify-between gap-3 text-[11px]">
                <span className="text-muted">VIN</span>
                <span className="font-mono font-bold text-ink">{selectedCandidate?.reservation.vin ?? '—'}</span>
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
              {selectedCandidate && customer ? (
                <Button type="button" variant="ghost" className="w-full" onClick={() => setPreviewOpen(true)}>
                  <Eye size={15} /> Xem trước dữ liệu
                </Button>
              ) : null}
              <Button type="submit" className="w-full" disabled={!canWrite || !isReady || createMutation.isPending}>
                <FileCheck2 size={15} />
                {createMutation.isPending ? 'Đang tạo…' : 'Lưu hợp đồng nháp'}
              </Button>
              <p className="text-center text-[10px] leading-4 text-muted">
                Khi lưu, API xác thực báo giá/VIN lần cuối và tạo hợp đồng nháp.
              </p>
            </div>
          </Card>
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-3.5 text-[10.5px] leading-5 text-blue-900">
            <p className="font-extrabold">Bảo vệ dữ liệu giao dịch</p>
            <p className="mt-1">Không cho tạo trùng VIN hoặc dùng báo giá/giữ VIN đã hết hạn. Nếu API từ chối, hợp đồng sẽ không được tạo.</p>
          </div>
        </aside>
      </form>

      {previewOpen && selectedCandidate && customer ? (
        <PreviewDialog
          candidate={selectedCandidate}
          customer={customer}
          paymentMethod={paymentMethod}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </div>
  );
}
