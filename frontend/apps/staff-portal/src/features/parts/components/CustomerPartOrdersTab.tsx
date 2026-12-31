import { DropdownSelect } from '../../../shared/components/dropdown-select';
import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarCheck,
  CarFront,
  Check,
  CheckCircle2,
  Clock,
  Phone,
  RefreshCw,
  Search,
  UserRound,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '@mekong/auth';
import {
  confirmCustomerPartOrder,
  completeCustomerPartOrder,
  fetchCustomerPartOrders,
  staffCancelCustomerPartOrder,
  type StaffCustomerPartOrderDTO,
  type StaffCustomerPartOrderStatus,
  type StaffCustomerPartOrderType,
} from '../services/parts-api';
import { usePartsPermissions } from '../utils/parts-permissions';
import { PaginationBar, useClientPagination } from '../../../shared/components/pagination';

const STATUS_META: Record<
  StaffCustomerPartOrderStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: 'Chờ xác nhận',
    className: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    className: 'bg-blue-50 text-blue-800 border border-blue-200',
  },
  COMPLETED: {
    label: 'Đã hoàn tất',
    className: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
  },
  CANCELLED: {
    label: 'Đã huỷ',
    className: 'bg-red-50 text-red-700 border border-red-200',
  },
};

function formatCurrencyVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
}

function formatDateVi(dateStr?: string | null): string {
  if (!dateStr) return 'Nhận tại quầy';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function useOptionalAccessToken(): string | undefined {
  try {
    return useAuth().session?.accessToken;
  } catch {
    return undefined;
  }
}

export function CustomerPartOrdersTab() {
  const accessToken = useOptionalAccessToken();
  const queryClient = useQueryClient();
  const { canIssue } = usePartsPermissions();

  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<StaffCustomerPartOrderStatus | ''>('');
  const [typeFilter, setTypeFilter] = useState<StaffCustomerPartOrderType | ''>('');
  const [actionBanner, setActionBanner] = useState<string>('');
  const [actionError, setActionError] = useState<string>('');
  const [cancellingOrder, setCancellingOrder] = useState<StaffCustomerPartOrderDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const {
    data: orders = [],
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['staff-customer-part-orders'],
    queryFn: () => fetchCustomerPartOrders({}, accessToken),
    refetchInterval: 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
    retry: false,
  });

  const confirmMutation = useMutation({
    mutationFn: (orderId: string) => confirmCustomerPartOrder(orderId, accessToken),
    onSuccess: (updated) => {
      setActionError('');
      setActionBanner(`Đã xác nhận lịch hẹn ${updated.orderNumber}.`);
      queryClient.invalidateQueries({ queryKey: ['staff-customer-part-orders'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Không thể xác nhận lịch hẹn.');
    },
  });

  const completeMutation = useMutation({
    mutationFn: (orderId: string) => completeCustomerPartOrder(orderId, accessToken),
    onSuccess: (updated) => {
      setActionError('');
      setActionBanner(`Đã hoàn tất lịch hẹn ${updated.orderNumber}.`);
      queryClient.invalidateQueries({ queryKey: ['staff-parts-revenue'] });
      queryClient.invalidateQueries({ queryKey: ['staff-customer-part-orders'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Không thể hoàn tất lịch hẹn.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason: string }) =>
      staffCancelCustomerPartOrder(orderId, reason, accessToken),
    onSuccess: (updated) => {
      setActionError('');
      setActionBanner(`Đã huỷ lịch hẹn ${updated.orderNumber}.`);
      setCancellingOrder(null);
      setCancelReason('');
      queryClient.invalidateQueries({ queryKey: ['staff-customer-part-orders'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Không thể huỷ lịch hẹn.');
    },
  });

  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
  const confirmedCount = orders.filter((o) => o.status === 'CONFIRMED').length;
  const completedCount = orders.filter((o) => o.status === 'COMPLETED').length;

  const trimmedKw = keyword.trim().toLowerCase();
  const filteredOrders = orders.filter((o) => {
    if (statusFilter && o.status !== statusFilter) return false;
    if (typeFilter && o.orderType !== typeFilter) return false;
    if (trimmedKw) {
      const haystack = [
        o.orderNumber,
        o.partNumber,
        o.partName,
        o.contactName,
        o.contactPhone,
        o.vehicleInfo,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(trimmedKw)) return false;
    }
    return true;
  });

  const isMutating =
    confirmMutation.isPending || completeMutation.isPending || cancelMutation.isPending;
  const pagination = useClientPagination(filteredOrders, {
    resetKey: `${keyword}|${statusFilter}|${typeFilter}`,
  });

  return (
    <div className="space-y-5">
      {/* KPI tổng quan */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Tổng lịch hẹn
            </span>
            <CalendarCheck size={18} className="text-slate-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {orders.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Đơn khách hàng đã gửi</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider text-amber-700 uppercase">
              Chờ xác nhận
            </span>
            <Clock size={18} className="text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-900 tabular-nums">
            {pendingCount}
          </p>
          <p className="mt-0.5 text-xs text-amber-700">Cần thủ kho / cố vấn duyệt</p>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider text-blue-700 uppercase">
              Đã xác nhận
            </span>
            <Wrench size={18} className="text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-blue-900 tabular-nums">
            {confirmedCount}
          </p>
          <p className="mt-0.5 text-xs text-blue-700">Đang chờ khách đến lắp / nhận</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-wider text-emerald-700 uppercase">
              Đã hoàn tất
            </span>
            <CheckCircle2 size={18} className="text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-900 tabular-nums">
            {completedCount}
          </p>
          <p className="mt-0.5 text-xs text-emerald-700">Đã lắp đặt / giao phụ tùng</p>
        </div>
      </div>

      {/* Thanh tìm kiếm & bộ lọc */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[260px] flex-1">
            <Search size={15} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm mã đơn, tên khách hàng, SĐT, biển số, mã SKU..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DropdownSelect
              aria-label="Lọc theo trạng thái lịch hẹn"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StaffCustomerPartOrderStatus | '')}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="PENDING">Chờ xác nhận</option>
              <option value="CONFIRMED">Đã xác nhận</option>
              <option value="COMPLETED">Đã hoàn tất</option>
              <option value="CANCELLED">Đã huỷ</option>
            </DropdownSelect>

            <DropdownSelect
              aria-label="Lọc theo hình thức"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as StaffCustomerPartOrderType | '')}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
            >
              <option value="">Tất cả hình thức</option>
              <option value="SERVICE">Mang xe đến xưởng thay</option>
              <option value="PICKUP">Nhận tại quầy phụ tùng</option>
            </DropdownSelect>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
              Làm mới
            </button>
          </div>
        </div>

        {actionBanner && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
            <span>{actionBanner}</span>
            <button type="button" onClick={() => setActionBanner('')} aria-label="Đóng thông báo">
              <X size={14} />
            </button>
          </div>
        )}

        {actionError && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError('')} aria-label="Đóng lỗi">
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Bảng danh sách lịch hẹn */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {isLoading ? (
          <div className="p-10 text-center text-xs font-medium text-slate-500">
            Đang tải danh sách lịch hẹn lắp đặt phụ tùng...
          </div>
        ) : isError ? (
          <div className="p-10 text-center">
            <AlertTriangle size={24} className="mx-auto text-red-500" />
            <p className="mt-2 text-sm font-bold text-slate-900">Không tải được dữ liệu lịch hẹn</p>
            <p className="mt-1 text-xs text-slate-500">
              {error instanceof Error ? error.message : 'Vui lòng kiểm tra kết nối parts-service.'}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              Thử lại
            </button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center">
            <CalendarCheck size={28} className="mx-auto text-slate-300" />
            <p className="mt-3 text-sm font-bold text-slate-800">
              Chưa có lịch hẹn lắp đặt phụ tùng nào phù hợp
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Khi khách hàng đặt lịch trên Customer Portal, lịch hẹn sẽ đồng bộ về đây theo thời gian thực.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-extrabold tracking-wider text-slate-500 uppercase">
                  <th className="px-4 py-3">Mã đơn / Tạo lúc</th>
                  <th className="px-4 py-3">Khách hàng &amp; Xe</th>
                  <th className="px-4 py-3">Phụ tùng</th>
                  <th className="px-4 py-3">Hình thức &amp; Ngày hẹn</th>
                  <th className="px-4 py-3 text-right">Tổng tiền</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.pageItems.map((order) => {
                  const meta = STATUS_META[order.status] ?? {
                    label: order.status,
                    className: 'bg-slate-100 text-slate-700',
                  };
                  const canConfirm = canIssue && order.status === 'PENDING';
                  const canComplete =
                    canIssue && (order.status === 'PENDING' || order.status === 'CONFIRMED');
                  const canCancel =
                    canIssue && (order.status === 'PENDING' || order.status === 'CONFIRMED');

                  return (
                    <tr key={order.orderId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 align-top">
                        <span className="font-mono font-bold text-slate-900">{order.orderNumber}</span>
                        <div className="mt-1 text-[11px] text-slate-500">
                          {formatDateTimeVi(order.createdAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center gap-1.5 font-bold text-slate-900">
                          <UserRound size={13} className="text-slate-400" />
                          <span>{order.contactName}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-slate-600">
                          <Phone size={12} className="text-slate-400" />
                          <span className="font-mono">{order.contactPhone}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-slate-600">
                          <CarFront size={12} className="text-slate-400" />
                          <span>{order.vehicleInfo}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top max-w-[260px]">
                        <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                          {order.partNumber}
                        </span>
                        <p className="mt-1 font-semibold text-slate-900">{order.partName}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          SL: <strong className="text-slate-800">{order.quantity}</strong> · Đơn giá{' '}
                          {formatCurrencyVND(order.unitPrice)}
                        </p>
                        {order.notes && (
                          <p className="mt-1 text-[11px] text-slate-500 italic">
                            Ghi chú: {order.notes}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={
                            order.orderType === 'SERVICE'
                              ? 'inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700'
                              : 'inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700'
                          }
                        >
                          {order.orderType === 'SERVICE'
                            ? 'Mang xe đến xưởng thay'
                            : 'Nhận tại quầy phụ tùng'}
                        </span>
                        <div className="mt-1.5 font-semibold text-slate-800">
                          {order.orderType === 'SERVICE'
                            ? `Ngày hẹn: ${formatDateVi(order.appointmentDate)}`
                            : 'Nhận trực tiếp tại quầy'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top text-right font-extrabold text-slate-900 tabular-nums">
                        {formatCurrencyVND(order.totalAmount)}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                        {order.status === 'CANCELLED' && order.cancelReason && (
                          <p className="mt-1 max-w-[160px] text-[11px] text-red-600">
                            Lý do: {order.cancelReason}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top text-right">
                        {canConfirm || canComplete || canCancel ? (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {canConfirm && (
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => confirmMutation.mutate(order.orderId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                <Check size={12} /> Xác nhận
                              </button>
                            )}
                            {canComplete && (
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => completeMutation.mutate(order.orderId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 size={12} /> Hoàn tất
                              </button>
                            )}
                            {canCancel && (
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => {
                                  setCancellingOrder(order);
                                  setCancelReason('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                              >
                                <X size={12} /> Huỷ
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar
          page={pagination.page}
          pageSize={pagination.pageSize}
          total={pagination.total}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="lịch hẹn"
        />
      </div>

      {/* Modal xác nhận huỷ từ phía nhân viên */}
      {cancellingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận huỷ lịch hẹn khách hàng"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setCancellingOrder(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-slate-900">
              Huỷ lịch hẹn {cancellingOrder.orderNumber}?
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Khách hàng: <strong>{cancellingOrder.contactName}</strong> ({cancellingOrder.contactPhone})
            </p>
            <div className="mt-4">
              <label htmlFor="staff-cancel-reason" className="block text-xs font-bold text-slate-700">
                Lý do huỷ (khách hàng sẽ nhìn thấy lý do này)
              </label>
              <input
                id="staff-cancel-reason"
                type="text"
                maxLength={255}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ví dụ: Khách hẹn dời lịch / Xưởng hết khung giờ"
                className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-xs focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={cancelMutation.isPending}
                onClick={() =>
                  cancelMutation.mutate({
                    orderId: cancellingOrder.orderId,
                    reason: cancelReason,
                  })
                }
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancelMutation.isPending ? 'Đang huỷ...' : 'Xác nhận huỷ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
