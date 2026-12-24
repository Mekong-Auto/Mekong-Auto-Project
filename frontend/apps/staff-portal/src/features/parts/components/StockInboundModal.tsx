import React, { useState, useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  X,
  ArrowDownToLine,
  Search,
  Package,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Warehouse,
  FileText,
  DollarSign,
  Boxes,
} from 'lucide-react';
import type {
  PartSummaryDTO,
  PartInventoryDTO,
  PartDetailDTO,
  StockInboundRequestDTO,
  StockInboundResponseDTO,
} from '@mekong/types';
import {
  previewStockInbound,
  executeStockInbound,
  fetchParts,
  fetchPartById,
  PartsApiError,
} from '../services/parts-api';

interface StockInboundModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPart?: PartSummaryDTO | PartInventoryDTO | PartDetailDTO | null;
  onSuccess?: (response: StockInboundResponseDTO) => void;
}

export function StockInboundModal({
  isOpen,
  onClose,
  initialPart,
  onSuccess,
}: StockInboundModalProps) {
  const queryClient = useQueryClient();

  // 1. Phụ tùng được chọn để nhập kho
  const [selectedPart, setSelectedPart] = useState<
    PartSummaryDTO | PartInventoryDTO | PartDetailDTO | null
  >(initialPart || null);

  // Search part nếu mở modal tự do
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PartSummaryDTO[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // 2. Form state
  const [quantity, setQuantity] = useState<number>(10);
  const [unitCost, setUnitCost] = useState<number | undefined>();
  const costEdited = useRef(false);
  const locationEdited = useRef(false);
  const [warehouseLocation, setWarehouseLocation] = useState<string>('');
  const [referenceNumber, setReferenceNumber] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  // 3. Kết quả Preview và Execution
  const [previewResult, setPreviewResult] = useState<StockInboundResponseDTO | null>(null);
  const [executionResult, setExecutionResult] = useState<StockInboundResponseDTO | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Khi initialPart thay đổi
  useEffect(() => {
    setSelectedPart(initialPart ?? null);
    setPreviewResult(null);
    setExecutionResult(null);
    setErrorMessage(null);
  }, [initialPart, isOpen]);

  // Tìm kiếm phụ tùng
  const handleSearchParts = async (kw: string) => {
    setSearchQuery(kw);
    if (!kw.trim() || kw.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const res = await fetchParts({ keyword: kw.trim(), size: 5 });
      setSearchResults(res.content || []);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    costEdited.current = false;
    locationEdited.current = false;
    const cost = selectedPart && 'unitCost' in selectedPart ? selectedPart.unitCost : undefined;
    setUnitCost(cost ?? undefined);
    setWarehouseLocation((selectedPart as PartDetailDTO | null)?.warehouseLocation || 'KHO-A-01-K1');
    if (!selectedPart || cost != null) return;

    let active = true;
    fetchPartById(selectedPart.partId)
      .then((detail) => {
        if (!active) return;
        if (!costEdited.current) setUnitCost(detail.unitCost ?? undefined);
        if (!initialPart && !locationEdited.current && detail.warehouseLocation) {
          setWarehouseLocation(detail.warehouseLocation);
        }
      })
      .catch(() => {
        // Khi không tải được giá vốn, nhân viên vẫn có thể nhập tay.
      });
    return () => { active = false; };
  }, [isOpen, selectedPart, initialPart]);

  const handleSelectPart = (part: PartSummaryDTO) => {
    setSelectedPart(part);
    setSearchResults([]);
    setSearchQuery('');
    setPreviewResult(null);
    setErrorMessage(null);
  };

  // Mutation Preview WAC
  const previewMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPart) throw new Error('Vui lòng chọn phụ tùng cần nhập kho');
      if (!quantity || quantity <= 0) throw new Error('Số lượng nhập phải lớn hơn 0');
      if (unitCost === undefined) throw new Error('Vui lòng nhập đơn giá vốn đợt nhập');
      if (unitCost < 0) throw new Error('Đơn giá vốn không được âm');

      const dto: StockInboundRequestDTO = {
        quantity: Number(quantity),
        unitCost: Number(unitCost),
        warehouseLocation: warehouseLocation.trim() || undefined,
        referenceNumber: referenceNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      };

      return previewStockInbound(selectedPart.partId, dto);
    },
    onSuccess: (data) => {
      setPreviewResult(data);
      setErrorMessage(null);
    },
    onError: (err: unknown) => {
      setPreviewResult(null);
      if (err instanceof PartsApiError) {
        setErrorMessage(`Lỗi ${err.status}: ${err.message}`);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Không thể tính toán xem trước giá vốn');
      }
    },
  });

  // Mutation Xác nhận nhập kho
  const executeMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPart) throw new Error('Vui lòng chọn phụ tùng cần nhập kho');
      if (!quantity || quantity <= 0) throw new Error('Số lượng nhập phải lớn hơn 0');
      if (unitCost === undefined) throw new Error('Vui lòng nhập đơn giá vốn đợt nhập');
      if (unitCost < 0) throw new Error('Đơn giá vốn không được âm');

      const dto: StockInboundRequestDTO = {
        quantity: Number(quantity),
        unitCost: Number(unitCost),
        warehouseLocation: warehouseLocation.trim() || undefined,
        referenceNumber: referenceNumber.trim() || undefined,
        notes: notes.trim() || undefined,
      };

      return executeStockInbound(selectedPart.partId, dto);
    },
    onSuccess: (data) => {
      setExecutionResult(data);
      setErrorMessage(null);
      // Invalidate toàn bộ cache để giao diện tồn kho và catalog cập nhật ngay lập tức
      queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['staff-parts-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['staff-parts-low-stock'] });
      queryClient.invalidateQueries({ queryKey: ['staff-part-detail'] });

      if (onSuccess) {
        onSuccess(data);
      }
    },
    onError: (err: unknown) => {
      if (err instanceof PartsApiError) {
        setErrorMessage(
          err.status === 409
            ? `Xung đột nhập kho (409): ${err.message}. Vui lòng kiểm tra lại mã chứng từ hoặc khóa tồn kho.`
            : err.status === 503
            ? `Lỗi kết nối máy chủ (503): ${err.message}`
            : `Lỗi máy chủ (${err.status}): ${err.message}`,
        );
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Nhập kho thất bại do lỗi không xác định.');
      }
    },
  });

  const formatVND = (num: number) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        {/* HEADER MODAL */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-emerald-100 p-2 text-emerald-700">
              <ArrowDownToLine size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Phiếu Nhập Kho Phụ Tùng (Stock Inbound)
              </h2>
              <p className="text-xs text-slate-500">
                Nhập kho vật lý & Tính lại giá vốn bình quân gia quyền (Weighted Average Cost - WAC)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY MODAL */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* BANNER THÀNH CÔNG NẾU ĐÃ NHẬP KHO */}
          {executionResult && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
                <CheckCircle2 size={18} />
                <span>Nhập kho phụ tùng thành công!</span>
              </div>
              <p className="mt-2 text-slate-700">
                Mã phụ tùng: <strong className="font-mono">{executionResult.partNumber}</strong> | Mã giao dịch:{' '}
                <code className="bg-emerald-100/80 px-1 py-0.5 rounded text-[11px] font-mono">
                  {executionResult.transactionId || 'Đã ghi nhận'}
                </code>
              </p>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-emerald-200/60 pt-3">
                <div>
                  <div className="text-[11px] text-emerald-700">Số lượng nhập</div>
                  <div className="font-bold text-emerald-900">+{executionResult.addedQuantity}</div>
                </div>
                <div>
                  <div className="text-[11px] text-emerald-700">Tồn mới trên tay</div>
                  <div className="font-bold text-emerald-900">{executionResult.newQuantityOnHand}</div>
                </div>
                <div>
                  <div className="text-[11px] text-emerald-700">Tồn khả dụng</div>
                  <div className="font-bold text-emerald-900">{executionResult.quantityAvailable}</div>
                </div>
                <div>
                  <div className="text-[11px] text-emerald-700">Giá vốn WAC mới</div>
                  <div className="font-bold text-emerald-900">{formatVND(executionResult.newUnitCost)}</div>
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 transition-colors"
                >
                  Đóng & Hoàn tất
                </button>
              </div>
            </div>
          )}

          {/* BANNER THÔNG BÁO LỖI */}
          {errorMessage && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-800 flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="font-bold">Lỗi xử lý giao dịch:</div>
                <p className="mt-0.5">{errorMessage}</p>
                {errorMessage.includes('Timeout') && (
                  <p className="mt-1 text-[11px] text-red-700 italic">
                    Lưu ý an toàn: Máy chủ phản hồi quá thời gian chờ. Vui lòng kiểm tra lại danh sách tồn kho trước khi bấm xác nhận lại để tránh trùng lặp.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-red-400 hover:text-red-600"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* 1. KHU VỰC CHỌN HOẶC HIỂN THỊ PHỤ TÙNG */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              1. Phụ tùng nhập kho <span className="text-red-500">*</span>
            </label>
            {selectedPart ? (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-white p-2 border border-slate-200 text-slate-700 shadow-2xs">
                    <Package size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded">
                        {selectedPart.partNumber}
                      </span>
                      <span className="text-xs text-slate-400">ĐVT: {selectedPart.unit}</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-1">{selectedPart.partName}</h4>
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                      <span>
                        Tồn thực tế: <strong>{selectedPart.quantityOnHand ?? 0} {selectedPart.unit}</strong>
                      </span>
                      <span>
                        Khả dụng: <strong>{selectedPart.quantityAvailable ?? 0} {selectedPart.unit}</strong>
                      </span>
                      <span>
                        Giá bán niêm yết: <strong>{formatVND(selectedPart.retailPrice)}</strong>
                      </span>
                    </div>
                  </div>
                </div>
                {!initialPart && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPart(null);
                      setPreviewResult(null);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Đổi mã khác
                  </button>
                )}
              </div>
            ) : (
              <div className="relative">
                <div className="relative">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchParts(e.target.value)}
                    placeholder="Tìm theo mã SKU (ví dụ: PT-000001) hoặc tên linh kiện..."
                    className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-hidden"
                  />
                  {isSearching && (
                    <RefreshCw size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
                  )}
                </div>

                {/* Kết quả tìm kiếm dropdown */}
                {searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-20 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
                    {searchResults.map((item) => (
                      <button
                        key={item.partId}
                        type="button"
                        onClick={() => handleSelectPart(item)}
                        className="w-full text-left px-4 py-2.5 text-xs border-b border-slate-100 last:border-b-0 hover:bg-slate-50 flex items-center justify-between"
                      >
                        <div>
                          <span className="font-mono font-bold text-red-700">{item.partNumber}</span>
                          <span className="ml-2 font-medium text-slate-800">{item.partName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Tồn: {item.quantityOnHand} {item.unit}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. THÔNG TIN PHIẾU NHẬP VÀ ĐƠN GIÁ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Số lượng nhập kho <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Boxes size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={quantity || ''}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setQuantity(isNaN(val) ? 0 : val);
                    setPreviewResult(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
                  placeholder="Nhập số lượng (Ví dụ: 50)"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Đơn giá vốn đợt nhập (VNĐ) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <DollarSign size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={unitCost ?? ''}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    costEdited.current = true;
                    setUnitCost(isNaN(val) ? undefined : val);
                    setPreviewResult(null);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
                  placeholder="Đơn giá vốn đợt nhập"
                  required
                />
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5 block">
                {unitCost !== undefined ? formatVND(unitCost) : 'Vui lòng nhập giá vốn nếu chưa có dữ liệu'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Số hóa đơn / Chứng từ tham chiếu
              </label>
              <div className="relative">
                <FileText size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  maxLength={64}
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Ví dụ: NK-202611-001 hoặc HD-9988"
                  className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Vị trí lưu kho mới (Kệ/Ô)
              </label>
              <div className="relative">
                <Warehouse size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  maxLength={64}
                  value={warehouseLocation}
                  onChange={(e) => {
                    locationEdited.current = true;
                    setWarehouseLocation(e.target.value);
                  }}
                  placeholder="Ví dụ: KHO-A-01-K1"
                  className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Ghi chú nghiệp vụ nhập kho
            </label>
            <textarea
              rows={2}
              maxLength={255}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú về lô hàng, chất lượng bao bì hoặc nhà cung cấp..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-red-500 focus:outline-hidden resize-none"
            />
          </div>

          {/* 3. KHUNG HIỂN THỊ XEM TRƯỚC GIÁ VỐN WAC (PREVIEW BOX) */}
          {previewResult && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900 animate-in fade-in duration-150">
              <div className="flex items-center justify-between font-bold text-blue-900 pb-2 border-b border-blue-200/60">
                <div className="flex items-center gap-1.5">
                  <Calculator size={16} />
                  <span>Kết quả Xem trước Giá vốn WAC (Backend Simulation)</span>
                </div>
                <span className="text-[11px] font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                  Chưa ghi Database
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Cột 1: Tồn kho biến động */}
                <div className="space-y-1.5 bg-white/70 rounded-lg p-3 border border-blue-100">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                    Tồn kho vật lý (OnHand)
                  </div>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-slate-600">Tồn kho hiện tại:</span>
                    <span className="font-semibold text-slate-800">{previewResult.previousQuantity}</span>
                  </div>
                  <div className="flex items-baseline justify-between text-xs text-emerald-700 font-medium">
                    <span>Số lượng nhập thêm:</span>
                    <span>+{previewResult.addedQuantity}</span>
                  </div>
                  <div className="border-t border-slate-200 pt-1.5 flex items-baseline justify-between font-bold text-sm text-slate-900">
                    <span>Tồn kho sau nhập:</span>
                    <span className="text-emerald-700">{previewResult.newQuantityOnHand}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex justify-between">
                    <span>Khả dụng sau nhập:</span>
                    <span className="font-semibold text-slate-700">{previewResult.quantityAvailable}</span>
                  </div>
                </div>

                {/* Cột 2: Giá vốn WAC biến động */}
                <div className="space-y-1.5 bg-white/70 rounded-lg p-3 border border-blue-100">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                    Giá vốn bình quân (WAC)
                  </div>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-slate-600">Giá vốn hiện tại:</span>
                    <span className="font-semibold text-slate-800">
                      {formatVND(previewResult.previousUnitCost || 0)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between text-xs text-blue-700 font-medium">
                    <span>Đơn giá nhập đợt này:</span>
                    <span>{unitCost != null ? formatVND(unitCost) : '—'}</span>
                  </div>
                  <div className="border-t border-slate-200 pt-1.5 flex items-baseline justify-between font-bold text-sm text-blue-900">
                    <span>Giá vốn WAC mới:</span>
                    <span className="text-blue-800">{formatVND(previewResult.newUnitCost)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center justify-between">
                    <span>Biến động:</span>
                    <span className="flex items-center gap-1 font-semibold">
                      {previewResult.newUnitCost >= (previewResult.previousUnitCost || 0) ? (
                        <>
                          <TrendingUp size={12} className="text-red-500" />
                          <span className="text-red-600">
                            +
                            {formatVND(
                              previewResult.newUnitCost - (previewResult.previousUnitCost || 0),
                            )}
                          </span>
                        </>
                      ) : (
                        <>
                          <TrendingDown size={12} className="text-emerald-500" />
                          <span className="text-emerald-600">
                            -
                            {formatVND(
                              (previewResult.previousUnitCost || 0) - previewResult.newUnitCost,
                            )}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER MODAL & CỤM NÚT THAO TÁC */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-6 py-4">
          <div className="text-xs text-slate-500">
            {executionResult ? (
              <span className="text-emerald-700 font-semibold">Giao dịch đã hoàn thành.</span>
            ) : previewResult ? (
              <span className="text-blue-700 font-semibold">Đã xem trước kết quả WAC.</span>
            ) : (
              <span>Vui lòng xem trước giá vốn trước khi xác nhận nhập kho.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={executeMutation.isPending}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors"
            >
              Hủy
            </button>

            {/* NÚT XEM TRƯỚC GIÁ VỐN */}
            {!executionResult && (
              <button
                type="button"
                onClick={() => previewMutation.mutate()}
                disabled={!selectedPart || !quantity || quantity <= 0 || previewMutation.isPending || executeMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-600 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50 transition-colors"
              >
                {previewMutation.isPending ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Đang tính toán WAC...</span>
                  </>
                ) : (
                  <>
                    <Calculator size={14} />
                    <span>Xem trước WAC</span>
                  </>
                )}
              </button>
            )}

            {/* NÚT XÁC NHẬN NHẬP KHO */}
            {!executionResult && (
              <button
                type="button"
                onClick={() => executeMutation.mutate()}
                disabled={
                  !selectedPart ||
                  !quantity ||
                  quantity <= 0 ||
                  executeMutation.isPending ||
                  previewMutation.isPending
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 shadow-xs transition-colors"
              >
                {executeMutation.isPending ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Đang ghi nhận kho...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={14} />
                    <span>Xác nhận nhập kho</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
