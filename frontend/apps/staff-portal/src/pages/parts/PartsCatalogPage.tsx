import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
  Plus,
  Pencil,
  Ban,
  RotateCcw,
  X,
  Save,
  Truck,
  ArrowDownToLine,
  Factory,
  Layers,
  ArrowLeftRight,
  ShoppingCart,
} from 'lucide-react';
import type {
  PartInventoryDTO,
  PartSummaryDTO,
  StockStatus,
  PartCommercialStatus,
  CreatePartDTO,
  UpdatePartDTO,
} from '@mekong/types';
import {
  fetchParts,
  fetchPartById,
  fetchInventory,
  fetchLowStock,
  createPart,
  updatePart,
  discontinuePart,
  activatePart,
} from '../../features/parts/services/parts-api';
import {
  StockInboundModal,
  JobCardOutboundTab,
  PurchaseOrdersTab,
  BackordersTab,
  PartSubstitutesTab,
  CounterSalesTab,
  ReorderSuggestionsTab,
} from '../../features/parts';

export type PartsTabType =
  | 'catalog'
  | 'inventory'
  | 'low-stock'
  | 'outbound'
  | 'purchase-orders'
  | 'backorders'
  | 'substitutes'
  | 'counter-sales';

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

const COMMON_UNITS = ['Cái', 'Bộ', 'Cặp', 'Bình', 'Can', 'Sợi', 'Chai 1L', 'Can 4L', 'Lít'];

export function PartsCatalogPage({ initialTab = 'catalog' }: PartsCatalogPageProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<PartsTabType>(initialTab);

  // Tab 1: Catalog state
  const [catalogKeyword, setCatalogKeyword] = useState('');
  const [catalogStatus, setCatalogStatus] = useState<string>('ALL');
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
  const [lowStockSubView, setLowStockSubView] = useState<'alerts' | 'suggestions'>('alerts');
  const [poPreFillItem, setPoPreFillItem] = useState<{ partNumber: string; quantity: number } | null>(null);

  // Toast thông báo tác vụ
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modal Chi tiết phụ tùng
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  // Modal Thêm mới phụ tùng
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreatePartDTO>({
    partNumber: '',
    partName: '',
    unit: 'Cái',
    unitCost: 0,
    retailPrice: 0,
    warrantyMonths: 12,
    minSafetyStock: 10,
    warehouseLocation: 'KHO-A-01-K1',
    initialQuantity: 20,
  });
  const [createError, setCreateError] = useState<string | null>(null);

  // Modal Chỉnh sửa phụ tùng
  const [editingPart, setEditingPart] = useState<PartSummaryDTO | null>(null);
  const [editForm, setEditForm] = useState<UpdatePartDTO>({
    partName: '',
    unit: 'Cái',
    unitCost: 0,
    retailPrice: 0,
    warrantyMonths: 12,
    minSafetyStock: 10,
    warehouseLocation: 'KHO-A-01-K1',
    status: 'ACTIVE',
  });
  const [editError, setEditError] = useState<string | null>(null);

  // Dialog Xác nhận Ngừng kinh doanh / Kích hoạt lại
  const [confirmTarget, setConfirmTarget] = useState<{
    part: PartSummaryDTO;
    action: 'discontinue' | 'activate';
  } | null>(null);

  // Modal Nhập kho phụ tùng (Stock Inbound)
  const [isInboundModalOpen, setIsInboundModalOpen] = useState(false);
  const [inboundPartTarget, setInboundPartTarget] = useState<PartSummaryDTO | PartInventoryDTO | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // 1. Query Catalog (GET /api/v1/parts)
  const {
    data: catalogData,
    isPending: isCatalogPending,
    isError: isCatalogError,
    error: catalogError,
    isFetching: isCatalogFetching,
    refetch: refetchCatalog,
  } = useQuery({
    queryKey: ['staff-parts-catalog', catalogKeyword, catalogStatus, catalogPage, catalogSort],
    queryFn: () =>
      fetchParts({
        keyword: catalogKeyword,
        status: catalogStatus === 'ALL' ? undefined : catalogStatus,
        page: catalogPage,
        size: 20,
        sort: catalogSort,
      }),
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
  const { data: detail } = useQuery({
    queryKey: ['staff-part-detail', selectedPartId],
    queryFn: () => (selectedPartId ? fetchPartById(selectedPartId) : null),
    enabled: !!selectedPartId,
  });

  // ================= MUTATIONS CRUD =================
  // Thêm mới phụ tùng (POST /api/v1/parts)
  const createMutation = useMutation({
    mutationFn: (dto: CreatePartDTO) => createPart(dto),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
      setIsCreateModalOpen(false);
      setCreateError(null);
      showToast('success', `Đã thêm mới phụ tùng [${data.partNumber}] vào danh mục thành công.`);
      // Reset form
      setCreateForm({
        partNumber: '',
        partName: '',
        unit: 'Cái',
        unitCost: 0,
        retailPrice: 0,
        warrantyMonths: 12,
        minSafetyStock: 10,
        warehouseLocation: 'KHO-A-01-K1',
        initialQuantity: 20,
      });
    },
    onError: (err: Error) => {
      setCreateError(err.message || 'Lỗi thêm mới phụ tùng');
    },
  });

  // Cập nhật phụ tùng (PUT /api/v1/parts/:id)
  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdatePartDTO }) => updatePart(id, dto),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['staff-part-detail'] });
      setEditingPart(null);
      setEditError(null);
      showToast('success', `Đã cập nhật phụ tùng [${data.partNumber}] thành công.`);
    },
    onError: (err: Error) => {
      setEditError(err.message || 'Lỗi cập nhật phụ tùng');
    },
  });

  // Ngừng kinh doanh (DELETE /api/v1/parts/:id)
  const discontinueMutation = useMutation({
    mutationFn: (id: string) => discontinuePart(id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
      setConfirmTarget(null);
      showToast('success', `Đã chuyển phụ tùng [${data.partNumber}] sang trạng thái Ngừng kinh doanh.`);
    },
    onError: (err: Error) => {
      showToast('error', err.message || 'Lỗi khi ngừng kinh doanh phụ tùng');
    },
  });

  // Kích hoạt lại (PATCH /api/v1/parts/:id/status)
  const activateMutation = useMutation({
    mutationFn: (id: string) => activatePart(id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
      setConfirmTarget(null);
      showToast('success', `Đã kích hoạt kinh doanh trở lại cho phụ tùng [${data.partNumber}].`);
    },
    onError: (err: Error) => {
      showToast('error', err.message || 'Lỗi khi kích hoạt lại phụ tùng');
    },
  });

  const handleOpenEdit = async (part: PartSummaryDTO) => {
    setEditingPart(part);
    setEditError(null);
    try {
      // Nạp thông tin chi tiết đầy đủ (kèm unitCost, warrantyMonths, location)
      const full = await fetchPartById(part.partId);
      setEditForm({
        partName: full.partName,
        unit: full.unit,
        unitCost: full.unitCost,
        retailPrice: full.retailPrice,
        warrantyMonths: full.warrantyMonths,
        minSafetyStock: full.minSafetyStock,
        warehouseLocation: full.warehouseLocation || 'KHO-A-01-K1',
        status: full.status || 'ACTIVE',
      });
    } catch {
      // Fallback nếu không tải được chi tiết
      setEditForm({
        partName: part.partName,
        unit: part.unit,
        unitCost: Math.round(part.retailPrice * 0.75),
        retailPrice: part.retailPrice,
        warrantyMonths: 12,
        minSafetyStock: part.minSafetyStock,
        warehouseLocation: 'KHO-A-01-K1',
        status: part.status || 'ACTIVE',
      });
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    if (!createForm.partNumber.trim()) {
      setCreateError('Vui lòng nhập mã SKU phụ tùng (Ví dụ: PT-006001)');
      return;
    }
    if (!createForm.partName.trim()) {
      setCreateError('Vui lòng nhập tên phụ tùng & dòng xe');
      return;
    }
    if (!createForm.unit.trim()) {
      setCreateError('Vui lòng nhập đơn vị tính');
      return;
    }
    if (createForm.unitCost < 0) {
      setCreateError('Giá vốn nhập kho không được âm');
      return;
    }
    if (createForm.retailPrice < createForm.unitCost) {
      setCreateError('Giá niêm yết bán lẻ không được nhỏ hơn giá vốn nhập kho (retailPrice >= unitCost)');
      return;
    }

    createMutation.mutate({
      ...createForm,
      partNumber: createForm.partNumber.trim().toUpperCase(),
      partName: createForm.partName.trim(),
      unit: createForm.unit.trim(),
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPart) return;
    setEditError(null);

    if (!editForm.partName?.trim()) {
      setEditError('Tên phụ tùng không được để trống');
      return;
    }
    if (!editForm.unit?.trim()) {
      setEditError('Đơn vị tính không được để trống');
      return;
    }
    if (editForm.unitCost !== undefined && editForm.unitCost < 0) {
      setEditError('Giá vốn không được âm');
      return;
    }
    if (
      editForm.retailPrice !== undefined &&
      editForm.unitCost !== undefined &&
      editForm.retailPrice < editForm.unitCost
    ) {
      setEditError('Giá niêm yết bán lẻ không được nhỏ hơn giá vốn');
      return;
    }

    updateMutation.mutate({
      id: editingPart.partId,
      dto: editForm,
    });
  };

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

  const renderCommercialStatusBadge = (status?: PartCommercialStatus) => {
    if (status === 'DISCONTINUED') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500 line-through">
          <Ban size={11} className="text-slate-400" /> Ngừng KD
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 size={11} /> Đang KD
      </span>
    );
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
      {/* TOAST THÔNG BÁO TÁC VỤ */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 rounded-xl px-4 py-3 shadow-xl text-xs font-semibold transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white'
              : 'bg-red-600 text-white'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 rounded p-0.5 hover:bg-white/20"
          >
            <X size={14} />
          </button>
        </div>
      )}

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
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setInboundPartTarget(null);
              setIsInboundModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-700 shadow-xs hover:bg-emerald-100 transition-colors"
          >
            <ArrowDownToLine size={15} />
            Nhập kho phụ tùng
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setIsCreateModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-red-700 transition-colors"
          >
            <Plus size={15} />
            Thêm phụ tùng mới
          </button>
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

      {/* 2. THANH ĐIỀU HƯỚNG TAB 4 MÀN HÌNH */}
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

        <button
          type="button"
          onClick={() => setActiveTab('outbound')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold transition-all ${
            activeTab === 'outbound'
              ? 'border-red-600 text-red-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
          }`}
        >
          <Truck size={16} className={activeTab === 'outbound' ? 'text-red-600' : ''} />
          <span>Xuất kho Lệnh SC (Outbound)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('purchase-orders')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold transition-all ${
            activeTab === 'purchase-orders'
              ? 'border-red-600 text-red-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
          }`}
        >
          <Factory size={16} className={activeTab === 'purchase-orders' ? 'text-red-600' : ''} />
          <span>Đặt hàng OEM (PO)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('backorders')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold transition-all ${
            activeTab === 'backorders'
              ? 'border-red-600 text-red-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
          }`}
        >
          <Layers size={16} className={activeTab === 'backorders' ? 'text-red-600' : ''} />
          <span>Hàng chờ Backorder & Auto-Hold</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('substitutes')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold transition-all ${
            activeTab === 'substitutes'
              ? 'border-red-600 text-red-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
          }`}
        >
          <ArrowLeftRight size={16} className={activeTab === 'substitutes' ? 'text-red-600' : ''} />
          <span>Mã thay thế (Substitutes)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('counter-sales')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-xs font-bold transition-all ${
            activeTab === 'counter-sales'
              ? 'border-red-600 text-red-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
          }`}
        >
          <ShoppingCart size={16} className={activeTab === 'counter-sales' ? 'text-red-600' : ''} />
          <span>Bán lẻ tại quầy (POS)</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: DANH MỤC PHỤ TÙNG (PARTS CATALOG CRUD)             */}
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

            {/* Bộ lọc trạng thái kinh doanh */}
            <select
              value={catalogStatus}
              onChange={(e) => {
                setCatalogStatus(e.target.value);
                setCatalogPage(0);
              }}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 focus:border-red-500 focus:outline-none"
            >
              <option value="ALL">Tất cả kinh doanh</option>
              <option value="ACTIVE">Đang kinh doanh (ACTIVE)</option>
              <option value="DISCONTINUED">Ngừng kinh doanh (DISCONTINUED)</option>
            </select>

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
                  <th className="py-3 px-4 text-center">Kho hàng</th>
                  <th className="py-3 px-4 text-center">Kinh doanh</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isCatalogPending ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      <RefreshCw className="mx-auto size-6 animate-spin text-red-600" />
                      <p className="mt-2 text-xs">Đang nạp danh mục phụ tùng từ API...</p>
                    </td>
                  </tr>
                ) : isCatalogError ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-red-600">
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
                      <td className="py-3 px-4 font-medium text-slate-900">
                        <span className={p.status === 'DISCONTINUED' ? 'line-through text-slate-400' : ''}>
                          {p.partName}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{p.unit}</td>
                      <td className="py-3 px-4 text-right font-bold text-slate-900">
                        {formatVND(p.retailPrice)}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-700">
                        {p.quantityAvailable}
                      </td>
                      <td className="py-3 px-4 text-center">{renderBadge(p.stockStatus)}</td>
                      <td className="py-3 px-4 text-center">{renderCommercialStatusBadge(p.status)}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setInboundPartTarget(p);
                              setIsInboundModalOpen(true);
                            }}
                            title="Lập phiếu nhập kho"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700 hover:bg-emerald-100 transition-colors"
                          >
                            <ArrowDownToLine size={12} /> Nhập kho
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPartId(p.partId)}
                            title="Xem chi tiết phụ tùng"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                          >
                            <Eye size={12} /> Xem
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            title="Chỉnh sửa phụ tùng"
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-2 py-1 text-blue-600 hover:border-blue-300 hover:bg-blue-50 transition-colors"
                          >
                            <Pencil size={12} /> Sửa
                          </button>
                          {p.status === 'DISCONTINUED' ? (
                            <button
                              type="button"
                              onClick={() => setConfirmTarget({ part: p, action: 'activate' })}
                              title="Kích hoạt lại kinh doanh"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700 hover:bg-emerald-100 transition-colors"
                            >
                              <RotateCcw size={12} /> Mở bán
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmTarget({ part: p, action: 'discontinue' })}
                              title="Ngừng kinh doanh phụ tùng này"
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-amber-700 hover:bg-amber-100 transition-colors"
                            >
                              <Ban size={12} /> Ngừng KD
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      Không tìm thấy phụ tùng phù hợp với điều kiện tìm kiếm.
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
      {/* TAB 2: QUẢN LÝ TỒN THỰC TẾ (INVENTORY VIEW)               */}
      {/* ========================================================= */}
      {activeTab === 'inventory' && (
        <div className="mt-4">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                value={inventoryKeyword}
                onChange={(e) => {
                  setInventoryKeyword(e.target.value);
                  setInventoryPage(0);
                }}
                placeholder="Tìm phụ tùng theo SKU, tên chi tiết trong kho..."
                className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-red-500 focus:outline-none"
              />
            </div>

            <select
              value={inventoryLocation}
              onChange={(e) => {
                setInventoryLocation(e.target.value);
                setInventoryPage(0);
              }}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"
            >
              {WAREHOUSE_ZONES.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))}
            </select>

            <select
              value={inventoryStatus}
              onChange={(e) => {
                setInventoryStatus(e.target.value as StockStatus | '');
                setInventoryPage(0);
              }}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"
            >
              <option value="">Tất cả trạng thái kho</option>
              <option value="IN_STOCK">Còn hàng (IN_STOCK)</option>
              <option value="LOW_STOCK">Sắp hết hàng (LOW_STOCK)</option>
              <option value="OUT_OF_STOCK">Hết hàng (OUT_OF_STOCK)</option>
            </select>

            <select
              value={inventorySort}
              onChange={(e) => setInventorySort(e.target.value)}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"
            >
              <option value="partNumber,asc">Mã phụ tùng (A - Z)</option>
              <option value="quantityAvailable,desc">Tồn khả dụng cao nhất</option>
              <option value="quantityAvailable,asc">Tồn khả dụng thấp nhất</option>
              <option value="quantityReserved,desc">Giữ chỗ nhiều nhất</option>
              <option value="warehouseLocation,asc">Vị trí kệ kho (A - Z)</option>
            </select>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4">Mã SKU</th>
                  <th className="py-3 px-4">Tên phụ tùng</th>
                  <th className="py-3 px-3">Vị trí kho</th>
                  <th className="py-3 px-3 text-center">ĐVT</th>
                  <th className="py-3 px-3 text-center">Tồn vật lý</th>
                  <th className="py-3 px-3 text-center">Giữ chỗ</th>
                  <th className="py-3 px-4 text-center font-bold text-emerald-800">Khả dụng</th>
                  <th className="py-3 px-3 text-center">Mức an toàn</th>
                  <th className="py-3 px-3 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isInventoryPending ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      <RefreshCw className="mx-auto size-6 animate-spin text-red-600" />
                      <p className="mt-2 text-xs">Đang tải dữ liệu tồn kho thực tế từ API :8085...</p>
                    </td>
                  </tr>
                ) : isInventoryError ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-red-600">
                      <AlertTriangle className="mx-auto size-8 text-red-600" />
                      <p className="mt-2 text-sm font-bold">Lỗi kết nối API Tồn kho (GET /api/v1/parts/inventory)</p>
                      <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                        {inventoryError instanceof Error
                          ? inventoryError.message
                          : 'Không thể kết nối đến máy chủ phụ tùng cổng 8085.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => refetchInventory()}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <RefreshCw size={13} /> Thử lại
                      </button>
                    </td>
                  </tr>
                ) : inventoryData?.content && inventoryData.content.length > 0 ? (
                  inventoryData.content.map((item) => (
                    <tr key={item.partId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{item.partNumber}</td>
                      <td className="py-3 px-4 font-medium text-slate-900">{item.partName}</td>
                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          <MapPin size={11} className="text-slate-400" />
                          {item.warehouseLocation || 'Chưa gán'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center text-slate-600">{item.unit}</td>
                      <td className="py-3 px-3 text-center font-bold text-slate-900">{item.quantityOnHand}</td>
                      <td className="py-3 px-3 text-center font-bold text-amber-600">{item.quantityReserved}</td>
                      <td className="py-3 px-4 text-center text-sm font-extrabold text-emerald-700">
                        {item.quantityAvailable}
                      </td>
                      <td className="py-3 px-3 text-center text-slate-500">{item.minSafetyStock}</td>
                      <td className="py-3 px-3 text-center">{renderBadge(item.stockStatus)}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setInboundPartTarget(item);
                              setIsInboundModalOpen(true);
                            }}
                            title="Lập phiếu nhập kho"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700 hover:bg-emerald-100 transition-colors"
                          >
                            <ArrowDownToLine size={12} /> Nhập kho
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPartId(item.partId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye size={13} /> Xem
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      Không tìm thấy bản ghi tồn kho nào phù hợp.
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
                  {inventoryData.totalElements.toLocaleString('vi-VN')} bản ghi kho)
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
      {/* TAB 3: CẢNH BÁO SẮP HẾT HÀNG & ĐỀ XUẤT ĐẶT HÀNG (REORDER) */}
      {/* ========================================================= */}
      {activeTab === 'low-stock' && (
        <div className="mt-4 space-y-4">
          {/* Sub-view Toggle */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setLowStockSubView('alerts')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                lowStockSubView === 'alerts'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <AlertTriangle size={15} />
              Cảnh báo định mức an toàn
            </button>
            <button
              type="button"
              onClick={() => setLowStockSubView('suggestions')}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                lowStockSubView === 'suggestions'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Factory size={15} />
              Đề xuất đặt hàng thông minh (Reorder Suggestions)
            </button>
          </div>

          {lowStockSubView === 'suggestions' ? (
            <ReorderSuggestionsTab
              onNavigateToCreatePO={(item) => {
                setPoPreFillItem(item);
                setActiveTab('purchase-orders');
              }}
            />
          ) : (
            <>
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 size-5 text-amber-700 shrink-0" />
                  <div>
                    <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wide">
                      Hệ thống cảnh báo định mức tồn kho tối thiểu (Tự động kích hoạt)
                    </h3>
                    <p className="mt-1 text-xs text-amber-800 leading-relaxed">
                      Bao gồm tất cả phụ tùng có số lượng tồn khả dụng chạm ngưỡng hoặc thấp hơn mức định mức an toàn (
                      <code>quantityAvailable &le; minSafetyStock</code>). Đề xuất Thủ kho hoặc Bộ phận Mua hàng lập lệnh
                      nhập hàng hoặc xuất phiếu Purchase Order (PO).
                    </p>
                  </div>
                </div>
              </div>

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
                placeholder="Tìm trong danh sách cảnh báo tồn thấp..."
                className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-xs focus:border-red-500 focus:outline-none"
              />
            </div>

            <select
              value={lowStockLocation}
              onChange={(e) => {
                setLowStockLocation(e.target.value);
                setLowStockPage(0);
              }}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"
            >
              {WAREHOUSE_ZONES.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))}
            </select>

            <select
              value={lowStockSort}
              onChange={(e) => setLowStockSort(e.target.value)}
              className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"
            >
              <option value="quantityAvailable,asc">Tồn khả dụng ít nhất trước</option>
              <option value="quantityAvailable,desc">Tồn khả dụng nhiều nhất</option>
              <option value="partNumber,asc">Mã phụ tùng (A - Z)</option>
              <option value="minSafetyStock,desc">Định mức an toàn cao nhất</option>
            </select>
          </div>

          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4">Mã SKU</th>
                  <th className="py-3 px-4">Tên linh kiện & Dòng xe</th>
                  <th className="py-3 px-3">Vị trí kho</th>
                  <th className="py-3 px-3 text-center">ĐVT</th>
                  <th className="py-3 px-3 text-center font-bold text-red-600">Khả dụng</th>
                  <th className="py-3 px-3 text-center">Mức an toàn</th>
                  <th className="py-3 px-3 text-center font-bold text-amber-700">Thiếu hụt</th>
                  <th className="py-3 px-3 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Đề xuất bổ sung</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {isLowStockPending ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      <RefreshCw className="mx-auto size-6 animate-spin text-red-600" />
                      <p className="mt-2 text-xs">Đang phân tích định mức cảnh báo tồn kho...</p>
                    </td>
                  </tr>
                ) : isLowStockError ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-red-600">
                      <AlertTriangle className="mx-auto size-8 text-red-600" />
                      <p className="mt-2 text-sm font-bold">
                        {lowStockError instanceof Error
                          ? lowStockError.message
                          : 'Lỗi kết nối API Cảnh báo tồn (GET /api/v1/parts/inventory/low-stock)'}
                      </p>
                      <button
                        type="button"
                        onClick={() => refetchLowStock()}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <RefreshCw size={13} /> Thử lại
                      </button>
                    </td>
                  </tr>
                ) : lowStockData?.content && lowStockData.content.length > 0 ? (
                  lowStockData.content.map((item) => {
                    const deficit = Math.max(0, item.minSafetyStock - item.quantityAvailable);
                    return (
                      <tr key={item.partId} className="hover:bg-amber-50/40 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{item.partNumber}</td>
                        <td className="py-3 px-4 font-medium text-slate-900">{item.partName}</td>
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            <MapPin size={11} className="text-slate-400" />
                            {item.warehouseLocation || 'Chưa gán'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center text-slate-600">{item.unit}</td>
                        <td className="py-3 px-3 text-center text-sm font-extrabold text-red-600">
                          {item.quantityAvailable}
                        </td>
                        <td className="py-3 px-3 text-center text-slate-700 font-semibold">
                          {item.minSafetyStock}
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-amber-700">
                          {deficit > 0 ? `-${deficit} ${item.unit}` : 'Đạt chuẩn'}
                        </td>
                        <td className="py-3 px-3 text-center">{renderBadge(item.stockStatus)}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setInboundPartTarget(item);
                              setIsInboundModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white shadow-xs hover:bg-red-700 transition-colors"
                          >
                            <ArrowDownToLine size={13} /> Nhập kho ngay
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      Tuyệt vời! Không có phụ tùng nào dưới định mức an toàn tối thiểu.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Phân trang Low-Stock */}
            {lowStockData && lowStockData.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 p-4 text-xs text-slate-500">
                <span>
                  Trang <strong>{lowStockData.page + 1}</strong> / <strong>{lowStockData.totalPages}</strong> (
                  {lowStockData.totalElements.toLocaleString('vi-VN')} cảnh báo)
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
        </>
      )}
    </div>
  )}

      {/* ========================================================= */}
      {/* TAB 4: XUẤT KHO THEO LỆNH SỬA CHỮA (JOB CARD OUTBOUND)    */}
      {/* ========================================================= */}
      {activeTab === 'outbound' && (
        <div className="mt-4">
          <JobCardOutboundTab />
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 5: ĐẶT HÀNG NHÀ MÁY OEM (PURCHASE ORDERS)              */}
      {/* ========================================================= */}
      {activeTab === 'purchase-orders' && (
        <div className="mt-4">
          <PurchaseOrdersTab
            initialPreFill={poPreFillItem}
            onClearPreFill={() => setPoPreFillItem(null)}
          />
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 6: HÀNG CHỜ BACKORDER & AUTO-HOLD                     */}
      {/* ========================================================= */}
      {activeTab === 'backorders' && (
        <div className="mt-4">
          <BackordersTab />
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 7: QUẢN LÝ MÃ PHỤ TÙNG THAY THẾ (SUBSTITUTES)         */}
      {/* ========================================================= */}
      {activeTab === 'substitutes' && (
        <div className="mt-4">
          <PartSubstitutesTab />
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 8: BÁN LẺ PHỤ TÙNG TẠI QUẦY (POS COUNTER SALES)      */}
      {/* ========================================================= */}
      {activeTab === 'counter-sales' && (
        <div className="mt-4">
          <CounterSalesTab />
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: THÊM MỚI PHỤ TÙNG VÀO DANH MỤC (POST)           */}
      {/* ========================================================= */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-red-600 font-bold">
                <Plus size={20} />
                <h3 className="text-base text-slate-900 font-bold">Thêm mới phụ tùng vào danh mục</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {createError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Mã SKU */}
                <div>
                  <label className="block font-semibold text-slate-700">
                    Mã định danh SKU (partNumber) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.partNumber}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, partNumber: e.target.value.toUpperCase() })
                    }
                    placeholder="Ví dụ: PT-006001"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-mono font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                  <p className="mt-0.5 text-[11px] text-slate-400">Mã SKU duy nhất trong hệ thống phụ tùng.</p>
                </div>

                {/* Đơn vị tính */}
                <div>
                  <label className="block font-semibold text-slate-700">
                    Đơn vị tính (unit) <span className="text-red-500">*</span>
                  </label>
                  <div className="mt-1 flex gap-2">
                    <select
                      value={createForm.unit}
                      onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                      className="h-9 rounded-lg border border-slate-200 px-2.5 font-medium text-slate-800 focus:border-red-500 focus:outline-none flex-1"
                    >
                      {COMMON_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Khác..."
                      value={createForm.unit}
                      onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                      className="h-9 w-24 rounded-lg border border-slate-200 px-2 text-center text-slate-800 focus:border-red-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Tên phụ tùng */}
              <div>
                <label className="block font-semibold text-slate-700">
                  Tên phụ tùng & Dòng xe tương thích (partName) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createForm.partName}
                  onChange={(e) => setCreateForm({ ...createForm, partName: e.target.value })}
                  placeholder="Ví dụ: [Camry] Bugi bạch kim Platinum chân dài - Denso"
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-medium text-slate-900 focus:border-red-500 focus:outline-none"
                />
              </div>

              {/* Giá vốn & Giá bán */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">
                    Giá vốn nhập kho (unitCost) VNĐ <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    required
                    value={createForm.unitCost || ''}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, unitCost: Math.max(0, parseFloat(e.target.value) || 0) })
                    }
                    placeholder="300000"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                  <p className="mt-0.5 text-[11px] text-slate-500">{formatVND(createForm.unitCost)}</p>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">
                    Giá niêm yết bán lẻ (retailPrice) VNĐ <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    required
                    value={createForm.retailPrice || ''}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, retailPrice: Math.max(0, parseFloat(e.target.value) || 0) })
                    }
                    placeholder="410000"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                  <p className="mt-0.5 text-[11px] text-slate-500">{formatVND(createForm.retailPrice)}</p>
                </div>
              </div>

              {/* Xem nhanh chênh lệch biên lợi nhuận */}
              {createForm.retailPrice > 0 && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between text-xs">
                  <span className="text-slate-600">Ước tính lãi gộp mỗi đơn vị:</span>
                  <span
                    className={`font-bold ${
                      createForm.retailPrice >= createForm.unitCost ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatVND(createForm.retailPrice - createForm.unitCost)} (
                    {createForm.retailPrice > 0
                      ? (((createForm.retailPrice - createForm.unitCost) / createForm.retailPrice) * 100).toFixed(1)
                      : 0}
                    %)
                  </span>
                </div>
              )}

              {/* Thông số kho & bảo hành */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">Bảo hành (tháng)</label>
                  <select
                    value={createForm.warrantyMonths}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, warrantyMonths: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 font-medium text-slate-800 focus:border-red-500 focus:outline-none"
                  >
                    <option value={0}>0 tháng</option>
                    <option value={6}>6 tháng</option>
                    <option value={12}>12 tháng</option>
                    <option value={24}>24 tháng</option>
                    <option value={36}>36 tháng</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Tồn an toàn (min)</label>
                  <input
                    type="number"
                    min="0"
                    value={createForm.minSafetyStock}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, minSafetyStock: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-center font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Nhập ban đầu</label>
                  <input
                    type="number"
                    min="0"
                    value={createForm.initialQuantity}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, initialQuantity: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-center font-bold text-emerald-700 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Vị trí kệ kho</label>
                  <input
                    type="text"
                    value={createForm.warehouseLocation}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, warehouseLocation: e.target.value.toUpperCase() })
                    }
                    placeholder="KHO-A-01-K1"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 font-mono text-center font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-5 py-2 font-bold text-white shadow-xs hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {createMutation.isPending ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Save size={14} />
                  )}
                  Lưu & Thêm vào Catalog
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: CHỈNH SỬA PHỤ TÙNG (PUT)                         */}
      {/* ========================================================= */}
      {editingPart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded">
                  {editingPart.partNumber}
                </span>
                <h3 className="mt-1 text-base text-slate-900 font-bold">Chỉnh sửa phụ tùng</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingPart(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {editError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* SKU - Bất biến */}
                <div>
                  <label className="block font-semibold text-slate-500">Mã định danh SKU (Bất biến)</label>
                  <input
                    type="text"
                    disabled
                    value={editingPart.partNumber}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 font-mono font-bold text-slate-500 cursor-not-allowed"
                  />
                </div>

                {/* Trạng thái kinh doanh */}
                <div>
                  <label className="block font-semibold text-slate-700">Trạng thái kinh doanh</label>
                  <select
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({ ...editForm, status: e.target.value as PartCommercialStatus })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-bold text-slate-800 focus:border-red-500 focus:outline-none"
                  >
                    <option value="ACTIVE">Đang kinh doanh (ACTIVE)</option>
                    <option value="DISCONTINUED">Ngừng kinh doanh (DISCONTINUED)</option>
                  </select>
                </div>
              </div>

              {/* Tên phụ tùng */}
              <div>
                <label className="block font-semibold text-slate-700">
                  Tên phụ tùng & Dòng xe <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editForm.partName}
                  onChange={(e) => setEditForm({ ...editForm, partName: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-medium text-slate-900 focus:border-red-500 focus:outline-none"
                />
              </div>

              {/* Giá vốn & Giá bán */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">Đơn vị tính</label>
                  <input
                    type="text"
                    value={editForm.unit}
                    onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-medium text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Giá vốn VNĐ</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={editForm.unitCost || ''}
                    onChange={(e) =>
                      setEditForm({ ...editForm, unitCost: Math.max(0, parseFloat(e.target.value) || 0) })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Giá bán lẻ niêm yết</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={editForm.retailPrice || ''}
                    onChange={(e) =>
                      setEditForm({ ...editForm, retailPrice: Math.max(0, parseFloat(e.target.value) || 0) })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-3 font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Thông số kho & bảo hành */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700">Bảo hành (tháng)</label>
                  <select
                    value={editForm.warrantyMonths}
                    onChange={(e) =>
                      setEditForm({ ...editForm, warrantyMonths: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 font-medium text-slate-800 focus:border-red-500 focus:outline-none"
                  >
                    <option value={0}>0 tháng</option>
                    <option value={6}>6 tháng</option>
                    <option value={12}>12 tháng</option>
                    <option value={24}>24 tháng</option>
                    <option value={36}>36 tháng</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Tồn an toàn (min)</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.minSafetyStock}
                    onChange={(e) =>
                      setEditForm({ ...editForm, minSafetyStock: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 text-center font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700">Vị trí kệ kho</label>
                  <input
                    type="text"
                    value={editForm.warehouseLocation}
                    onChange={(e) =>
                      setEditForm({ ...editForm, warehouseLocation: e.target.value.toUpperCase() })
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 px-2.5 font-mono text-center font-bold text-slate-900 focus:border-red-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingPart(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {updateMutation.isPending ? (
                    <RefreshCw size={14} className="animate-spin" />
                  ) : (
                    <Save size={14} />
                  )}
                  Cập nhật thông tin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* DIALOG XÁC NHẬN: NGỪNG KINH DOANH / KÍCH HOẠT LẠI         */}
      {/* ========================================================= */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            {confirmTarget.action === 'discontinue' ? (
              <>
                <div className="flex items-center gap-2 text-amber-600 font-bold">
                  <Ban size={20} />
                  <h3 className="text-base text-slate-900 font-bold">Xác nhận ngừng kinh doanh?</h3>
                </div>
                <div className="mt-3 text-xs text-slate-600 leading-relaxed">
                  Bạn có chắc chắn muốn ngừng kinh doanh phụ tùng{' '}
                  <strong className="text-slate-900">[{confirmTarget.part.partNumber}]</strong> -{' '}
                  <strong className="text-slate-900">{confirmTarget.part.partName}</strong> không?
                </div>
                <div className="mt-3 rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-800">
                  <span className="font-bold">Quy chuẩn dữ liệu ERP Mekong:</span> Trạng thái sẽ chuyển thành{' '}
                  <strong>Ngừng kinh doanh (DISCONTINUED)</strong>. Lịch sử kho và các đơn hàng trước đây vẫn được bảo lưu
                  an toàn tuyệt đối, không làm hỏng dữ liệu liên kết.
                </div>
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Bỏ qua
                  </button>
                  <button
                    type="button"
                    disabled={discontinueMutation.isPending}
                    onClick={() => discontinueMutation.mutate(confirmTarget.part.partId)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {discontinueMutation.isPending && <RefreshCw size={13} className="animate-spin" />}
                    Xác nhận ngừng kinh doanh
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-emerald-600 font-bold">
                  <RotateCcw size={20} />
                  <h3 className="text-base text-slate-900 font-bold">Kích hoạt kinh doanh trở lại?</h3>
                </div>
                <div className="mt-3 text-xs text-slate-600 leading-relaxed">
                  Phụ tùng <strong className="text-slate-900">[{confirmTarget.part.partNumber}]</strong> -{' '}
                  <strong className="text-slate-900">{confirmTarget.part.partName}</strong> sẽ được mở bán và kinh
                  doanh trở lại bình thường trên cả Customer Portal và Staff Portal.
                </div>
                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(null)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={activateMutation.isPending}
                    onClick={() => activateMutation.mutate(confirmTarget.part.partId)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {activateMutation.isPending && <RefreshCw size={13} className="animate-spin" />}
                    Kích hoạt lại
                  </button>
                </div>
              </>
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
                <div className="mt-1.5 flex items-center gap-2">
                  {renderCommercialStatusBadge(detail.status)}
                  {renderBadge(detail.stockStatus)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPartId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={18} />
              </button>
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
                {detail.unitCost !== undefined && (
                  <span className="text-[11px] text-slate-400">Giá vốn: {formatVND(detail.unitCost)}</span>
                )}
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
      {/* MODAL: NHẬP KHO PHỤ TÙNG (STOCK INBOUND & WAC)            */}
      {/* ========================================================= */}
      <StockInboundModal
        isOpen={isInboundModalOpen}
        onClose={() => {
          setIsInboundModalOpen(false);
          setInboundPartTarget(null);
        }}
        initialPart={inboundPartTarget}
        onSuccess={(res) => {
          showToast(
            'success',
            `Nhập kho thành công ${res.addedQuantity} đơn vị. Tồn khả dụng mới: ${res.quantityAvailable}, Giá vốn WAC mới: ${res.newUnitCost?.toLocaleString('vi-VN')} đ`,
          );
          queryClient.invalidateQueries({ queryKey: ['parts', 'catalog'] });
          queryClient.invalidateQueries({ queryKey: ['parts', 'inventory'] });
          queryClient.invalidateQueries({ queryKey: ['parts', 'low-stock'] });
        }}
      />
    </div>
  );
}
