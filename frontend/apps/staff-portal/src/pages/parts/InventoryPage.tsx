import { useMemo, useState } from 'react';
import { AlertTriangle, Boxes, PackageSearch } from 'lucide-react';
import { parts } from '../../data/mock';
import { Badge, Card, CardHead, DataTable, PageHeader, SearchInput, Segmented, StatCard } from '@mekong/ui';
import { formatCompact, formatVND } from '@mekong/ui';
import { cn } from '@mekong/ui';

type Filter = 'ALL' | 'LOW' | 'OUT';

export function InventoryPage() {
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');

  const rows = useMemo(
    () =>
      parts.filter((part) => {
        const matchFilter =
          filter === 'ALL' ? true : filter === 'LOW' ? part.stock <= part.min : part.stock === 0;
        return matchFilter && `${part.sku} ${part.name}`.toLowerCase().includes(query.toLowerCase());
      }),
    [filter, query],
  );

  const belowMin = parts.filter((part) => part.stock <= part.min);
  const value = parts.reduce((sum, part) => sum + part.stock * part.price, 0);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho & phụ tùng"
        title="Tồn kho phụ tùng"
        sub="Theo dõi tồn khả dụng, vị trí kệ và định mức tối thiểu — cảnh báo khi cần đặt hàng."
        actions={<Badge tone={belowMin.length ? 'danger' : 'success'} className="px-3 py-1.5 text-[11px]">{belowMin.length} mã dưới định mức</Badge>}
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Mã phụ tùng" value={parts.length} hint="đang quản lý" icon={<Boxes size={15} />} tone="brand" />
        <StatCard label="Dưới định mức" value={belowMin.length} hint="cần đặt hàng" icon={<AlertTriangle size={15} />} tone="danger" />
        <StatCard label="Giá trị tồn" value={formatCompact(value)} hint="theo giá bán" icon={<PackageSearch size={15} />} tone="success" />
        <StatCard label="Vị trí kệ" value={new Set(parts.map((part) => part.bin.split('-')[0])).size} hint="khu vực kho" tone="neutral" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm mã hoặc tên phụ tùng…" className="w-full sm:w-80" />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: parts.length },
            { id: 'LOW', label: 'Dưới định mức', count: belowMin.length },
            { id: 'OUT', label: 'Hết hàng', count: parts.filter((part) => part.stock === 0).length },
          ]}
        />
      </div>

      <Card>
        <DataTable
          rows={rows}
          rowKey={(row) => row.sku}
          columns={[
            { key: 'sku', header: 'Mã', render: (row) => <span className="font-mono text-[11px] text-muted">{row.sku}</span> },
            {
              key: 'name',
              header: 'Tên phụ tùng',
              render: (row) => (
                <div>
                  <p className="font-bold text-ink">{row.name}</p>
                  <p className="text-[11px] text-muted">{row.unit}</p>
                </div>
              ),
            },
            { key: 'bin', header: 'Vị trí', render: (row) => <span className="font-mono text-[11px]">{row.bin}</span> },
            {
              key: 'stock',
              header: 'Tồn',
              align: 'right',
              render: (row) => (
                <div className="flex flex-col items-end gap-1">
                  <span
                    className={cn(
                      'text-[13px] font-extrabold tabular-nums',
                      row.stock <= row.min ? 'text-red-600' : row.stock <= row.min * 1.3 ? 'text-amber-700' : 'text-ink',
                    )}
                  >
                    {row.stock}
                  </span>
                  <div className="h-1 w-16 overflow-hidden rounded-full bg-mist-2">
                    <div
                      className={cn('h-full rounded-full', row.stock <= row.min ? 'bg-red-500' : 'bg-emerald-500')}
                      style={{ width: `${Math.min(100, (row.stock / (row.min * 2)) * 100)}%` }}
                    />
                  </div>
                </div>
              ),
            },
            { key: 'min', header: 'Định mức', align: 'right', render: (row) => <span className="text-muted tabular-nums">{row.min}</span> },
            { key: 'price', header: 'Giá bán', align: 'right', render: (row) => <span className="tabular-nums">{formatVND(row.price)}</span> },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) =>
                row.stock === 0 ? (
                  <Badge tone="danger">Hết hàng</Badge>
                ) : row.stock <= row.min ? (
                  <Badge tone="warn">Cần đặt</Badge>
                ) : (
                  <Badge tone="success">Đủ hàng</Badge>
                ),
            },
          ]}
        />
      </Card>

      <Card>
        <CardHead title="Quy tắc đặt hàng" sub="Tự động đề xuất khi tồn chạm định mức" />
        <p className="px-4 py-3 text-[11.5px] leading-relaxed text-muted">
          Hệ thống tạo đề xuất đặt hàng khi <span className="font-bold text-ink">tồn ≤ định mức</span>. Đơn vị tối thiểu
          theo lô của hãng; thời gian giao dự kiến 3–7 ngày làm việc.
        </p>
      </Card>
    </div>
  );
}
