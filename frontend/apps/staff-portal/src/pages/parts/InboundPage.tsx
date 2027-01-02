import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, CheckCircle2, RefreshCw, AlertTriangle } from 'lucide-react';
import type { PartSummaryDTO, StockInboundResponseDTO } from '@mekong/types';
import { Badge, Button, Card, PageHeader, SearchInput, formatVND } from '@mekong/ui';
import {
  DEFAULT_CAR_MODEL,
  DEFAULT_PART_CATEGORY,
  PartVehicleCategoryFilters,
  StockInboundModal,
  fetchParts,
  fetchWithModelAndCategory,
} from '../../features/parts';

export function InboundPage() {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_CAR_MODEL);
  const [selectedCategory, setSelectedCategory] = useState<string>(DEFAULT_PART_CATEGORY);
  const [page, setPage] = useState(0);
  const [selectedPart, setSelectedPart] = useState<PartSummaryDTO | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [lastInbound, setLastInbound] = useState<StockInboundResponseDTO | null>(null);

  const { data, isPending, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['staff-parts-inbound-catalog', keyword, selectedModel, selectedCategory, page],
    queryFn: () =>
      fetchWithModelAndCategory(
        (backendKeyword, p, size) =>
          fetchParts({
            keyword: backendKeyword,
            status: 'ACTIVE',
            page: p,
            size,
            sort: 'partNumber,asc',
          }),
        {
          model: selectedModel,
          category: selectedCategory,
          keyword,
          page,
          size: 15,
        },
      ),
    retry: false,
  });

  return (
    <div className="staff-parts flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho phụ tùng"
        title="Nhập kho"
        sub="Chọn phụ tùng để lập phiếu nhập và xem trước giá vốn bình quân sau nhập."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} /> Đồng bộ
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSelectedPart(null);
                setIsModalOpen(true);
              }}
            >
              <ArrowDownToLine size={14} /> Tạo phiếu nhập kho
            </Button>
          </div>
        }
      />

      {lastInbound && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
            <span>
              Vừa nhập thành công <strong>{lastInbound.addedQuantity}</strong> đơn vị mã{' '}
              <strong className="font-mono">{lastInbound.partNumber}</strong>. Tồn khả dụng mới:{' '}
              <strong>{lastInbound.quantityAvailable}</strong> • Giá vốn WAC mới:{' '}
              <strong>{formatVND(lastInbound.newUnitCost ?? 0)}</strong>
            </span>
          </div>
          <Button variant="outline" size="sm" onClick={() => setLastInbound(null)}>
            Đóng
          </Button>
        </div>
      )}

      <div className="staff-parts-filters flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={keyword}
            onChange={(val) => {
              setKeyword(val);
              setPage(0);
            }}
            placeholder="Tìm mã SKU hoặc tên phụ tùng cần nhập kho…"
            className="w-full sm:w-80"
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
        </div>
        {data && (
          <Badge tone="neutral" className="px-3 py-1.5 text-[11px]">
            {data.totalElements.toLocaleString('vi-VN')} mã đang kinh doanh
          </Badge>
        )}
      </div>

      <Card className="overflow-hidden">
        <div className="staff-stock-table overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line bg-mist/50 text-[10px] font-extrabold tracking-[0.12em] text-muted uppercase">
                <th className="px-4 py-2.5">Mã SKU</th>
                <th className="px-4 py-2.5">Tên phụ tùng</th>
                <th className="px-3 py-2.5">ĐVT</th>
                <th className="px-4 py-2.5 text-right">Thực tế</th>
                <th className="px-4 py-2.5 text-right">Đang giữ</th>
                <th className="px-4 py-2.5 text-right">Khả dụng</th>
                <th className="px-4 py-2.5 text-right">Giá niêm yết</th>
                <th className="px-4 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {isPending ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-muted">
                    <RefreshCw className="mx-auto size-6 animate-spin text-brand-600" />
                    <p className="mt-2">Đang tải danh sách phụ tùng…</p>
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-red-600">
                    <AlertTriangle className="mx-auto size-8" />
                    <p className="mt-2 text-xs font-bold">
                      {error instanceof Error ? error.message : 'Lỗi tải danh sách phụ tùng.'}
                    </p>
                  </td>
                </tr>
              ) : data?.content && data.content.length > 0 ? (
                data.content.map((part) => (
                  <tr key={part.partId} className="border-b border-line/70 last:border-0 hover:bg-mist/40">
                    <td className="px-4 py-3 font-mono text-[12px] font-bold text-ink">{part.partNumber}</td>
                    <td className="px-4 py-3 text-[12.5px] font-semibold text-ink-3">{part.partName}</td>
                    <td className="px-3 py-3 text-[12px] text-muted">{part.unit}</td>
                    <td className="px-4 py-3 text-right text-[12px] tabular-nums text-muted">{part.quantityOnHand}</td>
                    <td className="px-4 py-3 text-right text-[12px] tabular-nums text-amber-700">{part.quantityReserved}</td>
                    <td className="px-4 py-3 text-right text-[12.5px] font-extrabold tabular-nums text-emerald-700">
                      {part.quantityAvailable}
                    </td>
                    <td className="px-4 py-3 text-right text-[12px] tabular-nums">{formatVND(part.retailPrice)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="brand"
                        size="sm"
                        onClick={() => {
                          setSelectedPart(part);
                          setIsModalOpen(true);
                        }}
                      >
                        <ArrowDownToLine size={13} /> Nhập kho (WAC)
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-muted">
                    Không có phụ tùng phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-muted">
            <span>
              Trang <strong>{data.page + 1}</strong> / <strong>{data.totalPages}</strong>
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={data.first} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                Trang trước
              </Button>
              <Button variant="outline" size="sm" disabled={data.last} onClick={() => setPage((p) => p + 1)}>
                Trang sau
              </Button>
            </div>
          </div>
        )}
      </Card>

      <StockInboundModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedPart(null);
        }}
        initialPart={selectedPart}
        onSuccess={(res) => {
          setLastInbound(res);
          queryClient.invalidateQueries({ queryKey: ['staff-parts-inbound-catalog'] });
          queryClient.invalidateQueries({ queryKey: ['staff-parts-inventory'] });
          queryClient.invalidateQueries({ queryKey: ['staff-parts-catalog'] });
        }}
      />
    </div>
  );
}
