import { useMemo, useState } from 'react';
import { CheckCircle2, Receipt, Wallet } from 'lucide-react';
import { payments as seed } from '../../../data/mock';
import type { Payment } from '../../../data/types';
import { Badge, Button, Card, DataTable, PageHeader, Segmented, StatCard } from '@mekong/ui';
import { formatDateTime, formatVND } from '@mekong/ui';


type Tab = 'DEPOSIT' | 'SETTLEMENT';

const PAYMENT_STATUS: Record<Payment['status'], { label: string; tone: 'warn' | 'success' }> = {
  PENDING: { label: 'Chờ xác nhận', tone: 'warn' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'success' },
};

export function FinancePage() {
  const [rows, setRows] = useState(seed);
  const [tab, setTab] = useState<Tab>('DEPOSIT');
  const [flash, setFlash] = useState<string | null>(null);

  const visible = useMemo(() => rows.filter((row) => row.type === tab), [rows, tab]);
  const pending = rows.filter((row) => row.status === 'PENDING');
  const confirmedToday = rows.filter((row) => row.status === 'CONFIRMED');

  const confirm = (payment: Payment) => {
    setRows((current) => current.map((row) => (row.id === payment.id ? { ...row, status: 'CONFIRMED' } : row)));
    setFlash(`Đã xác nhận ${payment.type === 'DEPOSIT' ? 'cọc' : 'quyết toán'} ${formatVND(payment.amount)} · ${payment.ref}`);
    setTimeout(() => setFlash(null), 3000);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Tài chính · Thu quỹ"
        title="Thu quỹ & quyết toán"
        sub="Xác nhận cọc để khoá VIN, xác nhận quyết toán để đóng Job Card."
        actions={<Badge tone="danger" className="px-3 py-1.5 text-[11px]">{pending.length} phiếu chờ</Badge>}
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <CheckCircle2 size={15} /> {flash}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Chờ xác nhận" value={pending.length} hint="phiếu" tone="danger" icon={<Wallet size={15} />} />
        <StatCard
          label="Giá trị chờ thu"
          value={formatVND(pending.reduce((sum, row) => sum + row.amount, 0)).replace(' ₫', '')}
          hint="VND"
          tone="warn"
        />
        <StatCard label="Đã xác nhận" value={confirmedToday.length} hint="trong ngày" tone="success" icon={<Receipt size={15} />} />
        <StatCard
          label="Đã thu hôm nay"
          value={formatVND(confirmedToday.reduce((sum, row) => sum + row.amount, 0)).replace(' ₫', '')}
          hint="VND"
          tone="brand"
        />
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        items={[
          { id: 'DEPOSIT', label: 'Cọc xe', count: rows.filter((row) => row.type === 'DEPOSIT').length },
          { id: 'SETTLEMENT', label: 'Quyết toán dịch vụ', count: rows.filter((row) => row.type === 'SETTLEMENT').length },
        ]}
      />

      <Card>
        <DataTable
          rows={visible}
          rowKey={(row) => row.id}
          columns={[
            { key: 'id', header: 'Mã phiếu', render: (row) => <span className="font-mono text-[11px] text-muted">{row.id}</span> },
            {
              key: 'customer',
              header: 'Khách hàng',
              render: (row) => (
                <div>
                  <p className="font-bold text-ink">{row.customer}</p>
                  <p className="text-[11px] text-muted">Tham chiếu {row.ref}</p>
                </div>
              ),
            },
            {
              key: 'amount',
              header: 'Số tiền',
              align: 'right',
              render: (row) => <span className="text-[13px] font-extrabold tabular-nums">{formatVND(row.amount)}</span>,
            },
            { key: 'method', header: 'Phương thức', render: (row) => <span className="text-muted">{row.method ?? '—'}</span> },
            { key: 'due', header: 'Hạn', render: (row) => <span className="text-[11px] tabular-nums">{formatDateTime(row.dueAt)}</span> },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => <Badge tone={PAYMENT_STATUS[row.status].tone}>{PAYMENT_STATUS[row.status].label}</Badge>,
            },
            {
              key: 'action',
              header: '',
              align: 'right',
              render: (row) =>
                row.status === 'PENDING' ? (
                  <Button size="sm" onClick={() => confirm(row)}>
                    Xác nhận
                  </Button>
                ) : null,
            },
          ]}
        />
      </Card>
    </div>
  );
}
