import { DropdownSelect as Select } from '../../shared/components/dropdown-select';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '@mekong/auth';
import { describeWorkshopError, listStaffJobCardsPage, type StaffJobCard } from '@mekong/api-client';
import { Badge, Button, Card, DataTable, EmptyState, PageHeader, SearchInput, buttonClass } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { FilterBar } from '../../shared/components/filter-bar';
import { PaginationBar, type PageSize } from '../../shared/components/pagination';

const STATUS_OPTIONS = [
  'INTAKE',
  'INSPECTING',
  'QUOTED',
  'CUSTOMER_APPROVED',
  'IN_PROGRESS',
  'WAITING_PARTS',
  'QC_PENDING',
  'QC_PASSED',
  'PAYMENT_PENDING',
  'INSPECTION_COMPLETED',
  'COMPLETED',
  'CLOSED',
  'CANCELLED',
];

function VehicleCell({ job }: { job: StaffJobCard }) {
  return (
    <div>
      <p className="font-bold text-ink">{job.vehicleModel ?? 'Xe'}</p>
      <p className="text-[11px] text-muted">
        {job.licensePlate ? `${job.licensePlate} · ` : ''}
        {job.vin}
      </p>
    </div>
  );
}

export function JobCardsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Tiếp nhận xe là việc của cố vấn dịch vụ — không phải quyền xem Job Card.
  const canIntake = user?.permissions.includes('APPOINTMENT_MANAGE') ?? false;
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [vinQuery, setVinQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(20);
  const normalizedVin = vinQuery.trim().toUpperCase();

  const jobCardsQuery = useQuery({
    queryKey: ['staff-job-cards', page, pageSize, statusFilter, normalizedVin],
    queryFn: () =>
      listStaffJobCardsPage({
        page: page - 1,
        size: pageSize,
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(normalizedVin ? { vin: normalizedVin } : {}),
      }),
    staleTime: 15_000,
  });
  const rows = jobCardsQuery.data?.data ?? [];
  const meta = jobCardsQuery.data?.meta;
  const total = meta?.total ?? rows.length;
  const startIndex = total === 0 ? 0 : (page - 1) * pageSize;
  const endIndex = Math.min(startIndex + rows.length, total);

  const resetToFirstPage = () => setPage(1);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ"
        title="Lệnh sửa chữa"
        sub={`${total} lệnh${statusFilter !== 'ALL' ? ` · ${statusOf(statusFilter).label}` : ''} theo bộ lọc`}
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

      <FilterBar className="gap-2.5">
        <div className="flex w-full flex-wrap items-center gap-2">
          <SearchInput
            value={vinQuery}
            onChange={(value) => {
              setVinQuery(value);
              resetToFirstPage();
            }}
            placeholder="Lọc theo VIN…"
            className="w-full min-w-44 flex-1 sm:max-w-80"
          />
          <div className="w-56">
            <Select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                resetToFirstPage();
              }}
              aria-label="Lọc theo trạng thái"
            >
              <option value="ALL">Tất cả trạng thái</option>
              {STATUS_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  {statusOf(value).label}
                </option>
              ))}
            </Select>
          </div>
          {statusFilter !== 'ALL' || vinQuery ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setStatusFilter('ALL');
                setVinQuery('');
                resetToFirstPage();
              }}
            >
              Bỏ lọc
            </Button>
          ) : null}
        </div>
      </FilterBar>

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
            sub={
              canIntake
                ? 'Chốt tiếp nhận xe (RECEIVED) rồi bấm "Mở lệnh sửa chữa" trong phiếu để tạo Job Card.'
                : 'Không có lệnh sửa chữa phù hợp bộ lọc.'
            }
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
              { key: 'car', header: 'Xe', render: (row) => <VehicleCell job={row} /> },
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
        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          startIndex={startIndex}
          endIndex={endIndex}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            resetToFirstPage();
          }}
          itemLabel="lệnh"
        />
      </Card>

      <div className="flex items-center justify-between text-[11px] text-muted">
        <span>
          Hiển thị {total === 0 ? 0 : startIndex + 1}–{endIndex}/{total} lệnh
          {meta ? ` · trang ${meta.page + 1}/${Math.max(1, meta.totalPages)}` : ''}
        </span>
        <span>Dữ liệu thật từ workshop-service</span>
      </div>
    </div>
  );
}
