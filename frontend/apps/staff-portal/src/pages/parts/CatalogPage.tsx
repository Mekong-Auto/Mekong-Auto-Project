import { DropdownSelect } from '../../shared/components/dropdown-select';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownToLine,
  Ban,
  CheckCircle2,
  Eye,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  X,
  XCircle,
} from 'lucide-react';
import type {
  CreatePartDTO,
  PartCommercialStatus,
  PartSummaryDTO,
  StockStatus,
  UpdatePartDTO,
} from '@mekong/types';
import { Badge, Button, Card, PageHeader, SearchInput, formatVND } from '@mekong/ui';
import {
  DEFAULT_CAR_MODEL,
  DEFAULT_PART_CATEGORY,
  PartVehicleCategoryFilters,
  StockInboundModal,
  activatePart,
  createPart,
  discontinuePart,
  fetchPartById,
  fetchParts,
  fetchWithModelAndCategory,
  updatePart,
  usePartsPermissions,
} from '../../features/parts';

const COMMON_UNITS = ['Cái', 'Bộ', 'Cặp', 'Bình', 'Can', 'Sợi', 'Chai 1L', 'Can 4L', 'Lít'];

function grossProfit(retailPrice: number, unitCost: number) {
  // Giá thu tại quầy đã gồm VAT 8%. Chỉ làm tròn khi hiển thị.
  return retailPrice / 1.08 - unitCost;
}

function PartProfit({ part }: { part: PartSummaryDTO }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ['staff-part-detail', part.partId],
    queryFn: () => fetchPartById(part.partId),
    retry: false,
    refetchOnWindowFocus: 'always',
  });

  if (isPending) return <div className="text-muted">Đang tải lãi…</div>;
  if (isError || data?.unitCost == null) return <div className="text-muted">Lãi gộp —</div>;

  const profit = grossProfit(part.retailPrice, data.unitCost);
  return (
    <div className={profit < 0 ? 'text-red-600' : 'text-emerald-700'}>
      Lãi gộp {formatVND(profit)}
    </div>
  );
}

export function CatalogPage() {
  const queryClient = useQueryClient();
  const { canIssue } = usePartsPermissions();

  const [catalogKeyword, setCatalogKeyword] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_CAR_MODEL);
  const [selectedCategory, setSelectedCategory] = useState<string>(DEFAULT_PART_CATEGORY);
  const [catalogStatus, setCatalogStatus] = useState<string>('ALL');
  const [catalogPage, setCatalogPage] = useState(0);
  const [catalogSort, setCatalogSort] = useState('partNumber,asc');

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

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

  const [confirmTarget, setConfirmTarget] = useState<{
    part: PartSummaryDTO;
    action: 'discontinue' | 'activate';
  } | null>(null);

  const [isInboundModalOpen, setIsInboundModalOpen] = useState(false);
  const [inboundPartTarget, setInboundPartTarget] = useState<PartSummaryDTO | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const {
    data: catalogData,
    isPending: isCatalogPending,
    isError: isCatalogError,
    error: catalogError,
    isFetching: isCatalogFetching,
    refetch: refetchCatalog,
  } = useQuery({
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
    refetchInterval: 60_000,
    queryKey: [
      'staff-parts-catalog',
      catalogKeyword,
      selectedModel,
      selectedCategory,
      catalogStatus,
      catalogPage,
      catalogSort,
    ],
    queryFn: () =>
      fetchWithModelAndCategory(
        (backendKeyword, page, size) =>
          fetchParts({
            keyword: backendKeyword,
            status: catalogStatus === 'ALL' ? undefined : catalogStatus,
            page,
            size,
            sort: catalogSort,
          }),
        {
          model: selectedModel,
          category: selectedCategory,
          keyword: catalogKeyword,
          page: catalogPage,
          size: 20,
        },
      ),
    retry: false,
  });

  const { data: detail } = useQuery({
    queryKey: ['staff-part-detail', selectedPartId],
    queryFn: () => (selectedPartId ? fetchPartById(selectedPartId) : null),
    enabled: !!selectedPartId,
  });

  const createMutation = useMutation({
    mutationFn: (dto: CreatePartDTO) => createPart(dto),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['staff-parts-inventory'] });
      setIsCreateModalOpen(false);
      setCreateError(null);
      showToast('success', `Đã thêm mới phụ tùng [${data.partNumber}] vào danh mục thành công.`);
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

  const updateMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: UpdatePartDTO }) => updatePart(id, dto),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['staff-part-detail'] });
      queryClient.invalidateQueries({ queryKey: ['staff-parts-inventory'] });
      setEditingPart(null);
      setEditError(null);
      showToast('success', `Đã cập nhật phụ tùng [${data.partNumber}] thành công.`);
    },
    onError: (err: Error) => {
      setEditError(err.message || 'Lỗi cập nhật phụ tùng');
    },
  });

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
    setEditError(null);
    try {
      const full = await fetchPartById(part.partId);
      if (!Number.isFinite(full.unitCost) || !full.status || full.partId !== part.partId) {
        throw new Error('Thiếu dữ liệu phụ tùng');
      }
      setEditingPart(part);
      setEditForm({
        partName: full.partName,
        unit: full.unit,
        unitCost: full.unitCost,
        retailPrice: full.retailPrice,
        warrantyMonths: full.warrantyMonths,
        minSafetyStock: full.minSafetyStock,
        warehouseLocation: full.warehouseLocation ?? '',
        status: full.status,
      });
    } catch {
      setEditingPart(null);
      showToast('error', 'Không lấy được thông tin và giá vốn từ kho. Vui lòng tải lại trước khi sửa.');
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

  const renderStockBadge = (status: StockStatus) => {
    switch (status) {
      case 'IN_STOCK':
        return (
          <Badge tone="success">
            <CheckCircle2 size={11} /> Còn hàng
          </Badge>
        );
      case 'LOW_STOCK':
        return (
          <Badge tone="warn">
            <AlertTriangle size={11} /> Sắp hết
          </Badge>
        );
      case 'OUT_OF_STOCK':
        return (
          <Badge tone="danger">
            <XCircle size={11} /> Hết hàng
          </Badge>
        );
      default:
        return <Badge tone="neutral">Chưa có kho</Badge>;
    }
  };

  const renderCommercialStatusBadge = (status?: PartCommercialStatus) => {
    if (status === 'DISCONTINUED') {
      return (
        <Badge tone="neutral" className="line-through">
          <Ban size={11} /> Ngừng KD
        </Badge>
      );
    }
    return (
      <Badge tone="brand">
        <CheckCircle2 size={11} /> Đang KD
      </Badge>
    );
  };

  return (
    <div className="staff-parts flex flex-col gap-5">
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[90] flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold shadow-xl ${
            toast.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="ml-2 rounded p-0.5 hover:bg-white/20">
            <X size={14} />
          </button>
        </div>
      )}

      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Danh mục phụ tùng"
        sub="Tra cứu thông tin, giá bán và trạng thái kinh doanh của từng phụ tùng."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetchCatalog()}
              disabled={isCatalogFetching}
            >
              <RefreshCw size={13} className={isCatalogFetching ? 'animate-spin' : ''} />
              Đồng bộ
            </Button>
            {canIssue && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setCreateError(null);
                  setIsCreateModalOpen(true);
                }}
              >
                <Plus size={14} /> Thêm phụ tùng mới
              </Button>
            )}
          </div>
        }
      />

      <div className="staff-parts-filters flex flex-wrap items-center gap-2.5">
        <SearchInput
          value={catalogKeyword}
          onChange={(val) => {
            setCatalogKeyword(val);
            setCatalogPage(0);
          }}
          placeholder="Tìm theo mã SKU hoặc tên phụ tùng…"
          className="w-full sm:w-72"
        />

        <PartVehicleCategoryFilters
          selectedModel={selectedModel}
          onModelChange={(model) => {
            setSelectedModel(model);
            setCatalogPage(0);
          }}
          selectedCategory={selectedCategory}
          onCategoryChange={(cat) => {
            setSelectedCategory(cat);
            setCatalogPage(0);
          }}
          onReset={() => {
            setSelectedModel(DEFAULT_CAR_MODEL);
            setSelectedCategory(DEFAULT_PART_CATEGORY);
            setCatalogPage(0);
          }}
        />

        <DropdownSelect
          value={catalogStatus}
          onChange={(e) => {
            setCatalogStatus(e.target.value);
            setCatalogPage(0);
          }}
          className="h-10 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-ink focus:border-ink focus:outline-none"
        >
          <option value="ALL">Tất cả kinh doanh</option>
          <option value="ACTIVE">Đang kinh doanh (ACTIVE)</option>
          <option value="DISCONTINUED">Ngừng kinh doanh (DISCONTINUED)</option>
        </DropdownSelect>

        <DropdownSelect
          value={catalogSort}
          onChange={(e) => {
            setCatalogSort(e.target.value);
            setCatalogPage(0);
          }}
          className="h-10 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-ink focus:border-ink focus:outline-none"
        >
          <option value="partNumber,asc">Mã phụ tùng (A - Z)</option>
          <option value="partName,asc">Tên phụ tùng (A - Z)</option>
          <option value="retailPrice,asc">Giá bán thấp đến cao</option>
          <option value="retailPrice,desc">Giá bán cao đến thấp</option>
        </DropdownSelect>

        {catalogData && (
          <Badge tone="neutral" className="ml-auto px-3 py-1.5 text-[11px]">
            {catalogData.totalElements.toLocaleString('vi-VN')} mã linh kiện
          </Badge>
        )}
      </div>

      <Card className="overflow-hidden">
        <div className="staff-stock-table overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-mist/50 text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">
                <th className="px-4 py-2.5">Mã SKU</th>
                <th className="px-4 py-2.5">Tên phụ tùng & Dòng xe</th>
                <th className="px-3 py-2.5">ĐVT</th>
                <th className="px-4 py-2.5 text-right">Giá niêm yết<br />(gồm VAT 8%)</th>
                <th className="px-4 py-2.5 text-center">Khả dụng</th>
                <th className="px-4 py-2.5 text-center">Kho</th>
                <th className="px-4 py-2.5 text-center">Kinh doanh</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {isCatalogPending ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-muted">
                    <RefreshCw className="mx-auto size-6 animate-spin text-brand-600" />
                    <p className="mt-2">Đang tải danh mục phụ tùng…</p>
                  </td>
                </tr>
              ) : isCatalogError ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-red-600">
                    <AlertTriangle className="mx-auto size-8" />
                    <p className="mt-2 text-sm font-bold">Lỗi kết nối máy chủ phụ tùng (GET /api/v1/parts)</p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-muted">
                      {catalogError instanceof Error ? catalogError.message : 'Không thể kết nối hệ thống phụ tùng.'}
                    </p>
                    <Button variant="primary" size="sm" className="mt-4" onClick={() => refetchCatalog()}>
                      <RefreshCw size={13} /> Thử kết nối lại
                    </Button>
                  </td>
                </tr>
              ) : catalogData?.content && catalogData.content.length > 0 ? (
                catalogData.content.map((p) => (
                  <tr key={p.partId} className="border-b border-line/70 last:border-0 hover:bg-mist/40">
                    <td className="px-4 py-3 font-mono text-[12px] font-bold text-ink">{p.partNumber}</td>
                    <td className="px-4 py-3 text-[12.5px] font-semibold text-ink-3">
                      <span className={p.status === 'DISCONTINUED' ? 'line-through text-muted' : ''}>
                        {p.partName}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[12px] text-muted">{p.unit}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-right text-[12.5px] font-bold tabular-nums text-ink">
                      {formatVND(p.retailPrice)}
                      <PartProfit part={p} />
                    </td>
                    <td className="px-4 py-3 text-center text-[12.5px] font-extrabold tabular-nums text-emerald-700">
                      {p.quantityAvailable}
                    </td>
                    <td className="px-4 py-3 text-center">{renderStockBadge(p.stockStatus)}</td>
                    <td className="px-4 py-3 text-center">{renderCommercialStatusBadge(p.status)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {canIssue && (
                          <button
                            type="button"
                            onClick={() => {
                              setInboundPartTarget(p);
                              setIsInboundModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                          >
                            <ArrowDownToLine size={11} /> Nhập kho
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedPartId(p.partId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-[11px] font-semibold text-ink-3 hover:bg-mist"
                        >
                          <Eye size={11} /> Xem
                        </button>
                        {canIssue && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-brand-200 px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50"
                            >
                              <Pencil size={11} /> Sửa
                            </button>
                            {p.status === 'DISCONTINUED' ? (
                              <button
                                type="button"
                                onClick={() => setConfirmTarget({ part: p, action: 'activate' })}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <RotateCcw size={11} /> Mở bán
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmTarget({ part: p, action: 'discontinue' })}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100"
                              >
                                <Ban size={11} /> Ngừng KD
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-muted">
                    Không tìm thấy phụ tùng phù hợp với điều kiện tìm kiếm.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {catalogData && catalogData.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-muted">
            <span>
              Trang <strong>{catalogData.page + 1}</strong> / <strong>{catalogData.totalPages}</strong> (
              {catalogData.totalElements.toLocaleString('vi-VN')} phụ tùng)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={catalogData.first}
                onClick={() => setCatalogPage((p) => Math.max(0, p - 1))}
              >
                Trang trước
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={catalogData.last}
                onClick={() => setCatalogPage((p) => p + 1)}
              >
                Trang sau
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* MODAL THÊM MỚI */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-ink/45 p-4 backdrop-blur-[2px]">
          <div className="my-8 w-full max-w-xl rounded-2xl border border-line bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2 font-bold text-ink">
                <Plus size={18} className="text-brand-600" />
                <h3 className="text-base font-extrabold">Thêm mới phụ tùng vào danh mục</h3>
              </div>
              <button type="button" onClick={() => setIsCreateModalOpen(false)} className="rounded-full p-1 text-muted hover:bg-mist">
                <X size={18} />
              </button>
            </div>

            {createError && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-ink">
                    Mã SKU (partNumber) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.partNumber}
                    onChange={(e) => setCreateForm({ ...createForm, partNumber: e.target.value.toUpperCase() })}
                    placeholder="Ví dụ: PT-006001"
                    className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-mono font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink">
                    Đơn vị tính <span className="text-red-500">*</span>
                  </label>
                  <div className="mt-1 flex gap-2">
                    <DropdownSelect
                      value={createForm.unit}
                      onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                      className="h-10 flex-1 rounded-xl border border-line px-2.5 font-medium text-ink focus:border-ink focus:outline-none"
                    >
                      {COMMON_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </DropdownSelect>
                    <input
                      type="text"
                      placeholder="Khác..."
                      value={createForm.unit}
                      onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                      className="h-10 w-24 rounded-xl border border-line px-2 text-center text-ink focus:border-ink focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-ink">
                  Tên phụ tùng & Dòng xe <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createForm.partName}
                  onChange={(e) => setCreateForm({ ...createForm, partName: e.target.value })}
                  placeholder="Ví dụ: [Camry] Bugi bạch kim Platinum chân dài - Denso"
                  className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-medium text-ink focus:border-ink focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-ink">
                    Giá vốn (VNĐ) <span className="text-red-500">*</span>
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
                    className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink">
                    Giá niêm yết (VNĐ) <span className="text-red-500">*</span>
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
                    className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block font-bold text-ink">Bảo hành (tháng)</label>
                  <DropdownSelect
                    value={createForm.warrantyMonths}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, warrantyMonths: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-2.5 text-ink focus:border-ink focus:outline-none"
                  >
                    <option value={0}>0 tháng</option>
                    <option value={6}>6 tháng</option>
                    <option value={12}>12 tháng</option>
                    <option value={24}>24 tháng</option>
                    <option value={36}>36 tháng</option>
                  </DropdownSelect>
                </div>
                <div>
                  <label className="block font-bold text-ink">Định mức min</label>
                  <input
                    type="number"
                    min="0"
                    value={createForm.minSafetyStock}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, minSafetyStock: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-2 text-center font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink">Tồn ban đầu</label>
                  <input
                    type="number"
                    min="0"
                    value={createForm.initialQuantity}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, initialQuantity: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-2 text-center font-bold text-emerald-700 focus:border-ink focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink">Vị trí kệ</label>
                  <input
                    type="text"
                    value={createForm.warehouseLocation}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, warehouseLocation: e.target.value.toUpperCase() })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-2 text-center font-mono font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-line pt-4">
                <Button variant="outline" size="sm" onClick={() => setIsCreateModalOpen(false)}>
                  Hủy bỏ
                </Button>
                <Button variant="primary" size="sm" type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
                  Lưu phụ tùng
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL SỬA */}
      {editingPart && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-ink/45 p-4 backdrop-blur-[2px]">
          <div className="my-8 w-full max-w-xl rounded-2xl border border-line bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <span className="rounded bg-mist px-2 py-0.5 font-mono text-xs font-bold text-brand-700">
                  {editingPart.partNumber}
                </span>
                <h3 className="mt-1 text-base font-extrabold text-ink">Chỉnh sửa phụ tùng</h3>
              </div>
              <button type="button" onClick={() => setEditingPart(null)} className="rounded-full p-1 text-muted hover:bg-mist">
                <X size={18} />
              </button>
            </div>

            {editError && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-muted">Mã SKU (Bất biến)</label>
                  <input
                    type="text"
                    disabled
                    value={editingPart.partNumber}
                    className="mt-1 h-10 w-full cursor-not-allowed rounded-xl border border-line bg-mist px-3 font-mono font-bold text-muted"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink">Trạng thái kinh doanh</label>
                  <DropdownSelect
                    value={editForm.status}
                    onChange={(e) =>
                      setEditForm({ ...editForm, status: e.target.value as PartCommercialStatus })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-bold text-ink focus:border-ink focus:outline-none"
                  >
                    <option value="ACTIVE">Đang kinh doanh (ACTIVE)</option>
                    <option value="DISCONTINUED">Ngừng kinh doanh (DISCONTINUED)</option>
                  </DropdownSelect>
                </div>
              </div>

              <div>
                <label className="block font-bold text-ink">
                  Tên phụ tùng & Dòng xe <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editForm.partName}
                  onChange={(e) => setEditForm({ ...editForm, partName: e.target.value })}
                  className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-medium text-ink focus:border-ink focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-bold text-ink">Đơn vị tính</label>
                  <input
                    type="text"
                    value={editForm.unit}
                    onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                    className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-medium text-ink focus:border-ink focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink">Giá vốn VNĐ</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={editForm.unitCost || ''}
                    onChange={(e) =>
                      setEditForm({ ...editForm, unitCost: Math.max(0, parseFloat(e.target.value) || 0) })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink">Giá bán lẻ</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={editForm.retailPrice || ''}
                    onChange={(e) =>
                      setEditForm({ ...editForm, retailPrice: Math.max(0, parseFloat(e.target.value) || 0) })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-3 font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-bold text-ink">Bảo hành (tháng)</label>
                  <DropdownSelect
                    value={editForm.warrantyMonths}
                    onChange={(e) =>
                      setEditForm({ ...editForm, warrantyMonths: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-2.5 text-ink focus:border-ink focus:outline-none"
                  >
                    <option value={0}>0 tháng</option>
                    <option value={6}>6 tháng</option>
                    <option value={12}>12 tháng</option>
                    <option value={24}>24 tháng</option>
                    <option value={36}>36 tháng</option>
                  </DropdownSelect>
                </div>
                <div>
                  <label className="block font-bold text-ink">Định mức an toàn</label>
                  <input
                    type="number"
                    min="0"
                    value={editForm.minSafetyStock}
                    onChange={(e) =>
                      setEditForm({ ...editForm, minSafetyStock: parseInt(e.target.value, 10) || 0 })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-2 text-center font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-ink">Vị trí kệ</label>
                  <input
                    type="text"
                    value={editForm.warehouseLocation}
                    onChange={(e) =>
                      setEditForm({ ...editForm, warehouseLocation: e.target.value.toUpperCase() })
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-line px-2 text-center font-mono font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-line pt-4">
                <Button variant="outline" size="sm" onClick={() => setEditingPart(null)}>
                  Hủy
                </Button>
                <Button variant="brand" size="sm" type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? <RefreshCw size={13} className="animate-spin" /> : <Save size={13} />}
                  Cập nhật thông tin
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIALOG NGỪNG KINH DOANH / KÍCH HOẠT LẠI */}
      {confirmTarget && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-2xl">
            {confirmTarget.action === 'discontinue' ? (
              <>
                <div className="flex items-center gap-2 font-bold text-amber-600">
                  <Ban size={20} />
                  <h3 className="text-base font-extrabold text-ink">Xác nhận ngừng kinh doanh?</h3>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Chuyển phụ tùng <strong className="text-ink">[{confirmTarget.part.partNumber}]</strong> -{' '}
                  <strong className="text-ink">{confirmTarget.part.partName}</strong> sang trạng thái{' '}
                  <strong>DISCONTINUED</strong>. Lịch sử tồn kho và chứng từ vẫn được bảo lưu nguyên vẹn.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setConfirmTarget(null)}>
                    Bỏ qua
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={discontinueMutation.isPending}
                    onClick={() => discontinueMutation.mutate(confirmTarget.part.partId)}
                  >
                    Xác nhận ngừng KD
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 font-bold text-emerald-600">
                  <RotateCcw size={20} />
                  <h3 className="text-base font-extrabold text-ink">Kích hoạt kinh doanh trở lại?</h3>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Mở bán trở lại phụ tùng <strong className="text-ink">[{confirmTarget.part.partNumber}]</strong> trên
                  Staff Portal và Customer Portal.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setConfirmTarget(null)}>
                    Hủy
                  </Button>
                  <Button
                    variant="brand"
                    size="sm"
                    disabled={activateMutation.isPending}
                    onClick={() => activateMutation.mutate(confirmTarget.part.partId)}
                  >
                    Kích hoạt lại
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL CHI TIẾT */}
      {detail && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded bg-mist px-2 py-0.5 font-mono text-xs font-bold text-brand-700">
                  {detail.partNumber}
                </span>
                <h3 className="mt-2 text-base font-extrabold text-ink">{detail.partName}</h3>
                <div className="mt-1.5 flex items-center gap-2">
                  {renderCommercialStatusBadge(detail.status)}
                  {renderStockBadge(detail.stockStatus)}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedPartId(null)} className="rounded-full p-1 text-muted hover:bg-mist">
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-line bg-mist/40 p-3">
                <span className="text-muted">Vị trí kệ</span>
                <div className="mt-1 flex items-center gap-1 font-mono font-bold text-ink">
                  <MapPin size={13} className="text-muted" />
                  {detail.warehouseLocation || 'Chưa định vị'}
                </div>
              </div>
              <div className="rounded-xl border border-line bg-mist/40 p-3">
                <span className="text-muted">Đơn vị</span>
                <div className="mt-1 font-bold text-ink">{detail.unit}</div>
              </div>
              <div className="rounded-xl border border-line bg-mist/40 p-3">
                <span className="text-muted">Tồn vật lý (OnHand)</span>
                <div className="mt-1 text-sm font-bold text-ink">
                  {detail.quantityOnHand} {detail.unit}
                </div>
              </div>
              <div className="rounded-xl border border-line bg-mist/40 p-3">
                <span className="text-muted">Đang giữ (Reserved)</span>
                <div className="mt-1 text-sm font-bold text-amber-600">
                  {detail.quantityReserved} {detail.unit}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <span className="text-emerald-700">Khả dụng (Available)</span>
                <div className="mt-1 text-base font-extrabold text-emerald-800">
                  {detail.quantityAvailable} {detail.unit}
                </div>
              </div>
              <div className="rounded-xl border border-line bg-mist/40 p-3">
                <span className="text-muted">Định mức an toàn</span>
                <div className="mt-1 font-bold text-ink">
                  {detail.minSafetyStock} {detail.unit}
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-ink p-3.5 text-white">
              <div>
                <span className="text-[11px] text-white/70">Giá niêm yết (gồm VAT 8%)</span>
                <div className="text-lg font-bold">{formatVND(detail.retailPrice)}</div>
                {detail.unitCost != null && (
                  <>
                    <div className="text-[11px] text-white/70">Giá vốn WAC: {formatVND(detail.unitCost)}</div>
                    <div className="text-xs font-bold">
                      Lãi gộp mỗi đơn vị: {formatVND(grossProfit(detail.retailPrice, detail.unitCost))}
                    </div>
                  </>
                )}
              </div>
              <div className="text-right">
                <span className="text-[11px] text-white/70">Bảo hành</span>
                <div className="text-sm font-bold text-emerald-400">{detail.warrantyMonths} tháng</div>
              </div>
            </div>

            <Button variant="outline" size="md" className="mt-5 w-full" onClick={() => setSelectedPartId(null)}>
              Đóng cửa sổ
            </Button>
          </div>
        </div>
      )}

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
          queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
          queryClient.invalidateQueries({ queryKey: ['staff-parts-inventory'] });
          queryClient.invalidateQueries({ queryKey: ['staff-parts-low-stock'] });
        }}
      />
    </div>
  );
}
