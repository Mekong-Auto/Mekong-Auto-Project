import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Gauge, RefreshCw } from 'lucide-react';
import {
  describeWorkshopError,
  listStaffMaintenancePackages,
  listStaffMaintenanceReminders,
  type StaffMaintenancePackage,
} from '@mekong/api-client';
import {
  Badge,
  Button,
  Card,
  CardHead,
  DataTable,
  Drawer,
  EmptyState,
  PageHeader,
  SearchInput,
  Segmented,
  buttonClass,
} from '@mekong/ui';
import { formatDate, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';

type Tab = 'REMINDERS' | 'PACKAGES';

function parseItems(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function MaintenancePage() {
  const [tab, setTab] = useState<Tab>('REMINDERS');
  const [query, setQuery] = useState('');
  const [selectedPackage, setSelectedPackage] = useState<StaffMaintenancePackage | null>(null);

  const remindersQuery = useQuery({
    queryKey: ['staff-maintenance-reminders'],
    queryFn: () => listStaffMaintenanceReminders(),
    staleTime: 60_000,
  });
  const packagesQuery = useQuery({
    queryKey: ['staff-maintenance-packages'],
    queryFn: () => listStaffMaintenancePackages(),
    staleTime: 5 * 60 * 1000,
  });

  const rows = remindersQuery.data ?? [];
  const packages = packagesQuery.data ?? [];

  const visibleReminders = useMemo(
    () =>
      rows.filter((row) => {
        const text = `${row.customerName ?? ''} ${row.customerPhone ?? ''} ${row.licensePlate ?? ''} ${row.model ?? ''} ${row.vin}`.toLowerCase();
        return text.includes(query.toLowerCase());
      }),
    [rows, query],
  );

  const overdue = rows.filter((row) => row.status === 'OVERDUE').length;
  const dueSoon = rows.filter((row) => row.status === 'DUE_SOON').length;
  const loading = remindersQuery.isFetching || packagesQuery.isFetching;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Xưởng dịch vụ · Cố vấn dịch vụ"
        title="Bảo dưỡng mốc km"
        sub="Nhắc khách theo mốc km và thời gian (thêm 6 tháng kể từ lần bảo dưỡng gần nhất)."
        actions={
          <>
            <Badge tone="danger" className="px-3 py-1.5 text-[11px]">
              {overdue} quá hạn
            </Badge>
            <Badge tone="warn" className="px-3 py-1.5 text-[11px]">
              {dueSoon} sắp đến hạn
            </Badge>
            <Button
              variant="outline"
              onClick={() => {
                void remindersQuery.refetch();
                void packagesQuery.refetch();
              }}
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : undefined} /> Làm mới
            </Button>
          </>
        }
      />

      <Segmented
        value={tab}
        onChange={setTab}
        items={[
          { id: 'REMINDERS', label: 'Nhắc khách', count: rows.length },
          { id: 'PACKAGES', label: 'Gói bảo dưỡng', count: packages.length },
        ]}
      />

      {tab === 'REMINDERS' ? (
        <>
          <SearchInput value={query} onChange={setQuery} placeholder="Tìm khách, biển số, VIN…" className="w-full sm:w-80" />
          <Card>
            {remindersQuery.isPending ? (
              <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
                <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
                Đang tải nhắc bảo dưỡng…
              </div>
            ) : remindersQuery.isError ? (
              <EmptyState
                title="Không tải được nhắc bảo dưỡng"
                sub={describeWorkshopError(remindersQuery.error, 'Workshop-service không phản hồi.')}
                action={
                  <Button variant="outline" onClick={() => remindersQuery.refetch()}>
                    Thử lại
                  </Button>
                }
              />
            ) : visibleReminders.length === 0 ? (
              <EmptyState title="Không có xe nào cần nhắc" sub="BE tính mốc từ lần bảo dưỡng gần nhất của xe." />
            ) : (
              <DataTable
                rows={visibleReminders}
                rowKey={(row) => row.vin}
                columns={[
                  {
                    key: 'customer',
                    header: 'Khách hàng',
                    render: (row) => (
                      <div>
                        <p className="font-semibold text-ink">{row.customerName ?? 'Chưa có tên khách'}</p>
                        <p className="text-[11px] text-muted">{row.customerPhone ?? '—'}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'vehicle',
                    header: 'Xe',
                    render: (row) => (
                      <div>
                        <p className="font-semibold text-ink">
                          {row.model ?? 'Xe'}
                          {row.licensePlate ? ` · ${row.licensePlate}` : ''}
                        </p>
                        <p className="text-[11px] text-muted">{row.vin}</p>
                      </div>
                    ),
                  },
                  {
                    key: 'km',
                    header: 'Km hiện tại / mốc',
                    render: (row) => (
                      <div>
                        <p className="font-bold text-ink tabular-nums">
                          {(row.currentMileage ?? 0).toLocaleString('vi-VN')} /{' '}
                          {(row.expectedMileage ?? 0).toLocaleString('vi-VN')} km
                        </p>
                        {row.expectedMileage != null && row.currentMileage != null ? (
                          <p className="text-[11px] text-muted">
                            {row.expectedMileage > row.currentMileage
                              ? `còn ${(row.expectedMileage - row.currentMileage).toLocaleString('vi-VN')} km`
                              : `vượt ${(row.currentMileage - row.expectedMileage).toLocaleString('vi-VN')} km`}
                          </p>
                        ) : null}
                      </div>
                    ),
                  },
                  {
                    key: 'dueAt',
                    header: 'Hạn theo thời gian',
                    align: 'right',
                    render: (row) => (
                      <span className="font-semibold tabular-nums text-ink">
                        {row.expectedDate ? formatDate(row.expectedDate) : '—'}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Trạng thái',
                    render: (row) => (
                      <Badge tone={statusOf(row.status).tone} className="whitespace-nowrap">
                        {statusOf(row.status).label}
                      </Badge>
                    ),
                  },
                  {
                    key: 'action',
                    header: '',
                    align: 'right',
                    render: () => (
                      <Link to="/staff/service/appointments" className={buttonClass('ghost', 'sm')}>
                        Đặt lịch
                      </Link>
                    ),
                  },
                ]}
              />
            )}
          </Card>
          <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
            <Gauge size={11} /> BE tính mốc kế tiếp từ lần COMPLETED/CLOSED gần nhất. Gửi nhắc khách chưa có API —
            cần bổ sung BE-P3-15.
          </p>
        </>
      ) : (
        <Card>
          {packagesQuery.isPending ? (
            <div className="flex items-center justify-center gap-3 p-10 text-[12px] font-semibold text-muted">
              <span className="size-5 animate-spin rounded-full border-2 border-line border-t-ink" />
              Đang tải gói bảo dưỡng…
            </div>
          ) : packagesQuery.isError ? (
            <EmptyState
              title="Không tải được gói bảo dưỡng"
              sub={describeWorkshopError(packagesQuery.error, 'Workshop-service không phản hồi.')}
              action={
                <Button variant="outline" onClick={() => packagesQuery.refetch()}>
                  Thử lại
                </Button>
              }
            />
          ) : packages.length === 0 ? (
            <EmptyState title="Chưa có gói bảo dưỡng" sub="Danh mục gói đang trống trong workshop-service." />
          ) : (
            <DataTable
              rows={packages}
              rowKey={(row) => row.id}
              onRowClick={(row) => setSelectedPackage(row)}
              columns={[
                {
                  key: 'name',
                  header: 'Gói bảo dưỡng',
                  render: (row) => (
                    <div>
                      <p className="font-bold text-ink">{row.name}</p>
                      <p className="font-mono text-[10.5px] text-muted">{row.code}</p>
                    </div>
                  ),
                },
                {
                  key: 'milestone',
                  header: 'Mốc bảo dưỡng',
                  render: (row) => <span className="font-semibold tabular-nums">{row.mileageMilestone.toLocaleString('vi-VN')} km</span>,
                },
                {
                  key: 'items',
                  header: 'Hạng mục',
                  render: (row) => (
                    <span className="text-[11.5px] text-muted">{parseItems(row.recommendedItems).length} hạng mục</span>
                  ),
                },
                {
                  key: 'active',
                  header: 'Trạng thái',
                  render: (row) => (
                    <Badge tone={row.active ? 'success' : 'neutral'}>{row.active ? 'Đang bán' : 'Ngừng'}</Badge>
                  ),
                },
                {
                  key: 'price',
                  header: 'Giá gói',
                  align: 'right',
                  render: (row) => <span className="font-bold tabular-nums">{formatVND(row.estimatedCost)}</span>,
                },
              ]}
            />
          )}
        </Card>
      )}

      <Drawer
        open={Boolean(selectedPackage)}
        onClose={() => setSelectedPackage(null)}
        title={selectedPackage ? `${selectedPackage.name} · ${selectedPackage.mileageMilestone.toLocaleString('vi-VN')} km` : ''}
        sub={selectedPackage ? `${selectedPackage.code} · ${formatVND(selectedPackage.estimatedCost)}` : undefined}
        footer={
          selectedPackage ? (
            <Link to="/staff/service/appointments" className={buttonClass('primary', 'md', 'w-full justify-center')}>
              Đặt lịch theo gói này
            </Link>
          ) : null
        }
      >
        {selectedPackage ? (
          <div className="flex flex-col gap-2">
            <CardHead title="Hạng mục bảo dưỡng" sub={selectedPackage.description ?? 'Gói chuẩn của hãng'} />
            {parseItems(selectedPackage.recommendedItems).length === 0 ? (
              <p className="text-[11.5px] text-muted">Gói chưa khai báo hạng mục.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {parseItems(selectedPackage.recommendedItems).map((item) => (
                  <div key={item} className="rounded-lg border border-line px-3 py-2 text-[11.5px] text-ink-3">
                    {item}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <EmptyState title="Chưa chọn gói" sub="Chọn một dòng trong bảng để xem hạng mục." />
        )}
      </Drawer>
    </div>
  );
}
