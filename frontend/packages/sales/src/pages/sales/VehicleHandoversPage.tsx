import { useState } from 'react';
import { Link } from 'react-router-dom';
import { hasAnyRole, useAuth } from '@mekong/auth';
import { Badge, Button, Card, DataTable, EmptyState, PageHeader, buttonClass, formatDateTime, type Column } from '@mekong/ui';
import { useVehicleHandovers } from '../../features/sales/hooks/use-vehicle-handovers';
import { describeHandoverError, type HandoverResponse, type HandoverStatus } from '../../features/sales/services/vehicle-handovers';
import { useSalesBasePath } from './sales-navigation';

const STATUS_LABELS: Record<HandoverStatus, string> = {
  DRAFT: 'Nháp',
  COMPLETED: 'Đã bàn giao',
};

export function VehicleHandoversPage() {
  const basePath = `${useSalesBasePath()}/vehicle-handovers`;
  const { session, user } = useAuth();
  const demo = session?.accessToken.startsWith('demo.');
  const canCreate = hasAnyRole(user?.roles ?? [], ['CAR_SALES_STAFF', 'SALES_MANAGER']);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<HandoverStatus | ''>('');
  const handovers = useVehicleHandovers({ page, status: status || undefined });
  const totalPages = Math.max(1, handovers.data?.meta?.totalPages ?? 1);

  const columns: Column<HandoverResponse>[] = [
    { key: 'vin', header: 'VIN', render: (row) => <span className="font-mono font-semibold">{row.vin}</span> },
    { key: 'date', header: 'Ngày bàn giao', render: (row) => row.handoverDate ? formatDateTime(row.handoverDate) : '—' },
    {
      key: 'status', header: 'Trạng thái',
      render: (row) => <Badge tone={row.status === 'COMPLETED' ? 'success' : 'warn'}>{STATUS_LABELS[row.status]}</Badge>,
    },
    {
      key: 'actions', header: 'Thao tác', align: 'right',
      render: (row) => (
        <Link
          to={`${basePath}/${encodeURIComponent(row.id)}`}
          className={buttonClass('outline', 'sm')}
        >
          Mở biên bản
        </Link>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Giao dịch"
        title="Bàn giao xe"
        actions={!demo && canCreate && (
          <Link to={`${basePath}/new`} className={buttonClass('primary')}>Tạo bàn giao xe</Link>
        )}
      />

      {demo ? (
        <Card className="p-4 text-sm text-muted">Đăng nhập bằng tài khoản Sales để xem biên bản bàn giao.</Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <label className="flex flex-wrap items-center gap-2 text-sm text-muted">
              Trạng thái
              <select
                className="rounded-xl border border-line bg-white px-3 py-2 text-ink"
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value as HandoverStatus | '');
                  setPage(1);
                }}
              >
                <option value="">Tất cả</option>
                <option value="DRAFT">{STATUS_LABELS.DRAFT}</option>
                <option value="COMPLETED">{STATUS_LABELS.COMPLETED}</option>
              </select>
            </label>
          </div>

          {handovers.isPending && <p role="status" className="p-8 text-center text-sm text-muted">Đang tải biên bản bàn giao…</p>}
          {handovers.isError && (
            <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm text-red-800">
              <p>{describeHandoverError(handovers.error, 'Không tải được danh sách bàn giao xe.')}</p>
              <Button variant="outline" size="sm" onClick={() => void handovers.refetch()} disabled={handovers.isFetching}>Thử lại</Button>
            </div>
          )}
          {handovers.isSuccess && (
            <>
              <DataTable
                columns={columns}
                rows={handovers.data.items}
                rowKey={(row) => row.id}
                empty={<EmptyState title={status ? 'Không có biên bản ở trạng thái này' : 'Chưa có biên bản bàn giao'} />}
              />
              {(totalPages > 1 || page > 1) && (
                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line p-4 text-sm text-muted">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trang trước</Button>
                  <span>Trang {page} / {totalPages}</span>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Trang sau</Button>
                </div>
              )}
            </>
          )}
        </Card>
      )}
    </div>
  );
}
