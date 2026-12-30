import { useQuery } from '@tanstack/react-query';
import { getContract } from '@mekong/sales/features/services/contracts';
import { Button, DataTable } from '@mekong/ui';

function paymentInstallments(schedule: string) {
  return schedule.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line, index) => {
    // Bản in lưu mỗi đợt dưới dạng mô tả · ngày hẹn · số tiền, bỏ qua trường trống.
    const fields = line.split(' · ');
    const amount = /^[\d.]+(?:,\d{1,2})?\s+VNĐ$/i.test(fields.at(-1) ?? '') ? fields.pop() : undefined;
    const date = /^(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2})$/.test(fields.at(-1) ?? '') ? fields.pop() : undefined;
    return { index, name: fields.join(' · ') || `Đợt ${index + 1}`, date, amount };
  });
}

export function ContractPaymentSchedule({ id, userId, token }: { id: string; userId: string; token: string }) {
  const detail = useQuery({
    queryKey: ['sales', 'contract', 'cashier', userId, id],
    queryFn: () => getContract(id, token),
  });
  if (detail.isPending) return <p role="status">Đang tải lịch thanh toán dự kiến…</p>;
  if (detail.isError) return (
    <p className="text-muted">Chưa tải được lịch thanh toán dự kiến.{' '}
      <Button type="button" size="sm" variant="outline" onClick={() => void detail.refetch()}>Tải lại lịch</Button>
    </p>
  );
  const schedule = detail.data.printSupplement?.paymentSchedule;
  if (!schedule?.trim()) return null;

  return (
    <section className="space-y-2 border-t border-line pt-2" aria-label="Lịch thanh toán dự kiến">
      <h2 className="font-semibold">Lịch thanh toán dự kiến</h2>
      <p className="text-xs text-muted">Tham chiếu theo hợp đồng. Đối chiếu tiền thực thu trong lịch sử phiếu thu.</p>
      <DataTable rows={paymentInstallments(schedule)} rowKey={(row) => String(row.index)} columns={[
        { key: 'name', header: 'Đợt', render: (row) => row.name },
        { key: 'date', header: 'Ngày hẹn', render: (row) => row.date ?? '—' },
        { key: 'amount', header: 'Số tiền dự kiến', align: 'right', render: (row) => row.amount ?? '—' },
      ]} />
    </section>
  );
}
