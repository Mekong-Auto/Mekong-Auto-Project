import { useContext, useEffect, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { useInRouterContext, useNavigate, type NavigateFunction } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, LogIn, Plus, Trash2, UserCheck, X } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { getPartAvailability } from '../lib/part-availability';
import type { PartSummaryDTO } from '@mekong/types';
import {
  createCustomerPartOrder,
  getPartImageUrl,
  type CustomerPartOrderDTO,
} from '../services/parts';
import { cn } from '../lib/cn';
import { formatVND } from '../lib/format';
import { Eyebrow } from './ui/Section';
import { Button } from './ui/Button';
import {
  getTodayLocalDate,
  normalizeVietnamesePhone,
  validatePartOrderForm,
  type PartOrderFormErrors,
  type PartOrderType,
} from '../lib/part-order-validation';

export type { PartOrderType };

interface SavedPartOrderContact {
  id: string;
  name: string;
  phone: string;
}

const CONTACT_STORAGE_PREFIX = 'mekong.customer.partOrderContacts.';

function readSavedContacts(userId: string | undefined): SavedPartOrderContact[] {
  if (!userId || typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(`${CONTACT_STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedPartOrderContact =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            typeof item.name === 'string' &&
            typeof item.phone === 'string',
        ),
    );
  } catch {
    return [];
  }
}

function writeSavedContacts(userId: string | undefined, contacts: SavedPartOrderContact[]): void {
  if (!userId || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(`${CONTACT_STORAGE_PREFIX}${userId}`, JSON.stringify(contacts));
  } catch {
    // Bỏ qua lỗi localStorage
  }
}

export interface PartOrderModalProps {
  part: PartSummaryDTO | null;
  initialOrderType?: PartOrderType;
  carPlatePlaceholder?: string;
  autoCloseDelayMs?: number;
  onClose: () => void;
}

export function PartOrderModal(props: PartOrderModalProps) {
  const inRouter = useInRouterContext();
  return inRouter ? <RoutedPartOrderModal {...props} /> : <PartOrderModalContent {...props} />;
}

function RoutedPartOrderModal(props: PartOrderModalProps) {
  const navigate = useNavigate();
  return <PartOrderModalContent {...props} navigate={navigate} />;
}

function PartOrderModalContent({
  part,
  initialOrderType = 'service',
  carPlatePlaceholder = 'Ví dụ: Vios 60A-123.45',
  autoCloseDelayMs = 6000,
  onClose,
  navigate,
}: PartOrderModalProps & { navigate?: NavigateFunction }) {
  const { isAuthenticated, session, user } = useAuth();
  const queryClient = useContext(QueryClientContext);

  const accountName = (user?.displayName ?? '').trim();
  const accountPhone = normalizeVietnamesePhone(user?.phone ?? '');
  const hasAccountInfo = isAuthenticated && Boolean(accountName || accountPhone);

  const [orderType, setOrderType] = useState<PartOrderType>(initialOrderType);
  const [contactMode, setContactMode] = useState<string>(() => (hasAccountInfo ? 'default' : 'custom'));
  const [savedContacts, setSavedContacts] = useState<SavedPartOrderContact[]>(() =>
    readSavedContacts(user?.id),
  );
  const [saveCustomContact, setSaveCustomContact] = useState(true);
  const [customerName, setCustomerName] = useState(() => (hasAccountInfo ? accountName : ''));
  const [customerPhone, setCustomerPhone] = useState(() => (hasAccountInfo ? accountPhone : ''));
  const [carPlate, setCarPlate] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<PartOrderFormErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<CustomerPartOrderDTO | null>(null);

  const todayDate = getTodayLocalDate();

  useEffect(() => {
    setSavedContacts(readSavedContacts(user?.id));
  }, [user?.id]);

  useEffect(() => {
    setOrderType(initialOrderType);
    if (hasAccountInfo) {
      setContactMode('default');
      setCustomerName(accountName);
      setCustomerPhone(accountPhone);
    } else {
      setContactMode('custom');
      setCustomerName('');
      setCustomerPhone('');
    }
    setSaveCustomContact(true);
    setCarPlate('');
    setBookingDate('');
    setQuantity(1);
    setNotes('');
    setErrors({});
    setSubmitError('');
    setSubmitting(false);
    setCreatedOrder(null);
  }, [part?.partId, initialOrderType, hasAccountInfo, accountName, accountPhone]);

  useEffect(() => {
    if (!createdOrder || autoCloseDelayMs <= 0) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, autoCloseDelayMs);
    return () => window.clearTimeout(timer);
  }, [createdOrder, autoCloseDelayMs, onClose]);

  if (!part) return null;

  const cleanName = part.partName.replace(/^\[(.*?)\]\s*/, '');
  const isDefaultLockedName = contactMode === 'default' && Boolean(accountName);
  const isDefaultLockedPhone = contactMode === 'default' && Boolean(accountPhone);
  const isSavedContactSelected =
    contactMode !== 'default' && contactMode !== 'custom' && savedContacts.some((c) => c.id === contactMode);
  const stock = getPartAvailability(part);
  const maxOrderQuantity = stock.maxQuantity;
  const exceedsStock = quantity > maxOrderQuantity;

  const goToPath = (path: string) => {
    onClose();
    if (navigate) {
      navigate(path);
    } else if (typeof window !== 'undefined') {
      window.location.assign(path);
    }
  };

  const handleSelectDefaultContact = () => {
    setContactMode('default');
    setCustomerName(accountName);
    setCustomerPhone(accountPhone);
    setErrors((prev) => ({ ...prev, customerName: undefined, customerPhone: undefined }));
  };

  const handleSelectSavedContact = (contact: SavedPartOrderContact) => {
    setContactMode(contact.id);
    setCustomerName(contact.name);
    setCustomerPhone(contact.phone);
    setErrors((prev) => ({ ...prev, customerName: undefined, customerPhone: undefined }));
  };

  const handleSelectCustomContact = () => {
    setContactMode('custom');
    setCustomerName('');
    setCustomerPhone('');
    setSaveCustomContact(true);
    setErrors((prev) => ({ ...prev, customerName: undefined, customerPhone: undefined }));
  };

  const handleRemoveSavedContact = (contactId: string) => {
    const next = savedContacts.filter((c) => c.id !== contactId);
    setSavedContacts(next);
    writeSavedContacts(user?.id, next);
    if (contactMode === contactId) {
      handleSelectDefaultContact();
    }
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (exceedsStock || submitting) return;
    setSubmitError('');

    const nextErrors = validatePartOrderForm(
      {
        customerName,
        customerPhone,
        carPlate,
        bookingDate,
        orderType,
      },
      todayDate,
    );
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (!isAuthenticated || !user?.id || !session?.accessToken) {
      setSubmitError(
        'Vui lòng đăng nhập tài khoản khách hàng trước khi đặt để lưu và theo dõi lịch hẹn trong mục Lịch hẹn phụ tùng.',
      );
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const normalizedPhone = normalizeVietnamesePhone(customerPhone);
      const savedOrder = await createCustomerPartOrder(session.accessToken, {
        customerId: user.id,
        partId: part.partId,
        quantity,
        orderType: orderType === 'service' ? 'SERVICE' : 'PICKUP',
        contactName: customerName.trim(),
        contactPhone: normalizedPhone,
        vehicleInfo: carPlate.trim(),
        ...(orderType === 'service' && bookingDate ? { appointmentDate: bookingDate } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });

      if (hasAccountInfo && contactMode === 'custom' && saveCustomContact) {
        const trimmedName = customerName.trim();
        const isSameAsDefault =
          trimmedName.toLowerCase() === accountName.toLowerCase() && normalizedPhone === accountPhone;
        const alreadyExists = savedContacts.some(
          (c) => c.name.toLowerCase() === trimmedName.toLowerCase() && c.phone === normalizedPhone,
        );
        if (!isSameAsDefault && !alreadyExists) {
          const nextContacts = [
            ...savedContacts,
            { id: `contact-${Date.now()}`, name: trimmedName, phone: normalizedPhone },
          ];
          setSavedContacts(nextContacts);
          writeSavedContacts(user.id, nextContacts);
        }
      }

      if (queryClient) {
        await queryClient.invalidateQueries({ queryKey: ['my-part-orders'] });
      }
      setCreatedOrder(savedOrder);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Không thể gửi yêu cầu đặt phụ tùng, vui lòng thử lại.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const normalizedDisplayPhone = normalizeVietnamesePhone(
    createdOrder?.contactPhone ?? customerPhone,
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-4xl border border-line bg-white p-6 sm:p-8 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại"
          className="absolute top-6 right-6 rounded-full p-2 text-muted hover:bg-mist hover:text-ink"
        >
          <X size={18} />
        </button>

        {createdOrder ? (
          <div className="py-8 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={32} />
            </div>
            <h3 className="mt-4 text-xl font-extrabold text-ink">Yêu cầu đã được tiếp nhận!</h3>
            <p className="mt-2 inline-flex items-center rounded-full bg-mist px-3 py-1 font-mono text-xs font-bold text-ink">
              Mã đơn: {createdOrder.orderNumber}
            </p>
            <p className="mt-3 text-sm text-muted">
              Cố vấn dịch vụ Mekong Auto sẽ liên hệ số điện thoại{' '}
              <span className="font-bold text-ink">{normalizedDisplayPhone}</span> trong vòng 10 phút để
              xác nhận lịch hẹn và chuẩn bị sẵn linh kiện.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => goToPath('/customer/part-appointments')}
              >
                Theo dõi &amp; chỉnh sửa lịch hẹn <ArrowRight size={14} />
              </Button>
              <Button variant="outline" size="sm" onClick={onClose}>
                Đóng
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <Eyebrow tone="brand">ĐẶT LỊCH THAY PHỤ TÙNG CHÍNH HÃNG</Eyebrow>
            <h3 className="mt-2 text-2xl font-extrabold text-ink">Thông tin đặt phụ tùng</h3>

            {!isAuthenticated && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <span>
                  Vui lòng đăng nhập để tự điền thông tin tài khoản và theo dõi lịch hẹn trong{' '}
                  <strong>Lịch hẹn phụ tùng</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => goToPath('/login')}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-900 px-3 py-1 font-bold text-white hover:bg-amber-800"
                >
                  <LogIn size={12} /> Đăng nhập
                </button>
              </div>
            )}

            {/* Linh kiện đã chọn */}
            <div className="mt-4 flex items-center gap-4 rounded-2xl border border-line bg-mist/60 p-3.5">
              <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-line bg-white p-1.5">
                <img
                  src={getPartImageUrl(part.partName)}
                  alt={cleanName}
                  className="size-full object-contain select-none"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted">
                  <span className="font-mono">{part.partNumber}</span>
                  <span className={`rounded-lg px-2 py-1 font-bold ${stock.color}`}>
                    {stock.label}
                  </span>
                </div>
                <div className="mt-1 truncate font-bold text-ink">{cleanName}</div>
                <div className="mt-1 flex items-center justify-between border-t border-line/60 pt-1.5 text-xs">
                  <span className="text-muted">Tạm tính ({quantity} {part.unit}):</span>
                  <span className="font-extrabold text-ink tabular-nums">
                    {formatVND(part.retailPrice * quantity)}
                  </span>
                </div>
              </div>
            </div>

            {/* Chọn hình thức */}
            <div className="mt-4 flex rounded-2xl border border-line bg-mist/40 p-1">
              <button
                type="button"
                onClick={() => {
                  setOrderType('service');
                  setErrors((prev) => ({ ...prev, bookingDate: undefined }));
                }}
                className={cn(
                  'flex-1 rounded-xl py-2 text-xs font-bold transition-all',
                  orderType === 'service' ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
                )}
              >
                Mang xe đến xưởng thay
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType('pickup');
                  setErrors((prev) => ({ ...prev, bookingDate: undefined }));
                }}
                className={cn(
                  'flex-1 rounded-xl py-2 text-xs font-bold transition-all',
                  orderType === 'pickup' ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
                )}
              >
                Nhận tại quầy phụ tùng
              </button>
            </div>

            {/* Form thông tin khách */}
            <form onSubmit={handleConfirmOrder} noValidate className="mt-5 space-y-3.5">
              {hasAccountInfo && (
                <div className="rounded-2xl border border-line bg-mist/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold tracking-wide text-muted uppercase">
                      Thông tin người đặt / liên hệ
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <UserCheck size={12} /> Theo tài khoản
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={handleSelectDefaultContact}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
                        contactMode === 'default'
                          ? 'border-ink bg-ink text-white shadow-2xs'
                          : 'border-line bg-white text-ink hover:border-slate-300',
                      )}
                    >
                      <span>Mặc định: {accountName || 'Tài khoản'}</span>
                      {accountPhone && (
                        <span className={contactMode === 'default' ? 'text-white/80' : 'text-muted'}>
                          · {accountPhone}
                        </span>
                      )}
                    </button>

                    {savedContacts.map((contact) => {
                      const active = contactMode === contact.id;
                      return (
                        <div
                          key={contact.id}
                          className={cn(
                            'inline-flex items-center rounded-full border transition-all',
                            active
                              ? 'border-ink bg-ink text-white shadow-2xs'
                              : 'border-line bg-white text-ink hover:border-slate-300',
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectSavedContact(contact)}
                            className="inline-flex items-center gap-1 py-1.5 pl-3 pr-1.5 text-xs font-semibold"
                          >
                            <span>{contact.name}</span>
                            <span className={active ? 'text-white/80' : 'text-muted'}>
                              · {contact.phone}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSavedContact(contact.id)}
                            aria-label={`Xóa liên hệ ${contact.name}`}
                            className={cn(
                              'mr-1.5 rounded-full p-1 transition-colors',
                              active
                                ? 'text-white/75 hover:bg-white/15 hover:text-white'
                                : 'text-muted hover:bg-mist hover:text-red-600',
                            )}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={handleSelectCustomContact}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1.5 text-xs font-semibold transition-all',
                        contactMode === 'custom'
                          ? 'border-brand-600 bg-brand-50 text-brand-700'
                          : 'border-line bg-white text-muted hover:border-slate-400 hover:text-ink',
                      )}
                    >
                      <Plus size={13} />
                      <span>Thêm tên &amp; SĐT khác</span>
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="part-order-name" className="block text-xs font-bold text-muted uppercase">
                  Họ và tên của bạn <span className="text-red-500">*</span>
                </label>
                <input
                  id="part-order-name"
                  type="text"
                  required
                  readOnly={isDefaultLockedName || isSavedContactSelected}
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    if (errors.customerName) {
                      setErrors((prev) => ({ ...prev, customerName: undefined }));
                    }
                  }}
                  placeholder="Nguyễn Văn A"
                  aria-invalid={!!errors.customerName}
                  className={cn(
                    'mt-1 h-11 w-full rounded-2xl border px-4 text-sm font-medium focus:outline-none',
                    isDefaultLockedName || isSavedContactSelected ? 'bg-mist/60 text-ink/85' : '',
                    errors.customerName
                      ? 'border-red-500 bg-red-50/40 focus:border-red-500'
                      : 'border-line focus:border-brand-500',
                  )}
                />
                {errors.customerName && (
                  <p className="mt-1 text-xs font-medium text-red-600">{errors.customerName}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="part-order-phone" className="block text-xs font-bold text-muted uppercase">
                    Số điện thoại (10 số) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="part-order-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={13}
                    required
                    readOnly={isDefaultLockedPhone || isSavedContactSelected}
                    value={customerPhone}
                    onChange={(e) => {
                      const sanitized = e.target.value.replace(/[^\d\s]/g, '');
                      setCustomerPhone(sanitized);
                      if (errors.customerPhone) {
                        setErrors((prev) => ({ ...prev, customerPhone: undefined }));
                      }
                    }}
                    placeholder="0912345678"
                    aria-invalid={!!errors.customerPhone}
                    className={cn(
                      'mt-1 h-11 w-full rounded-2xl border px-4 text-sm font-medium focus:outline-none',
                      isDefaultLockedPhone || isSavedContactSelected ? 'bg-mist/60 text-ink/85' : '',
                      errors.customerPhone
                        ? 'border-red-500 bg-red-50/40 focus:border-red-500'
                        : 'border-line focus:border-brand-500',
                    )}
                  />
                  {errors.customerPhone && (
                    <p className="mt-1 text-xs font-medium text-red-600">{errors.customerPhone}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="part-order-plate" className="block text-xs font-bold text-muted uppercase">
                    Biển số / Dòng xe <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="part-order-plate"
                    type="text"
                    required
                    value={carPlate}
                    onChange={(e) => {
                      setCarPlate(e.target.value);
                      if (errors.carPlate) {
                        setErrors((prev) => ({ ...prev, carPlate: undefined }));
                      }
                    }}
                    placeholder={carPlatePlaceholder}
                    aria-invalid={!!errors.carPlate}
                    className={cn(
                      'mt-1 h-11 w-full rounded-2xl border px-4 text-sm font-medium focus:outline-none',
                      errors.carPlate
                        ? 'border-red-500 bg-red-50/40 focus:border-red-500'
                        : 'border-line focus:border-brand-500',
                    )}
                  />
                  {errors.carPlate && (
                    <p className="mt-1 text-xs font-medium text-red-600">{errors.carPlate}</p>
                  )}
                </div>
              </div>

              <div className={cn('grid grid-cols-1 gap-3', orderType === 'service' ? 'sm:grid-cols-2' : '')}>
                {orderType === 'service' && (
                  <div>
                    <label htmlFor="part-order-date" className="block text-xs font-bold text-muted uppercase">
                      Ngày hẹn mong muốn <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="part-order-date"
                      type="date"
                      required
                      min={todayDate}
                      value={bookingDate}
                      onChange={(e) => {
                        setBookingDate(e.target.value);
                        if (errors.bookingDate) {
                          setErrors((prev) => ({ ...prev, bookingDate: undefined }));
                        }
                      }}
                      aria-invalid={!!errors.bookingDate}
                      className={cn(
                        'mt-1 h-11 w-full rounded-2xl border px-4 text-sm font-medium focus:outline-none',
                        errors.bookingDate
                          ? 'border-red-500 bg-red-50/40 focus:border-red-500'
                          : 'border-line focus:border-brand-500',
                      )}
                    />
                    {errors.bookingDate && (
                      <p className="mt-1 text-xs font-medium text-red-600">{errors.bookingDate}</p>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="part-order-qty" className="block text-xs font-bold text-muted uppercase">
                    Số lượng ({part.unit})
                  </label>
                  <input
                    id="part-order-qty"
                    type="number"
                    min={1}
                    max={maxOrderQuantity || undefined}
                    disabled={!maxOrderQuantity}
                    value={quantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setQuantity(Number.isNaN(val) ? 1 : Math.max(1, Math.min(maxOrderQuantity, val)));
                    }}
                    className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm font-medium focus:border-brand-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="part-order-notes" className="block text-xs font-bold text-muted uppercase">
                  Ghi chú thêm (không bắt buộc)
                </label>
                <input
                  id="part-order-notes"
                  type="text"
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ví dụ: Dự kiến ghé xưởng lúc 9h sáng"
                  className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm font-medium focus:border-brand-500 focus:outline-none"
                />
              </div>

              {hasAccountInfo && contactMode === 'custom' && (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted select-none">
                  <input
                    type="checkbox"
                    checked={saveCustomContact}
                    onChange={(e) => setSaveCustomContact(e.target.checked)}
                    className="size-4 rounded border-line accent-ink"
                  />
                  <span>Lưu tên &amp; SĐT này để chọn nhanh cho lần hẹn sau</span>
                </label>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {exceedsStock && (
                <p role="alert" className="text-sm text-rose-700">
                  {maxOrderQuantity
                    ? `Tồn kho đã thay đổi. Vui lòng chọn tối đa ${maxOrderQuantity} ${part.unit}.`
                    : 'Hiện chưa thể đặt phụ tùng này. Vui lòng thử lại sau.'}
                </p>
              )}
              <div className="pt-2">
                <Button
                  variant="primary"
                  full
                  size="lg"
                  type="submit"
                  disabled={submitting || exceedsStock}
                  className="font-bold"
                >
                  {submitting ? 'Đang gửi yêu cầu...' : 'Xác nhận đặt phụ tùng'}
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
