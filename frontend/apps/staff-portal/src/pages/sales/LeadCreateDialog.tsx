import { DropdownSelect } from '../../shared/components/dropdown-select';
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, X } from 'lucide-react';
import { Button } from '@mekong/ui';
import { DatePicker } from '../../shared/components/date-picker';
import type { LeadPriority, LeadResponse, LeadSource } from '../../features/sales/types';
import { getVehicleModels } from '../../features/sales/services/vehicle-models';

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
  assignedSalesStaffId?: string;
}

export interface LeadUpdateValues {
  interestedModelId: number | null;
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
const MAX_BUDGET_AMOUNT = 9_999_999_999_999.99;

function dateTimeLocal(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function LeadCreateDialog({
  demoMode,
  accessToken,
  initialLead,
  onClose,
  onCreate,
  onUpdate,
  assigneeOptions,
  assigneeNotice,
}: {
  demoMode: boolean;
  accessToken?: string;
  initialLead?: LeadResponse;
  onClose: () => void;
  onCreate?: (values: LeadCreateValues) => Promise<void>;
  onUpdate?: (values: LeadUpdateValues) => Promise<void>;
  assigneeOptions?: { id: string; name: string }[];
  assigneeNotice?: string;
}) {
  const [values, setValues] = useState<LeadCreateValues>({
    fullName: initialLead?.customer?.fullName ?? initialLead?.contactFullName ?? '',
    phone: initialLead?.customer?.phone ?? initialLead?.contactPhone ?? '',
    email: initialLead?.customer?.email ?? initialLead?.contactEmail ?? '',
    address: initialLead?.contactAddress ?? '',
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
    assignedSalesStaffId: initialLead?.assignedSalesStaffId ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vehicleModelsQuery = useQuery({
    queryKey: ['vehicle-catalog', 'models'],
    queryFn: ({ signal }) => getVehicleModels(accessToken ?? '', signal),
    enabled: !demoMode,
  });
  const vehicleModels = vehicleModelsQuery.data ?? [];

  const update = <K extends keyof LeadCreateValues>(key: K, value: LeadCreateValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setDirty(true);
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!initialLead && !values.email.trim()) {
      setError('Email là thông tin bắt buộc.');
      return;
    }
    if (!initialLead && !values.address.trim()) {
      setError('Địa chỉ là thông tin bắt buộc.');
      return;
    }
    if (
      [values.budgetMin, values.budgetMax].some(
        (amount) =>
          amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > MAX_BUDGET_AMOUNT),
      )
    ) {
      setError('Mỗi mức ngân sách phải từ 0 đến 9.999.999.999.999,99 VNĐ.');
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
    if (
      assigneeOptions &&
      values.assignedSalesStaffId &&
      !assigneeOptions.some((assignee) => assignee.id === values.assignedSalesStaffId)
    ) {
      setError(
        assigneeNotice ??
          (assigneeOptions.length
            ? 'Chọn nhân viên Sales đang hoạt động để phụ trách Lead.'
            : 'Chưa có nhân viên Sales đang hoạt động để phân công Lead.'),
      );
      return;
    }

    setSaving(true);
    try {
      if (initialLead) {
        if (!onUpdate) throw new Error('Không có thao tác cập nhật Lead.');
        await onUpdate({
          interestedModelId: values.interestedModelId || initialLead.interestedModelId,
          source: values.source,
          priority: values.priority,
          budgetMin: values.budgetMin,
          budgetMax: values.budgetMax,
          nextFollowUpDate: values.nextFollowUpDate,
        });
      } else {
        if (!onCreate) throw new Error('Không có thao tác tạo Lead.');
        await onCreate(values);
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

  const requestClose = () => {
    if (
      dirty &&
      !saving &&
      !window.confirm('Bạn có thay đổi chưa lưu. Đóng form và bỏ các thay đổi này?')
    ) {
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
                ? 'Cập nhật nhu cầu và lịch chăm sóc. Thông tin liên hệ Lead không được chỉnh sửa tại đây.'
                : 'Lead được lưu độc lập. Có thể tạo Customer khi cần lái thử, báo giá hoặc lập hợp đồng; thành công được ghi nhận sau khi ký hợp đồng và xác nhận tiền cọc.'}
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
            Tạo Lead trong phiên minh họa chỉ thêm vào bộ nhớ trình duyệt hiện tại, không gửi
            Backend và sẽ mất khi tải lại.
          </div>
        ) : null}

        <form onSubmit={submit} className="space-y-5 p-5">
          <section>
            <h3 className="text-[12px] font-extrabold text-ink">
              {initialLead ? 'Thông tin khách hàng tiềm năng' : 'Thông tin khách hàng tiềm năng'}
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
                <div className="mt-1.5">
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
                </div>
              </label>
              <label className="text-[11px] font-bold text-ink">
                Email {!initialLead ? <span className="text-red-600">*</span> : null}
                <input
                  type="email"
                  required={!initialLead}
                  maxLength={128}
                  value={values.email}
                  onChange={(event) => update('email', event.target.value)}
                  readOnly={Boolean(initialLead)}
                  className={FIELD_CLASS}
                  autoComplete="email"
                />
              </label>
              <label className="text-[11px] font-bold text-ink">
                Địa chỉ {!initialLead ? <span className="text-red-600">*</span> : null}
                <input
                  type="text"
                  required={!initialLead}
                  maxLength={500}
                  value={values.address}
                  onChange={(event) => update('address', event.target.value)}
                  readOnly={Boolean(initialLead)}
                  className={FIELD_CLASS}
                  autoComplete="street-address"
                />
              </label>
            </div>

            {!initialLead ? (
              <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-[11px] font-medium text-sky-800">
                Chỉ thông tin liên hệ và nhu cầu mua xe được lưu ở giai đoạn Lead.
              </p>
            ) : null}
            {!initialLead && assigneeOptions ? (
              <label className="mt-3 block text-[11px] font-bold text-ink">
                Nhân viên phụ trách (có thể để trống)
                <DropdownSelect
                  value={values.assignedSalesStaffId ?? ''}
                  onChange={(event) => update('assignedSalesStaffId', event.target.value)}
                  className={FIELD_CLASS}
                >
                  <option value="">Chưa phân công</option>
                  {assigneeOptions.map((assignee) => (
                    <option key={assignee.id} value={assignee.id}>
                      {assignee.name}
                    </option>
                  ))}
                </DropdownSelect>
                {!assigneeOptions.length ? (
                  <span
                    className="mt-1 block font-normal text-amber-700"
                    role={assigneeNotice ? 'alert' : undefined}
                  >
                    {assigneeNotice ?? 'Chưa có nhân viên Sales đang hoạt động để phân công.'}
                  </span>
                ) : null}
              </label>
            ) : null}
          </section>

          {initialLead ? (
            <section className="border-t border-line pt-4">
              <h3 className="text-[12px] font-extrabold text-ink">Thông tin chăm sóc</h3>
              <label className="mt-3 block text-[11px] font-bold text-ink">
                Lịch chăm sóc tiếp theo
                <DatePicker
                  mode="datetime"
                  value={dateTimeLocal(values.nextFollowUpDate)}
                  onChange={(value) =>
                    update(
                      'nextFollowUpDate',
                      value ? new Date(value).toISOString() : null,
                    )
                  }
                  ariaLabel="Lịch chăm sóc tiếp theo"
                  className="mt-1.5"
                />
              </label>
            </section>
          ) : null}

          <section className="border-t border-line pt-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-[12px] font-extrabold text-ink">Nhu cầu mua xe</h3>
                <p className="mt-1 text-[10.5px] text-muted">
                  {demoMode
                    ? 'Phiên minh họa không kết nối danh mục xe.'
                    : 'Chọn dòng xe từ danh mục đang hoạt động trong CSDL.'}
                </p>
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[11px] font-bold text-ink">
                Mã dòng xe <span className="text-red-600">*</span>
                {demoMode ? (
                  <input
                    type="number"
                    required={!initialLead}
                    min={initialLead ? 0 : 1}
                    step={1}
                    value={values.interestedModelId || ''}
                    onChange={(event) =>
                      update(
                        'interestedModelId',
                        event.target.value ? Number(event.target.value) : 0,
                      )
                    }
                    className={FIELD_CLASS}
                  />
                ) : (
                  <DropdownSelect
                    required={!initialLead}
                    value={values.interestedModelId || ''}
                    onChange={(event) =>
                      update(
                        'interestedModelId',
                        event.target.value ? Number(event.target.value) : 0,
                      )
                    }
                    className={FIELD_CLASS}
                  >
                    <option value="">Chọn dòng xe</option>
                    {initialLead?.interestedModelId &&
                    !vehicleModels.some((model) => model.id === initialLead.interestedModelId) ? (
                      <option value={initialLead.interestedModelId}>
                        Mã #{initialLead.interestedModelId} (không còn trong danh mục hoạt động)
                      </option>
                    ) : null}
                    {vehicleModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.modelCode} — {model.modelName}
                      </option>
                    ))}
                  </DropdownSelect>
                )}
                {!demoMode && vehicleModelsQuery.isPending ? (
                  <span className="mt-1 block font-normal text-muted">
                    Đang tải danh mục dòng xe…
                  </span>
                ) : null}
                {!demoMode && vehicleModelsQuery.isError ? (
                  <span className="mt-1 block font-normal text-red-700" role="alert">
                    {vehicleModelsQuery.error.message}{' '}
                    <button
                      type="button"
                      className="font-bold underline"
                      onClick={() => void vehicleModelsQuery.refetch()}
                    >
                      Thử lại
                    </button>
                  </span>
                ) : null}
                {!demoMode &&
                vehicleModelsQuery.isSuccess &&
                vehicleModels.length === 0 &&
                !initialLead ? (
                  <span className="mt-1 block font-normal text-amber-700" role="alert">
                    Danh mục CSDL hiện chưa có dòng xe đang hoạt động.
                  </span>
                ) : null}
              </label>
              <label className="text-[11px] font-bold text-ink">
                Nguồn Lead <span className="text-red-600">*</span>
                <DropdownSelect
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
                </DropdownSelect>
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
                <DropdownSelect
                  value={values.priority}
                  onChange={(event) => update('priority', event.target.value as LeadPriority)}
                  className={FIELD_CLASS}
                >
                  <option value="LOW">Thấp</option>
                  <option value="NORMAL">Bình thường</option>
                  <option value="HIGH">Cao</option>
                  <option value="URGENT">Khẩn</option>
                </DropdownSelect>
              </label>
            </div>
          </section>

          {error ? (
            <div
              className="flex gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[11.5px] text-red-800"
              role="alert"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <p>{error}</p>
            </div>
          ) : null}

          <footer className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            <Button type="button" variant="outline" onClick={requestClose} disabled={saving}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Đang lưu…' : initialLead ? 'Lưu thay đổi' : 'Tạo Lead'}
            </Button>
          </footer>
        </form>
      </section>
    </div>
  );
}
