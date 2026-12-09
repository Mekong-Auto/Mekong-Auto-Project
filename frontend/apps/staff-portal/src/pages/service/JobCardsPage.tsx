import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { describeWorkshopError, getStaffVehicle, listStaffJobCards, type StaffJobCard } from '@mekong/api-client';
import { Badge, Button, Card, DataTable, EmptyState, PageHeader, SearchInput, Segmented, buttonClass } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';

type Filter = 'ALL' | 'INTAKE' | 'WORKING' | 'QC' | 'PAYMENT' | 'DONE';

const IN_FILTER: Record<Exclude<Filter, 'ALL'>, string[]> = {
  INTAKE: ['INTAKE', 'QUOTED', 'CUSTOMER_APPROVED'],
  WORKING: ['IN_PROGRESS'],
  QC: ['QC_PENDING', 'QC_PASSED'],
  PAYMENT: ['PAYMENT_PENDING'],
  DONE: ['COMPLETED', 'CLOSED'],
};

function VehicleCell({ vin }: { vin: string }) {
  const vehicleQuery = useQuery({
    queryKey: ['staff-vehicle', vin],
    queryFn: () => getStaffVehicle(vin),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const vehicle = vehicleQuery.data;
  return (
    <div>
      <p className="font-bold text-ink">{vehicle?.model ?? 'Xe'}</p>
      <p className="text-[11px] text-muted">{vehicle?.licensePlate ? `${vehicle.licensePlate} · ` : ''}{vin}</p>
    </div>
  );
}

export function JobCardsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Tiếp nhận xe là việc của cố vấn dịch vụ — không phải quyền xem Job Card.
  const canIntake = user?.permissions.includes('APPOINTMENT_MANAGE') ?? false;
  const [filter, setFilter] = useState<Filter>('ALL');
  const [query, setQuery] = useState('');

  const jobCardsQuery = useQuery({
    queryKey: ['staff-job-cards'],
    queryFn: () => listStaffJobCards(),
    staleTime: 15_000,
  });
  const jobCards = useMemo(
    () => [...(jobCardsQuery.data ?? [])].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [jobCardsQuery.data],
  );

  const rows = useMemo(
    () =>
      jobCards.filter((job) => {
        const matchFilter = filter === 'ALL' || IN_FILTER[filter].includes(job.status);
        const text = `${job.jobCardNumber} ${job.vin} ${job.advisorName ?? ''}`.toLowerCase();
        return matchFilter && text.includes(query.toLowerCase());
      }),
    [jobCards, filter, query],
  );

  const working = jobCards.filter((job) => job.status === 'IN_PROGRESS').length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Lệnh sửa chữa"
        sub={`${jobCards.length} lệnh trong hệ thống · ${working} đang thi công`}
        actions={
          <>
            <Button variant="outline" onClick={() => jobCardsQuery.refetch()} disabled={jobCardsQuery.isFetching}>
              <RefreshCw size={15} className={jobCardsQuery.isFetching ? 'animate-spin' : undefined} /> Làm mới
            </Button>
            <Link to="/staff/service/kanban" className={buttonClass('outline')}>
              <ClipboardList size={15} /> Bảng điều phối
            </Link>
            {canIntake ? (
              <Link to="/staff/service/reception" className={buttonClass('primary')}>
                <Plus size={15} /> Tiếp nhận xe
              </Link>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={query} onChange={setQuery} placeholder="Tìm số lệnh, VIN, cố vấn…" className="w-full sm:w-80" />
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
        {jobCardsQuery.isPending ? (
          <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
            <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
            Đang tải lệnh sửa chữa…
          </div>
        ) : jobCardsQuery.isError ? (
          <EmptyState
            title="Không tải được danh sách"
            sub={describeWorkshopError(jobCardsQuery.error, 'Workshop-service không phản hồi. Thử lại sau ít phút.')}
            action={
              <Button variant="outline" onClick={() => jobCardsQuery.refetch()}>
                Thử lại
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title="Chưa có lệnh sửa chữa"
            sub={canIntake ? 'Tiếp nhận xe để mở phiếu Reception; Job Card cần API BE bổ sung sau bước chốt tiếp nhận.' : 'Chưa có lệnh sửa chữa nào trong hệ thống.'}
            action={
              canIntake ? (
                <Link to="/staff/service/reception">
                  <Button>Tiếp nhận xe</Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <DataTable<StaffJobCard>
            rows={rows}
            rowKey={(row) => row.id}
            onRowClick={(row) => navigate(`/staff/service/job-cards/${row.id}`)}
            columns={[
              {
                key: 'id',
                header: 'Job Card',
                render: (row) => (
                  <div>
                    <p className="font-mono text-[11px] font-bold text-ink">{row.jobCardNumber}</p>
                    <p className="text-[10.5px] text-muted">{formatDateTime(row.createdAt)}</p>
                  </div>
                ),
              },
              { key: 'car', header: 'Xe', render: (row) => <VehicleCell vin={row.vin} /> },
              {
                key: 'advisor',
                header: 'Cố vấn · KTV',
                render: (row) => (
                  <div>
                    <p className="font-semibold text-ink">{row.advisorName ?? 'Chưa gán'}</p>
                    <p className="text-[11px] text-muted">
                      {row.technicianNames && row.technicianNames.length > 0 ? row.technicianNames.join(', ') : 'Chưa gán KTV'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'odometer',
                header: 'Số km',
                align: 'right',
                render: (row) => (
                  <span className="tabular-nums">
                    {row.intakeOdometer != null ? `${row.intakeOdometer.toLocaleString('vi-VN')} km` : '—'}
                  </span>
                ),
              },
              {
                key: 'bay',
                header: 'Khoang',
                render: (row) => <span>{row.bayNumber ? `K${row.bayNumber}` : '—'}</span>,
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>,
              },
            ]}
          />
        )}
      </Card>

      <div className="flex items-center justify-between text-[11px] text-muted">
        <span>
          Hiển thị {rows.length}/{jobCards.length} lệnh
        </span>
        <span>Dữ liệu thật từ workshop-service</span>
      </div>
    </div>
  );
}
