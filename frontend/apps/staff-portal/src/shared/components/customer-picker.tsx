import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, RotateCcw, Search, UserPlus, UserRound } from 'lucide-react';
import {
  createStaffCounterCustomer,
  describeWorkshopError,
  searchStaffCustomers,
  type StaffCustomerDirectoryItem,
} from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import { Button, Field, Input, cn } from '@mekong/ui';

export interface CustomerPickerValue {
  customerId: string;
  fullName?: string;
  phone?: string;
}

interface CustomerPickerProps {
  value: CustomerPickerValue;
  onChange: (next: CustomerPickerValue) => void;
  label?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  /** Cho phép dán UUID thủ công khi khách cũ chưa tìm thấy theo tên/SĐT. */
  allowManualId?: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE_QUERY_RE = /^[\d\s.+-]+$/;

export function CustomerPicker({
  value,
  onChange,
  label = 'Khách hàng',
  hint,
  required,
  className,
  allowManualId = true,
}: CustomerPickerProps) {
  const [term, setTerm] = useState('');
  const [debouncedTerm, setDebouncedTerm] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [draft, setDraft] = useState({ fullName: '', phone: '', email: '' });
  const [manualId, setManualId] = useState('');
  const { session } = useAuth();
  const accessToken =
    session?.accessToken && !session.accessToken.startsWith('demo')
      ? session.accessToken
      : undefined;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedTerm(term.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [term]);

  const trimmedTerm = debouncedTerm;
  const searchEnabled = value.customerId.length === 0 && trimmedTerm.length >= 2;

  const searchQuery = useQuery({
    queryKey: ['staff-customer-search', trimmedTerm],
    queryFn: () =>
      searchStaffCustomers(
        PHONE_QUERY_RE.test(trimmedTerm)
          ? { phone: trimmedTerm, size: 8 }
          : { name: trimmedTerm, size: 8 },
        accessToken,
      ),
    enabled: searchEnabled,
    retry: false,
  });

  const results = searchQuery.data?.data ?? [];

  const pick = (customer: StaffCustomerDirectoryItem) => {
    onChange({
      customerId: customer.customerId,
      fullName: customer.fullName,
      phone: customer.phone,
    });
    setTerm('');
    setShowCreate(false);
    setShowManual(false);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createStaffCounterCustomer(
        {
          fullName: draft.fullName.trim(),
          phone: draft.phone.trim(),
          ...(draft.email.trim() ? { email: draft.email.trim() } : {}),
        },
        accessToken,
      ),
    onSuccess: (customer) => {
      onChange({
        customerId: customer.customerId,
        fullName: customer.fullName,
        phone: customer.phone,
      });
      setDraft({ fullName: '', phone: '', email: '' });
      setShowCreate(false);
    },
  });

  const canCreateCustomer = draft.fullName.trim().length >= 2 && draft.phone.trim().length >= 8;
  const manualValid = UUID_RE.test(manualId.trim());

  return (
    <div className={className}>
      <span className="mb-1.5 flex items-center gap-1 text-[11.5px] font-bold text-ink">
        {label}
        {required ? <span className="text-red-500">*</span> : null}
      </span>
      {value.customerId ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-mist px-3 py-2.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-ink">
              <UserRound size={14} className="shrink-0 text-muted" />
              {value.fullName?.trim() || 'Khách đã chọn'}
            </p>
            <p className="mt-0.5 font-mono text-[10.5px] text-muted">
              {value.phone?.trim() ? `${value.phone.trim()} · ` : ''}
              {value.customerId}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onChange({ customerId: '' })}
            title="Chọn khách khác"
          >
            <RotateCcw size={12} /> Đổi
          </Button>
        </div>
      ) : (
        <div className="grid gap-2">
          <div className="relative">
            <Search
              size={15}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            />
            <input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Nhập số điện thoại hoặc tên khách…"
              className="h-11 w-full rounded-xl border border-line bg-white pr-3 pl-9 text-[13px] text-ink placeholder:text-muted/60 focus:border-ink focus:outline-none"
            />
          </div>

          {searchEnabled ? (
            searchQuery.isPending ? (
              <p className="rounded-lg bg-mist px-3 py-2 text-[11px] text-muted">Đang tìm khách…</p>
            ) : searchQuery.isError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                {describeWorkshopError(searchQuery.error, 'Không tìm được khách.')}
              </p>
            ) : results.length === 0 ? (
              <div className="rounded-lg bg-mist px-3 py-2 text-[11px] text-muted">
                Không có khách khớp. Dùng “Thêm khách mới” nếu là khách lần đầu.
              </div>
            ) : (
              <ul className="max-h-56 overflow-auto rounded-xl border border-line">
                {results.map((customer) => (
                  <li key={customer.customerId}>
                    <button
                      type="button"
                      onClick={() => pick(customer)}
                      className="flex w-full items-center justify-between gap-3 border-b border-line px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-mist"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[12.5px] font-bold text-ink">
                          {customer.fullName}
                        </span>
                        <span className="block font-mono text-[10.5px] text-muted">
                          {customer.phone}
                          {customer.hasPortalAccount ? ' · có tài khoản' : ''}
                        </span>
                      </span>
                      <Check size={14} className="shrink-0 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setShowCreate((current) => !current);
                setShowManual(false);
              }}
            >
              <UserPlus size={13} /> Thêm khách mới
            </Button>
            {allowManualId ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setShowManual((current) => !current);
                  setShowCreate(false);
                }}
              >
                Nhập mã UUID
              </Button>
            ) : null}
          </div>

          {showCreate ? (
            <div className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-2">
              <Field label="Họ tên" required className="sm:col-span-2">
                <Input
                  value={draft.fullName}
                  onChange={(event) => setDraft({ ...draft, fullName: event.target.value })}
                  maxLength={100}
                />
              </Field>
              <Field label="Số điện thoại" required>
                <Input
                  value={draft.phone}
                  onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                  inputMode="tel"
                  maxLength={32}
                />
              </Field>
              <Field label="Email (tuỳ chọn)">
                <Input
                  value={draft.email}
                  onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                  type="email"
                />
              </Field>
              <div className="flex items-center gap-2 sm:col-span-2">
                <Button
                  size="sm"
                  onClick={() => createMutation.mutate()}
                  disabled={!canCreateCustomer || createMutation.isPending}
                >
                  {createMutation.isPending ? 'Đang tạo…' : 'Tạo hồ sơ khách'}
                </Button>
                <p className="text-[10.5px] text-muted">SĐT đã có hồ sơ sẽ dùng lại khách cũ.</p>
              </div>
              {createMutation.error ? (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700 sm:col-span-2">
                  {describeWorkshopError(createMutation.error, 'Không tạo được hồ sơ khách.')}
                </p>
              ) : null}
            </div>
          ) : null}

          {showManual ? (
            <div className="grid gap-2 rounded-xl border border-line p-3">
              <Input
                value={manualId}
                onChange={(event) => setManualId(event.target.value)}
                placeholder="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
                className={cn('font-mono text-[11px]', manualId && !manualValid && 'border-red-300')}
              />
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!manualValid}
                  onClick={() => {
                    onChange({ customerId: manualId.trim() });
                    setManualId('');
                    setShowManual(false);
                  }}
                >
                  Dùng mã này
                </Button>
                <p className="text-[10.5px] text-muted">Chỉ dùng khi đã biết mã khách từ CRM.</p>
              </div>
            </div>
          ) : null}
        </div>
      )}
      {hint ? <span className="mt-1 block text-[11px] text-muted">{hint}</span> : null}
    </div>
  );
}
