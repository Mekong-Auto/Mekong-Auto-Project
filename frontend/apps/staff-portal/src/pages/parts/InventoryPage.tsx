import { DropdownSelect } from '../../shared/components/dropdown-select';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownToLine, Boxes, PackageSearch, RefreshCw, Warehouse, X } from 'lucide-react';
import type { PartInventoryDTO, StockStatus } from '@mekong/types';
import {
  Badge,
  Button,
  Card,
  CardHead,
  DataTable,
  PageHeader,
  SearchInput,
  Segmented,
  StatCard,
  cn,
  formatCompact,
  formatVND,
} from '@mekong/ui';
import {
  DEFAULT_CAR_MODEL,
  DEFAULT_PART_CATEGORY,
  PartVehicleCategoryFilters,
  StockInboundModal,
  fetchInventory,
  fetchWithModelAndCategory,
  usePartsPermissions,
} from '../../features/parts';

type Filter = 'ALL' | 'LOW' | 'OUT';

const WAREHOUSE_ZONES = [
  { label: 'Tất cả khu vực', value: '' },
  { label: 'Khu A (KHO-A)', value: 'KHO-A' },
  { label: 'Khu B (KHO-B)', value: 'KHO-B' },
  { label: 'Khu C (KHO-C)', value: 'KHO-C' },
  { label: 'Khu D (KHO-D)', value: 'KHO-D' },
  { label: 'Khu E (KHO-E)', value: 'KHO-E' },
  { label: 'Khu F (KHO-F)', value: 'KHO-F' },
];

export function InventoryPage() {
  const queryClient = useQueryClient();
  const { canIssue } = usePartsPermissions();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_CAR_MODEL);
  const [selectedCategory, setSelectedCategory] = useState<string>(DEFAULT_PART_CATEGORY);
  const [location, setLocation] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState('partNumber,asc');

  const [inboundTarget, setInboundTarget] = useState<PartInventoryDTO | null>(null);
  const [isInboundOpen, setIsInboundOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const statusParam: StockStatus | undefined =
    filter === 'LOW' ? 'LOW_STOCK' : filter === 'OUT' ? 'OUT_OF_STOCK' : undefined;

  const {
    data: inventoryPage,
    isPending,
    isError,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['staff-parts-inventory', query, selectedModel, selectedCategory, location, filter, page, sort],
    queryFn: () =>
      fetchWithModelAndCategory(
        (backendKeyword, p, size) =>
          fetchInventory({
            keyword: backendKeyword,
            location,
            status: statusParam,
            page: p,
            size,
            sort,
          }),
        {
          model: selectedModel,
          category: selectedCategory,
          keyword: query,
          page,
          size: 20,
        },
      ),
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });

  // Thống kê tổng quan từ API thực tế
  const { data: allCountPage, refetch: reloadTotal } = useQuery({
    queryKey: ['staff-parts-inventory-total', location],
    queryFn: () => fetchInventory({ location, page: 0, size: 1 }),
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });

  const { data: lowStockSummary, refetch: reloadLow } = useQuery({
    queryKey: ['staff-parts-low-stock-count', location],
    queryFn: () => fetchInventory({ location, status: 'LOW_STOCK', page: 0, size: 1 }),
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });

  const { data: outStockSummary, refetch: reloadOut } = useQuery({
    queryKey: ['staff-parts-out-stock-count', location],
    queryFn: () => fetchInventory({ location, status: 'OUT_OF_STOCK', page: 0, size: 1 }),
    retry: false,
    refetchInterval: 60_000,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });

  const rows = inventoryPage?.content ?? [];
  const totalManaged = allCountPage?.totalElements;
  const totalLowStock = lowStockSummary?.totalElements;
  const totalOutStock = outStockSummary?.totalElements;
  const pageValue = rows.reduce((sum, item) => sum + item.quantityAvailable * item.retailPrice, 0);
  const zoneCount = new Set(rows.map((item) => item.warehouseLocation?.split('-')[0]).filter(Boolean)).size;

  return (
    <div className="staff-parts flex flex-col gap-5">
      {toast && (
        <div className="fixed top-4 right-4 z-[90] flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-xl">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="rounded p-0.5 hover:bg-white/20">
            <X size={14} />
          </button>
        </div>
      )}

      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Quản lý tồn kho"
        sub="Theo dõi số lượng thực tế, đang giữ và khả dụng theo vị trí kho."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={(totalLowStock ?? 0) > 0 ? 'danger' : 'success'} className="px-3 py-1.5 text-[11px]">
              {totalLowStock ?? '—'} mã sắp hết
            </Badge>
            <Button variant="outline" size="sm" onClick={() => void Promise.all([refetch(), reloadTotal(), reloadLow(), reloadOut()])} disabled={isFetching}>
              <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} />
              Đồng bộ
            </Button>
            {canIssue && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setInboundTarget(null);
                  setIsInboundOpen(true);
                }}
              >
                <ArrowDownToLine size={14} /> Nhập kho nhanh
              </Button>
            )}
          </div>
        }
      />

      <div className="staff-stock-summary grid gap-3">
        <StatCard label="Mã phụ tùng" value={totalManaged?.toLocaleString('vi-VN') ?? '—'} hint="đang quản lý" icon={<Boxes size={15} />} tone="brand" />
        <StatCard
          label="Sắp hết"
          value={totalLowStock?.toLocaleString('vi-VN') ?? '—'}
          hint="cần đặt hàng"
          icon={<AlertTriangle size={15} />}
          tone="danger"
        />
        <StatCard
          label="Giá trị trên trang"
          value={inventoryPage ? (
            <span title={formatVND(pageValue)}>
              {formatCompact(pageValue).replace(/ tr$/, ' triệu')} <small>đồng</small>
            </span>
          ) : '—'}
          hint="theo giá niêm yết"
          icon={<PackageSearch size={15} />}
          tone="success"
        />
        <StatCard label="Khu vực kho" icon={<Warehouse size={15} />} value={inventoryPage ? zoneCount : '—'} hint="trên trang đang xem" tone="neutral" />
      </div>

      <div className="staff-parts-filters flex flex-wrap items-center gap-2">
        <SearchInput
          value={query}
          onChange={(val) => {
            setQuery(val);
            setPage(0);
          }}
          placeholder="Tìm mã SKU hoặc tên phụ tùng…"
          className="w-full sm:w-72"
        />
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
        <Segmented
          className="staff-stock-status"
          value={filter}
          onChange={(val) => {
            setFilter(val);
            setPage(0);
          }}
          items={[
            { id: 'ALL', label: 'Tất cả', count: totalManaged },
            { id: 'LOW', label: 'Sắp hết', count: totalLowStock },
            { id: 'OUT', label: 'Hết hàng', count: totalOutStock },
          ]}
        />
        <DropdownSelect
          aria-label="Lọc theo khu vực kho"
          value={location}
          onChange={(e) => {
            setLocation(e.target.value);
            setPage(0);
          }}
          className="h-10 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-ink focus:border-ink focus:outline-none"
        >
          {WAREHOUSE_ZONES.map((z) => (
            <option key={z.value} value={z.value}>
              {z.label}
            </option>
          ))}
        </DropdownSelect>
        <DropdownSelect
          aria-label="Sắp xếp tồn kho"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(0);
          }}
          className="h-10 rounded-full border border-line bg-white px-3.5 text-[12px] font-semibold text-ink focus:border-ink focus:outline-none"
        >
          <option value="partNumber,asc">Mã SKU (A - Z)</option>
          <option value="quantityAvailable,asc">Khả dụng thấp nhất</option>
          <option value="quantityAvailable,desc">Khả dụng cao nhất</option>
          <option value="quantityReserved,desc">Giữ chỗ nhiều nhất</option>
          <option value="warehouseLocation,asc">Vị trí kệ (A - Z)</option>
        </DropdownSelect>
      </div>

      <Card className="overflow-hidden">
        {isPending ? (
          <div className="py-12 text-center text-xs text-muted">
            <RefreshCw className="mx-auto size-6 animate-spin text-brand-600" />
            <p className="mt-2">Đang tải dữ liệu tồn kho…</p>
          </div>
        ) : isError ? (
          <div className="py-12 text-center text-red-600">
            <AlertTriangle className="mx-auto size-8" />
            <p className="mt-2 text-sm font-bold">Chưa thể tải dữ liệu tồn kho</p>
            <p className="mt-1 text-xs text-muted">
              {error instanceof Error ? error.message : 'Không thể kết nối máy chủ phụ tùng.'}
            </p>
            <Button variant="primary" size="sm" className="mt-4" onClick={() => refetch()}>
              Thử lại
            </Button>
          </div>
        ) : (
          <DataTable
            className="staff-stock-table"
            rows={rows}
            rowKey={(row) => row.partId}
            columns={[
              {
                key: 'partNumber',
                header: 'Mã SKU',
                render: (row) => <span className="font-mono text-[11.5px] font-bold text-ink">{row.partNumber}</span>,
              },
              {
                key: 'partName',
                header: 'Tên phụ tùng',
                render: (row) => (
                  <div>
                    <p className="font-bold text-ink">{row.partName}</p>
                    <p className="text-[11px] text-muted">{row.unit}</p>
                  </div>
                ),
              },
              {
                key: 'warehouseLocation',
                header: 'Vị trí',
                render: (row) => <span className="font-mono text-[11px]">{row.warehouseLocation || '—'}</span>,
              },
              {
                key: 'onHand',
                header: 'Thực tế',
                align: 'right',
                render: (row) => <span className="font-semibold tabular-nums text-muted">{row.quantityOnHand}</span>,
              },
              {
                key: 'reserved',
                header: 'Đã giữ',
                align: 'right',
                render: (row) => (
                  <span className={cn('font-semibold tabular-nums', row.quantityReserved > 0 ? 'text-amber-700' : 'text-muted')}>
                    {row.quantityReserved}
                  </span>
                ),
              },
              {
                key: 'available',
                header: 'Khả dụng',
                align: 'right',
                render: (row) => (
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={cn(
                        'text-[13px] font-extrabold tabular-nums',
                        row.quantityAvailable <= row.minSafetyStock
                          ? 'text-red-600'
                          : row.quantityAvailable <= row.minSafetyStock * 1.3
                          ? 'text-amber-700'
                          : 'text-ink',
                      )}
                    >
                      {row.quantityAvailable}
                    </span>
                    <div className="h-1 w-16 overflow-hidden rounded-full bg-mist-2">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          row.quantityAvailable <= row.minSafetyStock ? 'bg-red-500' : 'bg-emerald-500',
                        )}
                        style={{
                          width: `${Math.min(
                            100,
                            row.minSafetyStock > 0
                              ? (row.quantityAvailable / (row.minSafetyStock * 2)) * 100
                              : row.quantityAvailable > 0
                              ? 100
                              : 0,
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ),
              },
              {
                key: 'minSafetyStock',
                header: 'Định mức',
                align: 'right',
                render: (row) => <span className="tabular-nums text-muted">{row.minSafetyStock}</span>,
              },
              {
                key: 'retailPrice',
                header: 'Giá bán',
                align: 'right',
                render: (row) => <span className="tabular-nums">{formatVND(row.retailPrice)}</span>,
              },
              {
                key: 'stockStatus',
                header: 'Trạng thái',
                render: (row) =>
                  row.stockStatus === 'OUT_OF_STOCK' || row.quantityAvailable === 0 ? (
                    <Badge tone="danger">Hết hàng</Badge>
                  ) : row.stockStatus === 'LOW_STOCK' || row.quantityAvailable <= row.minSafetyStock ? (
                    <Badge tone="warn">Sắp hết</Badge>
                  ) : (
                    <Badge tone="success">Đủ hàng</Badge>
                  ),
              },
              ...(canIssue
                ? [
                    {
                      key: 'actions',
                      header: '',
                      align: 'right' as const,
                      render: (row: PartInventoryDTO) => (
                        <button
                          type="button"
                          onClick={() => {
                            setInboundTarget(row);
                            setIsInboundOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          <ArrowDownToLine size={11} /> Nhập kho
                        </button>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}

        {inventoryPage && inventoryPage.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-muted">
            <span>
              Trang <strong>{inventoryPage.page + 1}</strong> / <strong>{inventoryPage.totalPages}</strong> (
              {inventoryPage.totalElements.toLocaleString('vi-VN')} kết quả)
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={inventoryPage.first}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Trang trước
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={inventoryPage.last}
                onClick={() => setPage((p) => p + 1)}
              >
                Trang sau
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <CardHead title="Quy tắc đặt hàng" />
        <p className="px-4 py-3 text-[11.5px] leading-relaxed text-muted">
          Hệ thống cảnh báo khi <span className="font-bold text-ink">tồn khả dụng ≤ định mức an toàn</span>. Vào mục{' '}
          <span className="font-bold text-ink">Đề xuất đặt hàng</span> để tính toán trừ lượng hàng OEM đang vận chuyển.
        </p>
      </Card>

      <StockInboundModal
        isOpen={isInboundOpen}
        onClose={() => {
          setIsInboundOpen(false);
          setInboundTarget(null);
        }}
        initialPart={inboundTarget}
        onSuccess={(res) => {
          setToast(
            `Nhập kho thành công ${res.addedQuantity} đơn vị. Tồn mới: ${res.quantityAvailable}, Giá vốn WAC: ${res.newUnitCost?.toLocaleString('vi-VN')} đ`,
          );
          queryClient.invalidateQueries({ queryKey: ['staff-parts-inventory'] });
          queryClient.invalidateQueries({ queryKey: ['staff-parts-inventory-total'] });
          queryClient.invalidateQueries({ queryKey: ['staff-parts-low-stock-count'] });
          queryClient.invalidateQueries({ queryKey: ['staff-parts-out-stock-count'] });
          window.setTimeout(() => setToast(null), 4000);
        }}
      />
    </div>
  );
}
