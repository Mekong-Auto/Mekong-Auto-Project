import { Link } from 'react-router-dom';

export function ContractDepositNotice({ cashierReservationId }: { cashierReservationId?: string }) {
  const cashierPath = '/staff/finance/sales';
  const cashierLink = cashierReservationId
    ? `${cashierPath}?${new URLSearchParams({ kind: 'deposit', source: cashierReservationId })}`
    : null;

  return (
    <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 print:hidden">
      <strong>Giữ VIN chưa khóa cọc.</strong> Cần Thu ngân xác nhận cọc tại{' '}
      {cashierLink ? <Link to={cashierLink} className="font-bold underline">{cashierPath}</Link> : <code>{cashierPath}</code>}
      {' '}trước khi xác minh ký và bàn giao xe.
    </p>
  );
}
