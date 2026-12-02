import { useState, type FormEvent } from 'react';
import { useAuth } from '@mekong/auth';
import { AlertCircle, Search, X } from 'lucide-react';
import { Button } from '@mekong/ui';
import { listCustomers } from '../../../features/sales/services/customers';
import type {
  CustomerResponse,
  LeadPriority,
  LeadResponse,
  LeadSource,
} from '../../../features/sales/types';

export interface LeadCreateValues {
  fullName: string;
  phone: string;
  email: string;
  address: string;
  interestedModelId: number;
  source: LeadSource;
  priority: LeadPriority;
  budgetMin: number | null;
  budgetMax: number | null;
  nextFollowUpDate: string | null;
}

export interface LeadUpdateValues {
  interestedModelId: number;
  source: LeadSource;
  priority: LeadPriority;
  budgetMin: number | null;
  budgetMax: number | null;
  nextFollowUpDate: string | null;
}

const SOURCES: { value: LeadSource; label: string }[] = [
  { value: 'SHOWROOM', label: 'Showroom' },
  { value: 'WEBSITE', label: 'Website' },
  { value: 'FACEBOOK', label: 'Facebook' },
  { value: 'EVENT', label: 'Sự kiện' },
  { value: 'REFERRAL', label: 'Giới thiệu' },
  { value: 'HOTLINE', label: 'Hotline' },
  { value: 'OTHER', label: 'Khác' },
];

const FIELD_CLASS =
  'mt-1.5 h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] text-ink outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100';

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

function dateTimeLocal(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function LeadCreateDialog({
  demoMode,
  initialLead,
  onClose,
  onCreate,
  onUpdate,
}: {
  demoMode: boolean;
  initialLead?: LeadResponse;
  onClose: () => void;
  onCreate?: (values: LeadCreateValues, existingCustomerId: string | null) => Promise<void>;
  onUpdate?: (values: LeadUpdateValues) => Promise<void>;
}) {
  const { session } = useAuth();
  const [values, setValues] = useState<LeadCreateValues>({
    fullName: initialLead?.customer?.fullName ?? '',
    phone: initialLead?.customer?.phone ?? '',
    email: initialLead?.customer?.email ?? '',
    address: '',
    interestedModelId: initialLead?.interestedModelId ?? 0,
    source: initialLead?.source ?? 'SHOWROOM',
    priority: initialLead?.priority ?? 'NORMAL',
    budgetMin:
      initialLead?.budgetMin === null || initialLead?.budgetMin === undefined
        ? null
        : Number(initialLead.budgetMin),
    budgetMax:
      initialLead?.budgetMax === null || initialLead?.budgetMax === undefined
        ? null
        : Number(initialLead.budgetMax),
    nextFollowUpDate: initialLead?.nextFollowUpDate ?? null,
  });
  const [customers, setCustomers] = useState<CustomerResponse[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [checkedPhone, setCheckedPhone] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = <K extends keyof LeadCreateValues>(key: K, value: LeadCreateValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setDirty(true);
    if (key === 'phone') {
      setCustomers([]);
      setSelectedCustomerId(null);
      setCheckedPhone('');
    }
    setError(null);
  };

  const lookupCustomer = async () => {
    const phone = normalizePhone(values.phone);
    if (phone.length < 9 || phone.length > 15) {
      setError('Nhập số điện thoại hợp lệ trước khi kiểm tra khách hàng trùng.');
      return;
    }
    if (demoMode) {
      setCustomers([]);
      setSelectedCustomerId(null);
      setCheckedPhone(phone);
      setError(null);
      return;
    }
    if (!session?.accessToken) {
      setError('Phiên đăng nhập không có access token hợp lệ.');
      return;
    }

    setLookupLoading(true);
    setError(null);
    try {
      const result = await listCustomers(
        { page: 1, pageSize: 100, q: values.phone.trim(), sort: 'createdAt,desc' },
        session.accessToken,
      );
      const exactMatches = result.items.filter(
        (customer) => normalizePhone(customer.phone) === phone,
      );
      setCustomers(exactMatches);
      setSelectedCustomerId(exactMatches.length === 1 ? exactMatches[0].id : null);
      setCheckedPhone(phone);
    } catch (lookupError) {
      setError(
        lookupError instanceof Error
          ? `Không thể kiểm tra khách hàng trùng: ${lookupError.message}`
          : 'Không thể kiểm tra khách hàng trùng. Vui lòng thử lại.',
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!initialLead && !demoMode && checkedPhone !== normalizePhone(values.phone)) {
      setError('Hãy kiểm tra số điện thoại trước khi tạo Lead để tránh tạo trùng khách hàng.');
      return;
    }
    if (customers.length > 1 && !selectedCustomerId) {
      setError('Chọn hồ sơ khách hàng phù hợp trước khi tiếp tục.');
      return;
    }
    if (
      values.budgetMin !== null &&
      values.budgetMax !== null &&
      values.budgetMin > values.budgetMax
    ) {
      setError('Ngân sách tối thiểu không được lớn hơn ngân sách tối đa.');
      return;
    }

    setSaving(true);
    try {
      if (initialLead) {
        if (!onUpdate) throw new Error('Không có thao tác cập nhật Lead.');
        await onUpdate({
          interestedModelId: values.interestedModelId,
          source: values.source,
          priority: values.priority,
          budgetMin: values.budgetMin,
          budgetMax: values.budgetMax,
          nextFollowUpDate: values.nextFollowUpDate,
        });
      } else {
        if (!onCreate) throw new Error('Không có thao tác tạo Lead.');
        await onCreate(values, selectedCustomerId);
      }
      onClose();
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'Không thể tạo Lead. Vui lòng kiểm tra dữ liệu và thử lại.',
      );
    } finally {
      setSaving(false);
    }
  };

  const customerLabel = (customer: CustomerResponse) =>
    `${customer.fullName} · ${customer.phone}${customer.email ? ` · ${customer.email}` : ''}`;

  const requestClose = () => {
    if (dirty && !saving && !window.confirm('Bạn có thay đổi chưa lưu. Đóng form và bỏ các thay đổi này?')) {
      return;
    }
    if (!saving) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 backdrop-blur-[2px] sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-lead-title"
        className="max-h-[min(92vh,820px)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-white shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-white/95 px-5 py-4 backdrop-blur">
          <div>
            <p className="text-[10px] font-extrabold tracking-[0.16em] text-brand-700 uppercase">
              Kinh doanh · CRM
            </p>
            <h2 id="create-lead-title" className="mt-1 text-[18px] font-extrabold text-ink">
              {initialLead ? 'Chỉnh sửa Lead' : 'Thêm khách tiềm năng'}
            </h2>
            <p className="mt-1 text-[11.5px] text-muted">
              {initialLead
                ? 'Cập nhật nhu cầu và lịch chăm sóc. Thông tin hồ sơ Customer không được chỉnh sửa tại đây.'
                : 'Khách hàng và nhu cầu mua xe được liên kết trong một hồ sơ Lead.'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Đóng form"
            disabled={saving}
            onClick={requestClose}
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-slate-100 hover:text-ink focus:outline-none focus:ring-2 focus:ring-brand-300"
          >
            <X size={17} />
          </button>
        </header>

        {demoMode ? (
          <div className="mx-5 mt-4 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11.5px] text-amber-900">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            Tạo Lead trong phiên minh họa chỉ thêm vào bộ nhớ trình duyệt hiện tại, không gửi Backend và sẽ mất khi tải lại.
          </div>
        ) : null}

        <form onSubmit={submit} className="space-y-5 p-5">
          <section>
            <h3 className="text-[12px] font-extrabold text-ink">
              {initialLead ? 'Hồ sơ khách hàng liên kết' : 'Thông tin khách hàng'}
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-bold text-ink">
                Họ và tên <span className="text-red-600">*</span>
                <input
                  required
                  maxLength={160}
                  value={values.fullName}
                  onChange={(event) => update('fullName', event.target.value)}
                  readOnly={Boolean(initialLead)}
                  className={FIELD_CLASS}
                  autoComplete="name"
                />
              </label>
              <label className="text-[11px] font-bold text-ink">
                Số điện thoại <span className="text-red-600">*</span>
                <div className="mt-1.5 flex gap-2">
                  <input
                    required
                    inputMode="tel"
                    maxLength={20}
                    value={values.phone}
                    onChange={(event) => update('phone', event.target.value)}
                    readOnly={Boolean(initialLead)}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-[13px] text-ink outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    autoComplete="tel"
                  />
                  {!initialLead ? <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void lookupCustomer()}
                    disabled={lookupLoading || saving}
                    aria-label="Kiểm tra khách hàng trùng theo số điện thoại"
                  >
                    <Search size={14} />
                    <span className="hidden sm:inline">{lookupLoading ? 'Đang tìm' : 'Kiểm tra'}</span>
                  </Button> : null}
                </div>
              </label>
              <label className="text-[11px] font-bold text-ink">
                Email <span className="font-normal text-muted">(không bắt buộc)</span>
                <input
                  type="email"
                  maxLength={128}
                  value={values.email}
                  onChange={(event) => update('email', event.target.value)}
                  readOnly={Boolean(initialLead)}
                  className={FIELD_CLASS}
                  autoComplete="email"
                />
              </label>
              <label className="text-[11px] font-bold text-ink">
                Địa chỉ <span className="font-normal text-muted">(không bắt buộc)</span>
                <input
                  maxLength={500}
                  value={values.address}
                  onChange={(event) => update('address', event.target.value)}
                  readOnly={Boolean(initialLead)}
                  className={FIELD_CLASS}
                  autoComplete="street-address"
                />
              </label>
            </div>

            {!initialLead && checkedPhone === normalizePhone(values.phone) && !demoMode ? (
              customers.length === 0 ? (
                <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800">
                  Chưa tìm thấy hồ sơ trùng số điện thoại. Khi lưu, hệ thống sẽ tạo Customer trước rồi tạo Lead.
                </p>
              ) : (
                <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-[11px] font-bold text-amber-900">
                    Tìm thấy {customers.length} hồ sơ cùng số điện thoại. Chọn hồ sơ để liên kết:
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {customers.map((customer) => (
                      <label
                        key={customer.id}
                        className="flex cursor-pointer items-start gap-2 rounded-lg bg-white px-3 py-2 text-[11px] text-ink"
                      >
                        <input
                          type="radio"
                          name="existing-customer"
                          checked={selectedCustomerId === customer.id}
                          onChange={() => {
                            setSelectedCustomerId(customer.id);
                            setDirty(true);
                          }}
                          className="mt-0.5 accent-brand-600"
                        />
                        <span>{customerLabel(customer)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )
            ) : null}
          </section>

          {initialLead ? (
            <section className="border-t border-line pt-4">
              <h3 className="text-[12px] font-extrabold text-ink">Thông tin chăm sóc</h3>
              <label className="mt-3 block text-[11px] font-bold text-ink">
                Lịch chăm sóc tiếp theo
                <input
                  type="datetime-local"
                  value={dateTimeLocal(values.nextFollowUpDate)}
                  onChange={(event) =>
                    update(
                      'nextFollowUpDate',
                      event.target.value ? new Date(event.target.value).toISOString() : null,
                    )
                  }
                  className={FIELD_CLASS}
                />
              </label>
            </section>
          ) : null}

          <section className="border-t border-line pt-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-[12px] font-extrabold text-ink">Nhu cầu mua xe</h3>
                <p className="mt-1 text-[10.5px] text-muted">
                  Danh mục xe chưa được nối; nhập mã dòng xe theo dữ liệu Sales.
                </p>
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-bold text-ink">
                Mã dòng xe <span className="text-red-600">*</span>
                <input
                  type="number"
                  required
                  min={1}
                  step={1}
                  value={values.interestedModelId || ''}
                  onChange={(event) =>
                    update('interestedModelId', event.target.value ? Number(event.target.value) : 0)
                  }
                  className={FIELD_CLASS}
                />
              </label>
              <label className="text-[11px] font-bold text-ink">
                Nguồn Lead <span className="text-red-600">*</span>
                <select
                  required
                  value={values.source}
                  onChange={(event) => update('source', event.target.value as LeadSource)}
                  className={FIELD_CLASS}
                >
                  {SOURCES.map((source) => (
                    <option key={source.value} value={source.value}>
                      {source.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[11px] font-bold text-ink">
                Ngân sách tối thiểu (VNĐ)
                <input
                  type="number"
                  min={0}
                  step={1000000}
                  value={values.budgetMin ?? ''}
                  onChange={(event) =>
                    update('budgetMin', event.target.value ? Number(event.target.value) : null)
                  }
                  className={FIELD_CLASS}
                />
              </label>
              <label className="text-[11px] font-bold text-ink">
                Ngân sách tối đa (VNĐ)
                <input
                  type="number"
                  min={0}
                  step={1000000}
                  value={values.budgetMax ?? ''}
                  onChange={(event) =>
                    update('budgetMax', event.target.value ? Number(event.target.value) : null)
                  }
                  className={FIELD_CLASS}
                />
              </label>
              <label className="text-[11px] font-bold text-ink sm:col-span-2">
                Mức ưu tiên
                <select
                  value={values.priority}
                  onChange={(event) => update('priority', event.target.value as LeadPriority)}
                  className={FIELD_CLASS}
                >
                  <option value="LOW">Thấp</option>
                  <option value="NORMAL">Bình thường</option>
                  <option value="HIGH">Cao</option>
                  <option value="URGENT">Khẩn</option>
                </select>
              </label>
            </div>
          </section>

          {error ? (
            <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[11.5px] text-red-800" role="alert">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <p>{error}</p>
            </div>
          ) : null}

          <footer className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={requestClose} disabled={saving}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving || lookupLoading}>
              {saving ? 'Đang lưu…' : initialLead ? 'Lưu thay đổi' : 'Tạo Lead'}
            </Button>
          </footer>
        </form>
      </section>
    </div>
  );
}
