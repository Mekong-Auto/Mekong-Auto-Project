import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BadgeCheck,
  CarFront,
  Check,
  ChevronDown,
  ClipboardList,
  FileCheck2,
  FilePlus2,
  Info,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { Button, Card, PageHeader, formatVND } from '@mekong/ui';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCreateLeadQuotation, useSubmitLeadQuotation } from '../../features/sales/hooks/use-lead-workflows';
import { useLeads } from '../../features/sales/hooks/use-leads';
import { getVehicleModels } from '../../features/sales/services/vehicle-models';
import type { CreateQuotationRequest, LeadListFilters, LeadResponse } from '../../features/sales/types';

const LEAD_FILTERS: LeadListFilters = {
  page: 1,
  pageSize: 100,
  q: '',
  status: '',
  source: '',
  priority: '',
  overdue: false,
  sort: 'createdAt,desc',
};

const fieldClass =
  'mt-1.5 h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[13px] text-ink outline-none transition placeholder:text-muted/70 focus:border-brand-500 focus:ring-2 focus:ring-brand-100';
const MAX_QUOTATION_AMOUNT = 9_999_999_999_999.99;

function localDateTime(value: Date): string {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function amountValue(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function customerName(lead: LeadResponse): string {
  return lead.customer?.fullName ?? lead.contactFullName ?? 'Chưa có tên khách hàng';
}

function customerPhone(lead: LeadResponse): string {
  return lead.customer?.phone ?? lead.contactPhone ?? 'Chưa có số điện thoại';
}

function quoteError(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể lưu báo giá. Vui lòng thử lại.';
}

function SectionTitle({
  step,
  icon,
  title,
  description,
}: {
  step: string;
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-700 px-1 text-[10px] font-extrabold text-white">
            {step}
          </span>
          <h2 className="text-[15px] font-extrabold text-ink">{title}</h2>
        </div>
        <p className="mt-1 text-[11.5px] leading-5 text-muted">{description}</p>
      </div>
    </div>
  );
}

function AmountField({
  label,
  value,
  onChange,
  required = false,
  helper,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  helper?: string;
}) {
  return (
    <label className="block min-w-0 text-[11.5px] font-bold text-ink">
      {label}
      {required ? <span className="ml-1 text-red-600">*</span> : null}
      <div className="relative mt-1.5">
        <input
          required={required}
          type="number"
          min="0"
          max={MAX_QUOTATION_AMOUNT}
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
      {helper ? <span className="mt-1 block text-[10.5px] font-normal text-muted">{helper}</span> : null}
    </label>
  );
}

export function CreateQuotePage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialLeadId = searchParams.get('leadId') ?? '';
  const canUseSalesApi = Boolean(session?.accessToken && !session.accessToken.startsWith('demo.'));
  const leadsQuery = useLeads(LEAD_FILTERS, canUseSalesApi);
  const vehicleModelsQuery = useQuery({
    queryKey: ['vehicle-catalog', 'models', 'quotation'],
    queryFn: ({ signal }) => getVehicleModels(session?.accessToken ?? '', signal),
    enabled: Boolean(session?.accessToken && !session.accessToken.startsWith('demo.')),
  });

  const [leadId, setLeadId] = useState(initialLeadId);
  const [leadSearch, setLeadSearch] = useState('');
  const [modelId, setModelId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [accessoriesAmount, setAccessoriesAmount] = useState('0');
  const [insuranceEstimated, setInsuranceEstimated] = useState('0');
  const [registrationFeeEstimated, setRegistrationFeeEstimated] = useState('0');
  const [validUntil, setValidUntil] = useState(
    localDateTime(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
  );
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savedDraft, setSavedDraft] = useState<{ id: string; code: string; fingerprint: string } | null>(null);

  const selectedLead = leadsQuery.data?.items.find((lead) => lead.id === leadId) ?? null;
  const models = vehicleModelsQuery.data ?? [];
  const filteredLeads = useMemo(() => {
    const query = leadSearch.trim().toLocaleLowerCase();
    return (leadsQuery.data?.items ?? []).filter((lead) => {
      const eligible = lead.status !== 'WON' && lead.status !== 'LOST' && lead.assignedSalesStaffId;
      if (!eligible) return false;
      if (!query) return true;
      return [customerName(lead), customerPhone(lead), lead.leadCode]
        .some((value) => value.toLocaleLowerCase().includes(query));
    });
  }, [leadSearch, leadsQuery.data?.items]);

  const createMutation = useCreateLeadQuotation(leadId || null);
  const submitMutation = useSubmitLeadQuotation(leadId || null);

  const price = amountValue(basePrice);
  const discount = amountValue(discountAmount);
  const accessories = amountValue(accessoriesAmount);
  const insurance = amountValue(insuranceEstimated);
  const registration = amountValue(registrationFeeEstimated);
  const vehicleNet = Math.max(price - discount, 0);
  const total = vehicleNet + accessories + insurance + registration;
  const expiryMin = localDateTime(new Date(Date.now() + 60_000));
  const selectedModel = models.find((model) => String(model.id) === modelId);
  const busy = createMutation.isPending || submitMutation.isPending;

  useEffect(() => {
    if (selectedLead?.interestedModelId && !modelId) {
      setModelId(String(selectedLead.interestedModelId));
    }
  }, [modelId, selectedLead]);

  const onLeadChange = (nextLeadId: string) => {
    setLeadId(nextLeadId);
    const nextLead = leadsQuery.data?.items.find((lead) => lead.id === nextLeadId);
    setModelId(nextLead?.interestedModelId ? String(nextLead.interestedModelId) : '');
    setError('');
    setSuccess('');
  };

  const buildRequest = (): CreateQuotationRequest | null => {
    const id = Number(variantId);
    const expiry = new Date(validUntil);
    if (!selectedLead) {
      setError('Vui lòng chọn Lead đang được phân công cho bạn.');
      return null;
    }
    if (!Number.isInteger(id) || id < 1) {
      setError('Nhập mã phiên bản xe hợp lệ từ danh mục Vehicle.');
      return null;
    }
    if (price <= 0 || discount > price) {
      setError('Giá niêm yết phải lớn hơn 0 và chiết khấu không được vượt quá giá xe.');
      return null;
    }
    if ([price, discount, accessories, insurance, registration].some((amount) => amount < 0)) {
      setError('Các khoản tiền không được là số âm.');
      return null;
    }
    if (
      [price, discount, accessories, insurance, registration].some(
        (amount) =>
          amount > MAX_QUOTATION_AMOUNT ||
          Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-8,
      )
    ) {
      setError('Mỗi khoản tiền tối đa 9.999.999.999.999,99 VNĐ và chỉ hỗ trợ tối đa 2 số lẻ.');
      return null;
    }
    if (!validUntil || Number.isNaN(expiry.getTime()) || expiry <= new Date()) {
      setError('Ngày hết hiệu lực phải nằm trong tương lai.');
      return null;
    }
    return {
      leadId: selectedLead.id,
      variantId: id,
      basePrice: price,
      discountAmount: discount,
      accessoriesAmount: accessories,
      insuranceEstimated: insurance,
      registrationFeeEstimated: registration,
      validUntil: expiry.toISOString(),
    };
  };

  const save = async (submitForProcessing: boolean) => {
    setError('');
    setSuccess('');
    const request = buildRequest();
    if (!request) return;
    try {
      const fingerprint = JSON.stringify(request);
      const quotation =
        savedDraft?.fingerprint === fingerprint
          ? { id: savedDraft.id, quotationCode: savedDraft.code }
          : await createMutation.mutateAsync(request);
      setSavedDraft({ id: quotation.id, code: quotation.quotationCode, fingerprint });
      if (!submitForProcessing) {
        setSuccess(`Đã lưu báo giá ${quotation.quotationCode} ở trạng thái nháp.`);
        return;
      }
      const submitted = await submitMutation.mutateAsync(quotation.id);
      setSavedDraft(null);
      setSuccess(
        submitted.requiresManagerApproval
          ? `Báo giá ${submitted.quotationCode} đã được chuyển quản lý duyệt.`
          : `Báo giá ${submitted.quotationCode} đã qua bước duyệt theo chính sách hệ thống.`,
      );
    } catch (cause) {
      setError(quoteError(cause));
    }
  };

  const leadError = leadsQuery.error ? quoteError(leadsQuery.error) : '';

  return (
    <div className="min-h-full bg-slate-50/60 pb-24">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-8">
        <PageHeader
          eyebrow="Kinh doanh · Báo giá"
          title="Tạo báo giá mới"
          sub="Chọn khách hàng, cấu hình xe và kiểm tra tổng chi phí dự kiến trước khi lưu."
          actions={
            <Button type="button" variant="outline" onClick={() => navigate('/staff/sales/quotes')}>
              <ArrowLeft size={15} /> Quay lại
            </Button>
          }
        />

        <div className="grid gap-2 sm:grid-cols-4">
          {[
            ['01', 'Khách hàng'],
            ['02', 'Thông tin xe'],
            ['03', 'Giá & chi phí'],
            ['04', 'Xác nhận'],
          ].map(([step, label], index) => (
            <div key={step} className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5">
              <span className={`grid h-7 w-7 place-items-center rounded-full text-[10px] font-extrabold ${index < 3 ? 'bg-brand-700 text-white' : 'bg-brand-50 text-brand-700'}`}>
                {index < 3 ? <Check size={14} /> : step}
              </span>
              <span className="text-[11.5px] font-bold text-ink">{label}</span>
              {index < 3 ? <span className="ml-auto hidden h-px flex-1 bg-line sm:block" /> : null}
            </div>
          ))}
        </div>

        <form
          className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]"
          onSubmit={(event) => {
            event.preventDefault();
            void save(false);
          }}
        >
          <div className="space-y-4">
            <Card className="p-5 sm:p-6">
              <SectionTitle
                step="1"
                icon={<UserRound size={18} />}
                title="Thông tin khách hàng"
                description="Chỉ chọn Lead được phân công; thông tin liên hệ được lấy tự động."
              />
              {leadError ? <p role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-[12px] text-red-700">{leadError}</p> : null}
                      {!canUseSalesApi ? (
                        <p role="alert" className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
                          Cần đăng nhập bằng tài khoản Sales thật để tải Lead và tạo báo giá.
                        </p>
                      ) : null}
              {leadsQuery.isLoading ? (
                <p className="rounded-xl bg-slate-50 px-4 py-3 text-[12px] text-muted">Đang tải Lead được phân công…</p>
              ) : (
                <>
                  <label className="relative block">
                    <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                    <input
                      value={leadSearch}
                      onChange={(event) => setLeadSearch(event.target.value)}
                      className={`${fieldClass} pl-10`}
                      placeholder="Tìm theo tên, số điện thoại hoặc mã Lead"
                      aria-label="Tìm khách hàng hoặc Lead"
                    />
                  </label>
                  <label className="mt-3 block text-[11px] font-bold text-ink">
                    Khách hàng / Lead <span className="text-red-600">*</span>
                    <span className="relative mt-1.5 block">
                      <select
                        required
                        value={leadId}
                        onChange={(event) => onLeadChange(event.target.value)}
                        className={`${fieldClass} appearance-none pr-10`}
                      >
                        <option value="">Chọn Lead đang phụ trách</option>
                        {filteredLeads.map((lead) => (
                          <option key={lead.id} value={lead.id}>
                            {customerName(lead)} · {lead.leadCode}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
                    </span>
                  </label>
                  {selectedLead ? (
                    <div className="mt-3 grid gap-2 rounded-xl border border-brand-100 bg-brand-50/60 p-4 sm:grid-cols-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Khách hàng</p>
                        <p className="mt-1 text-[13px] font-extrabold text-ink">{customerName(selectedLead)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Số điện thoại</p>
                        <p className="mt-1 text-[13px] font-semibold text-ink">{customerPhone(selectedLead)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Mã Lead</p>
                        <p className="mt-1 text-[12px] font-semibold text-brand-700">{selectedLead.leadCode}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Email</p>
                        <p className="mt-1 truncate text-[12px] font-medium text-ink">
                          {selectedLead.customer?.email ?? selectedLead.contactEmail ?? 'Chưa cập nhật'}
                        </p>
                      </div>
                    </div>
                  ) : null}
                  {!leadsQuery.isLoading && !leadsQuery.isError && filteredLeads.length === 0 ? (
                    <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] text-amber-800">
                      Không tìm thấy Lead phù hợp đang được phân công.
                    </p>
                  ) : null}
                </>
              )}
            </Card>

            <Card className="p-5 sm:p-6">
              <SectionTitle
                step="2"
                icon={<CarFront size={19} />}
                title="Thông tin xe"
                description="Báo giá gắn với phiên bản xe; chưa cần chọn VIN hoặc giữ xe."
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-[11.5px] font-bold text-ink">
                  Dòng xe quan tâm
                  <span className="relative mt-1.5 block">
                    <select
                      value={modelId}
                      onChange={(event) => setModelId(event.target.value)}
                      className={`${fieldClass} appearance-none pr-10`}
                    >
                      <option value="">Chọn dòng xe</option>
                      {models.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.manufacturer} {model.modelName} · {model.segment}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
                  </span>
                </label>
                <label className="block text-[11.5px] font-bold text-ink">
                  Mã phiên bản xe <span className="text-red-600">*</span>
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={variantId}
                    onChange={(event) => setVariantId(event.target.value)}
                    className={fieldClass}
                    placeholder="Nhập mã phiên bản"
                  />
                </label>
              </div>
              {selectedModel ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] text-muted">
                  <CarFront size={15} className="shrink-0 text-brand-700" />
                  Đang chọn {selectedModel.manufacturer} {selectedModel.modelName}. Mã phiên bản được kiểm tra bởi Sales API.
                </div>
              ) : null}
              {vehicleModelsQuery.error ? (
                <p role="alert" className="mt-2 text-[11px] text-red-700">
                  Không tải được danh mục dòng xe: {quoteError(vehicleModelsQuery.error)}
                </p>
              ) : null}
              <div className="mt-3 flex gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-[11px] leading-5 text-blue-900">
                <Info size={15} className="mt-0.5 shrink-0" />
                Danh mục phiên bản/VIN chưa được cung cấp cho màn hình này; không chọn VIN ở bước báo giá. Phiên bản sẽ được backend kiểm tra khi lưu.
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <SectionTitle
                step="3"
                icon={<ClipboardList size={18} />}
                title="Giá bán và chi phí"
                description="Nhập các khoản dự kiến; hệ thống tính tổng ngay và backend áp dụng chính sách duyệt."
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <AmountField label="Giá niêm yết" required value={basePrice} onChange={setBasePrice} />
                <AmountField
                  label="Chiết khấu"
                  value={discountAmount}
                  onChange={setDiscountAmount}
                  helper="Backend sẽ kiểm tra hạn mức khi trình duyệt."
                />
                <AmountField label="Tổng phụ kiện" value={accessoriesAmount} onChange={setAccessoriesAmount} />
                <AmountField label="Bảo hiểm dự kiến" value={insuranceEstimated} onChange={setInsuranceEstimated} />
                <AmountField
                  label="Lệ phí đăng ký dự kiến"
                  value={registrationFeeEstimated}
                  onChange={setRegistrationFeeEstimated}
                  helper="Khoản thu hộ – chi hộ, tạm tính."
                />
              </div>
              <div className="mt-4 flex gap-2 rounded-xl border border-amber-100 bg-amber-50/70 p-3 text-[11px] leading-5 text-amber-900">
                <Info size={15} className="mt-0.5 shrink-0" />
                API hiện lưu tổng phụ kiện, bảo hiểm và lệ phí; chưa nhận danh sách từng món, màu xe, số lượng, ghi chú hay điều khoản tùy chỉnh.
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <SectionTitle
                step="4"
                icon={<FileCheck2 size={18} />}
                title="Hiệu lực và xác nhận"
                description="Ngày hết hiệu lực được lưu cùng báo giá. Có thể lưu nháp hoặc gửi qua quy trình duyệt của backend."
              />
              <label className="block max-w-sm text-[11.5px] font-bold text-ink">
                Báo giá có hiệu lực đến <span className="text-red-600">*</span>
                <input
                  required
                  type="datetime-local"
                  min={expiryMin}
                  value={validUntil}
                  onChange={(event) => setValidUntil(event.target.value)}
                  className={fieldClass}
                />
              </label>
              <p className="mt-3 text-[10.5px] leading-5 text-muted">
                Hạn mức chiết khấu và trạng thái duyệt được quyết định bởi Sales API; giao diện không tự phê duyệt thay quản lý.
              </p>
            </Card>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-5">
            <Card className="overflow-hidden">
              <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 px-5 py-5 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-200">Mekong Auto</p>
                    <h2 className="mt-1 text-[17px] font-extrabold">Tổng kết báo giá</h2>
                  </div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10">
                    <FilePlus2 size={20} />
                  </span>
                </div>
              </div>
              <div className="space-y-4 p-5">
                <div className="flex justify-between gap-3 text-[11.5px]">
                  <span className="text-muted">Khách hàng</span>
                  <span className="max-w-[190px] truncate text-right font-bold text-ink">
                    {selectedLead ? customerName(selectedLead) : 'Chưa chọn'}
                  </span>
                </div>
                <div className="flex justify-between gap-3 text-[11.5px]">
                  <span className="text-muted">Xe / phiên bản</span>
                  <span className="max-w-[190px] truncate text-right font-bold text-ink">
                    {selectedModel?.modelName ?? (variantId ? `Phiên bản #${variantId}` : 'Chưa chọn')}
                  </span>
                </div>
                <div className="h-px bg-line" />
                <SummaryLine label="Giá xe sau chiết khấu" value={vehicleNet} />
                <SummaryLine label="Phụ kiện" value={accessories} />
                <SummaryLine label="Bảo hiểm" value={insurance} />
                <SummaryLine label="Lệ phí đăng ký" value={registration} />
                <div className="rounded-xl bg-blue-50 px-4 py-3.5">
                  <p className="text-[10.5px] font-bold text-blue-900">TỔNG DỰ KIẾN KHÁCH THANH TOÁN</p>
                  <p className="mt-1 text-right text-[22px] font-black tracking-tight text-blue-800">{formatVND(total)}</p>
                </div>
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-[10.5px] leading-5 text-muted">
                  Tạm tính, chưa bao gồm các khoản chưa chọn hoặc chưa được API hỗ trợ.
                </p>
              </div>
            </Card>

            <Card className="space-y-2 p-4">
              <h3 className="mb-3 flex items-center gap-2 text-[12px] font-extrabold text-ink">
                <ShieldCheck size={16} className="text-brand-700" /> Thao tác báo giá
              </h3>
              <Button type="button" variant="outline" className="w-full justify-center" onClick={() => setPreviewOpen(true)}>
                Xem trước báo giá
              </Button>
              <Button type="button" className="w-full justify-center" disabled={busy || leadsQuery.isLoading} onClick={() => void save(false)}>
                <FilePlus2 size={15} />
                {createMutation.isPending ? 'Đang lưu nháp…' : 'Lưu báo giá nháp'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-center border-brand-700 text-brand-800 hover:bg-brand-50"
                disabled={busy || leadsQuery.isLoading}
                onClick={() => void save(true)}
              >
                <BadgeCheck size={15} />
                {busy ? 'Đang xử lý…' : 'Trình duyệt báo giá'}
              </Button>
              <p className="px-1 pt-1 text-center text-[10px] leading-4 text-muted">
                Gửi khách qua email chưa được hỗ trợ bởi API hiện tại.
              </p>
              {error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-700">{error}</p> : null}
              {success ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">{success}</p> : null}
            </Card>
          </aside>
        </form>

        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur sm:px-6">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <div className="hidden min-w-0 sm:block">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Tổng dự kiến</p>
              <p className="truncate text-[15px] font-extrabold text-brand-800">{formatVND(total)}</p>
            </div>
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => navigate('/staff/sales/quotes')}>
                Hủy
              </Button>
              <Button type="button" size="sm" disabled={busy} onClick={() => void save(false)}>
                {busy ? 'Đang xử lý…' : 'Lưu nháp'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {previewOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="quote-preview-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700">Mekong Auto · Dự thảo</p>
                <h2 id="quote-preview-title" className="mt-1 text-xl font-black text-ink">Xem trước báo giá</h2>
              </div>
              <button type="button" aria-label="Đóng xem trước" onClick={() => setPreviewOpen(false)} className="rounded-lg p-2 text-muted hover:bg-slate-100">×</button>
            </div>
            <div className="mt-5 space-y-3 rounded-xl border border-line p-4">
              <PreviewLine label="Khách hàng" value={selectedLead ? customerName(selectedLead) : 'Chưa chọn khách hàng'} />
              <PreviewLine label="Số điện thoại" value={selectedLead ? customerPhone(selectedLead) : '—'} />
              <PreviewLine label="Dòng xe" value={selectedModel?.modelName ?? 'Chưa chọn'} />
              <PreviewLine label="Mã phiên bản" value={variantId || 'Chưa nhập'} />
              <div className="h-px bg-line" />
              <PreviewLine label="Giá xe sau chiết khấu" value={formatVND(vehicleNet)} />
              <PreviewLine label="Phụ kiện · Bảo hiểm · Đăng ký" value={formatVND(accessories + insurance + registration)} />
              <div className="flex items-center justify-between rounded-lg bg-blue-50 px-3 py-3">
                <span className="text-[12px] font-extrabold text-blue-950">Tổng dự kiến</span>
                <span className="text-[16px] font-black text-blue-800">{formatVND(total)}</span>
              </div>
              <p className="text-[10px] leading-4 text-muted">Giá và các khoản phí chỉ là ước tính, chịu chính sách duyệt và thời hạn hiệu lực của hệ thống.</p>
            </div>
            <div className="mt-4 flex justify-end">
              <Button type="button" onClick={() => setPreviewOpen(false)}>Tiếp tục chỉnh sửa</Button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function SummaryLine({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[11.5px]">
      <span className="text-muted">{label}</span>
      <span className="font-bold tabular-nums text-ink">{formatVND(value)}</span>
    </div>
  );
}

function PreviewLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 text-[11.5px]">
      <span className="text-muted">{label}</span>
      <span className="text-right font-semibold text-ink">{value}</span>
    </div>
  );
}
