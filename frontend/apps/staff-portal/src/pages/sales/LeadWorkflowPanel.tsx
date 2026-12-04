import { useState, type FormEvent, type ReactNode } from 'react';
import { CalendarPlus, Car, FilePlus2, Phone, RefreshCw, Users } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { Link } from 'react-router-dom';
import { Badge, Button, Card } from '@mekong/ui';
import {
  useCreateLeadQuotation,
  useCreateLeadTestDrive,
  useLeadQuotations,
  useLeadTestDrives,
} from '../../features/sales/hooks/use-lead-workflows';
import { useConvertLeadToCustomer } from '../../features/sales/hooks/use-leads';
import type {
  CreateQuotationRequest,
  CreateTestDriveRequest,
  LeadActivityType,
  LeadResponse,
} from '../../features/sales/types';

function toLocalDateTimeInput(value: Date): string {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Thời gian không hợp lệ';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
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

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function ModalFrame({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="lead-workflow-dialog-title"
        className="max-h-[min(92vh,760px)] w-full max-w-xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
      >
        <header className="border-b border-line px-5 py-4">
          <h2 id="lead-workflow-dialog-title" className="text-[17px] font-extrabold text-ink">
            {title}
          </h2>
        </header>
        {children}
        <div className="flex justify-end border-t border-line px-5 py-3">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </section>
    </div>
  );
}

function TestDriveDialog({ lead, onClose }: { lead: LeadResponse; onClose: () => void }) {
  const mutation = useCreateLeadTestDrive(lead.id);
  const [vin, setVin] = useState('');
  const [appointmentDate, setAppointmentDate] = useState('');
  const [licenseImageUrl, setLicenseImageUrl] = useState('');
  const minDateTime = toLocalDateTimeInput(new Date(Date.now() + 60_000));
  const fieldClass =
    'mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const appointment = new Date(appointmentDate);
    if (Number.isNaN(appointment.getTime()) || appointment <= new Date()) return;
    const request: CreateTestDriveRequest = {
      leadId: lead.id,
      vin: vin.trim().toUpperCase(),
      appointmentDate: appointment.toISOString(),
      licenseImageUrl: licenseImageUrl.trim(),
    };
    mutation.mutate(request, { onSuccess: onClose });
  };

  return (
    <ModalFrame title="Đặt lịch lái thử" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 p-5">
        <label className="block text-[11px] font-bold text-ink">
          VIN xe lái thử
          <input
            required
            minLength={17}
            maxLength={17}
            value={vin}
            onChange={(event) => setVin(event.target.value.toUpperCase())}
            className={fieldClass}
            placeholder="Nhập VIN 17 ký tự"
            autoComplete="off"
          />
        </label>
        <label className="block text-[11px] font-bold text-ink">
          Ngày và giờ
          <input
            required
            type="datetime-local"
            min={minDateTime}
            value={appointmentDate}
            onChange={(event) => setAppointmentDate(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label className="block text-[11px] font-bold text-ink">
          URL giấy phép lái xe
          <input
            required
            type="url"
            maxLength={1000}
            value={licenseImageUrl}
            onChange={(event) => setLicenseImageUrl(event.target.value)}
            className={fieldClass}
            placeholder="https://..."
          />
        </label>
        {mutation.isError ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11.5px] text-red-800">
            {errorMessage(mutation.error, 'Không thể đặt lịch lái thử.')}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Đang đặt lịch…' : 'Xác nhận lịch'}
          </Button>
        </div>
      </form>
    </ModalFrame>
  );
}

function QuotationDialog({ lead, onClose }: { lead: LeadResponse; onClose: () => void }) {
  const mutation = useCreateLeadQuotation(lead.id);
  const [variantId, setVariantId] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [accessoriesAmount, setAccessoriesAmount] = useState('0');
  const [registrationFeeEstimated, setRegistrationFeeEstimated] = useState('0');
  const [insuranceEstimated, setInsuranceEstimated] = useState('0');
  const [validUntil, setValidUntil] = useState('');
  const fieldClass =
    'mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amounts = [
      Number(basePrice),
      Number(discountAmount),
      Number(accessoriesAmount),
      Number(registrationFeeEstimated),
      Number(insuranceEstimated),
    ];
    const id = Number(variantId);
    if (
      !Number.isInteger(id) ||
      id < 1 ||
      amounts.some((amount) => !Number.isFinite(amount) || amount < 0)
    )
      return;
    if (amounts[0] <= 0) return;
    const expiry = validUntil ? new Date(validUntil) : null;
    if (expiry && (Number.isNaN(expiry.getTime()) || expiry <= new Date())) return;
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
    mutation.mutate(request, { onSuccess: onClose });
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
    <ModalFrame title="Tạo báo giá" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 p-5">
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
        {mutation.isError ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[11.5px] text-red-800">
            {errorMessage(mutation.error, 'Không thể tạo báo giá.')}
          </p>
        ) : null}
        <div className="flex justify-end">
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Đang tạo…' : 'Lưu báo giá nháp'}
          </Button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function LeadWorkflowPanel({
  lead,
  demoMode,
  canWrite,
  canViewCustomer,
  onStartActivity,
  onEdit,
}: {
  lead: LeadResponse | null;
  demoMode: boolean;
  canWrite: boolean;
  canViewCustomer: boolean;
  onStartActivity: (type: LeadActivityType) => void;
  onEdit: () => void;
}) {
  const { session, user } = useAuth();
  const [dialog, setDialog] = useState<'test-drive' | 'quotation' | null>(null);
  const apiReady = Boolean(
    !demoMode && session?.accessToken && !session.accessToken.startsWith('demo.'),
  );
  const conversionMutation = useConvertLeadToCustomer(lead?.id ?? null);
  const testDrivesQuery = useLeadTestDrives(lead?.id ?? null, apiReady);
  const quotationsQuery = useLeadQuotations(lead?.id ?? null, apiReady);
  const convertMutation = useConvertLeadToCustomer(lead?.id ?? null);
  if (!lead) return null;

  const terminal = lead.status === 'WON' || lead.status === 'LOST';
  const canCreate = canWrite && apiReady && Boolean(lead.customerId) && !terminal;
  const canSchedule = canWrite && apiReady && !terminal;
  const canConvert =
    canWrite &&
    apiReady &&
    lead.status === 'WON' &&
    Boolean(lead.customerId) &&
    (user?.roles.includes('SALES_MANAGER') === true || lead.assignedSalesStaffId === user?.id);
  const customerConvertedAt =
    lead.customerConvertedAt ?? conversionMutation.data?.customerConvertedAt ?? null;
  const phone = lead.customer?.phone?.replace(/\s/g, '');
  const statusLabels: Record<LeadResponse['status'], string> = {
    NEW: 'Mới',
    CONTACTED: 'Đang chăm sóc',
    TEST_DRIVEN: 'Đã lái thử',
    NEGOTIATING: 'Thương lượng',
    WON: 'Đã mua xe',
    LOST: 'Không tiềm năng',
  };
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-extrabold text-ink">
              {lead.customer?.fullName ?? 'Chưa có thông tin khách hàng'}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] text-muted">{lead.leadCode}</span>
              <Badge
                tone={
                  lead.status === 'WON' ? 'success' : lead.status === 'LOST' ? 'danger' : 'brand'
                }
              >
                {statusLabels[lead.status]}
              </Badge>
              {lead.temperature === 'HOT' ? <Badge tone="danger">HOT</Badge> : null}
            </div>
            {lead.customer?.phone ? (
              <p className="mt-1.5 text-[11px] font-semibold text-muted">{lead.customer.phone}</p>
            ) : null}
          </div>
          {demoMode || canWrite ? (
            <Button size="sm" variant="outline" onClick={onEdit}>
              Chỉnh sửa
            </Button>
          ) : null}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {phone && !demoMode ? (
            <a
              href={`tel:${phone}`}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-3 text-[11px] font-bold text-ink transition hover:border-brand-300 hover:bg-brand-50"
            >
              <Phone size={14} className="text-brand-700" /> Gọi điện
            </a>
          ) : (
            <Button size="sm" variant="outline" className="h-12" disabled>
              <Phone size={14} /> Gọi điện
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-12"
            disabled={!canSchedule}
            onClick={() => onStartActivity('FOLLOW_UP')}
          >
            <CalendarPlus size={14} /> Đặt lịch
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-12"
            disabled={!canCreate}
            onClick={() => setDialog('test-drive')}
          >
            <Car size={14} /> Lái thử
          </Button>
          <Button
            size="sm"
            className="h-12"
            disabled={!canCreate}
            onClick={() => setDialog('quotation')}
          >
            <FilePlus2 size={14} /> Báo giá
          </Button>
        </div>
        {canViewCustomer ? (
<<<<<<< Updated upstream
          <div className="mt-2">
            {lead.customerId && lead.status === 'WON' ? (
              <Link
                to={`/staff/sales/customers/${encodeURIComponent(lead.customerId)}`}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 text-[11.5px] font-bold text-brand-800 transition hover:bg-brand-100"
              >
                <Users size={14} /> Mở hồ sơ Customer
              </Link>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="h-10 w-full"
                disabled={
                  !canWrite ||
                  !apiReady ||
                  !lead.customerId ||
                  lead.status === 'LOST' ||
                  convertMutation.isPending
                }
                onClick={() => convertMutation.mutate()}
                title={lead.customerId ? undefined : 'Lead chưa liên kết với hồ sơ Customer.'}
              >
                <Users size={14} />
                {convertMutation.isPending ? 'Đang chuyển đổi…' : 'Chuyển thành Customer'}
              </Button>
            )}
            {convertMutation.isError ? (
              <p
                role="alert"
                className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-[11px] text-red-800"
              >
                {errorMessage(convertMutation.error, 'Không thể chuyển Lead thành Customer.')}
              </p>
            ) : null}
          </div>
=======
          lead.customerId ? (
            <div className="mt-2">
              {customerConvertedAt ? (
                <div className="space-y-2">
                  <p className="text-center text-[10.5px] font-semibold text-emerald-700">
                    Đã chuyển thành Customer · {formatDateTime(customerConvertedAt)}
                  </p>
                  <Link
                    to={`/staff/sales/customers/${encodeURIComponent(lead.customerId)}`}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 text-[11.5px] font-bold text-brand-800 transition hover:bg-brand-100"
                  >
                    <Users size={14} /> Xem hồ sơ Customer
                  </Link>
                </div>
              ) : (
                <>
                  <Button
                    size="sm"
                    className="mt-2 h-10 w-full"
                    disabled={!canConvert || conversionMutation.isPending}
                    onClick={() => conversionMutation.mutate()}
                  >
                    <Users size={14} />
                    {conversionMutation.isPending ? 'Đang chuyển đổi…' : 'Chuyển thành Customer'}
                  </Button>
                  {lead.status !== 'WON' ? (
                    <p className="mt-1 text-center text-[10px] text-muted">
                      Chỉ chuyển đổi khi Lead ở trạng thái Đã mua xe.
                    </p>
                  ) : null}
                  {conversionMutation.isError ? (
                    <p className="mt-1 text-center text-[10.5px] text-red-700" role="alert">
                      {errorMessage(
                        conversionMutation.error,
                        'Không thể chuyển Lead thành Customer.',
                      )}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null
>>>>>>> Stashed changes
        ) : null}
      </div>

      {!demoMode && apiReady ? (
        <section className="border-b border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-extrabold tracking-wide text-ink uppercase">
              Lịch lái thử
            </h3>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Làm mới lịch lái thử"
              onClick={() => void testDrivesQuery.refetch()}
              disabled={testDrivesQuery.isFetching}
            >
              <RefreshCw
                size={13}
                className={testDrivesQuery.isFetching ? 'animate-spin' : undefined}
              />
            </Button>
          </div>
          {testDrivesQuery.isPending ? (
            <p className="mt-2 text-[10.5px] text-muted" role="status">
              Đang tải lịch…
            </p>
          ) : testDrivesQuery.isError ? (
            <p className="mt-2 text-[10.5px] text-red-700" role="alert">
              {errorMessage(testDrivesQuery.error, 'Không thể tải lịch lái thử.')}
            </p>
          ) : testDrivesQuery.data.items.length === 0 ? (
            <p className="mt-2 text-[10.5px] text-muted">Chưa có lịch lái thử.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {testDrivesQuery.data.items.map((appointment) => (
                <li key={appointment.id} className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold text-ink">
                      {appointment.vin}
                    </span>
                    <Badge
                      tone={
                        appointment.status === 'COMPLETED'
                          ? 'success'
                          : appointment.status === 'CANCELLED'
                            ? 'danger'
                            : 'brand'
                      }
                    >
                      {appointment.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[10px] text-muted">
                    {formatDateTime(appointment.appointmentDate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {!demoMode && apiReady ? (
        <section className="p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-extrabold tracking-wide text-ink uppercase">Báo giá</h3>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Làm mới báo giá"
              onClick={() => void quotationsQuery.refetch()}
              disabled={quotationsQuery.isFetching}
            >
              <RefreshCw
                size={13}
                className={quotationsQuery.isFetching ? 'animate-spin' : undefined}
              />
            </Button>
          </div>
          {quotationsQuery.isPending ? (
            <p className="mt-2 text-[10.5px] text-muted" role="status">
              Đang tải báo giá…
            </p>
          ) : quotationsQuery.isError ? (
            <p className="mt-2 text-[10.5px] text-red-700" role="alert">
              {errorMessage(quotationsQuery.error, 'Không thể tải báo giá.')}
            </p>
          ) : quotationsQuery.data.items.length === 0 ? (
            <p className="mt-2 text-[10.5px] text-muted">Chưa có báo giá.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {quotationsQuery.data.items.map((quotation) => (
                <li key={quotation.id} className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[10px] font-bold text-ink">
                      {quotation.quotationCode}
                    </span>
                    <Badge tone={quotation.approvalStatus === 'APPROVED' ? 'success' : 'neutral'}>
                      {quotation.approvalStatus}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[10px] font-bold text-ink">
                    {formatCurrency(quotation.totalAmount)}
                  </p>
                  <p className="mt-0.5 text-[9.5px] text-muted">
                    Phiên bản #{quotation.variantId}
                    {quotation.requiresManagerApproval ? ' · Cần quản lý duyệt khi gửi' : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {dialog === 'test-drive' ? (
        <TestDriveDialog lead={lead} onClose={() => setDialog(null)} />
      ) : null}
      {dialog === 'quotation' ? (
        <QuotationDialog lead={lead} onClose={() => setDialog(null)} />
      ) : null}
    </Card>
  );
}
