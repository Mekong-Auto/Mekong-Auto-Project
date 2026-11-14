import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  Package,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Eye,
  Boxes,
  Layers,
  ArrowUpDown,
  Filter,
  PlusCircle,
  Info,
  ShieldCheck,
  Check,
  TrendingDown,
} from 'lucide-react';
import type { PartDetailDTO, PartInventoryDTO, StockStatus } from '@mekong/types';
import {
  fetchParts,
  fetchPartById,
  fetchInventory,
  fetchLowStock,
} from '../../features/parts/services/parts-api';

export type PartsTabType = 'catalog' | 'inventory' | 'low-stock';

interface PartsCatalogPageProps {
  initialTab?: PartsTabType;
}

const WAREHOUSE_ZONES = [
  { label: 'Tất cả khu vực', value: '' },
  { label: 'Khu A (KHO-A)', value: 'KHO-A' },
  { label: 'Khu B (KHO-B)', value: 'KHO-B' },
  { label: 'Khu C (KHO-C)', value: 'KHO-C' },
  { label: 'Khu D (KHO-D)', value: 'KHO-D' },
  { label: 'Khu E (KHO-E)', value: 'KHO-E' },
  { label: 'Khu F (KHO-F)', value: 'KHO-F' },
];

export function PartsCatalogPage({ initialTab = 'catalog' }: PartsCatalogPageProps) {
  const [activeTab, setActiveTab] = useState<PartsTabType>(initialTab);

  // Tab 1: Catalog state
  const [catalogKeyword, setCatalogKeyword] = useState('');
  const [catalogPage, setCatalogPage] = useState(0);
  const [catalogSort, setCatalogSort] = useState('partNumber,asc');

  // Tab 2: Inventory state
  const [inventoryKeyword, setInventoryKeyword] = useState('');
  const [inventoryLocation, setInventoryLocation] = useState('');
  const [inventoryStatus, setInventoryStatus] = useState<StockStatus | ''>('');
  const [inventoryPage, setInventoryPage] = useState(0);
  const [inventorySort, setInventorySort] = useState('partNumber,asc');

  // Tab 3: Low-stock state
  const [lowStockKeyword, setLowStockKeyword] = useState('');
  const [lowStockLocation, setLowStockLocation] = useState('');
  const [lowStockPage, setLowStockPage] = useState(0);
  const [lowStockSort, setLowStockSort] = useState('quantityAvailable,asc');

  // Modal Chi tiết phụ tùng
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  // Modal xem thông báo nhập kho sắp tới
  const [inboundPartTarget, setInboundPartTarget] = useState<PartInventoryDTO | null>(null);

  // 1. Query Catalog (GET /api/v1/parts)
  const {
    data: catalogData,
    isPending: isCatalogPending,
    isError: isCatalogError,
    error: catalogError,
    isFetching: isCatalogFetching,
    refetch: refetchCatalog,
  } = useQuery({
    queryKey: ['staff-parts-catalog', catalogKeyword, catalogPage, catalogSort],
    queryFn: () =>
      fetchParts({ keyword: catalogKeyword, page: catalogPage, size: 20, sort: catalogSort }),
    enabled: activeTab === 'catalog',
    retry: false,
  });

  // 2. Query Inventory (GET /api/v1/parts/inventory)
  const {
    data: inventoryData,
    isPending: isInventoryPending,
    isError: isInventoryError,
    error: inventoryError,
    isFetching: isInventoryFetching,
    refetch: refetchInventory,
  } = useQuery({
    queryKey: [
      'staff-parts-inventory',
      inventoryKeyword,
      inventoryLocation,
      inventoryStatus,
      inventoryPage,
      inventorySort,
    ],
    queryFn: () =>
      fetchInventory({
        keyword: inventoryKeyword,
        location: inventoryLocation,
        status: inventoryStatus || undefined,
        page: inventoryPage,
        size: 20,
        sort: inventorySort,
      }),
    enabled: activeTab === 'inventory',
    retry: false,
  });

  // 3. Query Low-Stock Alerts (GET /api/v1/parts/inventory/low-stock)
  const {
    data: lowStockData,
    isPending: isLowStockPending,
    isError: isLowStockError,
    error: lowStockError,
    isFetching: isLowStockFetching,
    refetch: refetchLowStock,
  } = useQuery({
    queryKey: ['staff-parts-low-stock', lowStockKeyword, lowStockLocation, lowStockPage, lowStockSort],
    queryFn: () =>
      fetchLowStock({
        keyword: lowStockKeyword,
        location: lowStockLocation,
        page: lowStockPage,
        size: 20,
        sort: lowStockSort,
      }),
    enabled: activeTab === 'low-stock',
    retry: false,
  });

  // Query chi tiết theo UUID khi bấm icon Xem
  const { data: detail, isPending: isDetailPending } = useQuery({
    queryKey: ['staff-part-detail', selectedPartId],
    queryFn: () => (selectedPartId ? fetchPartById(selectedPartId) : null),
    enabled: !!selectedPartId,
  });

  const formatVND = (num: number) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);

  const renderBadge = (status: StockStatus) => {
    switch (status) {
      case 'IN_STOCK':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 size={12} /> Còn hàng
          </span>
        );
      case 'LOW_STOCK':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
            <AlertTriangle size={12} /> Sắp hết
          </span>
        );
      case 'OUT_OF_STOCK':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
            <XCircle size={12} /> Hết hàng
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
            Chưa có kho
          </span>
        );
    }
  };

  const handleRefetchCurrent = () => {
    if (activeTab === 'catalog') refetchCatalog();
    if (activeTab === 'inventory') refetchInventory();
    if (activeTab === 'low-stock') refetchLowStock();
  };

  const isCurrentFetching =
    (activeTab === 'catalog' && isCatalogFetching) ||
    (activeTab === 'inventory' && isInventoryFetching) ||
    (activeTab === 'low-stock' && isLowStockFetching);

  return (
    <div className="p-6">
      {/* 1. TIÊU ĐỀ PHÂN HỆ VÀ NÚT ĐỒNG BỘ DỮ LIỆU */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
              Mekong 3S Parts
            </span>
            <span className="text-xs text-slate-400">Backend API: :8085</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Quản lý Phụ tùng & Tồn kho Mekong Auto
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Phân hệ tác nghiệp dành cho Thủ kho (WAREHOUSE_STAFF) và Bộ phận Mua hàng.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRefetchCurrent}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
          >
            <RefreshCw size={14} className={isCurrentFetching ? 'animate-spin text-red-600' : ''} />
            Đồng bộ dữ liệu
          </button>
        </div>
      </div>

      {/* 2. THANH ĐIỀU HƯỚNG TAB 3 MÀN HÌNH */}
      <div className="mt-6 flex border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold transition-all ${
            activeTab === 'catalog'
              ? 'border-red-600 text-red-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
          }`}
        >
          <Package size={16} />
          <span>Danh mục Phụ tùng (Catalog)</span>
          {catalogData?.totalElements ? (
            <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {catalogData.totalElements.toLocaleString('vi-VN')}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('inventory')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold transition-all ${
            activeTab === 'inventory'
              ? 'border-red-600 text-red-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
          }`}
        >
          <Boxes size={16} />
          <span>Quản lý Tồn kho Thực tế (Inventory View)</span>
          {inventoryData?.totalElements ? (
            <span className="ml-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {inventoryData.totalElements.toLocaleString('vi-VN')}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('low-stock')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold transition-all ${
            activeTab === 'low-stock'
              ? 'border-red-600 text-red-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
          }`}
        >
          <AlertTriangle size={16} className={activeTab === 'low-stock' ? 'text-amber-600' : ''} />
          <span>Cảnh báo Sắp hết hàng (Low-stock)</span>
          <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
            {lowStockData?.totalElements ?? 188}
          </span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: DANH MỤC PHỤ TÙNG (PARTS CATALOG)                  */}
      {/* ========================================================= */}
      {activeTab === 'catalog' && (
        <div className="mt-4">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                value={catalogKeyword}
                onChange={(e) => {
                  setCatalogKeyword(e.target.value);
                  setCatalogPage(0);
                }}
                placeholder="Tìm kiếm theo mã SKU hoặc tên linh kiện..."
                className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-red-500 focus:outline-none"
              />
            </div>

            <select
              value={catalogSort}
              onChange={(e) => setCatalogSort(e.target.value)}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"
            >
              <option value="partNumber,asc">Mã phụ tùng (A - Z)</option>
              <option value="partName,asc">Tên phụ tùng (A - Z)</option>
              <option value="retailPrice,asc">Giá bán thấp đến cao</option>
              <option value="retailPrice,desc">Giá bán cao đến thấp</option>
            </select>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4">Mã SKU</th>
                  <th className="py-3 px-4">Tên phụ tùng & Dòng xe</th>
                  <th className="py-3 px-3">Đơn vị</th>
                  <th className="py-3 px-4 text-right">Giá niêm yết</th>
                  <th className="py-3 px-4 text-center">Tồn khả dụng</th>
                  <th className="py-3 px-4 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isCatalogPending ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <RefreshCw className="mx-auto size-6 animate-spin text-red-600" />
                      <p className="mt-2 text-xs">Đang nạp danh mục phụ tùng từ API...</p>
                    </td>
                  </tr>
                ) : isCatalogError ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-red-600">
                      <AlertTriangle className="mx-auto size-8 text-red-600" />
                      <p className="mt-2 text-sm font-bold">Lỗi kết nối máy chủ phụ tùng (GET /api/v1/parts)</p>
                      <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                        {catalogError instanceof Error
                          ? catalogError.message
                          : 'Không thể kết nối đến máy chủ parts-service:8085.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => refetchCatalog()}
                        disabled={isCatalogFetching}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-red-700"
                      >
                        <RefreshCw size={13} className={isCatalogFetching ? 'animate-spin' : ''} /> Thử kết nối lại
                      </button>
                    </td>
                  </tr>
                ) : catalogData?.content && catalogData.content.length > 0 ? (
                  catalogData.content.map((p) => (
                    <tr key={p.partId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.partNumber}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{p.partName}</td>
                      <td className="py-3 px-3 text-slate-600">{p.unit}</td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {formatVND(p.retailPrice)}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-700">
                        {p.quantityAvailable}
                      </td>
                      <td className="py-3 px-4 text-center">{renderBadge(p.stockStatus)}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedPartId(p.partId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye size={13} /> Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      Không tìm thấy phụ tùng phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Phân trang Catalog */}
            {catalogData && catalogData.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 p-4 text-xs text-slate-500">
                <span>
                  Trang <strong>{catalogData.page + 1}</strong> / <strong>{catalogData.totalPages}</strong> (
                  {catalogData.totalElements.toLocaleString('vi-VN')} phụ tùng)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={catalogData.first}
                    onClick={() => setCatalogPage((p) => Math.max(0, p - 1))}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={catalogData.last}
                    onClick={() => setCatalogPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50"
                  >
                    Trang sau
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: QUẢN LÝ TỒN KHO THỰC TẾ (INVENTORY VIEW)            */}
      {/* ========================================================= */}
      {activeTab === 'inventory' && (
        <div className="mt-4">
          {/* Bộ lọc đa tiêu chí cho Tồn kho */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center">
            {/* Ô tìm kiếm từ khóa */}
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                value={inventoryKeyword}
                onChange={(e) => {
                  setInventoryKeyword(e.target.value);
                  setInventoryPage(0);
                }}
                placeholder="Tìm mã SKU, tên phụ tùng..."
                className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-red-500 focus:outline-none"
              />
            </div>

            {/* Lọc theo Khu vực kho */}
            <div className="flex items-center gap-1.5">
              <MapPin size={14} className="text-slate-400 hidden sm:block" />
              <select
                value={inventoryLocation}
                onChange={(e) => {
                  setInventoryLocation(e.target.value);
                  setInventoryPage(0);
                }}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 bg-white"
              >
                {WAREHOUSE_ZONES.map((zone) => (
                  <option key={zone.value} value={zone.value}>
                    {zone.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Lọc theo Trạng thái tồn kho */}
            <select
              value={inventoryStatus}
              onChange={(e) => {
                setInventoryStatus(e.target.value as StockStatus | '');
                setInventoryPage(0);
              }}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 bg-white"
            >
              <option value="">Tất cả trạng thái tồn</option>
              <option value="IN_STOCK">Còn hàng (IN_STOCK)</option>
              <option value="LOW_STOCK">Sắp hết hàng (LOW_STOCK)</option>
              <option value="OUT_OF_STOCK">Hết hàng (OUT_OF_STOCK)</option>
            </select>

            {/* Sắp xếp */}
            <select
              value={inventorySort}
              onChange={(e) => setInventorySort(e.target.value)}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 bg-white"
            >
              <option value="partNumber,asc">Mã SKU (A - Z)</option>
              <option value="quantityAvailable,desc">Khả dụng: Cao đến Thấp</option>
              <option value="quantityAvailable,asc">Khả dụng: Thấp đến Cao</option>
              <option value="quantityOnHand,desc">Tồn thực có: Cao đến Thấp</option>
              <option value="warehouseLocation,asc">Vị trí kho (A - Z)</option>
            </select>
          </div>

          {/* Bảng dữ liệu Tồn kho chi tiết */}
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4">Mã SKU</th>
                  <th className="py-3 px-4">Tên phụ tùng</th>
                  <th className="py-3 px-3">Vị trí lưu kho</th>
                  <th className="py-3 px-3 text-center">Tồn thực tế</th>
                  <th className="py-3 px-3 text-center">Đang giữ chỗ</th>
                  <th className="py-3 px-3 text-center bg-emerald-50/60 font-bold text-emerald-800">
                    Khả dụng xuất
                  </th>
                  <th className="py-3 px-3 text-center">Mức an toàn</th>
                  <th className="py-3 px-4 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isInventoryPending ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      <RefreshCw className="mx-auto size-6 animate-spin text-red-600" />
                      <p className="mt-2 text-xs">Đang nạp dữ liệu tồn kho từ GET /api/v1/parts/inventory...</p>
                    </td>
                  </tr>
                ) : isInventoryError ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-red-600">
                      <AlertTriangle className="mx-auto size-8 text-red-600" />
                      <p className="mt-2 text-sm font-bold">
                        Lỗi kết nối máy chủ tồn kho (GET /api/v1/parts/inventory)
                      </p>
                      <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                        {inventoryError instanceof Error
                          ? inventoryError.message
                          : 'Không thể kết nối đến dịch vụ parts-service cổng 8085.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => refetchInventory()}
                        disabled={isInventoryFetching}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-red-700"
                      >
                        <RefreshCw size={13} className={isInventoryFetching ? 'animate-spin' : ''} /> Thử kết
                        nối lại
                      </button>
                    </td>
                  </tr>
                ) : inventoryData?.content && inventoryData.content.length > 0 ? (
                  inventoryData.content.map((item) => (
                    <tr key={item.partId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{item.partNumber}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{item.partName}</td>
                      <td className="py-3 px-3 font-mono text-slate-700">
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-bold">
                          <MapPin size={11} className="text-slate-400" />
                          {item.warehouseLocation || 'Chưa định vị'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-bold text-slate-800">
                        {item.quantityOnHand} <span className="font-normal text-slate-500">{item.unit}</span>
                      </td>
                      <td className="py-3 px-3 text-center font-semibold text-amber-600">
                        {item.quantityReserved} <span className="font-normal text-slate-500">{item.unit}</span>
                      </td>
                      <td className="py-3 px-3 text-center font-extrabold text-emerald-700 bg-emerald-50/30">
                        {item.quantityAvailable} <span className="font-normal text-slate-500">{item.unit}</span>
                      </td>
                      <td className="py-3 px-3 text-center font-medium text-slate-500">
                        {item.minSafetyStock} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-center">{renderBadge(item.stockStatus)}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedPartId(item.partId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Eye size={13} /> Chi tiết
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      Không tìm thấy bản ghi tồn kho nào khớp bộ lọc.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Phân trang Inventory */}
            {inventoryData && inventoryData.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 p-4 text-xs text-slate-500">
                <span>
                  Trang <strong>{inventoryData.page + 1}</strong> / <strong>{inventoryData.totalPages}</strong> (
                  {inventoryData.totalElements.toLocaleString('vi-VN')} bản ghi tồn kho)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={inventoryData.first}
                    onClick={() => setInventoryPage((p) => Math.max(0, p - 1))}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={inventoryData.last}
                    onClick={() => setInventoryPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50"
                  >
                    Trang sau
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: CẢNH BÁO SẮP HẾT HÀNG (LOW-STOCK ALERTS)           */}
      {/* ========================================================= */}
      {activeTab === 'low-stock' && (
        <div className="mt-4">
          {/* Banner Cảnh báo cho Thủ kho và Mua hàng */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 mb-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-900">
                  Phát hiện {lowStockData?.totalElements ?? 188} linh kiện chạm ngưỡng an toàn hoặc cạn kho
                </h3>
                <p className="mt-0.5 text-xs text-amber-800 leading-relaxed">
                  Các linh kiện dưới đây có số lượng tồn khả dụng nhỏ hơn hoặc bằng định mức an toàn tối thiểu (
                  <code>quantityAvailable &le; minSafetyStock</code>). Mặc định hệ thống ưu tiên các linh kiện cạn
                  kiệt nhất lên đầu trang để Thủ kho kịp thời lập phiếu đề xuất nhập kho.
                </p>
              </div>
            </div>
          </div>

          {/* Bộ lọc cho màn hình Low-stock */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                value={lowStockKeyword}
                onChange={(e) => {
                  setLowStockKeyword(e.target.value);
                  setLowStockPage(0);
                }}
                placeholder="Tìm linh kiện sắp hết theo SKU, tên..."
                className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <MapPin size={14} className="text-slate-400 hidden sm:block" />
              <select
                value={lowStockLocation}
                onChange={(e) => {
                  setLowStockLocation(e.target.value);
                  setLowStockPage(0);
                }}
                className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 bg-white"
              >
                {WAREHOUSE_ZONES.map((zone) => (
                  <option key={zone.value} value={zone.value}>
                    {zone.label}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={lowStockSort}
              onChange={(e) => setLowStockSort(e.target.value)}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 bg-white"
            >
              <option value="quantityAvailable,asc">Khả dụng: Cạn kiệt nhất lên đầu</option>
              <option value="quantityAvailable,desc">Khả dụng: Cao đến Thấp</option>
              <option value="partNumber,asc">Mã SKU (A - Z)</option>
              <option value="warehouseLocation,asc">Vị trí kho (A - Z)</option>
            </select>
          </div>

          {/* Bảng danh sách Cảnh báo thiếu hụt */}
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4">Mã SKU</th>
                  <th className="py-3 px-4">Tên phụ tùng</th>
                  <th className="py-3 px-3">Vị trí kho</th>
                  <th className="py-3 px-3 text-center">Tồn khả dụng</th>
                  <th className="py-3 px-3 text-center">Mức an toàn</th>
                  <th className="py-3 px-3 text-center text-red-700 font-bold">Cần bù kho tối thiểu</th>
                  <th className="py-3 px-4 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác đề xuất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLowStockPending ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      <RefreshCw className="mx-auto size-6 animate-spin text-amber-600" />
                      <p className="mt-2 text-xs">Đang quét danh sách cảnh báo thiếu hụt...</p>
                    </td>
                  </tr>
                ) : isLowStockError ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-red-600">
                      <AlertTriangle className="mx-auto size-8 text-red-600" />
                      <p className="mt-2 text-sm font-bold">
                        Lỗi kết nối máy chủ cảnh báo (GET /api/v1/parts/inventory/low-stock)
                      </p>
                      <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                        {lowStockError instanceof Error
                          ? lowStockError.message
                          : 'Không thể kết nối đến dịch vụ parts-service:8085.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => refetchLowStock()}
                        disabled={isLowStockFetching}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-red-700"
                      >
                        <RefreshCw size={13} className={isLowStockFetching ? 'animate-spin' : ''} /> Thử kết
                        nối lại
                      </button>
                    </td>
                  </tr>
                ) : lowStockData?.content && lowStockData.content.length > 0 ? (
                  lowStockData.content.map((item) => {
                    const shortage = Math.max(0, (item.minSafetyStock ?? 10) - (item.quantityAvailable ?? 0));
                    return (
                      <tr key={item.partId} className="hover:bg-amber-50/40 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{item.partNumber}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">{item.partName}</td>
                        <td className="py-3 px-3 font-mono text-slate-700">
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-bold">
                            <MapPin size={11} className="text-slate-400" />
                            {item.warehouseLocation || 'Chưa định vị'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-extrabold text-amber-700 bg-amber-50/50">
                          {item.quantityAvailable}{' '}
                          <span className="font-normal text-slate-500">{item.unit}</span>
                        </td>
                        <td className="py-3 px-3 text-center font-semibold text-slate-600">
                          {item.minSafetyStock} {item.unit}
                        </td>
                        <td className="py-3 px-3 text-center font-extrabold text-red-600 bg-red-50/40">
                          +{shortage} {item.unit}
                        </td>
                        <td className="py-3 px-4 text-center">{renderBadge(item.stockStatus)}</td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedPartId(item.partId)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              title="Xem chi tiết"
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInboundPartTarget(item)}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white shadow-xs hover:bg-red-700"
                            >
                              <PlusCircle size={13} /> Nhập kho
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      Tất cả linh kiện đều đạt mức an toàn tối thiểu!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Phân trang Low-stock */}
            {lowStockData && lowStockData.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 p-4 text-xs text-slate-500">
                <span>
                  Trang <strong>{lowStockData.page + 1}</strong> / <strong>{lowStockData.totalPages}</strong> (
                  {lowStockData.totalElements.toLocaleString('vi-VN')} linh kiện cảnh báo)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={lowStockData.first}
                    onClick={() => setLowStockPage((p) => Math.max(0, p - 1))}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={lowStockData.last}
                    onClick={() => setLowStockPage((p) => p + 1)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50"
                  >
                    Trang sau
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CHI TIẾT PHỤ TÙNG (DÙNG CHUNG CẢ 3 TAB)             */}
      {/* ========================================================= */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-red-600">
                  {detail.partNumber}
                </span>
                <h3 className="mt-2 text-base font-bold text-slate-900">{detail.partName}</h3>
              </div>
              {renderBadge(detail.stockStatus)}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500">Vị trí lưu kho</span>
                <div className="mt-1 flex items-center gap-1 font-mono font-bold text-slate-900">
                  <MapPin size={13} className="text-slate-400" />
                  {detail.warehouseLocation || 'Chưa định vị'}
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500">Quy cách đơn vị</span>
                <div className="mt-1 font-bold text-slate-900">{detail.unit}</div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500">Tồn kho vật lý (OnHand)</span>
                <div className="mt-1 text-sm font-bold text-slate-900">
                  {detail.quantityOnHand} {detail.unit}
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500">Đang giữ chỗ (Reserved)</span>
                <div className="mt-1 text-sm font-bold text-amber-600">
                  {detail.quantityReserved} {detail.unit}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
                <span className="text-emerald-700">Khả dụng xuất (Available)</span>
                <div className="mt-1 text-base font-extrabold text-emerald-800">
                  {detail.quantityAvailable} {detail.unit}
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <span className="text-slate-500">Định mức an toàn</span>
                <div className="mt-1 font-bold text-slate-900">
                  {detail.minSafetyStock} {detail.unit}
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-900 p-3.5 text-white">
              <div>
                <span className="text-[11px] text-slate-400">Giá bán lẻ niêm yết</span>
                <div className="text-lg font-bold text-white">{formatVND(detail.retailPrice)}</div>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400">Thời hạn bảo hành</span>
                <div className="text-sm font-bold text-emerald-400">{detail.warrantyMonths} tháng</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedPartId(null)}
              className="mt-5 w-full rounded-xl border border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Đóng cửa sổ
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: XEM TRƯỚC HÀNH ĐỘNG NHẬP KHO (SẴN SÀNG CHO GIAI ĐOẠN 2) */}
      {/* ========================================================= */}
      {inboundPartTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-red-600 font-bold">
              <PlusCircle size={18} />
              <span>Đề xuất Lập phiếu Nhập kho</span>
            </div>
            <h3 className="mt-2 text-sm font-bold text-slate-900">{inboundPartTarget.partName}</h3>
            <p className="font-mono text-xs text-slate-500">{inboundPartTarget.partNumber}</p>

            <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-relaxed">
              <div className="font-bold flex items-center gap-1 text-amber-900">
                <Info size={14} /> Trạng thái hiện tại:
              </div>
              <p className="mt-1">
                Tồn khả dụng hiện tại: <strong>{inboundPartTarget.quantityAvailable} {inboundPartTarget.unit}</strong> (Định mức an toàn: {inboundPartTarget.minSafetyStock} {inboundPartTarget.unit}).
              </p>
              <p className="mt-1">
                Số lượng đề xuất nhập thêm tối thiểu:{' '}
                <strong className="text-red-700">
                  +{Math.max(0, inboundPartTarget.minSafetyStock - inboundPartTarget.quantityAvailable)}{' '}
                  {inboundPartTarget.unit}
                </strong>
                .
              </p>
            </div>

            <p className="mt-4 text-xs text-slate-500">
              Chức năng Form và API nhập kho (<code>POST /api/v1/parts/:id/stock-in</code>) đang được Backend Việt hoàn thiện trong PR #10. Sẵn sàng tích hợp ở bước tiếp theo!
            </p>

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInboundPartTarget(null)}
                className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
