import { useQuery } from '@tanstack/react-query';
import { apiEndpoints } from '@mekong/api-client';
import { formatServerVnd } from '../../features/sales/services/finance-reports';

interface Snapshot {
  contractId: string;
  financeConfirmedPaidAmount: number | string;
  salesConfirmedPaidAmount: number | string;
  receiptCount: number;
  pendingCount: number;
  syncStatus: 'NO_RECEIPT' | 'PENDING' | 'MISMATCH' | 'APPLIED';
}

export function ReceiptSummary({ id, owner, token }: { id: string; owner: string; token: string }) {
  const summary = useQuery({
    queryKey: ['finance', 'receipt-summary', owner, id],
    retry: false,
    enabled: !token.startsWith('demo.'),
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const base = apiEndpoints.finance.replace(/\/+$/, '').replace(/\/api\/v1\/finance$/, '');
      const response = await fetch(base + '/api/v1/finance/sales/contracts/' + encodeURIComponent(id) + '/receipt-summary', {
        headers: { Authorization: 'Bearer ' + token }, signal, cache: 'no-store',
      });
      if (!response.ok) throw new Error('Không đọc được sổ thu Finance.');
      const data: Snapshot = await response.json();
      if (data.contractId !== id || data.financeConfirmedPaidAmount == null || data.salesConfirmedPaidAmount == null) {
        throw new Error('Số liệu Finance thiếu hoặc sai hợp đồng.');
      }
      return data;
    },
  });
  const data = summary.data;
  return <div className="rounded-xl border p-3 text-xs">
    <strong>Phiếu thu tiền xe · Finance</strong>
    {summary.isFetching ? <p>Đang đọc sổ thu…</p> : summary.isError || !data ?
      <p role="alert">Chưa lấy được số liệu Finance.</p> : <>
        <p>Thực thu {formatServerVnd(data.financeConfirmedPaidAmount)} · Sales ghi nhận {formatServerVnd(data.salesConfirmedPaidAmount)}</p>
        <p>{data.syncStatus === 'NO_RECEIPT' ? 'Chưa có phiếu thu.'
          : data.syncStatus === 'PENDING' ? data.pendingCount + ' phiếu chờ đồng bộ (PENDING)'
          : data.syncStatus === 'APPLIED' ? 'Đã đồng bộ (APPLIED)' : 'Cần đối chiếu chênh lệch với Sales.'}</p>
      </>}
    <button type="button" className="underline" disabled={token.startsWith('demo.') || summary.isFetching}
      onClick={() => void summary.refetch()}>Tải lại phiếu thu</button>
  </div>;
}
