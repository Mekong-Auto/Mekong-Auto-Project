import { DropdownSelect as Select } from '../../shared/components/dropdown-select';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gauge, Plus, RefreshCw } from 'lucide-react';
import {
  createStaffMaintenancePackage,
  describeWorkshopError,
  listStaffMaintenancePackages,
  listStaffMaintenanceReminders,
  type StaffMaintenancePackage,
} from '@mekong/api-client';
import { Badge, Button, Card, CardHead, DataTable, Drawer, EmptyState, Field, Input, Modal, PageHeader, SearchInput, Segmented, Textarea, buttonClass } from '@mekong/ui';
import { formatDate, formatVND } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';
import { FilterBar } from '../../shared/components/filter-bar';
import { PaginationBar, useClientPagination } from '../../shared/components/pagination';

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

const EMPTY_PACKAGE_FORM = {
  code: '',
  name: '',
  mileageMilestone: '',
  description: '',
  estimatedCost: '',
  items: '',
  active: 'true',
};

export function MaintenancePage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('REMINDERS');
  const [query, setQuery] = useState('');
  const [selectedPackage, setSelectedPackage] = useState<StaffMaintenancePackage | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [packageForm, setPackageForm] = useState(EMPTY_PACKAGE_FORM);
  const [packageError, setPackageError] = useState('');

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

  const createMutation = useMutation({
    mutationFn: () =>
      createStaffMaintenancePackage({
        code: packageForm.code.trim().toUpperCase(),
        name: packageForm.name.trim(),
        mileageMilestone: Number(packageForm.mileageMilestone),
        ...(packageForm.description.trim() ? { description: packageForm.description.trim() } : {}),
        ...(packageForm.estimatedCost.trim() ? { estimatedCost: Number(packageForm.estimatedCost) } : {}),
        recommendedItems: packageForm.items
          .split(/[\n;]+/)
          .map((item) => item.trim())
          .filter(Boolean),
        active: packageForm.active === 'true',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff-maintenance-packages'] });
      setPackageForm(EMPTY_PACKAGE_FORM);
      setPackageError('');
      setCreateOpen(false);
    },
    onError: (error) => {
      setPackageError(describeWorkshopError(error, 'Không tạo được gói bảo dưỡng. Kiểm tra mã/mốc km.'));
    },
  });

  const submitPackage = () => {
    setPackageError('');
    if (packageForm.code.trim().length < 2 || packageForm.name.trim().length < 2) {
      setPackageError('Nhập mã và tên gói (ít nhất 2 ký tự).');
      return;
    }
    const milestone = Number(packageForm.mileageMilestone);
    if (!Number.isFinite(milestone) || milestone <= 0) {
      setPackageError('Mốc bảo dưỡng phải là số km lớn hơn 0.');
      return;
    }
    if (packageForm.estimatedCost.trim() && !Number.isFinite(Number(packageForm.estimatedCost))) {
      setPackageError('Giá gói không hợp lệ.');
      return;
    }
    createMutation.mutate();
  };

  const visibleReminders = useMemo(
    () =>
      rows.filter((row) => {
        const text = `${row.customerName ?? ''} ${row.customerPhone ?? ''} ${row.licensePlate ?? ''} ${row.model ?? ''} ${row.vin}`.toLowerCase();
        return text.includes(query.toLowerCase());
      }),
    [rows, query],
  );

  const visiblePackages = useMemo(
    () =>
      packages.filter((row) => {
        const text = `${row.name} ${row.code} ${row.mileageMilestone}`.toLowerCase();
        return text.includes(query.toLowerCase());
      }),
    [packages, query],
  );

  const overdue = rows.filter((row) => row.status === 'OVERDUE').length;
  const dueSoon = rows.filter((row) => row.status === 'DUE_SOON').length;
  const loading = remindersQuery.isFetching || packagesQuery.isFetching;
  const remindersPagination = useClientPagination(visibleReminders, {
    resetKey: `reminders|${query}`,
  });
  const packagesPagination = useClientPagination(visiblePackages, {
    resetKey: `packages|${query}`,
  });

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
            <Button
              onClick={() => {
                setPackageForm(EMPTY_PACKAGE_FORM);
                setPackageError('');
                setCreateOpen(true);
              }}
            >
              <Plus size={15} /> Tạo gói
            </Button>
          </>
        }
      />

      <FilterBar className="gap-2.5">
        <div className="flex w-full flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder={tab === 'REMINDERS' ? 'Tìm khách, biển số, VIN…' : 'Tìm tên gói, mã, mốc km…'}
            className="w-full min-w-44 flex-1 sm:max-w-80"
          />
          {query ? (
            <Button variant="ghost" size="sm" onClick={() => setQuery('')}>
              Bỏ lọc
            </Button>
          ) : null}
        </div>
        <div className="flex w-full items-center gap-2 border-t border-line/70 pt-2">
          <Segmented
            value={tab}
            onChange={setTab}
            items={[
              { id: 'REMINDERS', label: 'Nhắc khách', count: rows.length },
              { id: 'PACKAGES', label: 'Gói bảo dưỡng', count: packages.length },
            ]}
          />
        </div>
      </FilterBar>

      {tab === 'REMINDERS' ? (
        <>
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
                rows={remindersPagination.pageItems}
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
            <PaginationBar
              page={remindersPagination.page}
              pageSize={remindersPagination.pageSize}
              total={remindersPagination.total}
              startIndex={remindersPagination.startIndex}
              endIndex={remindersPagination.endIndex}
              onPageChange={remindersPagination.setPage}
              onPageSizeChange={remindersPagination.setPageSize}
              itemLabel="xe"
            />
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
          ) : visiblePackages.length === 0 ? (
            <EmptyState title="Không tìm thấy gói phù hợp" sub="Xoá từ khoá để xem toàn bộ danh mục." />
          ) : (
            <DataTable
              rows={packagesPagination.pageItems}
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
          <PaginationBar
            page={packagesPagination.page}
            pageSize={packagesPagination.pageSize}
            total={packagesPagination.total}
            startIndex={packagesPagination.startIndex}
            endIndex={packagesPagination.endIndex}
            onPageChange={packagesPagination.setPage}
            onPageSizeChange={packagesPagination.setPageSize}
            itemLabel="gói"
          />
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

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo gói bảo dưỡng"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Đóng
            </Button>
            <Button onClick={submitPackage} disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Đang lưu…' : 'Lưu gói'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Mã gói">
            <Input
              value={packageForm.code}
              className="font-mono"
              placeholder="MAINT-10K"
              onChange={(event) => setPackageForm((current) => ({ ...current, code: event.target.value }))}
            />
          </Field>
          <Field label="Mốc bảo dưỡng (km)">
            <Input
              inputMode="numeric"
              value={packageForm.mileageMilestone}
              placeholder="10000"
              onChange={(event) =>
                setPackageForm((current) => ({ ...current, mileageMilestone: event.target.value }))
              }
            />
          </Field>
          <Field label="Tên gói" className="sm:col-span-2">
            <Input
              value={packageForm.name}
              placeholder="Bảo dưỡng 10.000 km"
              onChange={(event) => setPackageForm((current) => ({ ...current, name: event.target.value }))}
            />
          </Field>
          <Field label="Giá gói (VND)">
            <Input
              inputMode="numeric"
              value={packageForm.estimatedCost}
              placeholder="1500000"
              onChange={(event) =>
                setPackageForm((current) => ({ ...current, estimatedCost: event.target.value }))
              }
            />
          </Field>
          <Field label="Trạng thái">
            <Select
              value={packageForm.active}
              onChange={(event) => setPackageForm((current) => ({ ...current, active: event.target.value }))}
            >
              <option value="true">Đang bán</option>
              <option value="false">Ngừng bán</option>
            </Select>
          </Field>
          <Field label="Hạng mục (mỗi dòng một mục)" className="sm:col-span-2">
            <Textarea
              value={packageForm.items}
              placeholder={'Thay dầu động cơ\nThay lọc gió\nKiểm tra phanh'}
              onChange={(event) => setPackageForm((current) => ({ ...current, items: event.target.value }))}
            />
          </Field>
          <Field label="Mô tả" className="sm:col-span-2">
            <Textarea
              value={packageForm.description}
              onChange={(event) => setPackageForm((current) => ({ ...current, description: event.target.value }))}
            />
          </Field>
        </div>
        {packageError ? (
          <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            {packageError}
          </p>
        ) : null}
        <p className="mt-2 text-[10.5px] text-muted">
          Gói mới dùng ngay khi khách đặt lịch; BE kiểm tra mã/thời lượng trùng khi lưu.
        </p>
      </Modal>
    </div>
  );
}
