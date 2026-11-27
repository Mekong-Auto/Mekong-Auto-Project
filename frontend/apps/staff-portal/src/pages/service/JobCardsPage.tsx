import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList, Plus } from 'lucide-react';
import { jobCards, jobTotal } from '../../data/mock';
import type { JobStatus } from '../../data/types';
import { Badge, Button, Card, DataTable, PageHeader, SearchInput, Segmented, buttonClass } from '@mekong/ui';
import { formatCompact, formatTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';

type Filter = 'ALL' | 'INTAKE' | 'WORKING' | 'QC' | 'PAYMENT' | 'DONE';

const IN_FILTER: Record<Exclude<Filter, 'ALL'>, JobStatus[]> = {
  INTAKE: ['INTAKE', 'QUOTED', 'CUSTOMER_APPROVED'],
  WORKING: ['IN_PROGRESS'],
  QC: ['QC_PENDING', 'QC_PASSED'],
  PAYMENT: ['PAYMENT_PENDING'],
  DONE: ['COMPLETED', 'CLOSED'],
};

export function JobCardsPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');

  const rows = useMemo(
    () =>
      jobCards.filter((job) => {
        const matchFilter = filter === 'ALL' || IN_FILTER[filter].includes(job.status);
        const text = `${job.id} ${job.plate} ${job.model} ${job.customer}`.toLowerCase();
        return matchFilter && text.includes(query.toLowerCase());
      }),
    [filter, query],
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Lệnh sửa chữa"
        sub={`${jobCards.length} lệnh trong hệ thống · ${jobCards.filter((job) => job.status === 'IN_PROGRESS').length} đang thi công`}
        actions={
          <>
            <Link to="/staff/service/kanban" className={buttonClass('outline')}>
              <ClipboardList size={15} /> Bảng điều phối
            </Link>
            <Link to="/staff/service/reception" className={buttonClass('primary')}>
              <Plus size={15} /> Tiếp nhận xe
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm JC, biển số, khách hàng…" className="w-full sm:w-80" />
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: jobCards.length },
            { id: 'INTAKE', label: 'Tiếp nhận' },
            { id: 'WORKING', label: 'Đang làm' },
            { id: 'QC', label: 'QC' },
            { id: 'PAYMENT', label: 'Chờ thu' },
            { id: 'DONE', label: 'Hoàn tất' },
          ]}
        />
      </div>

      <Card>
        <DataTable
          rows={rows}
          rowKey={(row) => row.id}
          onRowClick={(row) => navigate(`/staff/service/job-cards/${row.id}`)}
          columns={[
            { key: 'id', header: 'Job Card', render: (row) => <span className="font-mono text-[11px] text-muted">{row.id}</span> },
            {
              key: 'car',
              header: 'Xe',
              render: (row) => (
                <div>
                  <p className="font-bold text-ink">{row.model}</p>
                  <p className="text-[11px] text-muted">
                    {row.plate} · {row.year}
                  </p>
                </div>
              ),
            },
            {
              key: 'customer',
              header: 'Khách hàng',
              render: (row) => (
                <div>
                  <p className="font-semibold">{row.customer}</p>
                  <p className="text-[11px] text-muted">{row.phone}</p>
                </div>
              ),
            },
            {
              key: 'tech',
              header: 'KTV · Khoang',
              render: (row) => (
                <div>
                  <p className="font-semibold">{row.tech ?? 'Chưa gán'}</p>
                  <p className="text-[11px] text-muted">{row.bay ? `Khoang ${row.bay}` : '—'}</p>
                </div>
              ),
            },
            {
              key: 'promise',
              header: 'Hứa trả',
              render: (row) => <span className="tabular-nums">{formatTime(row.promise)}</span>,
            },
            {
              key: 'total',
              header: 'Tạm tính',
              align: 'right',
              render: (row) => <span className="font-bold tabular-nums">{formatCompact(jobTotal(row))}</span>,
            },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>,
            },
          ]}
        />
      </Card>

      <div className="flex items-center justify-between text-[11px] text-muted">
        <span>
          Hiển thị {rows.length}/{jobCards.length} lệnh
        </span>
        <Button variant="ghost" size="sm">
          Xuất CSV
        </Button>
      </div>
    </div>
  );
}
