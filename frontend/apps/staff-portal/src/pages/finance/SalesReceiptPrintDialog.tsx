import { useQuery } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { getContract, getVinReservation } from '@mekong/sales/features/services/contracts';
import { formatVietnameseMoney, vietnameseMoneyWords } from '@mekong/sales/features/lib/vietnamese-money-words';
import { Button, Modal } from '@mekong/ui';
import {
  formatReceiptDate, getSalesReceipt, RECEIPT_KINDS, RECEIPT_METHODS, RECEIPT_SYNC_LABELS, type SalesReceipt,
} from '../../features/finance/sales-receipts';

const printStyles = `
  #sales-receipt-print-sheet { display: none; }
  @media print {
    @page { size: A4; margin: 18mm; }
    body > :not(#sales-receipt-print-sheet) { display: none !important; }
    html, body { height: auto !important; overflow: visible !important; }
    #sales-receipt-print-sheet { display: block; color: black; font: 12pt/1.45 "Times New Roman", serif; }
  }
`;

function ReceiptSheet({ receipt, customerName, contractNumber }: {
  receipt: SalesReceipt;
  customerName?: string | null;
  contractNumber?: string;
}) {
  const rows = [
    ['Mã giao dịch', receipt.transactionId],
    ['Ngày giờ thu (Việt Nam)', formatReceiptDate(receipt.createdAt)],
    ['Loại thu', receipt.kind && RECEIPT_KINDS[receipt.kind]],
    ['VIN', receipt.vin],
    ...(receipt.contractId ? [['Hợp đồng', contractNumber ?? receipt.contractId]] : []),
    ['Khách hàng', customerName],
    ['Số tiền', formatVietnameseMoney(receipt.amount)],
    ['Bằng chữ', vietnameseMoneyWords(receipt.amount)],
    ['Phương thức thanh toán', receipt.paymentMethod && RECEIPT_METHODS[receipt.paymentMethod]],
    ['Trạng thái', RECEIPT_SYNC_LABELS[receipt.syncStatus]],
  ];
  return (
    <article className="space-y-5 text-ink">
      <header className="border-b border-line pb-3 text-center">
        <p className="font-bold">MEKONG AUTO</p>
        <h2 className="text-xl font-bold">PHIẾU THU</h2>
      </header>
      <dl className="space-y-2">
        {rows.map(([label, value]) => (
          <div className="grid grid-cols-[minmax(7rem,1fr)_2fr] gap-3" key={label}>
            <dt className="font-semibold">{label}</dt>
            <dd className="break-words">{value || 'Chưa có dữ liệu'}</dd>
          </div>
        ))}
      </dl>
      {receipt.syncStatus === 'PENDING' && (
        <p>Finance đã ghi nhận khoản thu. Số dư và trạng thái hồ sơ trên Sales đang chờ cập nhật.</p>
      )}
      <div className="grid grid-cols-2 gap-4 pb-16 pt-3 text-center">
        <div><p className="font-bold">THU NGÂN</p><p>Ký, ghi rõ họ tên</p></div>
        <div><p className="font-bold">KHÁCH HÀNG</p><p>Ký, ghi rõ họ tên</p></div>
      </div>
    </article>
  );
}

export function SalesReceiptPrintDialog({ receipt, token, userId, onClose }: {
  receipt: SalesReceipt;
  token: string;
  userId: string;
  onClose: () => void;
}) {
  const receiptQuery = useQuery({
    queryKey: ['finance', 'sales-receipts', userId, 'print', receipt.transactionId],
    queryFn: () => getSalesReceipt(receipt.transactionId, token),
    enabled: !receipt.kind || !receipt.createdAt || !receipt.paymentMethod,
  });
  const current = receiptQuery.data ?? receipt;
  const contractId = current.contractId;
  const reservationId = current.kind === 'DEPOSIT' ? current.reservationId : undefined;
  const customerQuery = useQuery({
    queryKey: ['sales', 'cashier-receipt-source', userId, contractId ? 'contract' : 'reservation', contractId ?? reservationId],
    queryFn: async () => {
      if (contractId) {
        const contract = await getContract(contractId, token);
        return { customerName: contract.customer?.fullName, contractNumber: contract.contractNumber };
      }
      const reservation = await getVinReservation(reservationId!, token);
      return { customerName: reservation.cashierContext?.customerName };
    },
    enabled: Boolean(contractId || reservationId),
  });
  const sheet = <ReceiptSheet receipt={current} {...customerQuery.data} />;
  const loading = receiptQuery.isFetching || customerQuery.isFetching;

  return (
    <>
      <Modal open onClose={onClose} title="Xem trước phiếu thu" width="lg" footer={
        <>
          <Button variant="outline" onClick={onClose}>Đóng</Button>
          <Button onClick={() => window.print()} disabled={loading || receiptQuery.isError}>In biên lai</Button>
        </>
      }>
        {loading && <p role="status">Đang tải thông tin phiếu thu…</p>}
        {receiptQuery.isError && <p role="alert">Chưa tải được thông tin phiếu thu. <Button size="sm" variant="outline" onClick={() => void receiptQuery.refetch()}>Thử lại</Button></p>}
        {customerQuery.isError && <p role="status">Chưa tải được hồ sơ Sales. Bản in vẫn có thông tin giao dịch Finance. <Button size="sm" variant="outline" onClick={() => void customerQuery.refetch()}>Tải lại hồ sơ</Button></p>}
        {sheet}
      </Modal>
      {createPortal(<div id="sales-receipt-print-sheet" aria-hidden="true"><style>{printStyles}</style>{sheet}</div>, document.body)}
    </>
  );
}
