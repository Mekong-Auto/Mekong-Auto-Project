import { DropdownSelect } from '../../../shared/components/dropdown-select';
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Layers,
  Search,
  Plus,
  RefreshCw,
  Eye,
  PackageCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Truck,
  Boxes,
  Calendar,
  X,
  PlusCircle,
  Trash2,
  Check,
  ShieldCheck,
  Unlock,
  Wrench,
  Info,
} from 'lucide-react';
import type {
  PartBackorderResponseDTO,
  PartPurchaseOrderStatus,
  PartBackorderCreateRequestDTO,
  PartBackorderReceiveRequestDTO,
  PartBackorderReceiveItemRequestDTO,
  PartBackorderHoldReleaseRequestDTO,
} from '@mekong/types';
import {
  fetchAllBackorders,
  fetchJobCardBackorders,
  createJobCardBackorder,
  receiveBackorder,
  releaseBackorderHold,
} from '../services/parts-api';
import { isValidUUID, sanitizeOptionalUUID } from '../utils/uuid';
import { DatePicker } from '../../../shared/components/date-picker';
import { PaginationBar, useClientPagination } from '../../../shared/components/pagination';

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

export function BackordersTab() {
  const queryClient = useQueryClient();

  // Search & Filter
  const [selectedStatus, setSelectedStatus] = useState<PartPurchaseOrderStatus | ''>('');
  const [searchJobCardInput, setSearchJobCardInput] = useState('');
  const [filterJobCardId, setFilterJobCardId] = useState<string | null>(null);

  // Feedback Notification
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
  } | null>(null);

  // Modal States
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isReceiveModalOpen, setIsReceiveModalOpen] = useState(false);
  const [isReleaseHoldModalOpen, setIsReleaseHoldModalOpen] = useState(false);
  const [selectedBackorder, setSelectedBackorder] = useState<PartBackorderResponseDTO | null>(null);

  // Create Form State
  const [createJobCardId, setCreateJobCardId] = useState('');
  const [createNotes, setCreateNotes] = useState('');
  const [createExpectedDate, setCreateExpectedDate] = useState('');
  const [createCreatedBy, setCreateCreatedBy] = useState('');
  const [createItems, setCreateItems] = useState<Array<{ partNumber: string; quantity: number }>>([
    { partNumber: '', quantity: 2 },
  ]);

  // Receive Form State
  const [receiveReference, setReceiveReference] = useState('');
  const [receivePerformedBy, setReceivePerformedBy] = useState('');
  const [receiveNotes, setReceiveNotes] = useState('Nhận hàng đặt bù Backorder & kích hoạt Auto-Hold');
  const [receiveRequestId, setReceiveRequestId] = useState(generateUUID());
  const [receiveItems, setReceiveItems] = useState<
    Record<string, { quantity: number; unitCost: number; warehouseLocation: string }>
  >({});

  // Release Hold Form State
  const [releaseHoldJobCardId, setReleaseHoldJobCardId] = useState('');
  const [releaseHoldPartId, setReleaseHoldPartId] = useState('');
  const [releaseHoldQuantity, setReleaseHoldQuantity] = useState<number>(1);
  const [releaseHoldReason, setReleaseHoldReason] = useState('Khách hàng hủy dịch vụ / Giảm nhu cầu');
  const [releaseHoldNotes, setReleaseHoldNotes] = useState('');
  const [releaseHoldRequestId, setReleaseHoldRequestId] = useState(generateUUID());

  // 1. Query Backorders List
  const {
    data: backordersList = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['parts', 'backorders', selectedStatus, filterJobCardId],
    queryFn: async () => {
      if (filterJobCardId) {
        return fetchJobCardBackorders(filterJobCardId);
      }
      return fetchAllBackorders(selectedStatus || undefined);
    },
  });

  // 2. Mutation Create Backorder
  const createMutation = useMutation({
    mutationFn: ({ jobCardId, dto }: { jobCardId: string; dto: PartBackorderCreateRequestDTO }) =>
      createJobCardBackorder(jobCardId, dto),
    onSuccess: (data) => {
      setIsCreateModalOpen(false);
      setFeedback({
        type: 'success',
        title: 'Tạo đơn đặt bù Backorder thành công',
        message: `Đơn ${data.poNumber} đã được liên kết với Job Card ${data.targetJobCardId || createJobCardId} gồm ${data.totalItems} phụ tùng.`,
      });
      // Reset form
      setCreateJobCardId('');
      setCreateItems([{ partNumber: '', quantity: 2 }]);
      setCreateNotes('');
      setCreateExpectedDate('');
      queryClient.invalidateQueries({ queryKey: ['parts', 'backorders'] });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        title: 'Lỗi tạo đơn đặt bù Backorder',
        message: err instanceof Error ? err.message : 'Không thể tạo đơn hàng bù.',
      });
    },
  });

  // 3. Mutation Receive Backorder (Auto-Hold triggered by backend)
  const receiveMutation = useMutation({
    mutationFn: ({ poId, dto }: { poId: string; dto: PartBackorderReceiveRequestDTO }) =>
      receiveBackorder(poId, dto),
    onSuccess: (res) => {
      setIsReceiveModalOpen(false);
      setReceiveRequestId(generateUUID());
      setFeedback({
        type: 'success',
        title: 'Nhận hàng Backorder & Auto-Hold thành công',
        message: `Đã nhập kho ${res.totalQuantityReceivedThisTime} linh kiện cho đơn ${res.poNumber}. Cơ chế Auto-Hold đã tự động giữ hàng cho Job Card đích: ${res.targetJobCardId || 'N/A'}.`,
      });
      queryClient.invalidateQueries({ queryKey: ['parts', 'backorders'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'catalog'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'outbound'] });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        title: 'Lỗi nhận hàng Backorder',
        message: err instanceof Error ? err.message : 'Không thể nhận hàng.',
      });
    },
  });

  // 4. Mutation Release Backorder Hold
  const releaseHoldMutation = useMutation({
    mutationFn: ({ jobCardId, dto }: { jobCardId: string; dto: PartBackorderHoldReleaseRequestDTO }) =>
      releaseBackorderHold(jobCardId, dto),
    onSuccess: (res) => {
      setIsReleaseHoldModalOpen(false);
      setReleaseHoldRequestId(generateUUID());
      setFeedback({
        type: 'success',
        title: 'Giải phóng hàng giữ Auto-Hold thành công',
        message: `Đã giải phóng tổng cộng ${res.totalQuantityReleased} đơn vị phụ tùng của Job Card ${res.jobCardId} về kho khả dụng chung.`,
      });
      queryClient.invalidateQueries({ queryKey: ['parts', 'backorders'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'catalog'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'outbound'] });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        title: 'Lỗi giải phóng giữ hàng',
        message: err instanceof Error ? err.message : 'Không thể giải phóng giữ hàng Auto-Hold.',
      });
    },
  });

  // Handler mở modal nhận hàng Backorder
  const handleOpenReceive = (bo: PartBackorderResponseDTO) => {
    setSelectedBackorder(bo);
    const initialMap: Record<string, { quantity: number; unitCost: number; warehouseLocation: string }> = {};
    bo.items.forEach((it) => {
      const remaining = it.quantityPending > 0 ? it.quantityPending : 0;
      initialMap[it.partNumber] = {
        quantity: remaining,
        unitCost: 0,
        warehouseLocation: 'KHO-BACKORDER-A',
      };
    });
    setReceiveItems(initialMap);
    if (!receiveRequestId) {
      setReceiveRequestId(generateUUID());
    }
    setIsReceiveModalOpen(true);
  };

  // Handler mở modal giải phóng giữ hàng Auto-Hold
  const handleOpenReleaseHold = (bo?: PartBackorderResponseDTO) => {
    if (bo && bo.targetJobCardId) {
      setReleaseHoldJobCardId(bo.targetJobCardId);
      if (bo.items.length > 0) {
        setReleaseHoldPartId(sanitizeOptionalUUID(bo.items[0].partId) ?? '');
      }
    } else {
      setReleaseHoldJobCardId('');
      setReleaseHoldPartId('');
    }
    setReleaseHoldQuantity(1);
    setReleaseHoldRequestId(generateUUID());
    setIsReleaseHoldModalOpen(true);
  };

  // Handler xác nhận tạo đơn Backorder
  const handleConfirmCreate = () => {
    const trimmedJobCardId = createJobCardId.trim();
    if (!trimmedJobCardId || !isValidUUID(trimmedJobCardId)) {
      setFeedback({
        type: 'error',
        title: 'Mã Job Card không hợp lệ',
        message: 'Vui lòng nhập mã UUID 36 ký tự hợp lệ của Lệnh sửa chữa (Job Card) cần đặt hàng bù.',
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

    const validItems = createItems
      .filter((it) => it.partNumber.trim() && it.quantity > 0)
      .map((it) => ({
        partNumber: it.partNumber.trim(),
        quantity: Number(it.quantity),
      }));

    if (validItems.length === 0) {
      setFeedback({
        type: 'error',
        title: 'Dữ liệu phụ tùng không hợp lệ',
        message: 'Vui lòng nhập ít nhất một phụ tùng với mã SKU và số lượng > 0.',
      });
      return;
    }

    const dto: PartBackorderCreateRequestDTO = {
      requestId: generateUUID(),
      expectedDeliveryDate: createExpectedDate ? new Date(createExpectedDate).toISOString() : undefined,
      notes: createNotes.trim() || undefined,
      createdBy: sanitizeOptionalUUID(createCreatedBy),
      items: validItems,
    };

    createMutation.mutate({ jobCardId: trimmedJobCardId, dto });
  };

  // Handler xác nhận nhận hàng Backorder
  const handleConfirmReceive = () => {
    if (!selectedBackorder) return;

    const itemsToReceive: PartBackorderReceiveItemRequestDTO[] = [];
    let hasQuantityError = false;

    selectedBackorder.items.forEach((it) => {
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
        message: 'Trường Người thực hiện nhận hàng phải là UUID 36 ký tự hợp lệ hoặc để trống.',
      });
      return;
    }

    const dto: PartBackorderReceiveRequestDTO = {
      requestId: receiveRequestId,
      referenceNumber: receiveReference.trim() || undefined,
      performedBy: sanitizeOptionalUUID(receivePerformedBy),
      notes: receiveNotes.trim() || undefined,
      items: itemsToReceive,
    };

    receiveMutation.mutate({ poId: selectedBackorder.poId, dto });
  };

  // Handler xác nhận giải phóng Auto-Hold
  const handleConfirmReleaseHold = () => {
    const trimmedJobCardId = releaseHoldJobCardId.trim();
    if (!trimmedJobCardId || !isValidUUID(trimmedJobCardId)) {
      setFeedback({
        type: 'error',
        title: 'Job Card UUID không hợp lệ',
        message: 'Vui lòng nhập Job Card UUID 36 ký tự hợp lệ cần giải phóng hàng Auto-Hold.',
      });
      return;
    }

    if (releaseHoldPartId.trim() && !isValidUUID(releaseHoldPartId)) {
      setFeedback({
        type: 'error',
        title: 'Mã phụ tùng không hợp lệ',
        message: 'Mã UUID Phụ tùng phải đúng định dạng UUID 36 ký tự hoặc để trống.',
      });
      return;
    }

    const dto: PartBackorderHoldReleaseRequestDTO = {
      requestId: releaseHoldRequestId,
      partId: sanitizeOptionalUUID(releaseHoldPartId),
      quantity: releaseHoldQuantity > 0 ? releaseHoldQuantity : undefined,
      reason: releaseHoldReason.trim() || undefined,
      notes: releaseHoldNotes.trim() || undefined,
    };

    releaseHoldMutation.mutate({ jobCardId: trimmedJobCardId, dto });
  };

  // Helper render badge trạng thái Backorder
  const renderBackorderStatusBadge = (status: PartPurchaseOrderStatus) => {
    switch (status) {
      case 'DRAFT':
        return (
          <span className="rounded bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200">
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

  // KPI Calculations
  const totalOrders = backordersList.length;
  const inTransitCount = backordersList.filter((b) => b.orderStatus === 'IN_TRANSIT').length;
  const orderedCount = backordersList.filter((b) => b.orderStatus === 'ORDERED_FACTORY').length;
  const receivedCount = backordersList.filter((b) => b.orderStatus === 'RECEIVED').length;
  const totalUnitsPending = backordersList.reduce((acc, b) => {
    const pendingInOrder = b.items?.reduce((s, it) => s + (it.quantityPending || 0), 0) || 0;
    return acc + pendingInOrder;
  }, 0);
  const pagination = useClientPagination(backordersList, {
    resetKey: `${selectedStatus}|${filterJobCardId ?? ''}`,
  });

  return (
    <div className="space-y-6">
      {/* 1. AUTO-HOLD EXPLANATION BANNER */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 leading-relaxed">
            <span className="font-bold">Cơ chế Auto-Hold tự động:</span> Khi Lệnh sửa chữa (Job Card) xưởng thiếu linh kiện, hệ thống tạo đơn đặt hàng bù Backorder gửi hãng OEM. Khi hàng về kho, phụ tùng được <span className="font-semibold underline">tự động giữ chặt (Auto-Hold)</span> cho đúng Job Card đó, ngăn chặn thất thoát hoặc bán lẻ sang Job Card khác. Nếu khách hủy sửa chữa, Quản trị viên có thể <span className="font-semibold underline">Giải phóng giữ hàng (Release Hold)</span> để hoàn kho khả dụng.
          </div>
        </div>
      </div>

      {/* 2. KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Tổng đơn Backorder</span>
            <Layers size={16} className="text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{totalOrders}</div>
          <div className="mt-1 text-[11px] text-slate-500">Đơn đặt hàng bù xưởng</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Đang chờ giao từ hãng</span>
            <Clock size={16} className="text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600">{orderedCount + inTransitCount}</div>
          <div className="mt-1 text-[11px] text-slate-500">{inTransitCount} đơn đang trên đường</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Linh kiện đang chờ (Pending)</span>
            <Boxes size={16} className="text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-600">{totalUnitsPending}</div>
          <div className="mt-1 text-[11px] text-slate-500">Số lượng linh kiện thiếu</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Đã nhận hoàn tất</span>
            <CheckCircle2 size={16} className="text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">{receivedCount}</div>
          <div className="mt-1 text-[11px] text-slate-500">Đã kích hoạt Auto-Hold</div>
        </div>
      </div>

      {/* 3. THANH TÁC VỤ & BỘ LỌC */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers size={18} className="text-red-600" />
              Quản lý Đơn đặt hàng bù Backorder & Auto-Hold
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Đặt hàng bù nhà máy OEM theo từng Lệnh sửa chữa, tiếp nhận hàng về và quản lý trạng thái giữ hàng tự động.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Lọc theo Job Card ID */}
            <div className="relative">
              <input
                type="text"
                placeholder="Lọc theo Job Card UUID..."
                value={searchJobCardInput}
                onChange={(e) => setSearchJobCardInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setFilterJobCardId(searchJobCardInput.trim() || null);
                  }
                }}
                className="w-56 rounded-lg border border-slate-200 bg-white px-3 py-2 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-hidden"
              />
              {searchJobCardInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchJobCardInput('');
                    setFilterJobCardId(null);
                  }}
                  className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Lọc theo trạng thái */}
            <DropdownSelect
              value={selectedStatus}
              disabled={Boolean(filterJobCardId)}
              onChange={(e) => setSelectedStatus(e.target.value as PartPurchaseOrderStatus | '')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-red-500 focus:outline-hidden disabled:opacity-50"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="DRAFT">Dự thảo (Draft)</option>
              <option value="ORDERED_FACTORY">Đã gửi nhà máy</option>
              <option value="IN_TRANSIT">Đang vận chuyển</option>
              <option value="RECEIVED">Đã nhận hoàn tất</option>
            </DropdownSelect>

            <button
              type="button"
              onClick={() => {
                if (searchJobCardInput.trim()) {
                  setFilterJobCardId(searchJobCardInput.trim());
                } else {
                  setFilterJobCardId(null);
                  refetch();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Search size={13} />
              Tìm kiếm
            </button>

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isLoading || isFetching}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={13} className={isFetching ? 'animate-spin text-red-600' : ''} />
              Đồng bộ
            </button>

            {/* Nút giải phóng Auto-Hold */}
            <button
              type="button"
              onClick={() => handleOpenReleaseHold()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 transition-colors"
            >
              <Unlock size={14} />
              Giải phóng Auto-Hold
            </button>

            {/* Nút tạo đơn Backorder mới */}
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 transition-colors"
            >
              <Plus size={15} />
              Tạo đơn Backorder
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
          {feedback.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />}
          {feedback.type === 'error' && <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />}
          {feedback.type === 'info' && <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />}
          <div className="flex-1">
            <h4 className="font-bold">{feedback.title}</h4>
            <p className="mt-0.5">{feedback.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* 4. BẢNG DANH SÁCH ĐƠN BACKORDER */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              Danh sách Đơn Backorder ({backordersList.length} đơn)
            </span>
            {filterJobCardId && (
              <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700 border border-indigo-200">
                Đang lọc Job Card: {filterJobCardId}
              </span>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-500">
            <RefreshCw className="h-8 w-8 animate-spin text-red-600" />
            <p className="mt-3 text-xs font-semibold">Đang tải danh sách đơn hàng bù từ Backend...</p>
          </div>
        ) : isError ? (
          <div className="p-8 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
            <h4 className="mt-2 text-sm font-bold text-slate-900">Không thể kết nối Backend Parts Service</h4>
            <p className="mt-1 text-xs text-slate-500">
              {error instanceof Error ? error.message : 'Vui lòng kiểm tra lại dịch vụ Backend port 8085.'}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
            >
              Thử lại
            </button>
          </div>
        ) : backordersList.length === 0 ? (
          <div className="p-12 text-center">
            <Boxes className="mx-auto h-12 w-12 text-slate-300" />
            <h4 className="mt-3 text-sm font-bold text-slate-700">Chưa có đơn hàng bù Backorder nào</h4>
            <p className="mt-1 text-xs text-slate-400">
              {filterJobCardId
                ? `Job Card ${filterJobCardId} hiện chưa có đơn Backorder nào.`
                : 'Bấm "Tạo đơn Backorder" để tạo đơn đặt hàng bù linh kiện gửi nhà máy OEM.'}
            </p>
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700"
            >
              <Plus size={14} />
              Tạo đơn Backorder ngay
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600">
                  <th className="px-4 py-3">Mã đơn Backorder</th>
                  <th className="px-4 py-3">Job Card liên kết</th>
                  <th className="px-4 py-3">Ngày tạo</th>
                  <th className="px-4 py-3">Dự kiến giao</th>
                  <th className="px-4 py-3 text-center">Tổng SKU</th>
                  <th className="px-4 py-3 text-center">Đã đặt</th>
                  <th className="px-4 py-3 text-center">Đã nhận kho</th>
                  <th className="px-4 py-3 text-center">Còn chờ (Pending)</th>
                  <th className="px-4 py-3 text-center">Cơ chế Auto-Hold</th>
                  <th className="px-4 py-3">Trạng thái đơn</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {pagination.pageItems.map((bo) => {
                  const pendingTotal = bo.items?.reduce((s, it) => s + (it.quantityPending || 0), 0) || 0;
                  const isReceived = bo.orderStatus === 'RECEIVED';

                  return (
                    <tr key={bo.poId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-slate-900">{bo.poNumber}</span>
                        <div className="text-[10px] text-slate-400 font-mono truncate max-w-[120px]">{bo.poId}</div>
                      </td>
                      <td className="px-4 py-3">
                        {bo.targetJobCardId ? (
                          <div className="flex items-center gap-1 font-mono text-[11px] text-indigo-700 font-bold">
                            <Wrench size={12} className="text-indigo-500" />
                            {bo.targetJobCardId.substring(0, 18)}...
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Không gắn Job Card</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {new Date(bo.createdAt).toLocaleDateString('vi-VN')}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {bo.expectedDeliveryDate ? (
                          <span className="inline-flex items-center gap-1 text-[11px]">
                            <Calendar size={11} className="text-slate-400" />
                            {new Date(bo.expectedDeliveryDate).toLocaleDateString('vi-VN')}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Chưa xác định</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-slate-800">{bo.totalItems || bo.items?.length || 0}</td>
                      <td className="px-4 py-3 text-center font-bold text-slate-800">{bo.totalQuantityOrdered}</td>
                      <td className="px-4 py-3 text-center font-bold text-emerald-700">{bo.totalQuantityReceived}</td>
                      <td className="px-4 py-3 text-center font-bold">
                        <span className={pendingTotal > 0 ? 'text-amber-600 font-bold' : 'text-slate-400'}>
                          {pendingTotal}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {bo.targetJobCardId ? (
                          <span className="inline-flex items-center gap-1 rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-bold text-indigo-700" title="Đơn được cấu hình tự động giữ hàng (Auto-Hold) cho Job Card khi nhận kho">
                            <ShieldCheck size={11} /> Gắn Job Card (Auto-Hold)
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Không gắn Auto-Hold</span>
                        )}
                      </td>
                      <td className="px-4 py-3">{renderBackorderStatusBadge(bo.orderStatus)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBackorder(bo);
                              setIsDetailModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            title="Xem chi tiết đơn Backorder"
                          >
                            <Eye size={12} />
                            Chi tiết
                          </button>

                          {!isReceived && (
                            <button
                              type="button"
                              onClick={() => handleOpenReceive(bo)}
                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 shadow-2xs"
                              title="Nhận hàng vào kho & Auto-Hold"
                            >
                              <PackageCheck size={12} />
                              Nhận hàng
                            </button>
                          )}

                          {bo.targetJobCardId && (
                            <button
                              type="button"
                              onClick={() => handleOpenReleaseHold(bo)}
                              className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                              title="Giải phóng hàng Auto-Hold của Job Card"
                            >
                              <Unlock size={11} />
                              Hủy giữ
                            </button>
                          )}
                        </div>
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
          itemLabel="đơn"
        />
      </div>

      {/* ==================================================================== */}
      {/* 5. MODAL: TẠO ĐƠN BACKORDER CHO JOB CARD (Checklist item 32)         */}
      {/* ==================================================================== */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-red-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Tạo đơn đặt hàng bù Backorder gắn Lệnh sửa chữa (Job Card)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-900">
                <span className="font-bold">Quy trình Backorder:</span> Đơn đặt hàng bù này được gắn chặt với Job Card xưởng. Khi phụ tùng được nhận về kho, hệ thống tự động kích hoạt <span className="font-semibold underline">Auto-Hold</span> để dành riêng cho xe của khách hàng.
              </div>

              {/* Job Card ID input */}
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Mã Lệnh sửa chữa (Job Card UUID) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: 00000000-0000-0000-0000-000000000001"
                  value={createJobCardId}
                  onChange={(e) => setCreateJobCardId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-hidden"
                />
              </div>

              {/* Thông tin chung */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Ngày dự kiến nhận hàng</label>
                  <DatePicker
                    value={createExpectedDate}
                    onChange={setCreateExpectedDate}
                    ariaLabel="Ngày dự kiến nhận hàng"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Người lập đơn (UUID - tùy chọn)</label>
                  <input
                    type="text"
                    placeholder="VD: 00000000-0000-0000-0000-000000000001 (để trống nếu không có)"
                    value={createCreatedBy}
                    onChange={(e) => setCreateCreatedBy(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-700 focus:border-red-500 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Ghi chú */}
              <div>
                <label className="block text-xs font-bold text-slate-700">Ghi chú nghiệp vụ / Lý do đặt bù</label>
                <textarea
                  rows={2}
                  placeholder="Ví dụ: Thiếu phụ tùng khi đại tu động cơ theo Job Card #JC-001..."
                  value={createNotes}
                  onChange={(e) => setCreateNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-red-500 focus:outline-hidden"
                />
              </div>

              {/* Danh sách phụ tùng đặt bù */}
              <div className="pt-2">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                  <span className="text-xs font-bold text-slate-900">Danh sách phụ tùng cần đặt bù</span>
                  <button
                    type="button"
                    onClick={() => setCreateItems([...createItems, { partNumber: '', quantity: 1 }])}
                    className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-700"
                  >
                    <PlusCircle size={14} />
                    Thêm dòng linh kiện
                  </button>
                </div>

                <div className="mt-3 space-y-2">
                  {createItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <div className="flex-1">
                        <input
                          type="text"
                          placeholder="Mã SKU phụ tùng (vd: MK-BRK-001)"
                          value={item.partNumber}
                          onChange={(e) => {
                            const next = [...createItems];
                            next[idx].partNumber = e.target.value.toUpperCase();
                            setCreateItems(next);
                          }}
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-red-500 focus:outline-hidden"
                        />
                      </div>
                      <div className="w-28">
                        <input
                          type="number"
                          min={1}
                          placeholder="SL đặt"
                          value={item.quantity}
                          onChange={(e) => {
                            const next = [...createItems];
                            next[idx].quantity = Math.max(1, parseInt(e.target.value, 10) || 1);
                            setCreateItems(next);
                          }}
                          className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-900 text-center focus:border-red-500 focus:outline-hidden"
                        />
                      </div>
                      {createItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setCreateItems(createItems.filter((_, i) => i !== idx))}
                          className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Check size={14} />
                )}
                Tạo đơn Backorder
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 6. MODAL: CHI TIẾT BACKORDER & AUTO-HOLD (Checklist items 31, 34)    */}
      {/* ==================================================================== */}
      {isDetailModalOpen && selectedBackorder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-base font-bold text-slate-900">
                    {selectedBackorder.poNumber}
                  </span>
                  {renderBackorderStatusBadge(selectedBackorder.orderStatus)}
                </div>
                <p className="text-xs text-slate-500 font-mono mt-0.5">PO ID: {selectedBackorder.poId}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Thông tin Job Card liên kết & Auto-Hold */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-indigo-700 uppercase tracking-wide">
                      Job Card Đích (Mục tiêu Auto-Hold)
                    </span>
                    <div className="mt-1 font-mono text-xs font-bold text-slate-900">
                      {selectedBackorder.targetJobCardId || 'Không liên kết Job Card cụ thể'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-[11px] font-bold text-indigo-800">
                    <ShieldCheck size={13} />
                    Auto-Hold Kích hoạt
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-indigo-900">
                  Khi thủ kho tiếp nhận các dòng phụ tùng bên dưới, hệ thống sẽ tự động gán thẳng số lượng vào hàng giữ (Backorder Hold) cho Job Card này.
                </p>
              </div>

              {/* Thông tin đặt hàng */}
              <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-slate-500">Ngày tạo đơn:</span>
                  <p className="font-bold text-slate-800">
                    {new Date(selectedBackorder.createdAt).toLocaleString('vi-VN')}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Dự kiến nhận hàng:</span>
                  <p className="font-bold text-slate-800">
                    {selectedBackorder.expectedDeliveryDate
                      ? new Date(selectedBackorder.expectedDeliveryDate).toLocaleDateString('vi-VN')
                      : 'Chưa xác định'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Người tạo:</span>
                  <p className="font-bold text-slate-800">{selectedBackorder.createdBy || 'Hệ thống'}</p>
                </div>
              </div>

              {/* Bảng chi tiết phụ tùng */}
              <div>
                <h4 className="text-xs font-bold text-slate-900 mb-2">
                  Danh sách phụ tùng chi tiết ({selectedBackorder.items?.length || 0} mục)
                </h4>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600">
                        <th className="px-3 py-2">Mã SKU</th>
                        <th className="px-3 py-2">Tên phụ tùng</th>
                        <th className="px-3 py-2 text-center">Đã đặt</th>
                        <th className="px-3 py-2 text-center">Đã nhận</th>
                        <th className="px-3 py-2 text-center">Còn chờ (Pending)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedBackorder.items?.map((it) => (
                        <tr key={it.poItemId} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono font-bold text-slate-800">{it.partNumber}</td>
                          <td className="px-3 py-2 text-slate-700">{it.partName || 'Linh kiện chính hãng'}</td>
                          <td className="px-3 py-2 text-center font-bold text-slate-800">{it.quantityOrdered}</td>
                          <td className="px-3 py-2 text-center font-bold text-emerald-700">{it.quantityReceived}</td>
                          <td className="px-3 py-2 text-center font-bold">
                            <span className={it.quantityPending > 0 ? 'text-amber-600' : 'text-slate-400'}>
                              {it.quantityPending}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
              <div>
                {selectedBackorder.targetJobCardId && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDetailModalOpen(false);
                      handleOpenReleaseHold(selectedBackorder);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:text-amber-800"
                  >
                    <Unlock size={13} />
                    Giải phóng giữ hàng (Release Hold) cho Job Card này
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {selectedBackorder.orderStatus !== 'RECEIVED' && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDetailModalOpen(false);
                      handleOpenReceive(selectedBackorder);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <PackageCheck size={14} />
                    Tiến hành nhận hàng
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 7. MODAL: NHẬN HÀNG BACKORDER (Checklist item 33)                     */}
      {/* ==================================================================== */}
      {isReceiveModalOpen && selectedBackorder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <PackageCheck className="h-5 w-5 text-emerald-600" />
                  Nhận hàng Backorder & Auto-Hold vào kho: {selectedBackorder.poNumber}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 font-mono">
                  Job Card thụ hưởng: {selectedBackorder.targetJobCardId || 'N/A'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReceiveModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <span className="font-bold">Lưu ý nhập kho Backorder:</span> Số lượng thực nhận sẽ được cộng vào kho thực tế, đồng thời lập tức kích hoạt bản ghi <span className="font-semibold underline">Auto-Hold</span> để bảo vệ linh kiện cho Job Card đích.
              </div>

              {/* Thông tin biên bản nhận */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Số chứng từ giao nhận OEM / Vận đơn</label>
                  <input
                    type="text"
                    placeholder="Ví dụ: OEM-DELIVERY-2026-009"
                    value={receiveReference}
                    onChange={(e) => setReceiveReference(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-red-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Người thực hiện nhận hàng (UUID - tùy chọn)</label>
                  <input
                    type="text"
                    placeholder="VD: 00000000-0000-0000-0000-000000000001 (để trống nếu không có)"
                    value={receivePerformedBy}
                    onChange={(e) => setReceivePerformedBy(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:border-red-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Ghi chú nhận hàng</label>
                <input
                  type="text"
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-red-500 focus:outline-hidden"
                />
              </div>

              {/* Bảng nhập số lượng từng dòng */}
              <div className="pt-2">
                <h4 className="text-xs font-bold text-slate-900 mb-2">
                  Chi tiết phụ tùng nhận hàng (Hỗ trợ nhận từng phần / toàn bộ)
                </h4>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600">
                        <th className="px-3 py-2">Mã SKU</th>
                        <th className="px-3 py-2 text-center">Đã đặt</th>
                        <th className="px-3 py-2 text-center">Còn chờ</th>
                        <th className="px-3 py-2 w-28 text-center">SL nhận lần này</th>
                        <th className="px-3 py-2 w-32 text-center">Đơn giá nhập (VND)</th>
                        <th className="px-3 py-2 text-center">Vị trí kệ kho</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {selectedBackorder.items?.map((it) => {
                        const conf = receiveItems[it.partNumber] || {
                          quantity: 0,
                          unitCost: 0,
                          warehouseLocation: 'KHO-BACKORDER-A',
                        };

                        return (
                          <tr key={it.poItemId} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-mono font-bold text-slate-800">
                              {it.partNumber}
                              <div className="text-[10px] text-slate-400 font-normal">{it.partName}</div>
                            </td>
                            <td className="px-3 py-2 text-center font-bold text-slate-700">{it.quantityOrdered}</td>
                            <td className="px-3 py-2 text-center font-bold text-amber-600">{it.quantityPending}</td>
                            <td className="px-3 py-2 text-center">
                              <input
                                type="number"
                                min={0}
                                max={it.quantityPending}
                                value={conf.quantity}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10) || 0;
                                  setReceiveItems({
                                    ...receiveItems,
                                    [it.partNumber]: { ...conf, quantity: Math.min(val, it.quantityPending) },
                                  });
                                }}
                                className="w-20 rounded border border-slate-200 px-2 py-1 text-center font-bold text-emerald-800 focus:border-red-500 focus:outline-hidden"
                              />
                            </td>
                            <td className="px-3 py-2 text-center">
                              <input
                                type="number"
                                min={0}
                                step={1000}
                                value={conf.unitCost}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setReceiveItems({
                                    ...receiveItems,
                                    [it.partNumber]: { ...conf, unitCost: val },
                                  });
                                }}
                                className="w-28 rounded border border-slate-200 px-2 py-1 text-right font-mono text-xs focus:border-red-500 focus:outline-hidden"
                              />
                            </td>
                            <td className="px-3 py-2 text-center">
                              <input
                                type="text"
                                value={conf.warehouseLocation}
                                onChange={(e) => {
                                  setReceiveItems({
                                    ...receiveItems,
                                    [it.partNumber]: { ...conf, warehouseLocation: e.target.value },
                                  });
                                }}
                                className="w-32 rounded border border-slate-200 px-2 py-1 font-mono text-[11px] focus:border-red-500 focus:outline-hidden"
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

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setIsReceiveModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Check size={14} />
                )}
                Xác nhận Nhập kho & Kích hoạt Auto-Hold
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* 8. MODAL: GIẢI PHÓNG HÀNG AUTO-HOLD (Checklist item 35)               */}
      {/* ==================================================================== */}
      {isReleaseHoldModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <Unlock className="h-5 w-5 text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Giải phóng hàng Auto-Hold (Release Hold)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReleaseHoldModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <span className="font-bold">Mục đích giải phóng:</span> Khi khách hàng hủy dịch vụ sửa chữa hoặc Workshop quyết định thay đổi phương án sửa chữa, giải phóng hàng sẽ trả số lượng đang Auto-Hold về kho khả dụng chung.
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Job Card UUID cần giải phóng <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="00000000-0000-0000-0000-000000000001"
                  value={releaseHoldJobCardId}
                  onChange={(e) => setReleaseHoldJobCardId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:border-red-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Mã UUID Phụ tùng (Tùy chọn - để trống sẽ giải phóng toàn bộ)</label>
                <input
                  type="text"
                  placeholder="Để trống nếu muốn giải phóng tất cả phụ tùng của Job Card"
                  value={releaseHoldPartId}
                  onChange={(e) => setReleaseHoldPartId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:border-red-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Số lượng giải phóng</label>
                  <input
                    type="number"
                    min={1}
                    value={releaseHoldQuantity}
                    onChange={(e) => setReleaseHoldQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-800 focus:border-red-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Lý do giải phóng</label>
                  <input
                    type="text"
                    value={releaseHoldReason}
                    onChange={(e) => setReleaseHoldReason(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-red-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Ghi chú thêm</label>
                <textarea
                  rows={2}
                  value={releaseHoldNotes}
                  onChange={(e) => setReleaseHoldNotes(e.target.value)}
                  placeholder="Ghi chú xác nhận từ phía Workshop hoặc khách hàng..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-red-500 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setIsReleaseHoldModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmReleaseHold}
                disabled={releaseHoldMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700 disabled:opacity-50"
              >
                {releaseHoldMutation.isPending ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Unlock size={14} />
                )}
                Xác nhận Giải phóng Auto-Hold
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
