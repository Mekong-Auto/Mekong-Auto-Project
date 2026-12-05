import { useState } from 'react';
import { Button } from '@mekong/ui';
import { useLeadAssignments } from '../../features/sales/hooks/use-leads';

export function LeadAssignmentHistory({
  leadId,
  team = [],
}: {
  leadId: string;
  team?: { id: string; name: string }[];
}) {
  const [page, setPage] = useState(1);
  const history = useLeadAssignments(leadId, page);
  const label = (id: string | null) =>
    id ? (team.find((staff) => staff.id === id)?.name ?? id) : 'Chưa phân công';
  return (
    <section className="space-y-2 p-4" aria-label="Lịch sử phân công Lead">
      <h3 className="font-bold">Lịch sử phân công</h3>
      {history.isPending ? <p role="status">Đang tải lịch sử…</p> : null}
      {history.isError ? (
        <div role="alert">
          <p>{history.error.message}</p>
          <Button onClick={() => void history.refetch()}>Thử lại</Button>
        </div>
      ) : null}
      {history.data ? (
        <>
          {history.data.items.length ? (
            <ul className="space-y-2">
              {history.data.items.map((entry) => (
                <li key={entry.id} className="rounded border p-2 text-sm">
                  <p>
                    {label(entry.fromSalesStaffId)} → {label(entry.toSalesStaffId)}
                  </p>
                  <p>{entry.reason || 'Không ghi lý do'}</p>
                  <time dateTime={entry.assignedAt}>
                    {new Date(entry.assignedAt).toLocaleString('vi-VN')}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p>Chưa có thay đổi phân công.</p>
          )}
          <div className="flex items-center gap-2">
            <Button disabled={page <= 1 || history.isFetching} onClick={() => setPage(page - 1)}>
              Trước
            </Button>
            <span>
              Trang {page} / {Math.max(1, history.data.meta.totalPages)}
            </span>
            <Button
              disabled={page >= history.data.meta.totalPages || history.isFetching}
              onClick={() => setPage(page + 1)}
            >
              Sau
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
