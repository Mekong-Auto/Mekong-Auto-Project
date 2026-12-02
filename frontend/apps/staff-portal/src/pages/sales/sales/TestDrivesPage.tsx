import { useMemo, useState } from 'react';
import { CalendarCheck, Check, Clock } from 'lucide-react';
import { testDrives as seed } from '../../../data/mock';
import type { TestDrive } from '../../../data/types';
import { Badge, Button, Card, DataTable, PageHeader, SearchInput, Segmented } from '@mekong/ui';
import { formatDate, formatTime } from '@mekong/ui';

type Filter = 'ALL' | 'PENDING' | 'CONFIRMED' | 'DONE';

const STATUS_LABEL: Record<TestDrive['status'], { label: string; tone: 'neutral' | 'brand' | 'success' | 'warn' | 'danger' }> = {
  PENDING: { label: 'Chờ xác nhận', tone: 'warn' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'brand' },
  DONE: { label: 'Đã lái thử', tone: 'success' },
  CANCELLED: { label: 'Đã huỷ', tone: 'danger' },
};

export function TestDrivesPage() {
  const [rows, setRows] = useState(seed);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');

  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          (filter === 'ALL' || row.status === filter) &&
          (row.customer.toLowerCase().includes(query.toLowerCase()) || row.model.toLowerCase().includes(query.toLowerCase())),
      ),
    [rows, filter, query],
  );

  const update = (id: string, status: TestDrive['status']) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, status } : row)));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Lịch lái thử"
        sub="Xác nhận lịch trước 2 giờ, nhắc khách mang GPLX khi đến showroom."
        actions={<Button variant="outline"><CalendarCheck size={15} /> Đăng ký lịch mới</Button>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm khách hoặc dòng xe…" className="w-full sm:w-72" />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: rows.length },
            { id: 'PENDING', label: 'Chờ xác nhận', count: rows.filter((row) => row.status === 'PENDING').length },
            { id: 'CONFIRMED', label: 'Đã xác nhận', count: rows.filter((row) => row.status === 'CONFIRMED').length },
            { id: 'DONE', label: 'Đã lái thử', count: rows.filter((row) => row.status === 'DONE').length },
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
                  <p className="text-[11px] text-muted">{row.phone}</p>
                </div>
              ),
            },
            { key: 'model', header: 'Xe lái thử', render: (row) => row.model },
            {
              key: 'time',
              header: 'Thời gian',
              render: (row) => (
                <div className="flex items-center gap-1.5 tabular-nums">
                  <Clock size={13} className="text-muted" />
                  {formatTime(row.date)} · {formatDate(row.date)}
                </div>
              ),
            },
            { key: 'advisor', header: 'Tư vấn', render: (row) => <span className="text-muted">{row.advisor}</span> },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => (
                <Badge tone={STATUS_LABEL[row.status].tone}>{STATUS_LABEL[row.status].label}</Badge>
              ),
            },
            {
              key: 'action',
              header: '',
              align: 'right',
              render: (row) =>
                row.status === 'PENDING' ? (
                  <Button size="sm" variant="outline" onClick={() => update(row.id, 'CONFIRMED')}>
                    <Check size={13} /> Xác nhận
                  </Button>
                ) : row.status === 'CONFIRMED' ? (
                  <Button size="sm" variant="ghost" onClick={() => update(row.id, 'DONE')}>
                    Đã lái thử
                  </Button>
                ) : null,
            },
          ]}
        />
      </Card>
    </div>
  );
}
