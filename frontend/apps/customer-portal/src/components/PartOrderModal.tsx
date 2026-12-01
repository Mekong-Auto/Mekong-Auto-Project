import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type { PartSummaryDTO } from '@mekong/types';
import { getPartImageUrl } from '../services/parts';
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

export interface PartOrderModalProps {
  part: PartSummaryDTO | null;
  initialOrderType?: PartOrderType;
  carPlatePlaceholder?: string;
  autoCloseDelayMs?: number;
  onClose: () => void;
}

export function PartOrderModal({
  part,
  initialOrderType = 'service',
  carPlatePlaceholder = 'Ví dụ: Vios 60A-123.45',
  autoCloseDelayMs = 2400,
  onClose,
}: PartOrderModalProps) {
  const [orderType, setOrderType] = useState<PartOrderType>(initialOrderType);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [carPlate, setCarPlate] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [errors, setErrors] = useState<PartOrderFormErrors>({});
  const [orderSuccess, setOrderSuccess] = useState(false);

  const todayDate = getTodayLocalDate();

  useEffect(() => {
    setOrderType(initialOrderType);
    setCustomerName('');
    setCustomerPhone('');
    setCarPlate('');
    setBookingDate('');
    setErrors({});
    setOrderSuccess(false);
  }, [part, initialOrderType]);

  useEffect(() => {
    if (!orderSuccess) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, autoCloseDelayMs);
    return () => window.clearTimeout(timer);
  }, [orderSuccess, autoCloseDelayMs, onClose]);

  if (!part) return null;

  const cleanName = part.partName.replace(/^\[(.*?)\]\s*/, '');

  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();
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
    setErrors({});
    setOrderSuccess(true);
  };

  const normalizedDisplayPhone = normalizeVietnamesePhone(customerPhone);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-4xl border border-line bg-white p-6 sm:p-8 shadow-2xl"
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

        {orderSuccess ? (
          <div className="py-10 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircle2 size={32} />
            </div>
            <h3 className="mt-4 text-xl font-extrabold text-ink">Yêu cầu đã được tiếp nhận!</h3>
            <p className="mt-2 text-sm text-muted">
              Cố vấn dịch vụ Mekong Auto sẽ liên hệ số điện thoại{' '}
              <span className="font-bold text-ink">{normalizedDisplayPhone}</span> trong vòng 10 phút để
              xác nhận lịch hẹn và chuẩn bị sẵn linh kiện tại khoang dịch vụ.
            </p>
            <div className="mt-6">
              <Button variant="outline" size="sm" onClick={onClose}>
                Hoàn tất
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <Eyebrow tone="brand">ĐẶT LỊCH THAY PHỤ TÙNG CHÍNH HÃNG</Eyebrow>
            <h3 className="mt-2 text-2xl font-extrabold text-ink">Thông tin đặt phụ tùng</h3>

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
                <div className="flex items-center justify-between font-mono text-xs text-muted">
                  <span>{part.partNumber}</span>
                  <span className="font-bold text-emerald-700">Chính hãng</span>
                </div>
                <div className="mt-1 truncate font-bold text-ink">{cleanName}</div>
                <div className="mt-1 flex items-center justify-between border-t border-line/60 pt-1.5 text-xs">
                  <span className="text-muted">Giá niêm yết:</span>
                  <span className="font-extrabold text-ink tabular-nums">
                    {formatVND(part.retailPrice)}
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
              <div>
                <label htmlFor="part-order-name" className="block text-xs font-bold text-muted uppercase">
                  Họ và tên của bạn <span className="text-red-500">*</span>
                </label>
                <input
                  id="part-order-name"
                  type="text"
                  required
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

              <div className="pt-2">
                <Button variant="primary" full size="lg" type="submit" className="font-bold">
                  Xác nhận đặt phụ tùng
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
