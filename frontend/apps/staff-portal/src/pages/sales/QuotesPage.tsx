import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2 } from 'lucide-react';
import { quotes as seed } from '../../data/mock';
import { Badge, Card, DataTable, PageHeader, SearchInput, Segmented } from '@mekong/ui';
import { formatCompact, formatDate, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';

type Filter = 'ALL' | 'DRAFT' | 'SENT' | 'APPROVED' | 'EXPIRED';

export function QuotesPage() {
  const [rows] = useState(seed);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          (filter === 'ALL' || row.status === filter) &&
          (row.customer.toLowerCase().includes(query.toLowerCase()) || row.id.toLowerCase().includes(query.toLowerCase())),
      ),
    [rows, filter, query],
  );

  const total = filtered.reduce((sum, row) => sum + row.total, 0);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Báo giá xe"
        sub="Báo giá gồm giá niêm yết, chiết khấu và chi phí lăn bánh theo tham số đại lý."
        actions={
          <Link
            to="/staff/sales/quotes/new"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[12px] font-bold text-white shadow-sm transition hover:bg-brand-800"
          >
              <FilePlus2 size={15} /> Tạo báo giá
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm khách hoặc mã báo giá…" className="w-full sm:w-72" />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: rows.length },
            { id: 'DRAFT', label: 'Nháp', count: rows.filter((row) => row.status === 'DRAFT').length },
            { id: 'SENT', label: 'Đã gửi', count: rows.filter((row) => row.status === 'SENT').length },
            { id: 'APPROVED', label: 'Đã duyệt', count: rows.filter((row) => row.status === 'APPROVED').length },
          ]}
        />
      </div>

      <Card>
        <DataTable
          rows={filtered}
          rowKey={(row) => row.id}
          columns={[
            { key: 'id', header: 'Mã', render: (row) => <span className="font-mono text-[11px] text-muted">{row.id}</span> },
            {
              key: 'customer',
              header: 'Khách hàng',
              render: (row) => (
                <div>
                  <p className="font-bold text-ink">{row.customer}</p>
                  <p className="text-[11px] text-muted">{row.owner}</p>
                </div>
              ),
            },
            {
              key: 'car',
              header: 'Phiên bản',
              render: (row) => (
                <div>
                  <p className="font-semibold">{row.model}</p>
                  <p className="text-[11px] text-muted">{row.version}</p>
                </div>
              ),
            },
            { key: 'price', header: 'Giá niêm yết', align: 'right', render: (row) => formatVND(row.price) },
            {
              key: 'discount',
              header: 'Chiết khấu',
              align: 'right',
              render: (row) => <span className="text-amber-700">−{formatCompact(row.discount)}</span>,
            },
            {
              key: 'total',
              header: 'Tổng',
              align: 'right',
              render: (row) => <span className="font-extrabold text-ink tabular-nums">{formatCompact(row.total)}</span>,
            },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>,
            },
            {
              key: 'created',
              header: 'Ngày tạo',
              align: 'right',
              render: (row) => <span className="text-[11px] text-muted">{formatDate(row.createdAt)}</span>,
            },
          ]}
          footer={
            <tr>
              <td colSpan={5} className="px-4 py-3 text-right text-[11px] font-bold tracking-wide text-muted uppercase">
                Tổng giá trị {filtered.length} báo giá
              </td>
              <td className="px-4 py-3 text-right text-[13px] font-extrabold text-ink tabular-nums">{formatVND(total)}</td>
              <td colSpan={2} />
            </tr>
          }
        />
      </Card>
    </div>
  );
}
