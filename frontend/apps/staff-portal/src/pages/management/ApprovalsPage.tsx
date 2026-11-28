import { useMemo, useState } from 'react';
import { BadgeCheck, Check, Clock3, Info, X } from 'lucide-react';
import { quotes as seedQuotes, vinHolds as seedHolds } from '../../data/mock';
import type { Quote, VinHold } from '../../data/types';
import { Badge, Button, Card, CardHead, DataTable, PageHeader, Segmented, buttonClass } from '@mekong/ui';
import { formatCompact, formatDateTime, formatVND } from '@mekong/ui';
import { approvalTier, requiresApproval } from '../../features/sales/lib/approval';
import { statusOf } from '../../shared/lib/status';

type Tab = 'DISCOUNT' | 'VIN';

const MATRIX = [
  { who: 'Tư vấn bán xe', limit: '≤ 2%', note: 'Tự quyết trong hạn mức' },
  { who: 'Trưởng phòng kinh doanh', limit: '≤ 5%', note: 'Duyệt trên hệ thống' },
  { who: 'Giám đốc đại lý', limit: '> 5% hoặc hoàn cọc', note: 'Duyệt ngoại lệ' },
];

export function ApprovalsPage() {
  const [quotes, setQuotes] = useState<Quote[]>(seedQuotes);
  const [holds, setHolds] = useState<VinHold[]>(seedHolds);
  const [tab, setTab] = useState<Tab>('DISCOUNT');
  const [flash, setFlash] = useState<string | null>(null);

  const pendingQuotes = useMemo(
    () => quotes.filter((quote) => quote.status === 'SENT' && requiresApproval(quote.price, quote.discount)),
    [quotes],
  );
  const expiredHolds = useMemo(
    () => holds.filter((hold) => hold.status === 'HOLD_PENDING_DEPOSIT' && new Date(hold.expiresAt).getTime() < Date.now()),
    [holds],
  );

  const decide = (quote: Quote, approved: boolean) => {
    setQuotes((rows) => rows.map((row) => (row.id === quote.id ? { ...row, status: approved ? 'APPROVED' : 'EXPIRED' } : row)));
    setFlash(`${approved ? 'Đã duyệt' : 'Đã từ chối'} ${quote.id} · ${quote.customer}`);
    setTimeout(() => setFlash(null), 3000);
  };

  const resolveHold = (hold: VinHold, action: 'EXTEND' | 'CANCEL') => {
    setHolds((rows) =>
      rows.map((row) =>
        row.id === hold.id
          ? action === 'EXTEND'
            ? { ...row, expiresAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString() }
            : { ...row, status: 'CANCELLED' }
          : row,
      ),
    );
    setFlash(`${action === 'EXTEND' ? 'Đã gia hạn giữ' : 'Đã huỷ giữ'} VIN ${hold.vin}`);
    setTimeout(() => setFlash(null), 3000);
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Quản lý · Phê duyệt"
        title="Hàng chờ duyệt"
        sub="Chỉ các trường hợp vượt hạn mức mới lên đây — trong hạn mức, nhân viên tự quyết."
        actions={<Badge tone="warn" className="px-3 py-1.5 text-[11px]">{pendingQuotes.length + expiredHolds.length} hồ sơ</Badge>}
      />

      {flash ? (
        <div className="fade-in flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12px] font-semibold text-emerald-800">
          <Check size={15} /> {flash}
        </div>
      ) : null}

      <Card>
        <CardHead title="Ma trận hạn mức duyệt" sub="Tham số đại lý — backend là nơi enforce" action={<Info size={15} className="text-muted" />} />
        <div className="grid gap-2 p-3 sm:grid-cols-3">
          {MATRIX.map((row) => (
            <div key={row.who} className="rounded-xl border border-line p-3">
              <p className="text-[11px] font-bold text-muted">{row.who}</p>
              <p className="mt-1 text-[18px] font-extrabold text-ink">{row.limit}</p>
              <p className="mt-0.5 text-[10.5px] text-muted">{row.note}</p>
            </div>
          ))}
        </div>
      </Card>

      <Segmented
        value={tab}
        onChange={setTab}
        items={[
          { id: 'DISCOUNT', label: 'Chiết khấu vượt hạn mức', count: pendingQuotes.length },
          { id: 'VIN', label: 'Giữ VIN quá hạn', count: expiredHolds.length },
        ]}
      />

      {tab === 'DISCOUNT' ? (
        <Card>
          <DataTable
            rows={pendingQuotes}
            rowKey={(row) => row.id}
            empty={<p className="px-4 py-10 text-center text-[12px] text-muted">Không còn báo giá nào chờ duyệt.</p>}
            columns={[
              { key: 'id', header: 'Mã', render: (row) => <span className="font-mono text-[11px] text-muted">{row.id}</span> },
              {
                key: 'customer',
                header: 'Khách hàng',
                render: (row) => (
                  <div>
                    <p className="font-bold text-ink">{row.customer}</p>
                    <p className="text-[11px] text-muted">{row.owner}</p>
                  </div>
                ),
              },
              {
                key: 'car',
                header: 'Phiên bản',
                render: (row) => (
                  <div>
                    <p className="font-semibold">{row.model}</p>
                    <p className="text-[11px] text-muted">{row.version}</p>
                  </div>
                ),
              },
              { key: 'price', header: 'Giá niêm yết', align: 'right', render: (row) => formatVND(row.price) },
              {
                key: 'discount',
                header: 'Chiết khấu',
                align: 'right',
                render: (row) => (
                  <span className="font-bold text-amber-700">
                    {((row.discount / row.price) * 100).toFixed(1)}%
                  </span>
                ),
              },
              { key: 'total', header: 'Tổng', align: 'right', render: (row) => <span className="font-extrabold tabular-nums">{formatCompact(row.total)}</span> },
              {
                key: 'tier',
                header: 'Mức duyệt',
                render: (row) => (
                  <Badge tone={approvalTier(row.price, row.discount) === 'GM' ? 'danger' : 'warn'}>
                    {approvalTier(row.price, row.discount) === 'GM' ? 'Giám đốc' : 'Trưởng phòng'}
                  </Badge>
                ),
              },
              {
                key: 'action',
                header: '',
                align: 'right',
                render: (row) => (
                  <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => decide(row, false)}>
                      <X size={13} /> Từ chối
                    </Button>
                    <Button size="sm" onClick={() => decide(row, true)}>
                      <Check size={13} /> Duyệt
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      ) : (
        <Card>
          <DataTable
            rows={expiredHolds}
            rowKey={(row) => row.vin}
            empty={<p className="px-4 py-10 text-center text-[12px] text-muted">Không có VIN nào quá hạn giữ.</p>}
            columns={[
              { key: 'vin', header: 'VIN', render: (row) => <span className="font-mono text-[10.5px] text-muted">{row.vin}</span> },
              {
                key: 'car',
                header: 'Xe',
                render: (row) => (
                  <div>
                    <p className="font-bold text-ink">{row.model}</p>
                    <p className="text-[11px] text-muted">{row.color}</p>
                  </div>
                ),
              },
              { key: 'customer', header: 'Khách hàng', render: (row) => row.customer },
              {
                key: 'expired',
                header: 'Hết hạn',
                render: (row) => (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-red-600">
                    <Clock3 size={12} /> {formatDateTime(row.expiresAt)}
                  </span>
                ),
              },
              { key: 'advisor', header: 'Tư vấn', render: (row) => <span className="text-muted">{row.advisor}</span> },
              {
                key: 'action',
                header: '',
                align: 'right',
                render: (row) => (
                  <div className="flex justify-end gap-1.5">
                    <button type="button" className={buttonClass('outline', 'sm')} onClick={() => resolveHold(row, 'CANCEL')}>
                      Huỷ giữ
                    </button>
                    <button type="button" className={buttonClass('primary', 'sm')} onClick={() => resolveHold(row, 'EXTEND')}>
                      <BadgeCheck size={13} /> Gia hạn 72h
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}
    </div>
  );
}
