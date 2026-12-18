import { DropdownSelect } from '../../../shared/components/dropdown-select';
import React, { useState, useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  PackageSearch,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Truck,
  ArrowRight,
  X,
  Factory,
  Ban,
  ShieldAlert,
} from 'lucide-react';
import type { PartReorderSuggestionDTO, ReorderSuggestionsQueryParams } from '@mekong/types';
import { fetchReorderSuggestions } from '../services/parts-api';
import { PartVehicleCategoryFilters } from './PartVehicleCategoryFilters';
import {
  DEFAULT_CAR_MODEL,
  DEFAULT_PART_CATEGORY,
  fetchWithModelAndCategory,
} from '../utils/part-filters';
import { usePartsPermissions } from '../utils/parts-permissions';

interface ReorderSuggestionsTabProps {
  onNavigateToCreatePO?: (item: { partNumber: string; quantity: number }) => void;
  canCreatePO?: boolean;
}

const WAREHOUSE_ZONES = [
  { label: 'Tất cả khu vực', value: '' },
  { label: 'Khu A (KHO-A)', value: 'KHO-A' },
  { label: 'Khu B (KHO-B)', value: 'KHO-B' },
  { label: 'Khu C (KHO-C)', value: 'KHO-C' },
];

export function ReorderSuggestionsTab({
  onNavigateToCreatePO,
  canCreatePO,
}: ReorderSuggestionsTabProps) {
  const searchInputId = useId();
  const { canBackorder } = usePartsPermissions();
  const allowCreatePO = canCreatePO ?? canBackorder;

  // Filters & Pagination State
  const [keyword, setKeyword] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_CAR_MODEL);
  const [selectedCategory, setSelectedCategory] = useState<string>(DEFAULT_PART_CATEGORY);
  const [location, setLocation] = useState('');
  const [onlySuggested, setOnlySuggested] = useState(false);
  const [page, setPage] = useState(0);
  const [pageSize] = useState(20);
  const [sort, setSort] = useState('suggestedOrderQuantity,desc');

  // Confirmation modal state before navigating to Create PO
  const [confirmTargetItem, setConfirmTargetItem] = useState<PartReorderSuggestionDTO | null>(null);

  // Query reorder suggestions from Backend PR #59
  const queryParams: ReorderSuggestionsQueryParams = {
    keyword: keyword.trim() || undefined,
    location: location.trim() || undefined,
    onlySuggested,
    page,
    size: pageSize,
    sort,
  };

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['parts', 'reorder-suggestions', queryParams, selectedModel, selectedCategory],
    queryFn: () => {
      if (selectedModel === DEFAULT_CAR_MODEL && selectedCategory === DEFAULT_PART_CATEGORY) {
        return fetchReorderSuggestions(queryParams);
      }
      return fetchWithModelAndCategory(
        (backendKeyword, p, size) =>
          fetchReorderSuggestions({
            keyword: backendKeyword || undefined,
            location: location.trim() || undefined,
            onlySuggested,
            page: p,
            size,
            sort,
          }),
        {
          model: selectedModel,
          category: selectedCategory,
          keyword,
          page,
          size: pageSize,
        },
      );
    },
    staleTime: 30000,
  });

  const handleOpenConfirmModal = (item: PartReorderSuggestionDTO) => {
    if (item.suggestedOrderQuantity <= 0 || item.commercialStatus === 'DISCONTINUED') return;
    setConfirmTargetItem(item);
  };

  const handleConfirmNavigatePO = () => {
    if (!confirmTargetItem) return;
    const itemToFill = {
      partNumber: confirmTargetItem.partNumber,
      quantity: confirmTargetItem.suggestedOrderQuantity,
    };
    setConfirmTargetItem(null);
    if (onNavigateToCreatePO) {
      onNavigateToCreatePO(itemToFill);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. BANNER GIỚI THIỆU TÍNH NĂNG & QUY TẮC NGHIỆP VỤ */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
        <div className="flex items-start gap-3">
          <PackageSearch className="h-5 w-5 text-indigo-700 shrink-0 mt-0.5" />
          <div className="text-xs text-indigo-900 leading-relaxed space-y-1">
            <h4 className="font-bold text-sm">
              Đề Xuất Đặt Hàng Bổ Sung Tồn Kho Thông Minh (Smart Reorder Suggestions)
            </h4>
            <p>
              Thuật toán Backend tự động tính toán nhu cầu đặt thêm dựa trên:
              <span className="font-semibold"> Định mức an toàn (Safety Stock)</span>,
              <span className="font-semibold"> Tồn khả dụng hiện tại (Available)</span>, và
              <span className="font-semibold"> Số lượng hàng OEM đang trên đường vận chuyển về kho (Incoming)</span>.
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-indigo-800 pt-1 border-t border-indigo-200/60 font-medium">
              <span>• Công thức Backend: <code>Cần đặt = Max(0, (Mức an toàn - Tồn khả dụng) - Hàng OEM đang về)</code></span>
              <span>• Thuần tra cứu (Read-only), không tự động tạo đơn nếu chưa có xác nhận từ người quản lý kho.</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. FILTER & TOOLBAR */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between shadow-xs">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          {/* Keyword Search */}
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              id={searchInputId}
              type="text"
              placeholder="Tìm theo mã SKU hoặc tên phụ tùng..."
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(0);
              }}
              className="w-full rounded-lg border border-slate-200 pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => {
                  setKeyword('');
                  setPage(0);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Location Filter */}
          <DropdownSelect
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:border-indigo-500 focus:outline-hidden"
          >
            {WAREHOUSE_ZONES.map((z) => (
              <option key={z.value} value={z.value}>
                {z.label}
              </option>
            ))}
          </DropdownSelect>

          {/* Sort Selector */}
          <DropdownSelect
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(0);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 bg-white focus:border-indigo-500 focus:outline-hidden"
          >
            <option value="suggestedOrderQuantity,desc">Cần đặt nhiều nhất trước</option>
            <option value="suggestedOrderQuantity,asc">Cần đặt ít nhất trước</option>
            <option value="quantityAvailable,asc">Tồn khả dụng ít nhất</option>
            <option value="minSafetyStock,desc">Định mức an toàn cao nhất</option>
            <option value="partNumber,asc">Mã phụ tùng (A - Z)</option>
          </DropdownSelect>

          <PartVehicleCategoryFilters
            selectedModel={selectedModel}
            onModelChange={(model) => {
              setSelectedModel(model);
              setPage(0);
            }}
            selectedCategory={selectedCategory}
            onCategoryChange={(cat) => {
              setSelectedCategory(cat);
              setPage(0);
            }}
            onReset={() => {
              setSelectedModel(DEFAULT_CAR_MODEL);
              setSelectedCategory(DEFAULT_PART_CATEGORY);
              setPage(0);
            }}
          />

          {/* Only Suggested Toggle */}
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 hover:bg-slate-100 transition-colors">
            <input
              type="checkbox"
              checked={onlySuggested}
              onChange={(e) => {
                setOnlySuggested(e.target.checked);
                setPage(0);
              }}
              className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500"
            />
            <span>Chỉ xem phụ tùng cần đặt (Cần đặt &gt; 0)</span>
          </label>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
        >
          <RefreshCw size={13} className={isFetching ? 'animate-spin text-indigo-600' : ''} />
          Làm mới
        </button>
      </div>

      {/* 3. SUGGESTIONS TABLE */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-slate-500">
            <RefreshCw className="mx-auto h-8 w-8 animate-spin text-indigo-600" />
            <p className="mt-3 text-xs font-semibold">Đang tổng hợp dữ liệu tồn kho & hàng OEM đang về...</p>
          </div>
        ) : error ? (
          <div className="p-10 text-center text-red-600">
            <AlertTriangle className="mx-auto h-8 w-8 text-red-600" />
            <h4 className="mt-2 text-sm font-bold">Lỗi kết nối API Đề xuất đặt hàng</h4>
            <p className="mt-1 text-xs text-red-500 max-w-lg mx-auto">
              {error instanceof Error ? error.message : 'Không thể kết nối đến GET /api/v1/parts/inventory/reorder-suggestions.'}
            </p>
            <p className="mt-2 text-[11px] text-slate-500">
              (Lưu ý: API này phụ thuộc vào Backend PR #59 đang chờ merge vào nhánh develop).
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
            >
              <RefreshCw size={12} /> Thử lại
            </button>
          </div>
        ) : !data || data.content.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
            <h4 className="mt-2 text-xs font-bold text-slate-800">Không có đề xuất đặt hàng nào</h4>
            <p className="mt-1 text-[11px] text-slate-500">
              {onlySuggested
                ? 'Hiện tại toàn bộ phụ tùng đều đạt hoặc vượt định mức tồn an toàn (hoặc đã có đơn OEM đang về bù đắp).'
                : 'Không tìm thấy phụ tùng phù hợp với điều kiện tìm kiếm.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Mã SKU & Phụ tùng</th>
                  <th className="px-3 py-3">Vị trí kho</th>
                  <th className="px-3 py-3 text-center">ĐVT</th>
                  <th className="px-3 py-3 text-center">Tồn thực tế</th>
                  <th className="px-3 py-3 text-center">Đã giữ</th>
                  <th className="px-3 py-3 text-center">Tồn khả dụng</th>
                  <th className="px-3 py-3 text-center">Định mức an toàn</th>
                  <th className="px-3 py-3 text-center bg-blue-50/50 text-blue-900">
                    <span className="flex items-center justify-center gap-1">
                      <Truck size={12} className="text-blue-600" />
                      OEM đang về
                    </span>
                  </th>
                  <th className="px-3 py-3 text-center bg-amber-50/60 text-amber-900 font-extrabold">
                    Cần đặt thêm
                  </th>
                  <th className="px-4 py-3">Lý do phân tích từ hệ thống</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {data.content.map((item) => {
                  const needsOrder = item.suggestedOrderQuantity > 0;
                  const isDiscontinued = item.commercialStatus === 'DISCONTINUED';

                  return (
                    <tr
                      key={item.partId}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        needsOrder ? 'bg-amber-50/30' : ''
                      }`}
                    >
                      {/* Mã SKU & Tên */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{item.partNumber}</span>
                          {isDiscontinued && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-slate-200 px-1.5 py-0.2 text-[10px] font-bold text-slate-700 line-through">
                              <Ban size={9} /> Ngừng KD
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-1">{item.partName}</p>
                      </td>

                      {/* Vị trí kho */}
                      <td className="px-3 py-3">
                        <span className="font-mono text-[11px] text-slate-600">
                          {item.warehouseLocation || <span className="text-slate-400 italic">Chưa gán</span>}
                        </span>
                      </td>

                      {/* Đơn vị */}
                      <td className="px-3 py-3 text-center text-slate-600">{item.unit}</td>

                      {/* Tồn thực tế */}
                      <td className="px-3 py-3 text-center font-semibold text-slate-800">
                        {item.quantityOnHand}
                      </td>

                      {/* Đã giữ */}
                      <td className="px-3 py-3 text-center text-amber-600 font-semibold">
                        {item.quantityReserved}
                      </td>

                      {/* Tồn khả dụng */}
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`font-bold ${
                            item.quantityAvailable < item.minSafetyStock
                              ? 'text-red-600'
                              : 'text-emerald-700'
                          }`}
                        >
                          {item.quantityAvailable}
                        </span>
                      </td>

                      {/* Định mức an toàn */}
                      <td className="px-3 py-3 text-center font-bold text-slate-700">
                        {item.minSafetyStock}
                      </td>

                      {/* Hàng OEM đang về */}
                      <td className="px-3 py-3 text-center bg-blue-50/30">
                        {item.incomingQuantity > 0 ? (
                          <span
                            className="inline-flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 font-bold text-blue-800 text-[11px]"
                            title="Hàng đang trên đường vận chuyển từ các đơn OEM (chưa về kho)"
                          >
                            <Truck size={10} /> +{item.incomingQuantity}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">0</span>
                        )}
                      </td>

                      {/* Số lượng cần đặt thêm */}
                      <td className="px-3 py-3 text-center bg-amber-50/30">
                        {needsOrder ? (
                          <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-black text-white shadow-xs">
                            <ShieldAlert size={12} /> {item.suggestedOrderQuantity} {item.unit}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 size={11} /> Đủ hàng
                          </span>
                        )}
                      </td>

                      {/* Lý do đề xuất từ Backend */}
                      <td className="px-4 py-3 max-w-[280px]">
                        <span className="text-[11px] text-slate-600 line-clamp-2" title={item.reason}>
                          {item.reason}
                        </span>
                      </td>

                      {/* Nút Tạo đơn PO */}
                      <td className="px-4 py-3 text-right">
                        {needsOrder && !isDiscontinued ? (
                          allowCreatePO ? (
                            <button
                              type="button"
                              onClick={() => handleOpenConfirmModal(item)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 transition-colors"
                            >
                              <Factory size={13} />
                              Tạo đơn PO
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Chỉ xem</span>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Không cần đặt</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 4. PHÂN TRANG */}
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Trang {data.page + 1} / {data.totalPages} ({data.totalElements} phụ tùng)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.first}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Trang trước
              </button>
              <button
                type="button"
                disabled={data.last}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5. MODAL XÁC NHẬN CHUYỂN SANG TẠO ĐƠN OEM */}
      {confirmTargetItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2 text-indigo-700 font-bold text-sm">
              <Factory size={20} />
              <span>Xác nhận Lập đơn đặt hàng OEM</span>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Mã linh kiện:</span>
                <span className="font-mono font-bold text-slate-900">{confirmTargetItem.partNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tên linh kiện:</span>
                <span className="font-semibold text-slate-800">{confirmTargetItem.partName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tồn khả dụng:</span>
                <span className="font-bold text-red-600">{confirmTargetItem.quantityAvailable} {confirmTargetItem.unit}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Định mức an toàn:</span>
                <span className="font-semibold text-slate-800">{confirmTargetItem.minSafetyStock} {confirmTargetItem.unit}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Hàng OEM đang về:</span>
                <span className="font-bold text-blue-700">+{confirmTargetItem.incomingQuantity} {confirmTargetItem.unit}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm">
                <span className="font-bold text-slate-900">Số lượng cần đặt:</span>
                <span className="font-black text-red-600">{confirmTargetItem.suggestedOrderQuantity} {confirmTargetItem.unit}</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Hệ thống sẽ điều hướng bạn sang giao diện <strong className="text-slate-900">Đơn đặt hàng hãng OEM</strong> và tự động điền sẵn mã phụ tùng cùng số lượng đề xuất vào form.
              <br />
              <span className="text-amber-700 font-semibold">
                * Lưu ý: Đơn hàng sẽ KHÔNG tự động gửi nếu bạn chưa xác nhận lưu tại màn hình OEM.
              </span>
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmTargetItem(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmNavigatePO}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition-colors shadow-xs"
              >
                <span>Chuyển sang Đơn OEM</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
