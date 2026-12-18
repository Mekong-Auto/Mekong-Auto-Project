import { useState, type FormEvent } from 'react';
import { ArrowLeft, FilePlus2 } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { Button, Card, PageHeader } from '@mekong/ui';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCreateLeadQuotation } from '../../features/sales/hooks/use-lead-workflows';
import { useLead } from '../../features/sales/hooks/use-leads';
import type { CreateQuotationRequest } from '../../features/sales/types';

const fieldClass =
  'mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

function toLocalDateTimeInput(value: Date): string {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function LeadQuotationCreatePage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const leadId = searchParams.get('leadId');
  const apiReady = Boolean(session?.accessToken && !session.accessToken.startsWith('demo.'));
  const leadQuery = useLead(leadId, apiReady);
  const mutation = useCreateLeadQuotation(leadId);
  const [variantId, setVariantId] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [accessoriesAmount, setAccessoriesAmount] = useState('0');
  const [registrationFeeEstimated, setRegistrationFeeEstimated] = useState('0');
  const [insuranceEstimated, setInsuranceEstimated] = useState('0');
  const [validUntil, setValidUntil] = useState('');
  const [formError, setFormError] = useState('');
  const lead = leadQuery.data;
  const customerName =
    lead?.customer?.fullName ?? lead?.contactFullName ?? lead?.leadCode ?? 'Khách hàng';
  const customerPhone = lead?.customer?.phone ?? lead?.contactPhone ?? '';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!lead) return;

    const amounts = [
      Number(basePrice),
      Number(discountAmount),
      Number(accessoriesAmount),
      Number(registrationFeeEstimated),
      Number(insuranceEstimated),
    ];
    const id = Number(variantId);
    if (!Number.isInteger(id) || id < 1) {
      setFormError('Vui lòng nhập mã phiên bản xe hợp lệ.');
      return;
    }
    if (amounts.some((amount) => !Number.isFinite(amount) || amount < 0) || amounts[0] <= 0) {
      setFormError('Vui lòng kiểm tra giá xe và các khoản chi phí.');
      return;
    }

    const expiry = validUntil ? new Date(validUntil) : null;
    if (expiry && (Number.isNaN(expiry.getTime()) || expiry <= new Date())) {
      setFormError('Thời hạn báo giá phải nằm trong tương lai.');
      return;
    }

    setFormError('');
    const request: CreateQuotationRequest = {
      leadId: lead.id,
      variantId: id,
      basePrice: amounts[0],
      discountAmount: amounts[1],
      accessoriesAmount: amounts[2],
      registrationFeeEstimated: amounts[3],
      insuranceEstimated: amounts[4],
      ...(expiry ? { validUntil: expiry.toISOString() } : {}),
    };
    mutation.mutate(request, { onSuccess: () => navigate(-1) });
  };

  const amountField = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    required = false,
  ) => (
    <label className="block text-[11px] font-bold text-ink">
      {label}
      <input
        required={required}
        type="number"
        min={required ? '0.01' : '0'}
        step="0.01"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={fieldClass}
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Tạo báo giá"
        sub="Thông tin báo giá sẽ được gắn với Lead đang chọn."
        actions={
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft size={14} /> Quay lại Lead
          </Button>
        }
      />

      {!apiReady ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] text-amber-900">
          Vui lòng đăng nhập bằng tài khoản nhân viên Sales để tạo báo giá.
        </p>
      ) : !leadId ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không tìm thấy Lead cần tạo báo giá.
        </p>
      ) : leadQuery.isPending ? (
        <p role="status" className="rounded-xl border border-line bg-white px-4 py-3 text-[12px] text-muted">
          Đang tải thông tin Lead…
        </p>
      ) : leadQuery.isError || !lead ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-800">
          Không tải được Lead: {errorMessage(leadQuery.error, 'Lead không tồn tại hoặc bạn không có quyền truy cập.')}
        </p>
      ) : (
        <Card className="overflow-hidden">
          <div className="border-b border-line bg-mist/50 p-5">
            <p className="text-[11px] font-bold tracking-wide text-muted uppercase">Khách hàng / Lead</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-[16px] font-extrabold text-ink">{customerName}</h2>
              <span className="font-mono text-[11px] text-muted">{lead.leadCode}</span>
            </div>
            {customerPhone ? <p className="mt-1 text-[12px] text-muted">{customerPhone}</p> : null}
          </div>

          <form onSubmit={submit} className="space-y-5 p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[11px] font-bold text-ink">
                Mã phiên bản xe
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
              {amountField('Giá niêm yết (₫)', basePrice, setBasePrice, true)}
              {amountField('Chiết khấu (₫)', discountAmount, setDiscountAmount)}
              {amountField('Phụ kiện (₫)', accessoriesAmount, setAccessoriesAmount)}
              {amountField(
                'Lệ phí đăng ký dự kiến (₫)',
                registrationFeeEstimated,
                setRegistrationFeeEstimated,
              )}
              {amountField('Bảo hiểm dự kiến (₫)', insuranceEstimated, setInsuranceEstimated)}
            </div>

            <label className="block text-[11px] font-bold text-ink">
              Báo giá có hiệu lực đến <span className="font-normal text-muted">(không bắt buộc)</span>
              <input
                type="datetime-local"
                min={toLocalDateTimeInput(new Date(Date.now() + 60_000))}
                value={validUntil}
                onChange={(event) => setValidUntil(event.target.value)}
                className={fieldClass}
              />
            </label>

            {formError ? (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11.5px] text-red-800">
                {formError}
              </p>
            ) : null}
            {mutation.isError ? (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11.5px] text-red-800">
                {errorMessage(mutation.error, 'Không thể tạo báo giá.')}
              </p>
            ) : null}

            <div className="flex justify-end border-t border-line pt-4">
              <Button type="submit" disabled={mutation.isPending}>
                <FilePlus2 size={14} />
                {mutation.isPending ? 'Đang tạo…' : 'Tạo báo giá cho Lead'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
