import { useState } from 'react';
import { BadgeCheck, CarFront } from 'lucide-react';
import { vehicles as seed } from '../../../data/mock';
import { Badge, Button, Card, DataTable, Modal, PageHeader, Segmented, StatCard } from '@mekong/ui';
import { formatCompact } from '@mekong/ui';
import { statusOf } from '../../../shared/lib/status';

type Filter = 'ALL' | 'IN_STOCK' | 'HOLD' | 'PDI' | 'INCOMING';

export function VehiclesPage() {
  const [rows, setRows] = useState(seed);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [pdiVin, setPdiVin] = useState<string | null>(null);

  const visible = rows.filter((row) => (filter === 'ALL' ? true : row.status === filter));
  const pdiVehicle = rows.find((row) => row.vin === pdiVin);

  const completePdi = () => {
    setRows((current) => current.map((row) => (row.vin === pdiVin ? { ...row, status: 'IN_STOCK' } : row)));
    setPdiVin(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho & phụ tùng · Kho xe"
        title="Kho xe & PDI"
        sub="Quản lý VIN theo trạng thái bãi, showroom và kiểm tra trước bàn giao."
        actions={<Badge tone="brand" className="px-3 py-1.5 text-[11px]">{rows.length} VIN</Badge>}
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Trong kho" value={rows.filter((row) => row.status === 'IN_STOCK').length} hint="sẵn sàng bán" tone="success" icon={<CarFront size={15} />} />
        <StatCard label="Đang giữ" value={rows.filter((row) => row.status === 'HOLD').length} hint="theo hợp đồng" tone="warn" />
        <StatCard label="Chờ PDI" value={rows.filter((row) => row.status === 'PDI').length} hint="cần kiểm tra" tone="brand" />
        <StatCard label="Xe đang về" value={rows.filter((row) => row.status === 'INCOMING').length} hint="dự kiến 5–7 ngày" tone="neutral" />
      </div>

      <Segmented
        value={filter}
        onChange={setFilter}
        items={[
          { id: 'ALL', label: 'Tất cả', count: rows.length },
          { id: 'IN_STOCK', label: 'Trong kho' },
          { id: 'HOLD', label: 'Đang giữ' },
          { id: 'PDI', label: 'Chờ PDI' },
          { id: 'INCOMING', label: 'Đang về' },
        ]}
      />

      <Card>
        <DataTable
          rows={visible}
          rowKey={(row) => row.vin}
          columns={[
            { key: 'vin', header: 'VIN', render: (row) => <span className="font-mono text-[10.5px] text-muted">{row.vin}</span> },
            {
              key: 'model',
              header: 'Xe',
              render: (row) => (
                <div>
                  <p className="font-bold text-ink">
                    {row.model} · {row.version}
                  </p>
                  <p className="text-[11px] text-muted">
                    {row.color} · {row.year}
                  </p>
                </div>
              ),
            },
            { key: 'location', header: 'Vị trí', render: (row) => <span className="text-muted">{row.location}</span> },
            { key: 'price', header: 'Giá niêm yết', align: 'right', render: (row) => <span className="tabular-nums">{formatCompact(row.price)}</span> },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>,
            },
            {
              key: 'action',
              header: '',
              align: 'right',
              render: (row) =>
                row.status === 'PDI' ? (
                  <Button size="sm" variant="outline" onClick={() => setPdiVin(row.vin)}>
                    <BadgeCheck size={13} /> PDI
                  </Button>
                ) : null,
            },
          ]}
        />
      </Card>

      <Modal
        open={Boolean(pdiVehicle)}
        onClose={() => setPdiVin(null)}
        title="Kiểm tra PDI"
        footer={
          <>
            <Button variant="outline" onClick={() => setPdiVin(null)}>
              Huỷ
            </Button>
            <Button onClick={completePdi}>Xác nhận đạt PDI</Button>
          </>
        }
      >
        {pdiVehicle ? (
          <div className="flex flex-col gap-2">
            <p className="font-mono text-[11px] text-muted">{pdiVehicle.vin}</p>
            <p className="text-[13px] font-bold text-ink">
              {pdiVehicle.model} · {pdiVehicle.version}
            </p>
            <ul className="mt-1 flex flex-col gap-1 rounded-xl bg-mist p-3 text-[11.5px]">
              {['Ngoại thất, sơn, kính', 'Lốp & áp suất', 'Mức dầu, nước làm mát', 'Phụ kiện & sách hướng dẫn'].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="grid size-4 place-items-center rounded-full bg-emerald-500 text-[9px] text-white">✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
