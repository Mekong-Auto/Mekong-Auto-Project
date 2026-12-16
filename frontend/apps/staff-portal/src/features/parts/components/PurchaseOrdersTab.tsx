import { DropdownSelect } from '../../../shared/components/dropdown-select';
import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Factory,
  Plus,
  RefreshCw,
  Eye,
  PackageCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Truck,
  Calendar,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import type {
  PartPurchaseOrderResponseDTO,
  PartPurchaseOrderStatus,
  PartPurchaseOrderCreateRequestDTO,
  PartPurchaseOrderReceiveRequestDTO,
  PartPurchaseOrderReceiveItemRequestDTO,
} from '@mekong/types';
import {
  fetchPurchaseOrders,
  createPurchaseOrder,
  receivePurchaseOrder,
} from '../services/parts-api';
import { isValidUUID, sanitizeOptionalUUID } from '../utils/uuid';
import { DatePicker } from '../../../shared/components/date-picker';

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface PurchaseOrdersTabProps {
  initialPreFill?: {
    partNumber: string;
    quantity: number;
  } | null;
  onClearPreFill?: () => void;
}

export function PurchaseOrdersTab({ initialPreFill, onClearPreFill }: PurchaseOrdersTabProps = {}) {
  const queryClient = useQueryClient();

  // Query Params
  const [selectedStatus, setSelectedStatus] = useState<PartPurchaseOrderStatus | ''>('');
  const [page, setPage] = useState(0);
  const pageSize = 15;

  // Feedback Notification
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
  } | null>(null);

  // Dialog States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [selectedPO, setSelectedPO] = useState<PartPurchaseOrderResponseDTO | null>(null);

  // Create Form State
  const [createNotes, setCreateNotes] = useState('');
  const [createExpectedDate, setCreateExpectedDate] = useState('');
  const [createCreatedBy, setCreateCreatedBy] = useState('');
  const [createItems, setCreateItems] = useState<Array<{ partNumber: string; quantity: number }>>([
    { partNumber: '', quantity: 10 },
  ]);

  // Handle pre-fill from Reorder Suggestions
  useEffect(() => {
    if (initialPreFill && initialPreFill.partNumber) {
      setCreateItems([{ partNumber: initialPreFill.partNumber, quantity: initialPreFill.quantity }]);
      setIsCreateModalOpen(true);
      if (onClearPreFill) {
        onClearPreFill();
      }
    }
  }, [initialPreFill, onClearPreFill]);

  // Receive Form State
  const [receiveReference, setReceiveReference] = useState('');
  const [receivePerformedBy, setReceivePerformedBy] = useState('');
  const [receiveNotes, setReceiveNotes] = useState('Nhận hàng từ nhà máy OEM');
  const [receiveRequestId, setReceiveRequestId] = useState(generateUUID());
  const [receiveItems, setReceiveItems] = useState<
    Record<string, { quantity: number; unitCost: number; warehouseLocation: string }>
  >({});

  // 1. Query Purchase Orders Page
  const {
    data: poPage,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['parts', 'purchase-orders', selectedStatus, page],
    queryFn: () =>
      fetchPurchaseOrders({
        status: selectedStatus || undefined,
        page,
        size: pageSize,
        sort: 'createdAt,desc',
      }),
  });

  // 2. Mutation Create PO
  const createMutation = useMutation({
    mutationFn: (dto: PartPurchaseOrderCreateRequestDTO) => createPurchaseOrder(dto),
    onSuccess: (data) => {
      setIsCreateModalOpen(false);
      setFeedback({
        type: 'success',
        title: 'Tạo đơn OEM thành công',
        message: `Đơn đặt hàng ${data.poNumber} đã được tạo gồm ${data.totalItems} phụ tùng (Tổng ${data.totalQuantityOrdered} đơn vị).`,
      });
      // Reset form
      setCreateItems([{ partNumber: '', quantity: 10 }]);
      setCreateNotes('');
      setCreateExpectedDate('');
      queryClient.invalidateQueries({ queryKey: ['parts', 'purchase-orders'] });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        title: 'Lỗi tạo đơn OEM',
        message: err instanceof Error ? err.message : 'Không thể tạo đơn hàng.',
      });
    },
  });

  // 3. Mutation Receive PO
  const receiveMutation = useMutation({
    mutationFn: ({ poId, dto }: { poId: string; dto: PartPurchaseOrderReceiveRequestDTO }) =>
      receivePurchaseOrder(poId, dto),
    onSuccess: (res) => {
      setIsReceiveModalOpen(false);
      setReceiveRequestId(generateUUID()); // Tạo mới cho lần nhận tiếp theo
      setFeedback({
        type: 'success',
        title: 'Nhập kho hàng OEM thành công',
        message: `Đã nhập thành công ${res.totalQuantityReceivedThisTime} đơn vị phụ tùng vào kho đại lý 3S. Trạng thái đơn: ${res.orderStatus}.`,
      });
      queryClient.invalidateQueries({ queryKey: ['parts', 'purchase-orders'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'catalog'] });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        title: 'Lỗi nhận hàng OEM',
        message: err instanceof Error ? err.message : 'Không thể nhận hàng.',
      });
    },
  });

  // Mở modal nhận hàng
  const handleOpenReceive = (po: PartPurchaseOrderResponseDTO) => {
    setSelectedPO(po);
    const initialMap: Record<string, { quantity: number; unitCost: number; warehouseLocation: string }> = {};
    po.items.forEach((it) => {
      const remaining = it.quantityPending > 0 ? it.quantityPending : 0;
      initialMap[it.partNumber] = {
        quantity: remaining,
        unitCost: 0,
        warehouseLocation: 'KHO-A-01-K1',
      };
    });
    setReceiveItems(initialMap);
    if (!receiveRequestId) {
      setReceiveRequestId(generateUUID());
    }
    setIsReceiveModalOpen(true);
  };

  // Xác nhận tạo PO
  const handleConfirmCreate = () => {
    const validItems = createItems
      .filter((it) => it.partNumber.trim() && it.quantity > 0)
      .map((it) => ({
        partNumber: it.partNumber.trim(),
        quantity: Number(it.quantity),
      }));

    if (validItems.length === 0) {
      setFeedback({
        type: 'error',
        title: 'Dữ liệu không hợp lệ',
        message: 'Vui lòng nhập ít nhất một phụ tùng với mã SKU và số lượng > 0.',
      });
      return;
    }

    if (createCreatedBy.trim() && !isValidUUID(createCreatedBy)) {
      setFeedback({
        type: 'error',
        title: 'Mã người lập đơn không hợp lệ',
        message: 'Trường Người lập đơn phải là UUID 36 ký tự hợp lệ hoặc để trống.',
      });
      return;
    }

    const dto: PartPurchaseOrderCreateRequestDTO = {
      requestId: generateUUID(),
      expectedDeliveryDate: createExpectedDate ? new Date(createExpectedDate).toISOString() : undefined,
      notes: createNotes.trim() || undefined,
      createdBy: sanitizeOptionalUUID(createCreatedBy),
      items: validItems,
    };

    createMutation.mutate(dto);
  };

  // Xác nhận nhận hàng PO
  const handleConfirmReceive = () => {
    if (!selectedPO) return;

    const itemsToReceive: PartPurchaseOrderReceiveItemRequestDTO[] = [];
    let hasQuantityError = false;

    selectedPO.items.forEach((it) => {
      const conf = receiveItems[it.partNumber];
      if (conf && conf.quantity > 0) {
        if (conf.quantity > it.quantityPending) {
          hasQuantityError = true;
          return;
        }
        itemsToReceive.push({
          poItemId: it.poItemId,
          partId: it.partId,
          partNumber: it.partNumber,
          quantity: Number(conf.quantity),
          unitCost: Number(conf.unitCost) || 0,
          warehouseLocation: conf.warehouseLocation.trim() || undefined,
        });
      }
    });

    if (hasQuantityError) {
      setFeedback({
        type: 'error',
        title: 'Số lượng không hợp lệ',
        message: 'Số lượng nhận thực tế không được vượt quá số lượng còn chờ giao (Pending).',
      });
      return;
    }

    if (itemsToReceive.length === 0) {
      setFeedback({
        type: 'error',
        title: 'Chưa nhập số lượng',
        message: 'Vui lòng nhập số lượng nhận > 0 cho ít nhất một dòng phụ tùng.',
      });
      return;
    }

    if (receivePerformedBy.trim() && !isValidUUID(receivePerformedBy)) {
      setFeedback({
        type: 'error',
        title: 'Mã người nhận hàng không hợp lệ',
        message: 'Trường Người thực hiện nhận phải là UUID 36 ký tự hợp lệ hoặc để trống.',
      });
      return;
    }

    const dto: PartPurchaseOrderReceiveRequestDTO = {
      requestId: receiveRequestId,
      referenceNumber: receiveReference.trim() || undefined,
      performedBy: sanitizeOptionalUUID(receivePerformedBy),
      notes: receiveNotes.trim() || undefined,
      items: itemsToReceive,
    };

    receiveMutation.mutate({ poId: selectedPO.poId, dto });
  };

  // Helper render badge trạng thái PO
  const renderPOStatusBadge = (status: PartPurchaseOrderStatus) => {
    switch (status) {
      case 'DRAFT':
        return (
          <span
            title="Đơn hàng chưa có xác nhận từ Hãng. Vui lòng đối soát với Hãng trước khi tạo đơn mới để tránh đặt trùng linh kiện."
            className="rounded bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200 cursor-help"
          >
            Dự thảo (Draft)
          </span>
        );
      case 'ORDERED_FACTORY':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200">
            <Clock size={11} /> Đã gửi hãng OEM
          </span>
        );
      case 'IN_TRANSIT':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800 border border-blue-200">
            <Truck size={11} /> Đang vận chuyển
          </span>
        );
      case 'RECEIVED':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200">
            <CheckCircle2 size={11} /> Đã nhận đủ
          </span>
        );
      default:
        return (
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. THANH TÁC VỤ & BỘ LỌC ĐƠN OEM */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Factory size={18} className="text-red-600" />
              Quản lý Đơn đặt hàng Phụ tùng Hãng OEM (Purchase Orders)
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Đặt hàng bổ sung kho đại lý 3S từ nhà máy OEM, theo dõi tiến độ vận chuyển và nhận hàng vào kho.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Lọc theo trạng thái */}
            <DropdownSelect
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value as PartPurchaseOrderStatus | '');
                setPage(0);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-red-500 focus:outline-hidden"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="DRAFT">Dự thảo (Draft)</option>
              <option value="ORDERED_FACTORY">Đã gửi nhà máy</option>
              <option value="IN_TRANSIT">Đang vận chuyển</option>
              <option value="RECEIVED">Đã nhận hoàn tất</option>
            </DropdownSelect>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isLoading || isFetching}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={13} className={isFetching ? 'animate-spin text-red-600' : ''} />
              Đồng bộ
            </button>

            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 transition-colors"
            >
              <Plus size={15} />
              Tạo đơn OEM mới
            </button>
          </div>
        </div>
      </div>

      {/* FEEDBACK ALERT */}
      {feedback && (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 text-xs transition-all ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-blue-200 bg-blue-50 text-blue-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
          ) : feedback.type === 'error' ? (
            <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
          ) : (
            <Clock size={18} className="text-blue-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <p className="font-bold">{feedback.title}</p>
            <p className="mt-0.5 leading-relaxed">{feedback.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 text-sm"
          >
            ✕
          </button>
        </div>
      )}

      {/* 2. BẢNG DANH SÁCH ĐƠN ĐẶT HÀNG OEM */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-slate-50/70 p-4 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Danh sách đơn mua hàng OEM
          </span>
          <span className="text-[11px] text-slate-500">
            Tổng cộng: <strong>{poPage?.totalElements ?? 0}</strong> đơn
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="py-3 px-4">Mã đơn PO</th>
                <th className="py-3 px-4">Ngày tạo</th>
                <th className="py-3 px-4 text-center">Trạng thái</th>
                <th className="py-3 px-3 text-center">Ngày dự kiến</th>
                <th className="py-3 px-3 text-center">Số dòng</th>
                <th className="py-3 px-3 text-center">SL Đặt</th>
                <th className="py-3 px-3 text-center">SL Đã nhận</th>
                <th className="py-3 px-3 text-center">Còn lại</th>
                <th className="py-3 px-4">Người tạo</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    <RefreshCw size={24} className="mx-auto animate-spin text-red-600" />
                    <p className="mt-2 text-xs">Đang tải danh sách đơn OEM từ máy chủ...</p>
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-red-600 bg-red-50/20">
                    <AlertTriangle className="mx-auto size-8 text-red-600" />
                    <p className="mt-2 text-sm font-bold">Lỗi kết nối API Đơn OEM</p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                      {error instanceof Error ? error.message : 'Không thể kết nối đến máy chủ.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => refetch()}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      <RefreshCw size={13} /> Thử lại
                    </button>
                  </td>
                </tr>
              ) : poPage?.content && poPage.content.length > 0 ? (
                poPage.content.map((po) => {
                  const pendingQty = Math.max(0, po.totalQuantityOrdered - po.totalQuantityReceived);
                  const canReceive = po.orderStatus !== 'RECEIVED' && pendingQty > 0;

                  return (
                    <tr key={po.poId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{po.poNumber}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {po.createdAt ? new Date(po.createdAt).toLocaleDateString('vi-VN') : '-'}
                      </td>
                      <td className="py-3 px-4 text-center">{renderPOStatusBadge(po.orderStatus)}</td>
                      <td className="py-3 px-3 text-center text-slate-600">
                        {po.expectedDeliveryDate ? (
                          <span className="inline-flex items-center gap-1 text-[11px]">
                            <Calendar size={11} className="text-slate-400" />
                            {new Date(po.expectedDeliveryDate).toLocaleDateString('vi-VN')}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-slate-800">{po.totalItems}</td>
                      <td className="py-3 px-3 text-center font-bold text-slate-900">
                        {po.totalQuantityOrdered}
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-emerald-700">
                        {po.totalQuantityReceived}
                      </td>
                      <td
                        className={`py-3 px-3 text-center font-extrabold ${
                          pendingQty > 0 ? 'text-amber-600' : 'text-slate-400'
                        }`}
                      >
                        {pendingQty}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{po.createdBy || '-'}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPO(po);
                              setIsDetailModalOpen(true);
                            }}
                            title="Xem chi tiết đơn hàng"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye size={12} /> Chi tiết
                          </button>
                          {canReceive && (
                            <button
                              type="button"
                              onClick={() => handleOpenReceive(po)}
                              title="Nhận hàng về kho"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                            >
                              <PackageCheck size={12} /> Nhận hàng
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-500">
                    Chưa có đơn đặt hàng OEM nào được ghi nhận trong hệ thống.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        {poPage && poPage.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 p-4 text-xs text-slate-500">
            <span>
              Trang <strong>{(poPage.page ?? 0) + 1}</strong> / <strong>{poPage.totalPages}</strong> (
              {poPage.totalElements} đơn)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={poPage.first}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50"
              >
                Trang trước
              </button>
              <button
                type="button"
                disabled={poPage.last}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50"
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ==================================================================== */}
      {/* MODAL 1: TẠO ĐƠN ĐẶT HÀNG OEM (POST)                                */}
      {/* ==================================================================== */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div className="flex items-center gap-2">
                <Factory className="text-red-600" size={18} />
                <h3 className="text-sm font-bold text-slate-900">
                  Lập đơn đặt hàng phụ tùng nhà máy OEM (Purchase Order)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* Lưu ý tích hợp Hãng OEM (BE-04 BLOCKED CONTRACT LIMITATION) */}
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="font-bold">Lưu ý tích hợp Hãng OEM:</p>
                  <p className="mt-0.5 leading-relaxed">
                    Đơn hàng chưa có xác nhận từ Hãng. Vui lòng đối soát với Hãng trước khi tạo đơn mới để tránh đặt trùng linh kiện. Hãng không hỗ trợ tra cứu tham chiếu tự động; vui lòng không tạo đơn trùng lặp khi gặp sự cố mạng.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Người lập đơn (UUID - tùy chọn)</label>
                  <input
                    type="text"
                    placeholder="VD: 00000000-0000-0000-0000-000000000001 (để trống nếu không có)"
                    value={createCreatedBy}
                    onChange={(e) => setCreateCreatedBy(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs font-mono focus:border-red-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Ngày dự kiến nhận</label>
                  <DatePicker
                    value={createExpectedDate}
                    onChange={setCreateExpectedDate}
                    ariaLabel="Ngày dự kiến nhận"
                    className="mt-1"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Ghi chú đơn hàng</label>
                <input
                  type="text"
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  placeholder="Ví dụ: Bổ sung định mức an toàn quý 4..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-red-500 focus:outline-hidden"
                />
              </div>

              {/* Danh sách phụ tùng đặt */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700">
                    Danh sách phụ tùng đặt hàng ({createItems.length} dòng):
                  </label>
                  <button
                    type="button"
                    onClick={() => setCreateItems((prev) => [...prev, { partNumber: '', quantity: 10 }])}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 hover:underline"
                  >
                    <PlusCircle size={13} /> Thêm dòng
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Mã SKU Phụ tùng *</th>
                        <th className="py-2.5 px-3 text-right">Số lượng đặt *</th>
                        <th className="py-2.5 px-2 text-center w-12">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {createItems.map((item, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={item.partNumber}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCreateItems((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, partNumber: val } : it)),
                                );
                              }}
                              placeholder="Nhập mã phụ tùng (Ví dụ: OIL-5W30-SYN)..."
                              className="w-full rounded border border-slate-300 p-1.5 text-xs font-mono uppercase focus:border-red-500 focus:outline-hidden"
                              required
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) => {
                                const val = Math.max(1, Number(e.target.value));
                                setCreateItems((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, quantity: val } : it)),
                                );
                              }}
                              className="w-24 rounded border border-slate-300 p-1.5 text-right text-xs font-bold focus:border-red-500 focus:outline-hidden"
                              required
                            />
                          </td>
                          <td className="py-2 px-2 text-center">
                            {createItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setCreateItems((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-slate-400 hover:text-red-600 p-1"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmCreate}
                disabled={createMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 disabled:opacity-50"
              >
                {createMutation.isPending ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Plus size={14} />
                )}
                Xác nhận tạo đơn OEM
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: CHI TIẾT ĐƠN HÀNG OEM                                       */}
      {/* ==================================================================== */}
      {isDetailModalOpen && selectedPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div className="flex items-center gap-2">
                <Factory className="text-red-600" size={18} />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Chi tiết Đơn OEM: {selectedPO.poNumber}</h3>
                  <p className="text-[11px] text-slate-500">Mã định danh: {selectedPO.poId}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                <div>
                  <span className="text-slate-500">Trạng thái:</span>
                  <div className="mt-1">{renderPOStatusBadge(selectedPO.orderStatus)}</div>
                </div>
                <div>
                  <span className="text-slate-500">Ngày tạo:</span>
                  <p className="mt-1 font-bold text-slate-800">
                    {new Date(selectedPO.createdAt).toLocaleString('vi-VN')}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Người tạo:</span>
                  <p className="mt-1 font-bold text-slate-800">{selectedPO.createdBy || 'N/A'}</p>
                </div>
              </div>

              {selectedPO.orderStatus === 'DRAFT' && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <p className="font-bold">Lưu ý đơn hàng OEM trạng thái Dự thảo (Draft):</p>
                    <p className="mt-0.5 leading-relaxed">
                      Đơn hàng chưa có xác nhận từ Hãng. Vui lòng đối soát với Hãng trước khi tạo đơn mới để tránh đặt trùng linh kiện.
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Mã SKU</th>
                      <th className="py-2.5 px-3">Tên phụ tùng</th>
                      <th className="py-2.5 px-3 text-center">Đã đặt</th>
                      <th className="py-2.5 px-3 text-center">Đã nhận</th>
                      <th className="py-2.5 px-3 text-center">Còn chờ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedPO.items.map((it) => (
                      <tr key={it.poItemId}>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{it.partNumber}</td>
                        <td className="py-2.5 px-3 text-slate-700">{it.partName || '-'}</td>
                        <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                          {it.quantityOrdered}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold text-emerald-700">
                          {it.quantityReceived}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-center font-extrabold ${
                            it.quantityPending > 0 ? 'text-amber-600' : 'text-slate-400'
                          }`}
                        >
                          {it.quantityPending}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: NHẬN HÀNG TỪ ĐƠN OEM (POST RECEIVE)                          */}
      {/* ==================================================================== */}
      {isReceiveModalOpen && selectedPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
              <div className="flex items-center gap-2">
                <PackageCheck className="text-emerald-600" size={18} />
                <h3 className="text-sm font-bold text-slate-900">
                  Nhận hàng từ nhà máy OEM về kho (Đơn: {selectedPO.poNumber})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReceiveModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {/* Idempotency UUID info */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Mã Request ID (Idempotency):</span>
                  <button
                    type="button"
                    onClick={() => setReceiveRequestId(generateUUID())}
                    className="text-[11px] text-red-600 hover:underline inline-flex items-center gap-1"
                  >
                    <RefreshCw size={10} /> Tạo mã mới
                  </button>
                </div>
                <code className="mt-1 block font-mono text-[11px] text-slate-800 bg-white p-1.5 rounded border border-slate-200 select-all">
                  {receiveRequestId}
                </code>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Số Hóa đơn / Vận đơn</label>
                  <input
                    type="text"
                    value={receiveReference}
                    onChange={(e) => setReceiveReference(e.target.value)}
                    placeholder="VD: BL-202611-998..."
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-emerald-600 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Người thực hiện nhận (UUID - tùy chọn)</label>
                  <input
                    type="text"
                    placeholder="VD: 00000000-0000-0000-0000-000000000001 (để trống nếu không có)"
                    value={receivePerformedBy}
                    onChange={(e) => setReceivePerformedBy(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs font-mono focus:border-emerald-600 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Ghi chú nhận hàng</label>
                <input
                  type="text"
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-emerald-600 focus:outline-hidden"
                />
              </div>

              {/* Bảng nhập chi tiết từng phụ tùng */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Danh sách phụ tùng nhận lần này:
                </label>
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3">Mã SKU</th>
                        <th className="py-2.5 px-2 text-center">Đang chờ</th>
                        <th className="py-2.5 px-3 text-right">SL Nhận *</th>
                        <th className="py-2.5 px-3 text-right">Đơn giá vốn *</th>
                        <th className="py-2.5 px-3">Vị trí kho</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedPO.items.map((it) => {
                        const conf = receiveItems[it.partNumber] || {
                          quantity: 0,
                          unitCost: 0,
                          warehouseLocation: 'KHO-A-01-K1',
                        };
                        const isExceeded = conf.quantity > it.quantityPending;

                        return (
                          <tr key={it.poItemId} className={isExceeded ? 'bg-red-50/40' : ''}>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{it.partNumber}</td>
                            <td className="py-2.5 px-2 text-center font-extrabold text-amber-600">
                              {it.quantityPending}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <input
                                type="number"
                                min={0}
                                max={it.quantityPending}
                                value={conf.quantity}
                                onChange={(e) => {
                                  const val = Math.max(0, Number(e.target.value));
                                  setReceiveItems((prev) => ({
                                    ...prev,
                                    [it.partNumber]: { ...conf, quantity: val },
                                  }));
                                }}
                                className={`w-20 rounded border p-1 text-right text-xs font-bold focus:outline-hidden ${
                                  isExceeded
                                    ? 'border-red-500 text-red-600 bg-red-50'
                                    : 'border-slate-300 focus:border-emerald-600'
                                }`}
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <input
                                type="number"
                                min={0}
                                step="1000"
                                value={conf.unitCost || ''}
                                onChange={(e) => {
                                  const val = Math.max(0, Number(e.target.value));
                                  setReceiveItems((prev) => ({
                                    ...prev,
                                    [it.partNumber]: { ...conf, unitCost: val },
                                  }));
                                }}
                                placeholder="Giá vốn"
                                className="w-28 rounded border border-slate-300 p-1 text-right text-xs focus:border-emerald-600 focus:outline-hidden"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="text"
                                value={conf.warehouseLocation}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setReceiveItems((prev) => ({
                                    ...prev,
                                    [it.partNumber]: { ...conf, warehouseLocation: val },
                                  }));
                                }}
                                className="w-28 rounded border border-slate-300 p-1 text-xs focus:border-emerald-600 focus:outline-hidden"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => setIsReceiveModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmReceive}
                disabled={receiveMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
              >
                {receiveMutation.isPending ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <PackageCheck size={14} />
                )}
                Xác nhận nhận hàng về kho
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
