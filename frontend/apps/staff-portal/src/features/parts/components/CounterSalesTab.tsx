import React, { useState, useEffect, useId } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  Receipt,
  User,
  Printer,
  Eye,
  RotateCcw,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import type {
  PartSummaryDTO,
  CounterSalePreviewResponseDTO,
  CounterSaleResponseDTO,
  CreateCounterSaleRequestDTO,
  CounterSaleQueryParams,
} from '@mekong/types';
import {
  fetchParts,
  previewCounterSale,
  createCounterSale,
  fetchCounterSales,
  fetchCounterSaleById,
} from '../services/parts-api';
import {
  DEFAULT_WAREHOUSE_STAFF_UUID,
  isValidUUID,
  resolveUUIDOrDefault,
  sanitizeOptionalUUID,
} from '../utils/uuid';
import { useSafePartsAuth } from '../utils/parts-permissions';

function formatVND(num: number | undefined | null): string {
  if (num === undefined || num === null || isNaN(num)) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
}

function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const STORAGE_PENDING_TX_KEY = 'mekong_pos_pending_transaction';

function safeSetStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch (err) {
    // Xử lý QuotaExceededError hoặc hạn chế trong chế độ ẩn danh (Incognito)
    console.warn('Lưu vào localStorage thất bại (hạn chế bộ nhớ/ẩn danh):', err);
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
    }
  } catch (err) {
    console.warn('Lưu vào sessionStorage thất bại:', err);
  }
}

function safeGetStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const val = window.localStorage.getItem(key);
      if (val) return val;
    }
  } catch {
    // Ignore
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(key);
    }
  } catch {
    // Ignore
  }
  return null;
}

function safeRemoveStorage(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

interface CartItem {
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  retailPrice: number;
  quantityAvailable: number;
  quantity: number;
  // Enriched from Backend Preview
  previewUnitPrice?: number;
  previewTotalPrice?: number;
  previewAvailable?: boolean;
  shortageQuantity?: number;
}

interface PendingTransaction {
  requestId: string;
  payload: CreateCounterSaleRequestDTO;
  timestamp: number;
  status: 'PENDING' | 'UNVERIFIED' | 'FAILED';
  errorMessage?: string;
}

export function CounterSalesTab() {
  const queryClient = useQueryClient();
  const searchInputId = useId();
  const { user } = useSafePartsAuth();

  // Navigation: POS Checkout vs History
  const [activeSubView, setActiveSubView] = useState<'pos' | 'history'>('pos');

  // ============================================================================
  // POS VIEW STATE
  // ============================================================================
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchKeyword, setSearchKeyword] = useState('');

  // Customer & Staff details
  const [isWalkInCustomer, setIsWalkInCustomer] = useState(true);
  const [customerId, setCustomerId] = useState('');
  const [warehouseStaffId, setWarehouseStaffId] = useState(
    () => resolveUUIDOrDefault(user?.id, DEFAULT_WAREHOUSE_STAFF_UUID),
  );

  // Preview & Stale status
  const [previewData, setPreviewData] = useState<CounterSalePreviewResponseDTO | null>(null);
  const [isStalePreview, setIsStalePreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Active Pending / Idempotent Transaction
  const [pendingTx, setPendingTx] = useState<PendingTransaction | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);

  // Modals & Feedback
  const [completedSale, setCompletedSale] = useState<CounterSaleResponseDTO | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'warning' | 'info';
    title: string;
    message: string;
  } | null>(null);

  // ============================================================================
  // HISTORY VIEW STATE
  // ============================================================================
  const [historySearch, setHistorySearch] = useState('');
  const [historyStaffId, setHistoryStaffId] = useState('');
  const [historyCustomerId, setHistoryCustomerId] = useState('');
  const [historyPage, setHistoryPage] = useState(0);
  const [historyPageSize] = useState(10);
  const [selectedSaleDetailId, setSelectedSaleDetailId] = useState<string | null>(null);

  // ============================================================================
  // RECOVER PENDING TRANSACTION FROM STORAGE ON MOUNT & CROSS-TAB SYNC
  // ============================================================================
  useEffect(() => {
    try {
      const saved = safeGetStorage(STORAGE_PENDING_TX_KEY);
      if (saved) {
        const parsed: PendingTransaction = JSON.parse(saved);
        if (parsed && parsed.requestId && parsed.payload) {
          setPendingTx(parsed);
          setFeedback({
            type: 'warning',
            title: 'Phát hiện giao dịch POS chưa xác định kết quả',
            message: `Giao dịch (Request ID: ${parsed.requestId.slice(0, 8)}...) chưa được xác nhận hoàn tất trên máy chủ. Bạn có thể bấm "Thử lại (Idempotent Retry)" hoặc "Kiểm tra đối soát". Giỏ hàng tạm thời bị khóa để tránh trùng lặp.`,
          });
        }
      }
    } catch {
      // Ignore storage parsing errors
    }

    // Lắng nghe thay đổi storage từ tab trình duyệt khác để đồng bộ phiên POS đa tab
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_PENDING_TX_KEY) {
        if (e.newValue) {
          try {
            const parsed: PendingTransaction = JSON.parse(e.newValue);
            setPendingTx(parsed);
            setFeedback({
              type: 'warning',
              title: 'Phát hiện giao dịch POS tại tab khác',
              message: `Giao dịch (Request ID: ${parsed.requestId.slice(0, 8)}...) đang xử lý hoặc chưa rõ kết quả tại một tab trình duyệt khác. Giỏ hàng tại tab này đã bị khóa để tránh gửi trùng lặp hoặc xung đột tồn kho.`,
            });
          } catch {
            // Ignore parse errors
          }
        } else {
          setPendingTx(null);
          setFeedback({
            type: 'info',
            title: 'Phiên giao dịch tại tab khác đã kết thúc',
            message: 'Giao dịch ở tab khác đã hoàn tất hoặc được giải phóng. Giỏ hàng đã mở khóa.',
          });
        }
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageChange);
      return () => {
        window.removeEventListener('storage', handleStorageChange);
      };
    }
  }, []);

  // ============================================================================
  // SEARCH PARTS FOR CART
  // ============================================================================
  const { data: searchPartsData } = useQuery({
    queryKey: ['parts', 'pos-search', searchKeyword],
    queryFn: () =>
      fetchParts({
        keyword: searchKeyword.trim(),
        status: 'ACTIVE',
        page: 0,
        size: 8,
      }),
    enabled: searchKeyword.trim().length >= 2,
    staleTime: 30000,
  });

  // ============================================================================
  // CART ACTIONS
  // ============================================================================
  const handleAddToCart = (part: PartSummaryDTO) => {
    if (pendingTx) {
      setFeedback({
        type: 'warning',
        title: 'Giỏ hàng đang bị khóa',
        message: 'Đang có giao dịch chưa xác định kết quả. Vui lòng đối soát hoặc thử lại trước khi tạo đơn mới.',
      });
      return;
    }
    setIsStalePreview(true);
    setCart((prev) => {
      const existing = prev.find((it) => it.partId === part.partId);
      if (existing) {
        return prev.map((it) =>
          it.partId === part.partId
            ? { ...it, quantity: it.quantity + 1 }
            : it,
        );
      }
      return [
        ...prev,
        {
          partId: part.partId,
          partNumber: part.partNumber,
          partName: part.partName,
          unit: part.unit,
          retailPrice: part.retailPrice,
          quantityAvailable: part.quantityAvailable,
          quantity: 1,
        },
      ];
    });
    setSearchKeyword('');
  };

  const handleUpdateQuantity = (partId: string, delta: number) => {
    if (pendingTx) return;
    setIsStalePreview(true);
    setCart((prev) =>
      prev
        .map((it) => {
          if (it.partId === partId) {
            const nextQty = it.quantity + delta;
            return nextQty > 0 ? { ...it, quantity: nextQty } : it;
          }
          return it;
        })
        .filter((it) => it.quantity > 0),
    );
  };

  const handleSetQuantity = (partId: string, val: number) => {
    if (pendingTx) return;
    setIsStalePreview(true);
    const safeVal = Math.max(1, Math.floor(val || 1));
    setCart((prev) =>
      prev.map((it) => (it.partId === partId ? { ...it, quantity: safeVal } : it)),
    );
  };

  const handleRemoveFromCart = (partId: string) => {
    if (pendingTx) return;
    setIsStalePreview(true);
    setCart((prev) => prev.filter((it) => it.partId !== partId));
  };

  const handleClearCart = () => {
    if (pendingTx) return;
    if (cart.length > 0 && confirm('Bạn có chắc chắn muốn xóa toàn bộ giỏ hàng?')) {
      setCart([]);
      setPreviewData(null);
      setIsStalePreview(false);
      setPreviewError(null);
    }
  };

  // ============================================================================
  // PREVIEW MUTATION
  // ============================================================================
  const previewMutation = useMutation({
    mutationFn: () =>
      previewCounterSale({
        items: cart.map((it) => ({
          partId: it.partId,
          quantity: it.quantity,
        })),
      }),
    onSuccess: (data) => {
      setPreviewData(data);
      setIsStalePreview(false);
      setPreviewError(null);

      // Merge backend preview data into local cart
      setCart((prev) =>
        prev.map((item) => {
          const previewItem = data.items.find((p) => p.partId === item.partId);
          if (previewItem) {
            return {
              ...item,
              previewUnitPrice: previewItem.unitPrice,
              previewTotalPrice: previewItem.totalPrice,
              previewAvailable: previewItem.available,
              shortageQuantity: previewItem.shortageQuantity,
              quantityAvailable: previewItem.quantityAvailable,
            };
          }
          return item;
        }),
      );
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Không thể xem trước đơn hàng từ máy chủ.';
      setPreviewError(msg);
      setFeedback({
        type: 'error',
        title: 'Lỗi kiểm tra giỏ hàng',
        message: msg,
      });
    },
  });

  const handleExecutePreview = () => {
    if (cart.length === 0) return;
    previewMutation.mutate();
  };

  // Auto-run preview when cart changes if already previewed before
  useEffect(() => {
    if (cart.length === 0) {
      setPreviewData(null);
      setIsStalePreview(false);
    }
  }, [cart]);

  // ============================================================================
  // CHECKOUT MUTATION (IDEMPOTENT POS SUBMISSION)
  // ============================================================================
  const checkoutMutation = useMutation({
    mutationFn: (dto: CreateCounterSaleRequestDTO) => createCounterSale(dto),
    onSuccess: (data) => {
      // 1. Clear pending storage safely
      safeRemoveStorage(STORAGE_PENDING_TX_KEY);
      setPendingTx(null);

      // 2. Open Receipt Modal & Reset Cart
      setCompletedSale(data);
      setIsReceiptModalOpen(true);
      setCart([]);
      setPreviewData(null);
      setIsStalePreview(false);

      // 3. Invalidate relevant queries
      queryClient.invalidateQueries({ queryKey: ['parts'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
      queryClient.invalidateQueries({ queryKey: ['parts', 'low-stock'] });
      queryClient.invalidateQueries({ queryKey: ['counter-sales'] });
      for (const key of [
        'staff-parts-revenue', 'staff-parts-catalog', 'staff-part-detail', 'staff-parts-inventory',
        'staff-parts-inventory-total', 'staff-parts-low-stock-count', 'staff-parts-out-stock-count',
      ]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }

      setFeedback({
        type: 'success',
        title: 'Bán lẻ & Xuất kho thành công',
        message: `Đã lập phiếu bán phụ tùng ${data.saleNumber}. Tồn kho đã được trừ tương ứng.`,
      });
    },
    onError: (err: unknown, variables) => {
      const errorMsg = err instanceof Error ? err.message : 'Lỗi không xác định khi thực hiện bán lẻ.';
      const isConflict =
        errorMsg.includes('409') ||
        errorMsg.toLowerCase().includes('conflict') ||
        errorMsg.toLowerCase().includes('already used');

      if (isConflict) {
        // Phân loại chi tiết lỗi HTTP 409 Conflict
        const conflictTitle = 'Xung đột giao dịch (HTTP 409 Conflict)';
        let conflictDetail = errorMsg;

        if (
          errorMsg.toLowerCase().includes('payload') ||
          errorMsg.toLowerCase().includes('already used') ||
          errorMsg.toLowerCase().includes('mismatch') ||
          errorMsg.includes('IDEMPOTENCY_PAYLOAD_MISMATCH')
        ) {
          conflictDetail =
            'Trùng lặp Request ID nhưng khác nội dung giao dịch (Payload Mismatch). Phiên giao dịch được giữ nguyên để đối soát; vui lòng bấm [Đối soát lịch sử] để kiểm tra.';
        } else if (errorMsg.toLowerCase().includes('price') || errorMsg.toLowerCase().includes('giá')) {
          conflictDetail =
            'Xung đột giá niêm yết: Giá bán niêm yết của linh kiện đã thay đổi trên hệ thống so với thời điểm xem trước. Vui lòng bấm [Xem trước & Kiểm tra tồn] để cập nhật đơn giá mới nhất.';
          setIsStalePreview(true);
        } else if (
          errorMsg.toLowerCase().includes('stock') ||
          errorMsg.toLowerCase().includes('shortage') ||
          errorMsg.toLowerCase().includes('khả dụng') ||
          errorMsg.toLowerCase().includes('insufficient')
        ) {
          conflictDetail =
            'Xung đột tồn kho khả dụng: Tồn kho khả dụng không đủ để hoàn thành giao dịch xuất kho. Vui lòng điều chỉnh lại số lượng.';
          setIsStalePreview(true);
        }

        setFeedback({
          type: 'error',
          title: conflictTitle,
          message: conflictDetail,
        });
      } else if (
        errorMsg.includes('400') ||
        errorMsg.toLowerCase().includes('bad request') ||
        errorMsg.toLowerCase().includes('cannot deserialize')
      ) {
        safeRemoveStorage(STORAGE_PENDING_TX_KEY);
        setPendingTx(null);
        setFeedback({
          type: 'error',
          title: 'Dữ liệu bán lẻ không hợp lệ',
          message: errorMsg,
        });
      } else {
        // Network timeout / 5xx / In-flight interruption: Giao dịch chưa rõ kết quả (FAILED / UNVERIFIED)
        const unverifiedTx: PendingTransaction = {
          requestId: variables.requestId || generateUUID(),
          payload: variables,
          timestamp: Date.now(),
          status: 'FAILED',
          errorMessage: errorMsg,
        };
        safeSetStorage(STORAGE_PENDING_TX_KEY, JSON.stringify(unverifiedTx));
        setPendingTx(unverifiedTx);

        setFeedback({
          type: 'warning',
          title: 'Giao dịch bị gián đoạn / Chưa rõ kết quả',
          message:
            'Kết nối tới máy chủ bị lỗi hoặc quá thời gian chờ (Timeout) - Giao dịch chưa thể xác minh. Phiên giao dịch được bảo vệ và giữ nguyên Request ID. Vui lòng bấm [Thử lại (Idempotent Retry)] hoặc [Đối soát lịch sử] để kiểm tra an toàn mà không bị trừ kho 2 lần.',
        });
      }
    },
  });

  const handleConfirmCheckout = (isRetry = false) => {
    if (cart.length === 0) return;

    // Chặn tạo giao dịch mới khi đang có giao dịch dở dang chưa xác định kết quả
    if (!isRetry && pendingTx && (pendingTx.status === 'PENDING' || pendingTx.status === 'UNVERIFIED')) {
      setFeedback({
        type: 'error',
        title: 'Chưa thể tạo giao dịch mới',
        message: 'Đang có giao dịch chưa xác định kết quả trên máy chủ. Bạn phải bấm [Thử lại] hoặc [Đối soát lịch sử] trước khi tạo đơn mới.',
      });
      return;
    }

    if (!isRetry && (isStalePreview || !previewData)) {
      setFeedback({
        type: 'warning',
        title: 'Cần kiểm tra giỏ hàng',
        message: 'Vui lòng bấm nút "Xem trước & Kiểm tra tồn" trước khi xác nhận bán lẻ.',
      });
      return;
    }

    if (!isRetry && previewData && !previewData.allAvailable) {
      setFeedback({
        type: 'error',
        title: 'Tồn kho không khả dụng',
        message: 'Một số mặt hàng trong giỏ vượt quá số lượng khả dụng trong kho. Vui lòng giảm số lượng.',
      });
      return;
    }

    const trimmedStaffId = warehouseStaffId.trim();
    const trimmedCustomerId = customerId.trim();

    if (!isRetry) {
      if (!isValidUUID(trimmedStaffId)) {
        setFeedback({
          type: 'error',
          title: 'Mã nhân viên kho không hợp lệ',
          message:
            'Mã nhân viên kho (Warehouse Staff UUID) phải đúng định dạng UUID 36 ký tự (VD: 00000000-0000-0000-0000-000000000001).',
        });
        return;
      }

      if (!isWalkInCustomer && trimmedCustomerId && !isValidUUID(trimmedCustomerId)) {
        setFeedback({
          type: 'error',
          title: 'Mã khách hàng không hợp lệ',
          message: 'Mã khách hàng (Customer UUID) phải đúng định dạng UUID 36 ký tự hoặc bỏ trống.',
        });
        return;
      }
    }

    // Determine requestId: reuse pendingTx if retry, else generate new UUID
    const requestId = isRetry && pendingTx ? pendingTx.requestId : generateUUID();

    const payload: CreateCounterSaleRequestDTO = isRetry && pendingTx
      ? pendingTx.payload
      : {
          requestId,
          customerId: isWalkInCustomer ? undefined : sanitizeOptionalUUID(trimmedCustomerId),
          warehouseStaffId: resolveUUIDOrDefault(trimmedStaffId, DEFAULT_WAREHOUSE_STAFF_UUID),
          items: cart.map((it) => ({
            partId: it.partId,
            quantity: it.quantity,
            expectedUnitPrice: it.previewUnitPrice ?? it.retailPrice,
          })),
        };

    // Save as pending in storage before network call
    const inFlightTx: PendingTransaction = {
      requestId,
      payload,
      timestamp: Date.now(),
      status: 'PENDING',
    };
    safeSetStorage(STORAGE_PENDING_TX_KEY, JSON.stringify(inFlightTx));
    setPendingTx(inFlightTx);

    checkoutMutation.mutate(payload);
  };

  // Đối soát trong Lịch sử bán lẻ để tìm xem giao dịch dở dang đã được ghi nhận trên máy chủ chưa
  const handleReconcilePendingTx = async () => {
    if (!pendingTx) return;
    setIsReconciling(true);
    try {
      // Lưu ý Backend: PartCounterSaleController.java chỉ hỗ trợ tìm kiếm theo số phiếu (saleNumber),
      // không hỗ trợ lọc trực tiếp theo requestId. Ta lấy danh sách các giao dịch gần nhất để đối soát.
      const res = await fetchCounterSales({ page: 0, size: 20, sortBy: 'createdAt', sortDirection: 'DESC' });
      const matched = res.content.find(
        (s) =>
          s.saleId === pendingTx.requestId ||
          s.saleNumber === pendingTx.requestId ||
          (s as unknown as { requestId?: string }).requestId === pendingTx.requestId,
      );

      if (matched) {
        const fullDetail = await fetchCounterSaleById(matched.saleId);
        safeRemoveStorage(STORAGE_PENDING_TX_KEY);
        setPendingTx(null);
        setCompletedSale(fullDetail);
        setIsReceiptModalOpen(true);
        setCart([]);
        setPreviewData(null);
        setIsStalePreview(false);
        setFeedback({
          type: 'success',
          title: 'Đối soát thành công: Giao dịch đã được ghi nhận trước đó',
          message: `Đã tìm thấy phiếu bán ${fullDetail.saleNumber} tương ứng trên máy chủ. Đã mở phiếu bán và giải phóng phiên an toàn.`,
        });
      } else {
        setFeedback({
          type: 'info',
          title: 'Kết quả đối soát: Chưa xác định phiếu bán qua danh sách',
          message: `Backend hiện không hỗ trợ tìm kiếm trực tiếp theo Request ID (chỉ lọc theo số phiếu saleNumber). Việc không tìm thấy mã trong danh sách gần đây KHÔNG PHẢI là bằng chứng máy chủ chưa ghi nhận đơn. Để đảm bảo an toàn tuyệt đối và tránh trừ kho 2 lần, vui lòng bấm [Thử lại (Idempotent Retry)] — máy chủ bảo toàn Request ID và Database ngăn chặn hoàn toàn việc trừ kho trùng lặp.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        title: 'Lỗi kiểm tra đối soát',
        message: err instanceof Error ? err.message : 'Không thể kết nối máy chủ để kiểm tra đối soát.',
      });
    } finally {
      setIsReconciling(false);
    }
  };

  // ============================================================================
  // HISTORY VIEW QUERY
  // ============================================================================
  const historyQueryParams: CounterSaleQueryParams = {
    page: historyPage,
    size: historyPageSize,
    sortBy: 'createdAt',
    sortDirection: 'DESC',
    search: historySearch.trim() || undefined,
    warehouseStaffId: historyStaffId.trim() || undefined,
    customerId: historyCustomerId.trim() || undefined,
  };

  const {
    data: historyData,
    isLoading: isLoadingHistory,
    isFetching: isFetchingHistory,
    refetch: refetchHistory,
  } = useQuery({
    queryKey: ['counter-sales', historyQueryParams],
    queryFn: () => fetchCounterSales(historyQueryParams),
    enabled: activeSubView === 'history',
  });

  // Query Detail Modal
  const { data: saleDetailData, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['counter-sale', selectedSaleDetailId],
    queryFn: () => fetchCounterSaleById(selectedSaleDetailId!),
    enabled: !!selectedSaleDetailId,
  });

  // Calculated totals for Cart
  const cartSubtotal = cart.reduce(
    (acc, it) => acc + (it.previewTotalPrice ?? it.quantity * it.retailPrice),
    0,
  );
  const cartTotalItems = cart.reduce((acc, it) => acc + it.quantity, 0);

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER & SUB-NAVIGATION */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShoppingCart className="text-red-600" size={22} />
            Bán Phụ Tùng Tại Quầy (POS Counter Sales)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Hỗ trợ xuất kho bán lẻ tức thì cho khách vãng lai hoặc khách dịch vụ, xác thực giá niêm yết và kiểm soát Idempotency chống trừ kho 2 lần.
          </p>
        </div>

        {/* Sub-view Switcher */}
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveSubView('pos')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
              activeSubView === 'pos'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingCart size={14} />
            Lập phiếu bán lẻ (POS)
            {cart.length > 0 && (
              <span className="rounded-full bg-red-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                {cart.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('history')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
              activeSubView === 'history'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt size={14} />
            Lịch sử bán lẻ & Phiếu xuất
          </button>
        </div>
      </div>

      {/* 2. FEEDBACK ALERT */}
      {feedback && (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 text-xs transition-all ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : feedback.type === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-blue-200 bg-blue-50 text-blue-900'
          }`}
        >
          {feedback.type === 'success' && <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />}
          {feedback.type === 'error' && <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />}
          {feedback.type === 'warning' && <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />}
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

      {/* 3. PENDING / IDEMPOTENT TRANSACTION RECOVERY BANNER */}
      {pendingTx && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <Lock size={12} className="text-amber-800" />
                  Giao dịch Idempotency đang chờ đối soát ({pendingTx.status})
                </h4>
                <p className="mt-0.5 text-xs text-amber-800">
                  Request ID: <span className="font-mono font-bold">{pendingTx.requestId}</span> •{' '}
                  {pendingTx.payload.items.length} phụ tùng • Nhân viên: {pendingTx.payload.warehouseStaffId}
                </p>
                {pendingTx.errorMessage && (
                  <p className="mt-1 text-[11px] text-red-700 font-medium">
                    Chi tiết lỗi: {pendingTx.errorMessage}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-amber-700 italic">
                  * Cơ chế an toàn Idempotency: Không cho phép hủy phiên khi giao dịch chưa rõ kết quả để ngăn ngừa xuất kho trùng lặp. Vui lòng bấm [Thử lại (Idempotent Retry)] — Backend dùng Request ID duy nhất đảm bảo không trừ kho 2 lần.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
              <button
                type="button"
                onClick={() => handleConfirmCheckout(true)}
                disabled={checkoutMutation.isPending || isReconciling}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 transition-colors disabled:opacity-50"
              >
                <RotateCcw size={13} className={checkoutMutation.isPending ? 'animate-spin' : ''} />
                Thử lại (Idempotent Retry)
              </button>
              <button
                type="button"
                onClick={handleReconcilePendingTx}
                disabled={checkoutMutation.isPending || isReconciling}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50 transition-colors disabled:opacity-50"
              >
                <RefreshCw size={13} className={isReconciling ? 'animate-spin' : ''} />
                Đối soát lịch sử
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW A: POS CASHIER INTERFACE                                        */}
      {/* ===================================================================== */}
      {activeSubView === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: SEARCH & CART TABLE (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Quick Part Search */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <label htmlFor={searchInputId} className="block text-xs font-bold text-slate-800 mb-2">
                Tìm kiếm phụ tùng bán lẻ
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                <input
                  id={searchInputId}
                  type="text"
                  placeholder="Nhập mã phụ tùng (SKU) hoặc tên chi tiết..."
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
                />
                {searchKeyword && (
                  <button
                    type="button"
                    onClick={() => setSearchKeyword('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* Search Results Dropdown */}
              {searchKeyword.trim().length >= 2 && searchPartsData && (
                <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-md text-xs divide-y divide-slate-100">
                  {searchPartsData.content.length === 0 ? (
                    <div className="p-3 text-center text-slate-400">Không tìm thấy phụ tùng phù hợp</div>
                  ) : (
                    searchPartsData.content.map((p) => {
                      const isOutOfStock = p.quantityAvailable <= 0;
                      return (
                        <div
                          key={p.partId}
                          className="flex items-center justify-between p-2 hover:bg-slate-50 rounded-md transition-colors"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900">{p.partNumber}</span>
                              <span className="text-[10px] text-slate-500">({p.unit})</span>
                            </div>
                            <p className="text-[11px] text-slate-600 line-clamp-1">{p.partName}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <span className="font-bold text-slate-900">{formatVND(p.retailPrice)}</span>
                              <div
                                className={`text-[10px] font-semibold ${
                                  isOutOfStock ? 'text-red-600' : 'text-emerald-700'
                                }`}
                              >
                                Tồn khả dụng: {p.quantityAvailable}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddToCart(p)}
                              disabled={isOutOfStock || !!pendingTx}
                              title={pendingTx ? 'Giỏ hàng đang khóa do có giao dịch dở dang' : undefined}
                              className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-40 transition-colors"
                            >
                              <Plus size={12} />
                              Thêm
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {/* Cart Table */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Giỏ hàng xuất bán ({cart.length} món)
                  </h3>
                  {isStalePreview && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      Chưa Preview lại
                    </span>
                  )}
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearCart}
                    disabled={!!pendingTx}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-red-600 transition-colors disabled:opacity-40"
                  >
                    <Trash2 size={12} />
                    Xóa tất cả
                  </button>
                )}
              </div>

              {cart.length === 0 ? (
                <div className="p-8 text-center">
                  <ShoppingCart className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-2 text-xs font-semibold text-slate-600">Giỏ hàng đang trống</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Sử dụng thanh tìm kiếm phía trên để thêm phụ tùng vào đơn bán lẻ.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Phụ tùng</th>
                        <th className="px-3 py-2.5 text-center">ĐVT</th>
                        <th className="px-4 py-2.5 text-center w-32">Số lượng</th>
                        <th className="px-4 py-2.5 text-right">Đơn giá niêm yết</th>
                        <th className="px-4 py-2.5 text-right">Thành tiền</th>
                        <th className="px-3 py-2.5 text-center w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                      {cart.map((item) => {
                        const effectivePrice = item.previewUnitPrice ?? item.retailPrice;
                        const lineTotal = item.previewTotalPrice ?? effectivePrice * item.quantity;
                        const hasShortage =
                          item.shortageQuantity && item.shortageQuantity > 0;
                        const isExceedingStock = item.quantity > item.quantityAvailable;

                        return (
                          <tr
                            key={item.partId}
                            className={`hover:bg-slate-50/70 transition-colors ${
                              hasShortage || isExceedingStock ? 'bg-red-50/40' : ''
                            }`}
                          >
                            <td className="px-4 py-3">
                              <span className="font-mono font-bold text-slate-900">{item.partNumber}</span>
                              <p className="text-[11px] text-slate-500 line-clamp-1">{item.partName}</p>
                              {/* Stock status badge */}
                              <div className="mt-1 flex items-center gap-2">
                                <span className="text-[10px] text-slate-500">
                                  Tồn khả dụng:{' '}
                                  <strong className={item.quantityAvailable > 0 ? 'text-emerald-700' : 'text-red-600'}>
                                    {item.quantityAvailable}
                                  </strong>
                                </span>
                                {hasShortage ? (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.2 text-[10px] font-bold text-red-700">
                                    <AlertTriangle size={10} /> Thiếu {item.shortageQuantity} {item.unit}
                                  </span>
                                ) : isExceedingStock ? (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-red-100 px-1.5 py-0.2 text-[10px] font-bold text-red-700">
                                    <AlertTriangle size={10} /> Vượt tồn kho
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-center text-slate-600">{item.unit}</td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateQuantity(item.partId, -1)}
                                  disabled={!!pendingTx}
                                  className="h-6 w-6 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors disabled:opacity-40"
                                >
                                  <Minus size={11} />
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  value={item.quantity}
                                  disabled={!!pendingTx}
                                  onChange={(e) => handleSetQuantity(item.partId, parseInt(e.target.value, 10))}
                                  className="h-6 w-12 rounded border border-slate-200 text-center font-bold text-slate-900 text-xs focus:border-red-500 focus:outline-hidden disabled:opacity-50"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleUpdateQuantity(item.partId, 1)}
                                  disabled={!!pendingTx}
                                  className="h-6 w-6 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors disabled:opacity-40"
                                >
                                  <Plus size={11} />
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className="font-semibold text-slate-800">{formatVND(effectivePrice)}</span>
                              {item.previewUnitPrice && item.previewUnitPrice !== item.retailPrice && (
                                <span className="block text-[10px] text-amber-600">Đã cập nhật theo Backend</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-slate-900">
                              {formatVND(lineTotal)}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleRemoveFromCart(item.partId)}
                                disabled={!!pendingTx}
                                className="text-slate-400 hover:text-red-600 transition-colors disabled:opacity-30"
                                title="Xóa khỏi giỏ"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: CHECKOUT & PREVIEW PANEL (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Customer & Staff Info Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <User size={14} className="text-slate-500" />
                Thông tin người mua & Người lập
              </h3>

              {/* Walk-in customer toggle */}
              <div className="flex items-center justify-between rounded-lg border border-slate-200 p-2 text-xs">
                <span className="font-medium text-slate-700">Khách vãng lai (Walk-in)</span>
                <input
                  type="checkbox"
                  checked={isWalkInCustomer}
                  onChange={(e) => {
                    setIsWalkInCustomer(e.target.checked);
                    if (e.target.checked) setCustomerId('');
                  }}
                  className="h-4 w-4 rounded text-red-600 focus:ring-red-500"
                />
              </div>

              {!isWalkInCustomer && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Mã khách hàng (Customer UUID)
                  </label>
                  <input
                    type="text"
                    placeholder="VD: a1b2c3d4-..."
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 font-mono focus:border-red-500 focus:outline-hidden"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Mã nhân viên kho (Warehouse Staff UUID)
                </label>
                <input
                  type="text"
                  value={warehouseStaffId}
                  onChange={(e) => setWarehouseStaffId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 font-mono focus:border-red-500 focus:outline-hidden"
                />
                {!isValidUUID(user?.id) && (
                  <span className="text-[10px] text-slate-400 italic block mt-0.5">
                    * Phiên đăng nhập chưa gắn UUID — tự động dùng Staff UUID mặc định hợp lệ
                  </span>
                )}
              </div>
            </div>

            {/* Order Summary & Preview Action */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Tổng kết đơn hàng POS
              </h3>

              <div className="space-y-2 border-b border-slate-100 pb-3 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Tổng số lượng phụ tùng:</span>
                  <span className="font-bold text-slate-800">{cartTotalItems} linh kiện</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Số mục SKU trong giỏ:</span>
                  <span className="font-bold text-slate-800">{cart.length} SKU</span>
                </div>
                <div className="flex justify-between text-slate-900 font-bold text-sm pt-1 border-t border-slate-100">
                  <span>Tổng tiền xuất bán:</span>
                  <span className="text-red-600 text-base font-extrabold">
                    {formatVND(previewData ? previewData.totalAmount : cartSubtotal)}
                  </span>
                </div>
              </div>

              {/* Preview Status Banner */}
              {previewData ? (
                previewData.allAvailable ? (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    <span>Tồn kho đáp ứng đầy đủ ({previewData.items.length} món)</span>
                  </div>
                ) : (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-800 flex items-center gap-2">
                    <AlertTriangle size={16} className="text-red-600 shrink-0" />
                    <span>Một số món thiếu hàng trong kho. Vui lòng điều chỉnh giỏ.</span>
                  </div>
                )
              ) : null}

              {previewError && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-2 text-xs text-red-700">
                  {previewError}
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2 pt-2">
                {/* 1. Preview Button */}
                <button
                  type="button"
                  onClick={handleExecutePreview}
                  disabled={cart.length === 0 || previewMutation.isPending || !!pendingTx}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors shadow-2xs"
                >
                  <RefreshCw size={13} className={previewMutation.isPending ? 'animate-spin' : ''} />
                  {previewMutation.isPending ? 'Đang kiểm tra tồn kho...' : 'Xem trước & Kiểm tra tồn (Preview)'}
                </button>

                {/* 2. Confirm Checkout Button (Anti Double-Click) */}
                <button
                  type="button"
                  onClick={() => handleConfirmCheckout(false)}
                  disabled={
                    cart.length === 0 ||
                    checkoutMutation.isPending ||
                    isStalePreview ||
                    !previewData ||
                    !previewData.allAvailable ||
                    !!pendingTx
                  }
                  className="w-full flex items-center justify-center gap-2 rounded-lg bg-red-600 py-2.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-40 transition-colors shadow-xs"
                >
                  <ShoppingCart size={14} className={checkoutMutation.isPending ? 'animate-bounce' : ''} />
                  {checkoutMutation.isPending
                    ? 'Đang xử lý xuất kho & lập phiếu bán...'
                    : 'Xác nhận bán lẻ & Xuất kho'}
                </button>

                {isStalePreview && cart.length > 0 && (
                  <p className="text-[11px] text-amber-700 text-center font-medium">
                    Giỏ hàng có thay đổi. Vui lòng bấm &quot;Xem trước&quot; trước khi xác nhận.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW B: POS SALES HISTORY & DETAIL                                   */}
      {/* ===================================================================== */}
      {activeSubView === 'history' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <input
                  type="text"
                  placeholder="Tìm theo số phiếu (saleNumber)..."
                  value={historySearch}
                  onChange={(e) => {
                    setHistorySearch(e.target.value);
                    setHistoryPage(0);
                  }}
                  className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
                />
              </div>

              <input
                type="text"
                placeholder="Lọc theo Staff ID..."
                value={historyStaffId}
                onChange={(e) => {
                  setHistoryStaffId(e.target.value);
                  setHistoryPage(0);
                }}
                className="w-44 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
              />

              <input
                type="text"
                placeholder="Lọc theo Customer ID..."
                value={historyCustomerId}
                onChange={(e) => {
                  setHistoryCustomerId(e.target.value);
                  setHistoryPage(0);
                }}
                className="w-44 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
              />
            </div>

            <button
              type="button"
              onClick={() => refetchHistory()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw size={12} className={isFetchingHistory ? 'animate-spin' : ''} />
              Làm mới
            </button>
          </div>

          {/* History Table */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            {isLoadingHistory ? (
              <div className="p-8 text-center text-xs text-slate-500">Đang tải lịch sử bán lẻ...</div>
            ) : !historyData || historyData.content.length === 0 ? (
              <div className="p-8 text-center">
                <Receipt className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-2 text-xs font-semibold text-slate-600">Chưa có giao dịch bán lẻ nào</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Các giao dịch bán lẻ phụ tùng thành công sẽ xuất hiện tại đây.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Mã phiếu bán</th>
                      <th className="px-4 py-3">Ngày lập</th>
                      <th className="px-4 py-3">Khách hàng</th>
                      <th className="px-4 py-3">Nhân viên kho</th>
                      <th className="px-4 py-3 text-right">Tổng tiền</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {historyData.content.map((sale) => (
                      <tr key={sale.saleId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3">
                          <span className="font-mono font-bold text-slate-900">{sale.saleNumber}</span>
                          <div className="text-[10px] text-slate-400 font-mono truncate max-w-[140px]">
                            {sale.saleId}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {new Date(sale.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td className="px-4 py-3">
                          {sale.customerId ? (
                            <span className="font-mono text-slate-700 truncate max-w-[120px] block" title={sale.customerId}>
                              {sale.customerId.slice(0, 8)}...
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                              <User size={11} /> Khách lẻ (Walk-in)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 text-[11px]">
                          {sale.warehouseStaffId?.slice(0, 8)}...
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">
                          {formatVND(sale.totalAmount)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedSaleDetailId(sale.saleId)}
                            className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition-colors"
                          >
                            <Eye size={12} />
                            Chi tiết
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {historyData && historyData.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span>
                  Trang {historyData.page + 1} / {historyData.totalPages} ({historyData.totalElements} giao dịch)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={historyData.page === 0}
                    onClick={() => setHistoryPage((p) => Math.max(0, p - 1))}
                    className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={historyData.page >= historyData.totalPages - 1}
                    onClick={() => setHistoryPage((p) => p + 1)}
                    className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Trang sau
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: RECEIPT SUCCESS MODAL (POST-CHECKOUT)                        */}
      {/* ===================================================================== */}
      {isReceiptModalOpen && completedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="text-center space-y-1">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 mb-2">
                <CheckCircle2 size={24} />
              </div>
              <h3 className="text-base font-bold text-slate-900">Phiếu Bán Lẻ & Xuất Kho Thành Công</h3>
              <p className="text-xs text-slate-500 font-mono font-bold text-red-600">
                {completedSale.saleNumber}
              </p>
            </div>

            {/* Receipt Summary Box */}
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Thời gian lập phiếu:</span>
                <span className="font-semibold text-slate-800">
                  {new Date(completedSale.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Mã giao dịch (RequestId):</span>
                <span className="font-mono text-slate-700 text-[11px] truncate max-w-[200px]">
                  {completedSale.requestId || 'N/A'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Nhân viên xuất kho:</span>
                <span className="font-mono text-slate-700">{completedSale.warehouseStaffId}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Khách hàng:</span>
                <span className="font-semibold text-slate-800">
                  {completedSale.customerId ? completedSale.customerId : 'Khách lẻ (Walk-in)'}
                </span>
              </div>
            </div>

            {/* Items Breakdown */}
            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 text-xs">
              {completedSale.items.map((it) => (
                <div key={it.itemId || it.partId} className="flex items-center justify-between p-2.5">
                  <div>
                    <span className="font-mono font-bold text-slate-900">{it.partNumber}</span>
                    <p className="text-[11px] text-slate-500">{it.partName}</p>
                    <span className="text-[10px] text-slate-400">
                      SL: {it.quantity} x {formatVND(it.unitPrice)}
                    </span>
                  </div>
                  <span className="font-bold text-slate-900">{formatVND(it.totalPrice)}</span>
                </div>
              ))}
            </div>

            {/* Total */}
            <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-sm">
              <span className="font-bold text-slate-800">Tổng tiền xuất bán:</span>
              <span className="text-lg font-black text-red-600">{formatVND(completedSale.totalAmount)}</span>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Printer size={13} />
                In phiếu bán phụ tùng
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsReceiptModalOpen(false);
                  setCompletedSale(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 transition-colors"
              >
                Đóng & Bán đơn mới
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: SALE DETAIL MODAL (HISTORY VIEW)                             */}
      {/* ===================================================================== */}
      {selectedSaleDetailId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="text-red-600" size={18} />
                <h3 className="text-sm font-bold text-slate-900">Chi Tiết Phiếu Bán Lẻ</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSaleDetailId(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>

            {isLoadingDetail ? (
              <div className="p-8 text-center text-xs text-slate-500">Đang tải chi tiết phiếu...</div>
            ) : saleDetailData ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Số phiếu:</span>
                    <span className="font-mono font-bold text-red-600">{saleDetailData.saleNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ngày lập:</span>
                    <span className="font-semibold text-slate-800">
                      {new Date(saleDetailData.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Mã Request ID:</span>
                    <span className="font-mono text-slate-700 text-[11px] truncate max-w-[220px]">
                      {saleDetailData.requestId || 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Khách hàng:</span>
                    <span className="font-semibold text-slate-800">
                      {saleDetailData.customerId || 'Khách lẻ (Walk-in)'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Nhân viên xuất kho:</span>
                    <span className="font-mono text-slate-700">{saleDetailData.warehouseStaffId}</span>
                  </div>
                </div>

                {/* Items */}
                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100 text-xs">
                  {saleDetailData.items.map((it) => (
                    <div key={it.itemId || it.partId} className="flex items-center justify-between p-3">
                      <div>
                        <span className="font-mono font-bold text-slate-900">{it.partNumber}</span>
                        <p className="text-[11px] text-slate-500">{it.partName}</p>
                        <span className="text-[10px] text-slate-400">
                          SL: {it.quantity} x {formatVND(it.unitPrice)}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900">{formatVND(it.totalPrice)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                  <span className="font-bold text-slate-800">Tổng tiền:</span>
                  <span className="text-base font-black text-red-600">{formatVND(saleDetailData.totalAmount)}</span>
                </div>
              </div>
            ) : (
              <div className="p-4 text-center text-xs text-red-600">Không tìm thấy thông tin phiếu bán.</div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedSaleDetailId(null)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
