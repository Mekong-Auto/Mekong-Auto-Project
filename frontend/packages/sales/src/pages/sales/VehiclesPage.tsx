import { useMemo, useState } from 'react';
import { hasAnyRole } from '@mekong/auth';
import { BadgeCheck, CarFront } from 'lucide-react';
import { Badge, Button, Card, DataTable, EmptyState, Field, Input, PageHeader, PaginationBar, Select, StatCard, useClientPagination } from '@mekong/ui';
import { pdiReadRoles, pdiWriteRoles } from '../../features/sales/vehicle/access';
import { PdiBadge, pdiLabels } from '../../features/sales/vehicle/components/PdiBadge';
import { VehiclePdiDialog } from '../../features/sales/vehicle/components/VehiclePdiDialog';
import { useVehicleInventory, useVehicleSession } from '../../features/sales/vehicle/hooks/use-vehicle-inventory';
import { describeVehicleError } from '../../features/sales/vehicle/services/vehicle-inventory';
import type { InventoryStatus, InventoryVehicle, PdiStatus } from '../../features/sales/vehicle/types';

const statuses = {
  INCOMING: { label: 'Đang về', tone: 'neutral' },
  IN_WAREHOUSE: { label: 'Trong kho', tone: 'success' },
  DISPLAY: { label: 'Trưng bày', tone: 'brand' },
  TEST_DRIVE: { label: 'Xe lái thử', tone: 'brand' },
  HOLD: { label: 'Đang giữ', tone: 'warn' },
  SOLD: { label: 'Đã bán', tone: 'neutral' },
  DELIVERED: { label: 'Đã bàn giao', tone: 'success' },
} as const;

const emptyRows: InventoryVehicle[] = [];

export function VehiclesPage({ readOnly = false }: { readOnly?: boolean }) {
  const { user, token } = useVehicleSession();
  const canReadPdi = hasAnyRole(user?.roles ?? [], pdiReadRoles);
  const canWritePdi = !readOnly && hasAnyRole(user?.roles ?? [], pdiWriteRoles);
  const inventory = useVehicleInventory();
  const [status, setStatus] = useState<InventoryStatus | ''>('');
  const [pdiStatus, setPdiStatus] = useState<PdiStatus | ''>('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<{ vin: string; userId: string } | null>(null);

  // The inventory endpoint returns a single, unpaginated list.
  const rows = inventory.data ?? emptyRows;
  const vinQuery = search.trim().toUpperCase();
  const visible = useMemo(() => rows.filter((row) =>
    (!status || row.status === status) &&
    (!pdiStatus || row.pdiStatus === pdiStatus) &&
    row.vin.toUpperCase().includes(vinQuery),
  ), [rows, status, pdiStatus, vinQuery]);
  const pagination = useClientPagination(visible, { resetKey: `${status}|${pdiStatus}|${vinQuery}` });

  const count = (predicate: (vehicle: InventoryVehicle) => boolean) =>
    inventory.isSuccess ? rows.filter(predicate).length : '—';
  const selectedVin = token && canReadPdi && selected?.userId === user?.id ? selected?.vin : undefined;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho & phụ tùng · Kho xe"
        title="Kho xe & PDI"
        sub="Tra cứu VIN tồn kho và kết quả kiểm tra trước bàn giao."
        actions={inventory.isSuccess ? <Badge tone="brand">{rows.length} VIN</Badge> : undefined}
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Trong kho" value={count((row) => row.status === 'IN_WAREHOUSE')} tone="success" icon={<CarFront size={15} />} />
        <StatCard label="Đang giữ" value={count((row) => row.status === 'HOLD')} tone="warn" />
        <StatCard label="Chờ PDI" value={count((row) => row.pdiStatus === 'PENDING')} tone="brand" />
        <StatCard label="Xe đang về" value={count((row) => row.status === 'INCOMING')} />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Tìm theo VIN">
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </Field>
        <Field label="Trạng thái tồn kho">
          <Select value={status} onChange={(event) => setStatus(event.target.value as InventoryStatus | '')}>
            <option value="">Tất cả trạng thái tồn kho</option>
            {Object.entries(statuses).map(([value, appearance]) => (
              <option key={value} value={value}>{appearance.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Trạng thái PDI">
          <Select value={pdiStatus} onChange={(event) => setPdiStatus(event.target.value as PdiStatus | '')}>
            <option value="">Tất cả trạng thái PDI</option>
            {Object.entries(pdiLabels).map(([value, appearance]) => (
              <option key={value} value={value}>{appearance.label}</option>
            ))}
          </Select>
        </Field>
      </div>

      <Card>
        {!token && <p role="status" className="p-4">Cần phiên đăng nhập hợp lệ để xem kho xe.</p>}
        {token && inventory.isPending && <p role="status" className="p-4">Đang tải danh sách VIN…</p>}
        {inventory.isError && (
          <div className="flex flex-wrap items-center gap-3 p-4">
            <p role="alert" className="text-sm text-red-700">
              {describeVehicleError(inventory.error, 'Không tải được danh sách VIN.')}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => void inventory.refetch()}>
              Thử lại
            </Button>
          </div>
        )}
        {token && inventory.isSuccess && (
          <>
            <DataTable
              rows={pagination.pageItems}
              rowKey={(row) => row.vin}
              empty={<EmptyState title={rows.length ? 'Không có VIN khớp bộ lọc' : 'Kho xe chưa có VIN'} />}
              columns={[
                { key: 'vin', header: 'VIN', render: (row) => <span className="font-mono">{row.vin}</span> },
                {
                  key: 'model', header: 'Xe',
                  render: (row) => (
                    <div>
                      <p className="font-bold text-ink">
                        {[row.modelName, row.variantName].filter(Boolean).join(' · ') || '—'}
                      </p>
                      {row.color && <p className="text-xs text-muted">{row.color}</p>}
                    </div>
                  ),
                },
                { key: 'location', header: 'Vị trí', render: (row) => row.location || '—' },
                {
                  key: 'status', header: 'Tồn kho',
                  render: (row) => <Badge tone={statuses[row.status]?.tone}>
                    {statuses[row.status]?.label ?? row.status}
                  </Badge>,
                },
                { key: 'pdi', header: 'PDI', render: (row) => <PdiBadge status={row.pdiStatus} /> },
                ...(canReadPdi && user?.id ? [{
                  key: 'action', header: 'Thao tác', align: 'right' as const,
                  render: (row: InventoryVehicle) => {
                    const label = canWritePdi && row.status !== 'DELIVERED' ? 'Kiểm tra PDI' : 'Lịch sử PDI';
                    return (
                      <Button type="button" size="sm" variant="outline" aria-label={`${label} ${row.vin}`}
                        onClick={() => setSelected({ vin: row.vin, userId: user.id })}>
                        <BadgeCheck size={13} /> {label}
                      </Button>
                    );
                  },
                }] : []),
              ]}
            />
            <PaginationBar
              page={pagination.page}
              pageSize={pagination.pageSize}
              total={pagination.total}
              startIndex={pagination.startIndex}
              endIndex={pagination.endIndex}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              itemLabel="VIN"
            />
          </>
        )}
      </Card>
      {selectedVin && (
        <VehiclePdiDialog key={selectedVin} vin={selectedVin} canRecord={canWritePdi}
          onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
