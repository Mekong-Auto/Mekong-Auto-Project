import { useState } from 'react';
import { Check, PackageCheck, Truck } from 'lucide-react';
import { requisitions as seed } from '../../data/mock';
import type { Requisition } from '../../data/types';
import { Badge, Button, Card, CardHead, Modal, PageHeader, Segmented } from '@mekong/ui';
import { formatTime } from '@mekong/ui';
import { cn } from '@mekong/ui';

type Filter = 'ALL' | 'PENDING' | 'ISSUED' | 'BACKORDERED';

const REQ_STATUS: Record<Requisition['status'], { label: string; tone: 'warn' | 'brand' | 'success' | 'danger' }> = {
  PENDING: { label: 'Chờ xuất', tone: 'warn' },
  ALLOCATED: { label: 'Đã giữ hàng', tone: 'brand' },
  ISSUED: { label: 'Đã xuất kho', tone: 'success' },
  BACKORDERED: { label: 'Chờ hàng', tone: 'warn' },
};

export function RequisitionsPage() {
  const [rows, setRows] = useState(seed);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [selected, setSelected] = useState<Requisition | null>(null);

  const visible = rows.filter((row) => (filter === 'ALL' ? true : row.status === filter));
  const pending = rows.filter((row) => row.status === 'PENDING').length;

  const issue = () => {
    if (!selected) return;
    setRows((current) => current.map((row) => (row.id === selected.id ? { ...row, status: 'ISSUED' } : row)));
    setSelected(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kho & phụ tùng"
        title="Cấp phát vật tư"
        sub="Phiếu yêu cầu từ Job Card — xuất kho sẽ trừ tồn ngay lập tức."
        actions={<Badge tone={pending ? 'warn' : 'success'} className="px-3 py-1.5 text-[11px]">{pending} phiếu chờ</Badge>}
      />

      <Segmented
        value={filter}
        onChange={setFilter}
        items={[
          { id: 'ALL', label: 'Tất cả', count: rows.length },
          { id: 'PENDING', label: 'Chờ xuất', count: rows.filter((row) => row.status === 'PENDING').length },
          { id: 'ISSUED', label: 'Đã xuất', count: rows.filter((row) => row.status === 'ISSUED').length },
          { id: 'BACKORDERED', label: 'Chờ hàng', count: rows.filter((row) => row.status === 'BACKORDERED').length },
        ]}
      />

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((row) => (
          <Card key={row.id} className="flex flex-col">
            <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <p className="font-mono text-[10.5px] text-muted">{row.id}</p>
                <p className="mt-0.5 text-[12.5px] font-extrabold text-ink">{row.jobId}</p>
              </div>
              <Badge tone={REQ_STATUS[row.status].tone}>{REQ_STATUS[row.status].label}</Badge>
            </div>

            <div className="px-4 py-2.5 text-[11px] text-muted">
              {row.model} · {row.plate} · KTV {row.tech}
              <span className="ml-1">· {formatTime(row.requestedAt)}</span>
            </div>

            <ul className="flex flex-1 flex-col gap-1.5 px-4 pb-3">
              {row.items.map((item) => (
                <li key={item.sku} className="flex items-center justify-between gap-2 rounded-lg bg-mist/60 px-2.5 py-1.5 text-[11px]">
                  <span className="truncate text-ink-3">
                    <span className="font-mono text-[10px] text-muted">{item.sku}</span> · {item.name}
                  </span>
                  <span className="shrink-0 font-extrabold text-ink">×{item.qty}</span>
                </li>
              ))}
            </ul>

            <div className="flex gap-2 border-t border-line px-4 py-2.5">
              {row.status === 'PENDING' ? (
                <Button size="sm" className="flex-1" onClick={() => setSelected(row)}>
                  <PackageCheck size={13} /> Xuất kho
                </Button>
              ) : row.status === 'BACKORDERED' ? (
                <Button size="sm" variant="outline" className="flex-1">
                  <Truck size={13} /> Xem đơn bù
                </Button>
              ) : (
                <span className={cn('inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700')}>
                  <Check size={13} /> Đã xuất kho
                </span>
              )}
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Xác nhận xuất kho"
        footer={
          <>
            <Button variant="outline" onClick={() => setSelected(null)}>
              Huỷ
            </Button>
            <Button onClick={issue}>Xác nhận xuất</Button>
          </>
        }
      >
        {selected ? (
          <div className="flex flex-col gap-2">
            <p>
              Xuất {selected.items.reduce((sum, item) => sum + item.qty, 0)} đơn vị cho <b>{selected.jobId}</b> ·{' '}
              {selected.plate}.
            </p>
            <ul className="rounded-xl bg-mist p-2.5 text-[11.5px]">
              {selected.items.map((item) => (
                <li key={item.sku} className="flex justify-between py-0.5">
                  <span>{item.name}</span>
                  <span className="font-bold">×{item.qty}</span>
                </li>
              ))}
            </ul>
            <p className="text-[11px]">Tồn kho sẽ được cập nhật và ghi nhận vào nhật ký kho.</p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
