import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card } from '@mekong/ui';
import { formatVietnameseMoney } from '@mekong/sales/features/lib/vietnamese-money-words';
import {
  formatReceiptDate, listSalesReceipts, RECEIPT_KINDS, RECEIPT_SYNC_LABELS, type ReceiptSyncStatus, type SalesReceipt,
} from '../../features/finance/sales-receipts';

export function SalesReceiptHistory({ userId, token, sourceId, busy, syncingId, feedback, onSync, onPrint }: {
  userId: string;
  token: string;
  sourceId?: string;
  busy: boolean;
  syncingId?: string;
  feedback?: { message: string; error?: boolean };
  onSync: (id: string) => void;
  onPrint: (receipt: SalesReceipt) => void;
}) {
  const [onlySelectedSource, setOnlySelectedSource] = useState(false);
  const [status, setStatus] = useState<ReceiptSyncStatus | ''>('');
  const filteredSourceId = onlySelectedSource ? sourceId || undefined : undefined;
  const [pagination, setPagination] = useState<{ sourceId?: string; page: number }>({ page: 1 });
  const page = pagination.sourceId === filteredSourceId ? pagination.page : 1;
  const setPage = (next: number) => setPagination({ sourceId: filteredSourceId, page: next });
  const history = useQuery({
    queryKey: ['finance', 'sales-receipts', userId, 'history', status, filteredSourceId, page],
    queryFn: ({ signal }) => listSalesReceipts({ sourceId: filteredSourceId, syncStatus: status || undefined, page }, token, signal),
  });

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-base font-bold text-ink">Lịch sử phiếu thu gần đây</h2>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={Boolean(filteredSourceId)} disabled={!sourceId} onChange={(event) => {
              setOnlySelectedSource(event.target.checked);
              setPagination({ sourceId: event.target.checked ? sourceId : undefined, page: 1 });
            }} />
            Chỉ xem phiếu của hồ sơ đang chọn
          </label>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            Trạng thái đồng bộ
            <select className="rounded-lg border border-line bg-white px-3 py-2" value={status} onChange={(event) => {
              setStatus(event.target.value as ReceiptSyncStatus | '');
              setPage(1);
            }}>
              <option value="">Tất cả</option>
              <option value="PENDING">Chờ đồng bộ (PENDING)</option>
              <option value="APPLIED">Đã đồng bộ (APPLIED)</option>
            </select>
          </label>
        </div>
      </div>
      {feedback && <p className={feedback.error ? 'text-sm text-red-700' : 'text-sm text-ink'} role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}
      {history.isPending && <p role="status" className="text-sm text-muted">Đang tải lịch sử phiếu thu…</p>}
      {history.isError ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-red-700">Không tải được lịch sử phiếu thu.</p>
          <Button size="sm" variant="outline" onClick={() => void history.refetch()}>Tải lại lịch sử</Button>
        </div>
      ) : history.data && (
        <>
          {history.data.items.length === 0 ? <p className="text-sm text-muted">Không có phiếu thu phù hợp.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-mist-2 text-muted">
                  <tr>{['Giao dịch', 'Ngày giờ', 'Hồ sơ', 'Số tiền', 'Đồng bộ', 'Thao tác'].map((label) => (
                    <th scope="col" className="whitespace-nowrap p-2" key={label}>{label}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {history.data.items.map((row) => (
                    <tr key={row.transactionId} className="border-b border-line align-top">
                      <td className="p-2"><span className="block break-all font-mono text-xs">{row.transactionId}</span></td>
                      <td className="p-2">{formatReceiptDate(row.createdAt)}</td>
                      <td className="p-2">
                        <span className="block">{row.kind && RECEIPT_KINDS[row.kind]}</span>
                        {row.vin && <span className="block font-mono text-xs text-muted">{row.vin}</span>}
                      </td>
                      <td className="whitespace-nowrap p-2 font-semibold">{formatVietnameseMoney(row.amount) ?? '—'}</td>
                      <td className="p-2">
                        <span className={row.syncStatus === 'PENDING' ? 'text-amber-800' : 'text-emerald-800'}>{RECEIPT_SYNC_LABELS[row.syncStatus]}</span>
                        {row.syncStatus === 'PENDING' && row.lastErrorCode && <span className="block text-xs text-muted">{row.lastErrorCode}</span>}
                      </td>
                      <td className="p-2">
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" disabled={syncingId === row.transactionId} onClick={() => onPrint(row)}>In lại phiếu thu</Button>
                          {row.syncStatus === 'PENDING' && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => onSync(row.transactionId)}>
                              {syncingId === row.transactionId ? 'Đang đồng bộ…' : 'Đồng bộ lại'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {(page > 1 || history.data.hasNext) && (
            <div className="flex flex-wrap items-center justify-end gap-3 text-sm">
              <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Trang trước</Button>
              <span>Trang {page}</span>
              <Button size="sm" variant="outline" disabled={!history.data.hasNext} onClick={() => setPage(page + 1)}>Trang sau</Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
