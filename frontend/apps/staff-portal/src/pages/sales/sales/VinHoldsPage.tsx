import { useMemo, useState } from 'react';
import { AlertTriangle, CarFront, Clock3, Plus } from 'lucide-react';
import { vinHolds as seed } from '../../../data/mock';
import { Badge, Button, Card, EmptyState, PageHeader, Segmented, buttonClass } from '@mekong/ui';
import { formatDateTime } from '@mekong/ui';
import { statusOf } from '../../../shared/lib/status';

function remaining(iso: string): { text: string; expired: boolean } {
  const diff = new Date(iso).getTime() - Date.now();
  const expired = diff < 0;
  const minutes = Math.abs(Math.round(diff / 60000));
  const hours = Math.floor(minutes / 60);
  const text = expired
    ? `Quá hạn ${hours > 0 ? `${hours} giờ` : `${minutes} phút`}`
    : hours > 0
      ? `Còn ${hours} giờ ${minutes % 60} phút`
      : `Còn ${minutes} phút`;
  return { text, expired };
}

export function VinHoldsPage() {
  const [rows] = useState(seed);
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'ACTIVE'>('ALL');

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (filter === 'ALL') return true;
        if (filter === 'PENDING') return row.status === 'HOLD_PENDING_DEPOSIT';
        return ['DEPOSIT_CONFIRMED', 'CONTRACT_SIGNED', 'FULL_PAYMENT'].includes(row.status);
      }),
    [rows, filter],
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Kinh doanh · Sales"
        title="Giữ số VIN"
        sub="Mỗi VIN chỉ được giữ bởi một khách tại một thời điểm — hệ thống khoá khi hết hạn cọc."
        actions={<Button><Plus size={15} /> Giữ VIN mới</Button>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          value={filter}
          onChange={setFilter}
          items={[
            { id: 'ALL', label: 'Tất cả', count: rows.length },
            { id: 'PENDING', label: 'Chờ cọc', count: rows.filter((row) => row.status === 'HOLD_PENDING_DEPOSIT').length },
            { id: 'ACTIVE', label: 'Đang giữ', count: rows.filter((row) => ['DEPOSIT_CONFIRMED', 'CONTRACT_SIGNED', 'FULL_PAYMENT'].includes(row.status)).length },
          ]}
        />
        <div className="ml-auto flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-200">
          <AlertTriangle size={13} /> 1 VIN sắp hết hạn giữ
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon={<CarFront size={20} />} title="Không có VIN nào" sub="Thử đổi bộ lọc." />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((hold) => {
            const time = remaining(hold.expiresAt);
            return (
              <Card key={hold.id} className="flex flex-col">
                <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] tracking-wide text-muted">{hold.vin}</p>
                    <p className="mt-0.5 truncate text-[13.5px] font-extrabold text-ink">{hold.model}</p>
                  </div>
                  <Badge tone={statusOf(hold.status).tone}>{statusOf(hold.status).label}</Badge>
                </div>

                <div className="flex flex-col gap-2 px-4 py-3 text-[11.5px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Màu</span>
                    <span className="font-semibold text-ink">{hold.color}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Khách hàng</span>
                    <span className="font-semibold text-ink">{hold.customer}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Tư vấn</span>
                    <span className="font-semibold text-ink">{hold.advisor}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted">Giữ đến</span>
                    <span className="font-semibold text-ink tabular-nums">{formatDateTime(hold.expiresAt)}</span>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
                  <span
                    className={
                      time.expired
                        ? 'inline-flex items-center gap-1 text-[11px] font-bold text-red-600'
                        : 'inline-flex items-center gap-1 text-[11px] font-bold text-amber-700'
                    }
                  >
                    <Clock3 size={12} /> {time.text}
                  </span>
                  {hold.status === 'HOLD_PENDING_DEPOSIT' ? (
                    <button type="button" className={buttonClass('primary', 'sm')}>
                      Xác nhận cọc
                    </button>
                  ) : (
                    <button type="button" className={buttonClass('ghost', 'sm')}>
                      Chi tiết
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-muted">
        Quy tắc giữ VIN: cọc tối thiểu 10% giá niêm yết, thời gian giữ tối đa 72 giờ kể từ lúc xác nhận cọc.
      </p>
    </div>
  );
}
