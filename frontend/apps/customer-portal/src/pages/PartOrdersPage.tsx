import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Check, Package, Pencil, Plus, RefreshCw, X } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  cancelCustomerPartOrder,
  getPartImageUrl,
  listMyCustomerPartOrders,
  updateCustomerPartOrder,
  type CustomerPartOrderDTO,
  type CustomerPartOrderStatus,
  type CustomerPartOrderType,
} from '../services/parts';
import {
  getTodayLocalDate,
  normalizeVietnamesePhone,
  validatePartOrderForm,
  type PartOrderFormErrors,
} from '../lib/part-order-validation';
import { cn } from '../lib/cn';
import { formatDate, formatDateTime, formatVND } from '../lib/format';
import { Badge } from '../components/ui/Badge';
import { Button, buttonStyles } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';

type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const partOrderStatusMeta: Record<CustomerPartOrderStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Chờ xác nhận', tone: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'brand' },
  COMPLETED: { label: 'Đã hoàn tất', tone: 'success' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },
};

type PartOrderFilter = 'ALL' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export function PartOrdersPage() {
  const { isAuthenticated, session, user } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: orders = [],
    isPending,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['my-part-orders', user?.id ?? 'guest'],
    queryFn: () => listMyCustomerPartOrders(session!.accessToken, user?.id),
    enabled: Boolean(isAuthenticated && session?.accessToken && user?.id),
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });

  const [filter, setFilter] = useState<PartOrderFilter>('ALL');
  const [editingOrder, setEditingOrder] = useState<CustomerPartOrderDTO | null>(null);
  const [cancellingOrder, setCancellingOrder] = useState<CustomerPartOrderDTO | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string>('');

  const [editOrderType, setEditOrderType] = useState<CustomerPartOrderType>('SERVICE');
  const [editQuantity, setEditQuantity] = useState(1);
  const [editContactName, setEditContactName] = useState('');
  const [editContactPhone, setEditContactPhone] = useState('');
  const [editVehicleInfo, setEditVehicleInfo] = useState('');
  const [editAppointmentDate, setEditAppointmentDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editErrors, setEditErrors] = useState<PartOrderFormErrors>({});
  const [editSubmitError, setEditSubmitError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitError, setCancelSubmitError] = useState('');
  const [savingCancel, setSavingCancel] = useState(false);

  const todayDate = getTodayLocalDate();
  const accountName = (user?.displayName ?? '').trim();
  const accountPhone = normalizeVietnamesePhone(user?.phone ?? '');

  const openEditModal = (order: CustomerPartOrderDTO) => {
    setEditingOrder(order);
    setEditOrderType(order.orderType);
    setEditQuantity(order.quantity);
    setEditContactName(order.contactName);
    setEditContactPhone(order.contactPhone);
    setEditVehicleInfo(order.vehicleInfo);
    setEditAppointmentDate(order.appointmentDate ?? '');
    setEditNotes(order.notes ?? '');
    setEditErrors({});
    setEditSubmitError('');
  };

  const openCancelModal = (order: CustomerPartOrderDTO) => {
    setCancellingOrder(order);
    setCancelReason('');
    setCancelSubmitError('');
  };

  const handleApplyAccountDefault = () => {
    if (accountName) setEditContactName(accountName);
    if (accountPhone) setEditContactPhone(accountPhone);
    setEditErrors((prev) => ({ ...prev, customerName: undefined, customerPhone: undefined }));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder || !session?.accessToken) return;
    setEditSubmitError('');

    const mappedOrderType = editOrderType === 'SERVICE' ? 'service' : 'pickup';
    const nextErrors = validatePartOrderForm(
      {
        customerName: editContactName,
        customerPhone: editContactPhone,
        carPlate: editVehicleInfo,
        bookingDate: editAppointmentDate,
        orderType: mappedOrderType,
      },
      todayDate,
    );
    if (Object.keys(nextErrors).length > 0) {
      setEditErrors(nextErrors);
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updateCustomerPartOrder(
        session.accessToken,
        editingOrder.orderId,
        {
          quantity: editQuantity,
          orderType: editOrderType,
          contactName: editContactName.trim(),
          contactPhone: normalizeVietnamesePhone(editContactPhone),
          vehicleInfo: editVehicleInfo.trim(),
          ...(editOrderType === 'SERVICE' && editAppointmentDate
            ? { appointmentDate: editAppointmentDate }
            : {}),
          notes: editNotes.trim() || undefined,
        },
        user?.id,
      );
      await queryClient.invalidateQueries({ queryKey: ['my-part-orders'] });
      setBannerMessage(`Đã cập nhật lịch hẹn ${updated.orderNumber}.`);
      setEditingOrder(null);
    } catch (err) {
      setEditSubmitError(
        err instanceof Error ? err.message : 'Không cập nhật được lịch hẹn, vui lòng thử lại.',
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingOrder || !session?.accessToken) return;
    setCancelSubmitError('');
    setSavingCancel(true);
    try {
      const cancelled = await cancelCustomerPartOrder(
        session.accessToken,
        cancellingOrder.orderId,
        cancelReason,
        user?.id,
      );
      await queryClient.invalidateQueries({ queryKey: ['my-part-orders'] });
      setBannerMessage(`Đã huỷ lịch hẹn ${cancelled.orderNumber}.`);
      setCancellingOrder(null);
    } catch (err) {
      setCancelSubmitError(
        err instanceof Error ? err.message : 'Không huỷ được lịch hẹn, vui lòng thử lại.',
      );
    } finally {
      setSavingCancel(false);
    }
  };

  const activeCount = orders.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED').length;
  const completedCount = orders.filter((o) => o.status === 'COMPLETED').length;
  const cancelledCount = orders.filter((o) => o.status === 'CANCELLED').length;

  const filteredOrders = orders.filter((o) => {
    if (filter === 'ACTIVE') return o.status === 'PENDING' || o.status === 'CONFIRMED';
    if (filter === 'COMPLETED') return o.status === 'COMPLETED';
    if (filter === 'CANCELLED') return o.status === 'CANCELLED';
    return true;
  });

  return (
    <section aria-labelledby="parts-orders-heading" className="space-y-4">
      <div className="rounded-4xl border border-line bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] text-brand-600 uppercase">
              Phụ tùng &amp; Lắp đặt
            </p>
            <h1
              id="parts-orders-heading"
              className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl"
            >
              Lịch hẹn lắp đặt &amp; Đặt phụ tùng của tôi
            </h1>
            <p className="mt-1 text-[13px] text-muted">
              Theo dõi trạng thái, chỉnh sửa thời gian/liên hệ hoặc huỷ lịch hẹn khi cần.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className={buttonStyles({ variant: 'outline', size: 'sm' })}
              disabled={isFetching}
            >
              <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
              Làm mới
            </button>
            <Link to="/customer/parts" className={buttonStyles({ size: 'sm' })}>
              <Plus size={14} /> Đặt thêm phụ tùng
            </Link>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              { key: 'ALL', label: `Tất cả (${orders.length})` },
              { key: 'ACTIVE', label: `Đang xử lý (${activeCount})` },
              { key: 'COMPLETED', label: `Hoàn tất (${completedCount})` },
              { key: 'CANCELLED', label: `Đã huỷ (${cancelledCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all',
                filter === tab.key
                  ? 'bg-ink text-white shadow-2xs'
                  : 'border border-line bg-white text-muted hover:text-ink',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {bannerMessage ? (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage('')}
              aria-label="Đóng thông báo"
              className="rounded-full p-0.5 hover:bg-emerald-100"
            >
              <X size={14} />
            </button>
          </div>
        ) : null}

        {isPending ? (
          <div className="mt-4 space-y-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        ) : isError ? (
          <div className="mt-4 rounded-3xl border border-red-200 bg-red-50 p-5 text-center">
            <p className="text-sm font-bold text-red-800">Chưa tải được lịch hẹn phụ tùng</p>
            <p className="mt-1 text-xs text-red-700">
              {error instanceof Error ? error.message : 'Vui lòng thử lại sau.'}
            </p>
            <Button size="sm" className="mt-3" onClick={() => refetch()}>
              <RefreshCw size={14} /> Thử lại
            </Button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-dashed border-line bg-mist/40 p-8 text-center">
            <span className="mx-auto inline-flex size-11 items-center justify-center rounded-full bg-white text-muted shadow-2xs">
              <Package size={20} />
            </span>
            <p className="mt-3 text-sm font-bold text-ink">
              {orders.length === 0
                ? 'Bạn chưa có lịch hẹn lắp đặt hoặc đơn đặt phụ tùng nào'
                : 'Không có lịch hẹn nào trong mục lọc này'}
            </p>
            <p className="mt-1 text-xs text-muted">
              Chọn phụ tùng chính hãng và đặt lịch mang xe đến xưởng để theo dõi tại đây.
            </p>
            {orders.length === 0 && (
              <Link to="/customer/parts" className={buttonStyles({ size: 'sm', className: 'mt-4' })}>
                <Plus size={14} /> Khám phá danh mục phụ tùng
              </Link>
            )}
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {filteredOrders.map((order) => {
              const statusBadge = partOrderStatusMeta[order.status] ?? {
                label: order.status,
                tone: 'neutral' as BadgeTone,
              };
              const cleanPartName = order.partName.replace(/^\[(.*?)\]\s*/, '');
              const canModify = order.status === 'PENDING' || order.status === 'CONFIRMED';
              const stepIndex =
                order.status === 'COMPLETED' ? 2 : order.status === 'CONFIRMED' ? 1 : 0;

              return (
                <li
                  key={order.orderId}
                  className="rounded-3xl border border-line bg-white p-4 sm:p-5 transition-colors hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-line bg-mist/50 p-1.5">
                        <img
                          src={getPartImageUrl(order.partName)}
                          alt={cleanPartName}
                          className="size-full object-contain select-none"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-ink">
                            {order.orderNumber}
                          </span>
                          <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                          <Badge tone="neutral">
                            {order.orderType === 'SERVICE'
                              ? 'Mang xe đến xưởng thay'
                              : 'Nhận tại quầy phụ tùng'}
                          </Badge>
                        </div>
                        <p className="mt-1 truncate text-sm font-bold text-ink">{cleanPartName}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          SKU <span className="font-mono">{order.partNumber}</span> · SL:{' '}
                          <strong className="text-ink">{order.quantity}</strong> · Đơn giá:{' '}
                          {formatVND(order.unitPrice)}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-[11px] text-muted">Tổng tạm tính</p>
                      <p className="text-base font-extrabold text-ink tabular-nums">
                        {formatVND(order.totalAmount)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                        Tạo lúc {formatDateTime(order.createdAt)}
                      </p>
                    </div>
                  </div>

                  {order.status === 'CANCELLED' ? (
                    <div className="mt-3 rounded-2xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-xs text-red-800">
                      <strong>Đã huỷ:</strong>{' '}
                      {order.cancelReason?.trim() || 'Huỷ theo yêu cầu khách hàng.'}
                    </div>
                  ) : (
                    <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-2xl bg-mist/50 p-2.5 text-[11px]">
                      {['Đã tiếp nhận', 'Đã xác nhận', 'Hoàn tất'].map((stepLabel, idx) => {
                        const done = idx <= stepIndex;
                        return (
                          <div key={stepLabel} className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                'inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                                done ? 'bg-ink text-white' : 'border border-line bg-white text-muted',
                              )}
                            >
                              {done ? <Check size={11} strokeWidth={3} /> : idx + 1}
                            </span>
                            <span className={done ? 'font-bold text-ink' : 'text-muted'}>
                              {stepLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <dl className="mt-3.5 grid grid-cols-1 gap-2 border-t border-line/70 pt-3 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-muted">Người liên hệ</dt>
                      <dd className="mt-0.5 font-semibold text-ink">
                        {order.contactName} · {order.contactPhone}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Xe / Biển số</dt>
                      <dd className="mt-0.5 font-semibold text-ink">{order.vehicleInfo}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Ngày hẹn</dt>
                      <dd className="mt-0.5 flex items-center gap-1 font-semibold text-ink">
                        <Calendar size={12} className="text-muted" />
                        {order.orderType === 'SERVICE' && order.appointmentDate
                          ? formatDate(order.appointmentDate)
                          : 'Nhận trực tiếp tại quầy'}
                      </dd>
                    </div>
                  </dl>

                  {order.notes ? (
                    <p className="mt-2 text-xs text-muted">
                      <strong>Ghi chú:</strong> {order.notes}
                    </p>
                  ) : null}

                  {canModify && (
                    <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line/70 pt-3">
                      <Button variant="outline" size="sm" onClick={() => openEditModal(order)}>
                        <Pencil size={13} /> Chỉnh sửa lịch hẹn
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                        onClick={() => openCancelModal(order)}
                      >
                        <X size={13} /> Huỷ lịch hẹn
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Modal chỉnh sửa lịch hẹn phụ tùng */}
      {editingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chỉnh sửa lịch hẹn phụ tùng"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setEditingOrder(null)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-4xl border border-line bg-white p-6 sm:p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setEditingOrder(null)}
              aria-label="Đóng chỉnh sửa"
              className="absolute top-5 right-5 rounded-full p-2 text-muted hover:bg-mist hover:text-ink"
            >
              <X size={18} />
            </button>

            <p className="text-[11px] font-bold tracking-[0.16em] text-brand-600 uppercase">
              {editingOrder.orderNumber}
            </p>
            <h3 className="mt-1 text-xl font-extrabold text-ink">Chỉnh sửa lịch hẹn phụ tùng</h3>
            <p className="mt-1 text-xs text-muted">
              {editingOrder.partNumber} · {editingOrder.partName.replace(/^\[(.*?)\]\s*/, '')}
            </p>

            <form onSubmit={handleSaveEdit} noValidate className="mt-4 space-y-3.5">
              <div className="flex rounded-2xl border border-line bg-mist/40 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditOrderType('SERVICE');
                    setEditErrors((prev) => ({ ...prev, bookingDate: undefined }));
                  }}
                  className={cn(
                    'flex-1 rounded-xl py-2 text-xs font-bold transition-all',
                    editOrderType === 'SERVICE' ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
                  )}
                >
                  Mang xe đến xưởng thay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditOrderType('PICKUP');
                    setEditErrors((prev) => ({ ...prev, bookingDate: undefined }));
                  }}
                  className={cn(
                    'flex-1 rounded-xl py-2 text-xs font-bold transition-all',
                    editOrderType === 'PICKUP' ? 'bg-white text-ink shadow-xs' : 'text-muted hover:text-ink',
                  )}
                >
                  Nhận tại quầy phụ tùng
                </button>
              </div>

              {(accountName || accountPhone) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-mist/40 px-3 py-2 text-xs">
                  <span className="text-muted">
                    Thông tin tài khoản: {accountName} {accountPhone ? `· ${accountPhone}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleApplyAccountDefault}
                    className="font-bold text-brand-600 hover:underline"
                  >
                    Dùng mặc định tài khoản
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="edit-part-order-name" className="block text-xs font-bold text-muted uppercase">
                  Họ và tên người liên hệ <span className="text-red-500">*</span>
                </label>
                <input
                  id="edit-part-order-name"
                  type="text"
                  value={editContactName}
                  onChange={(e) => {
                    setEditContactName(e.target.value);
                    if (editErrors.customerName) {
                      setEditErrors((prev) => ({ ...prev, customerName: undefined }));
                    }
                  }}
                  className={cn(
                    'mt-1 h-11 w-full rounded-2xl border px-4 text-sm font-medium focus:outline-none',
                    editErrors.customerName ? 'border-red-500 bg-red-50/40' : 'border-line focus:border-brand-500',
                  )}
                />
                {editErrors.customerName && (
                  <p className="mt-1 text-xs font-medium text-red-600">{editErrors.customerName}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-part-order-phone" className="block text-xs font-bold text-muted uppercase">
                    Số điện thoại (10 số) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="edit-part-order-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={13}
                    value={editContactPhone}
                    onChange={(e) => {
                      setEditContactPhone(e.target.value.replace(/[^\d\s]/g, ''));
                      if (editErrors.customerPhone) {
                        setEditErrors((prev) => ({ ...prev, customerPhone: undefined }));
                      }
                    }}
                    className={cn(
                      'mt-1 h-11 w-full rounded-2xl border px-4 text-sm font-medium focus:outline-none',
                      editErrors.customerPhone ? 'border-red-500 bg-red-50/40' : 'border-line focus:border-brand-500',
                    )}
                  />
                  {editErrors.customerPhone && (
                    <p className="mt-1 text-xs font-medium text-red-600">{editErrors.customerPhone}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="edit-part-order-plate" className="block text-xs font-bold text-muted uppercase">
                    Biển số / Dòng xe <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="edit-part-order-plate"
                    type="text"
                    value={editVehicleInfo}
                    onChange={(e) => {
                      setEditVehicleInfo(e.target.value);
                      if (editErrors.carPlate) {
                        setEditErrors((prev) => ({ ...prev, carPlate: undefined }));
                      }
                    }}
                    className={cn(
                      'mt-1 h-11 w-full rounded-2xl border px-4 text-sm font-medium focus:outline-none',
                      editErrors.carPlate ? 'border-red-500 bg-red-50/40' : 'border-line focus:border-brand-500',
                    )}
                  />
                  {editErrors.carPlate && (
                    <p className="mt-1 text-xs font-medium text-red-600">{editErrors.carPlate}</p>
                  )}
                </div>
              </div>

              <div className={cn('grid grid-cols-1 gap-3', editOrderType === 'SERVICE' ? 'sm:grid-cols-2' : '')}>
                {editOrderType === 'SERVICE' && (
                  <div>
                    <label htmlFor="edit-part-order-date" className="block text-xs font-bold text-muted uppercase">
                      Ngày hẹn mong muốn <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="edit-part-order-date"
                      type="date"
                      min={todayDate}
                      value={editAppointmentDate}
                      onChange={(e) => {
                        setEditAppointmentDate(e.target.value);
                        if (editErrors.bookingDate) {
                          setEditErrors((prev) => ({ ...prev, bookingDate: undefined }));
                        }
                      }}
                      className={cn(
                        'mt-1 h-11 w-full rounded-2xl border px-4 text-sm font-medium focus:outline-none',
                        editErrors.bookingDate ? 'border-red-500 bg-red-50/40' : 'border-line focus:border-brand-500',
                      )}
                    />
                    {editErrors.bookingDate && (
                      <p className="mt-1 text-xs font-medium text-red-600">{editErrors.bookingDate}</p>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="edit-part-order-qty" className="block text-xs font-bold text-muted uppercase">
                    Số lượng
                  </label>
                  <input
                    id="edit-part-order-qty"
                    type="number"
                    min={1}
                    max={99}
                    value={editQuantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setEditQuantity(Number.isNaN(val) ? 1 : Math.max(1, Math.min(99, val)));
                    }}
                    className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm font-medium focus:border-brand-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-part-order-notes" className="block text-xs font-bold text-muted uppercase">
                  Ghi chú
                </label>
                <input
                  id="edit-part-order-notes"
                  type="text"
                  maxLength={500}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Ghi chú giờ dự kiến hoặc yêu cầu thêm"
                  className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm font-medium focus:border-brand-500 focus:outline-none"
                />
              </div>

              {editSubmitError && (
                <p className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {editSubmitError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditingOrder(null)}>
                  Đóng
                </Button>
                <Button type="submit" size="sm" disabled={savingEdit}>
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal xác nhận huỷ lịch hẹn phụ tùng */}
      {cancellingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận huỷ lịch hẹn phụ tùng"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setCancellingOrder(null)}
        >
          <div
            className="relative w-full max-w-md rounded-4xl border border-line bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-extrabold text-ink">
              Huỷ lịch hẹn {cancellingOrder.orderNumber}?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Phụ tùng: <strong className="text-ink">{cancellingOrder.partName}</strong>. Sau khi huỷ,
              bạn có thể đặt lại bất kỳ lúc nào trong danh mục phụ tùng.
            </p>

            <form onSubmit={handleConfirmCancel} className="mt-4 space-y-3">
              <div>
                <label htmlFor="cancel-part-order-reason" className="block text-xs font-bold text-muted uppercase">
                  Lý do huỷ (không bắt buộc)
                </label>
                <input
                  id="cancel-part-order-reason"
                  type="text"
                  maxLength={255}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ví dụ: Đổi sang ngày khác"
                  className="mt-1 h-11 w-full rounded-2xl border border-line px-4 text-sm focus:border-brand-500 focus:outline-none"
                />
              </div>

              {cancelSubmitError && (
                <p className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {cancelSubmitError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCancellingOrder(null)}
                >
                  Giữ lại lịch hẹn
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={savingCancel}
                  className="bg-red-600 text-white hover:bg-red-700"
                >
                  {savingCancel ? 'Đang huỷ...' : 'Xác nhận huỷ'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
