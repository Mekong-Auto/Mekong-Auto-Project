import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Package, MapPin, CheckCircle2, AlertTriangle, XCircle, RefreshCw, Eye } from 'lucide-react';
import type { PartDetailDTO, StockStatus } from '@mekong/types';
import { fetchParts, fetchPartById } from '../../features/parts/services/parts-api';

export function PartsCatalogPage() {
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [sort, setSort] = useState('partNumber,asc');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);

  const { data, isPending, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['staff-parts-catalog', keyword, page, size, sort],
    queryFn: () => fetchParts({ keyword, page, size, sort }),
    retry: false,
  });

  const { data: detail } = useQuery({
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
        return null;
    }
  };

  return (
    <div className="p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quản lý Danh mục & Tồn kho Phụ tùng</h1>
          <p className="text-sm text-slate-500">Tra cứu 6.000 phụ tùng, kiểm tra số lượng khả dụng và vị trí lưu kho.</p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} /> Đồng bộ dữ liệu
        </button>
      </div>

      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="text"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(0);
            }}
            placeholder="Tìm theo mã SKU hoặc tên phụ tùng..."
            className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm focus:border-red-500 focus:outline-none"
          />
        </div>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"
        >
          <option value="partNumber,asc">Mã phụ tùng (A - Z)</option>
          <option value="retailPrice,asc">Giá bán thấp đến cao</option>
          <option value="retailPrice,desc">Giá bán cao đến thấp</option>
        </select>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
            <tr>
              <th className="py-3 px-4">Mã SKU</th>
              <th className="py-3 px-4">Tên phụ tùng</th>
              <th className="py-3 px-3">Đơn vị</th>
              <th className="py-3 px-4 text-right">Giá bán lẻ</th>
              <th className="py-3 px-4 text-center">Tồn khả dụng</th>
              <th className="py-3 px-4 text-center">Trạng thái</th>
              <th className="py-3 px-4 text-right">Chi tiết</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {isPending ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-500">
                  <RefreshCw className="mx-auto size-6 animate-spin text-red-600" />
                  <p className="mt-2 text-xs">Đang nạp dữ liệu từ backend...</p>
                </td>
              </tr>
            ) : isError ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-red-600">
                  <AlertTriangle className="mx-auto size-8 text-red-600" />
                  <p className="mt-2 text-sm font-bold">Lỗi kết nối máy chủ phụ tùng (parts-service:8085)</p>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                    {error instanceof Error
                      ? error.message
                      : 'Không thể kết nối đến dịch vụ parts-service. Vui lòng đảm bảo backend đang hoạt động.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => refetch()}
                    disabled={isFetching}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-red-700"
                  >
                    <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} /> Thử kết nối lại
                  </button>
                </td>
              </tr>
            ) : data?.content && data.content.length > 0 ? (
              data.content.map((p) => (
                <tr key={p.partId} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">{p.partNumber}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">{p.partName}</td>
                  <td className="py-3 px-3 text-slate-600">{p.unit}</td>
                  <td className="py-3 px-4 text-right font-bold text-slate-900">{formatVND(p.retailPrice)}</td>
                  <td className="py-3 px-4 text-center font-bold text-emerald-700">{p.quantityAvailable}</td>
                  <td className="py-3 px-4 text-center">{renderBadge(p.stockStatus)}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedPartId(p.partId)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Eye size={16} />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-500">
                  Không tìm thấy phụ tùng nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 p-4 text-xs text-slate-500">
            <span>
              Trang <strong>{data.page + 1}</strong> / <strong>{data.totalPages}</strong> ({data.totalElements} phụ tùng)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.first}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={data.last}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-medium disabled:opacity-40"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">{detail.partName}</h3>
            <p className="font-mono text-xs text-red-600">{detail.partNumber}</p>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between border-b pb-2">
                <span className="text-slate-500">Vị trí kho:</span>
                <span className="font-mono font-bold text-slate-900">{detail.warehouseLocation}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-slate-500">Tồn vật lý:</span>
                <span className="font-bold text-slate-900">{detail.quantityOnHand} {detail.unit}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-slate-500">Đang giữ chỗ:</span>
                <span className="font-bold text-amber-600">{detail.quantityReserved} {detail.unit}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-slate-500">Sẵn sàng xuất:</span>
                <span className="font-bold text-emerald-700">{detail.quantityAvailable} {detail.unit}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-slate-500">Bảo hành:</span>
                <span className="font-bold text-slate-900">{detail.warrantyMonths} tháng</span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-bold">
                <span>Giá niêm yết:</span>
                <span className="text-red-600">{formatVND(detail.retailPrice)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPartId(null)}
              className="mt-6 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
