import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Button, Card, PageHeader, buttonClass, formatVND } from '@mekong/ui';
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  CarFront,
  CircleAlert,
  Eye,
  FileCheck2,
  Landmark,
  Pencil,
  Save,
  UserRound,
  X,
} from 'lucide-react';
import { getCustomer, patchCustomer } from '../../features/sales/services/customers';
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
const EMPTY_CANDIDATES: ContractCandidate[] = [];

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
  const { session, user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const accessToken = session?.accessToken;
  const canWrite = user?.roles.some((role) => ['CAR_SALES_STAFF', 'SALES_MANAGER'].includes(role.replace(/^ROLE_/, ''))) ?? false;
  const [quotationId, setQuotationId] = useState('');
  const [reservationId, setReservationId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<SalesContractPaymentMethod>('BANK_TRANSFER');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [customerDraft, setCustomerDraft] = useState<PatchCustomerRequest | null>(null);

  const candidatesQuery = useQuery({
    queryKey: ['sales', 'contract-candidates', user?.id],
    enabled: Boolean(accessToken && canWrite),
    queryFn: () => {
      if (!accessToken) throw new Error('Phiên đăng nhập không có access token.');
      return listContractCandidates(accessToken);
    },
  });
  const candidates = candidatesQuery.data ?? EMPTY_CANDIDATES;
  const quotations = useMemo(() => {
    const unique = new Map(
      candidates.map(({ quotation }) => [quotation.id, quotation]),
    );
    return [...unique.values()].sort(
      (left, right) => new Date(right.approvedAt ?? right.createdAt).getTime() - new Date(left.approvedAt ?? left.createdAt).getTime(),
    );
  }, [candidates]);
  const selectedQuotation = quotations.find((quotation) => quotation.id === quotationId) ?? null;
  const quoteReservations = useMemo(
    () => candidates.filter((candidate) => candidate.quotation.id === quotationId),
    [candidates, quotationId],
  );
  const selectedCandidate = useMemo(
    () => quoteReservations.find((candidate) => candidate.reservation.id === reservationId) ?? null,
    [quoteReservations, reservationId],
  );
  const selectedCandidateDiscount = selectedCandidate
    ? quotationDiscountBreakdown(selectedCandidate.quotation)
    : null;
  const leadQuery = useQuery({
    queryKey: ['sales', 'contract-candidate-lead', selectedQuotation?.leadId],
    enabled: Boolean(accessToken && selectedQuotation),
    queryFn: () => {
      if (!accessToken || !selectedQuotation) throw new Error('Chưa chọn báo giá hợp lệ.');
      return getContractLead(selectedQuotation.leadId, accessToken);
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
      navigate(`/staff/sales/contracts/${contract.id}`);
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
          <Link to="/staff/sales/contracts" className={buttonClass('outline')}>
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

      <form onSubmit={handleSubmit} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Section title="01 · Báo giá đã duyệt & VIN hợp lệ" icon={<FileCheck2 size={17} />}>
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
                <Link to="/staff/sales/vin-holds" className="mt-3 inline-flex text-[11px] font-bold text-brand-700 hover:underline">
                  Kiểm tra danh sách giữ VIN
                </Link>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <label className="block text-[11px] font-bold text-ink">
                  Báo giá đã duyệt
                  <select
                    required
                    value={quotationId}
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
                    Chỉ hiển thị báo giá đã duyệt, còn hạn và có VIN đang giữ phù hợp.
                  </span>
                </label>
                <label className="block text-[11px] font-bold text-ink">
                  VIN đang được giữ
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

          <Section title="02 · Thông tin khách hàng" icon={<UserRound size={17} />}>
            {!selectedQuotation ? (
              <p className="text-[12px] text-muted">Chọn báo giá và VIN để tải hồ sơ khách từ CRM.</p>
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

          <Section title="03 · Giá trị hợp đồng" icon={<Landmark size={17} />}>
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
                <p className="text-[10.5px] leading-5 text-muted">
                  Đặt cọc không được cộng thêm lần nữa. Phí đăng ký xe hộ được quản lý ở hồ sơ riêng, không tính vào giá trị hợp đồng. Giá/chiết khấu chỉ thay đổi qua báo giá và phê duyệt.
                </p>
              </div>
            )}
          </Section>

          <Section title="04 · Ký kết & điều khoản" icon={<CalendarClock size={17} />}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-[11px] font-bold text-ink">
                Phương thức thanh toán dự kiến
                <select
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value as SalesContractPaymentMethod)}
                  className={fieldClass}
                >
                  <option value="BANK_TRANSFER">Chuyển khoản</option>
                  <option value="CASH">Tiền mặt</option>
                  <option value="FINANCING">Vay ngân hàng</option>
                  <option value="OTHER">Khác</option>
                </select>
              </label>
              <div>
                <p className="text-[11px] font-bold text-ink">Ngày lập</p>
                <p className="mt-1.5 flex h-11 items-center rounded-xl border border-line bg-slate-50 px-3.5 text-[12px] text-ink">
                  {new Date().toLocaleDateString('vi-VN')}
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-dashed border-line p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Ngày giao xe dự kiến</p>
                <p className="mt-1 text-[11px] text-muted">Chưa có trường lưu trong API hợp đồng</p>
              </div>
              <div className="rounded-xl border border-dashed border-line p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Địa điểm giao xe</p>
                <p className="mt-1 text-[11px] text-muted">Chưa có cấu hình địa điểm giao xe</p>
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[10.5px] leading-5 text-amber-900">
              <p className="font-bold">Mẫu hợp đồng & bên bán</p>
              <p className="mt-1">
                Hệ thống chưa có mẫu pháp lý đã duyệt hoặc cấu hình pháp nhân đại lý/người đại diện. Không dùng bản xem trước màn hình làm hợp đồng pháp lý.
              </p>
            </div>
            <p className="mt-3 text-[10.5px] leading-5 text-muted">
              API hiện chỉ lưu phương thức dự kiến (tiền mặt/chuyển khoản/vay/khác); lịch thanh toán nhiều đợt, ngày giao xe và điều khoản mẫu chưa được hỗ trợ. Không tự tạo lịch hoặc điều khoản mặc định.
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
