import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { getContract, getVinReservation } from '@mekong/sales/features/services/contracts';
import { formatVietnameseMoney, vietnameseMoneyWords } from '@mekong/sales/features/lib/vietnamese-money-words';
import type { RegistrationExpenseEntryTransaction } from '@mekong/sales/features/services/registration-expenses';
import { Button, Modal } from '@mekong/ui';
import {
  formatReceiptDate, getSalesReceipt, RECEIPT_KINDS, RECEIPT_METHODS, RECEIPT_SYNC_LABELS, type SalesReceipt,
} from '../../features/finance/sales-receipts';

type ReceiptRow = [label: string, value: string | null | undefined];

const printStyles = `
  #sales-receipt-print-sheet { display: none; }
  @media print {
    @page { size: A4; margin: 18mm; }
    body > :not(#sales-receipt-print-sheet) { display: none !important; }
    html, body { height: auto !important; overflow: visible !important; }
    #sales-receipt-print-sheet { display: block; color: black; font: 12pt/1.45 "Times New Roman", serif; }
  }
`;

function ReceiptSheet({ title, rows, recipient = 'KHÁCH HÀNG', note }: {
  title: string;
  rows: ReceiptRow[];
  recipient?: string;
  note?: string;
}) {
  return (
    <article className="space-y-5 text-ink">
      <header className="border-b border-line pb-3 text-center">
        <p className="font-bold">MEKONG AUTO</p>
        <h2 className="text-xl font-bold">{title}</h2>
      </header>
      <dl className="space-y-2">
        {rows.map(([label, value]) => (
          <div className="grid grid-cols-[minmax(7rem,1fr)_2fr] gap-3" key={label}>
            <dt className="font-semibold">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">{value || 'Chưa có dữ liệu'}</dd>
          </div>
        ))}
      </dl>
      {note && <p>{note}</p>}
      <div className="grid grid-cols-2 gap-4 pb-16 pt-3 text-center">
        <div><p className="font-bold">THU NGÂN</p><p>Ký, ghi rõ họ tên</p></div>
        <div><p className="font-bold">{recipient}</p><p>Ký, ghi rõ họ tên</p></div>
      </div>
    </article>
  );
}

function ReceiptPrintPreview({ title, sheet, onClose, disabled, children }: {
  title: string;
  sheet: ReactNode;
  onClose: () => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <>
      <Modal open onClose={onClose} title={title} width="lg" footer={
        <>
          <Button variant="outline" onClick={onClose}>Đóng</Button>
          <Button onClick={() => window.print()} disabled={disabled}>In biên lai</Button>
        </>
      }>
        {children}
        {sheet}
      </Modal>
      {createPortal(<div id="sales-receipt-print-sheet" aria-hidden="true"><style>{printStyles}</style>{sheet}</div>, document.body)}
    </>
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
  const contractRows: ReceiptRow[] = contractId ? [['Hợp đồng', customerQuery.data?.contractNumber ?? contractId]] : [];
  const rows: ReceiptRow[] = [
    ['Mã giao dịch', current.transactionId],
    ['Ngày giờ thu (Việt Nam)', formatReceiptDate(current.createdAt)],
    ['Loại thu', current.kind && RECEIPT_KINDS[current.kind]],
    ['VIN', current.vin],
    ...contractRows,
    ['Khách hàng', customerQuery.data?.customerName],
    ['Số tiền', formatVietnameseMoney(current.amount)],
    ['Bằng chữ', vietnameseMoneyWords(current.amount)],
    ['Phương thức thanh toán', current.paymentMethod && RECEIPT_METHODS[current.paymentMethod]],
    ['Trạng thái', RECEIPT_SYNC_LABELS[current.syncStatus]],
  ];
  const sheet = <ReceiptSheet title="PHIẾU THU" rows={rows} note={current.syncStatus === 'PENDING'
    ? 'Finance đã ghi nhận khoản thu. Số dư và trạng thái hồ sơ trên Sales đang chờ cập nhật.' : undefined} />;
  const loading = receiptQuery.isFetching || customerQuery.isFetching;

  return (
    <ReceiptPrintPreview title="Xem trước phiếu thu" onClose={onClose} sheet={sheet} disabled={loading || receiptQuery.isError}>
      {loading && <p role="status">Đang tải thông tin phiếu thu…</p>}
      {receiptQuery.isError && <p role="alert">Chưa tải được thông tin phiếu thu. <Button size="sm" variant="outline" onClick={() => void receiptQuery.refetch()}>Thử lại</Button></p>}
      {customerQuery.isError && <p role="status">Chưa tải được hồ sơ Sales. Bản in vẫn có thông tin giao dịch Finance. <Button size="sm" variant="outline" onClick={() => void customerQuery.refetch()}>Tải lại hồ sơ</Button></p>}
    </ReceiptPrintPreview>
  );
}

export function RegistrationReceiptPrintDialog({ transaction, caseCode, contractNumber, customerName, vin, onClose }: {
  transaction: RegistrationExpenseEntryTransaction;
  caseCode?: string;
  contractNumber?: string;
  customerName?: string;
  vin?: string;
  onClose: () => void;
}) {
  const isCollection = transaction.entryType === 'COLLECTION';
  const rows: ReceiptRow[] = [
    ['Mã giao dịch', transaction.transactionId],
    ['Mã hồ sơ đăng ký', caseCode ?? transaction.registrationExpenseId],
    ['Hợp đồng', contractNumber ?? transaction.contractId],
    ['Khách hàng', customerName],
    ['VIN', vin],
    ['Số tiền', formatVietnameseMoney(transaction.amount)],
    ['Bằng chữ', vietnameseMoneyWords(transaction.amount)],
    ['Phương thức thanh toán', RECEIPT_METHODS[transaction.paymentMethod]],
    ['Số chứng từ tham chiếu', transaction.referenceDocNo],
    ['Ghi chú', transaction.note],
    ['Trạng thái', RECEIPT_SYNC_LABELS[transaction.syncStatus]],
  ];
  return (
    <ReceiptPrintPreview title={isCollection ? 'Xem trước phiếu thu hộ' : 'Xem trước phiếu chi'} onClose={onClose} sheet={
      <ReceiptSheet title={isCollection ? 'PHIẾU THU HỘ ĐĂNG KÝ XE' : 'PHIẾU CHI ĐĂNG KÝ XE'}
        rows={rows} recipient={isCollection ? 'KHÁCH HÀNG' : 'NGƯỜI NHẬN TIỀN'} />
    } />
  );
}
