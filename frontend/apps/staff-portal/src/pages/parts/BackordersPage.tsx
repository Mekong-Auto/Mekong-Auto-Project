import { useMemo, useState } from 'react';
import { PackagePlus, Truck } from 'lucide-react';
import { backorders as seed, parts } from '../../data/mock';
import type { Backorder } from '../../data/types';
import { Badge, Button, Card, DataTable, Field, Input, Modal, PageHeader, Select } from '@mekong/ui';
import { formatDate } from '@mekong/ui';
import { statusOf } from '../../shared/lib/status';

export function BackordersPage() {
  const [rows, setRows] = useState(seed);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ sku: parts[0].sku, qty: '10' });

  const lowStock = useMemo(() => parts.filter((part) => part.stock <= part.min), []);
  const selectedPart = parts.find((part) => part.sku === draft.sku);

  const create = () => {
    if (!selectedPart) return;
    const order: Backorder = {
      id: `BO-${510 + rows.length}`,
      sku: selectedPart.sku,
      name: selectedPart.name,
      qty: Number(draft.qty) || 1,
      supplier: 'Toyota Việt Nam',
      eta: new Date(Date.now() + 5 * 86400000).toISOString(),
      status: 'DRAFT',
    };
    setRows((current) => [order, ...current]);
    setCreating(false);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho & phụ tùng"
        title="Đơn đặt hàng bù"
        sub="Đặt hàng hãng khi tồn dưới định mức hoặc lệnh sửa chữa cần phụ tùng chưa có."
        actions={
          <Button onClick={() => setCreating(true)}>
            <PackagePlus size={15} /> Tạo đơn đặt hàng
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: 'Đang theo dõi', value: rows.length, tone: 'brand' as const },
          { label: 'Đã gửi hãng', value: rows.filter((row) => row.status === 'ORDERED').length, tone: 'neutral' as const },
          { label: 'Đang vận chuyển', value: rows.filter((row) => row.status === 'IN_TRANSIT').length, tone: 'warn' as const },
          { label: 'Đã nhập kho', value: rows.filter((row) => row.status === 'RECEIVED').length, tone: 'success' as const },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-line bg-white p-4">
            <p className="eyebrow">{stat.label}</p>
            <p className="mt-1.5 text-[24px] leading-none font-extrabold text-ink tabular-nums">{stat.value}</p>
          </div>
        ))}
      </div>

      <Card>
        <DataTable
          rows={rows}
          rowKey={(row) => row.id}
          columns={[
            { key: 'id', header: 'Mã đơn', render: (row) => <span className="font-mono text-[11px] text-muted">{row.id}</span> },
            {
              key: 'part',
              header: 'Phụ tùng',
              render: (row) => (
                <div>
                  <p className="font-bold text-ink">{row.name}</p>
                  <p className="font-mono text-[10.5px] text-muted">{row.sku}</p>
                </div>
              ),
            },
            { key: 'qty', header: 'SL', align: 'right', render: (row) => <span className="tabular-nums">{row.qty}</span> },
            { key: 'supplier', header: 'Nhà cung cấp', render: (row) => <span className="text-muted">{row.supplier}</span> },
            { key: 'eta', header: 'Dự kiến về', render: (row) => <span className="tabular-nums">{formatDate(row.eta)}</span> },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => <Badge tone={statusOf(row.status).tone}>{statusOf(row.status).label}</Badge>,
            },
          ]}
        />
      </Card>

      <Card>
        <div className="flex items-center gap-2 px-4 py-3 text-[11.5px] text-muted">
          <Truck size={14} /> {lowStock.length} mã đang dưới định mức — nên tạo đơn gộp để tối ưu phí vận chuyển.
        </div>
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Tạo đơn đặt hàng hãng"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreating(false)}>
              Huỷ
            </Button>
            <Button onClick={create}>Gửi đơn</Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Phụ tùng" required>
            <Select value={draft.sku} onChange={(event) => setDraft({ ...draft, sku: event.target.value })}>
              {(lowStock.length ? lowStock : parts).map((part) => (
                <option key={part.sku} value={part.sku}>
                  {part.sku} · {part.name} (tồn {part.stock})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Số lượng" required>
            <Input value={draft.qty} onChange={(event) => setDraft({ ...draft, qty: event.target.value })} inputMode="numeric" />
          </Field>
          <p className="text-[11px]">Đơn sẽ ở trạng thái nháp, gửi hãng sau khi quản lý duyệt.</p>
        </div>
      </Modal>
    </div>
  );
}
