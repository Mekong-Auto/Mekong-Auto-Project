import { formatVietnameseMoney, vietnameseMoneyWords } from '../../features/sales/lib/vietnamese-money-words';
import { quotationDiscountBreakdown } from '../../features/sales/services/contracts';
import type { QuotationResponse } from '../../features/sales/types';

const printDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
});
const printTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

const printStyles = `
  @media print {
    @page { size: A4 portrait; margin: 16mm 18mm; }
    body > :not(#quotation-print-sheet) { display: none !important; }
    html, body { margin: 0 !important; padding: 0 !important; overflow: visible !important; }
    #quotation-print-sheet {
      display: block !important;
      color: #111827;
      font: 11pt/1.45 Arial, sans-serif;
      overflow-wrap: anywhere;
    }
    #quotation-print-sheet header { text-align: center; border-bottom: 2px solid #1d4ed8; padding-bottom: 5mm; }
    #quotation-print-sheet h1 { color: #1d4ed8; font-size: 18pt; font-weight: bold; }
    #quotation-print-sheet h2 { margin: 5mm 0 2mm; font-weight: bold; }
    #quotation-print-sheet dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2mm 5mm; }
    #quotation-print-sheet dt { font-weight: bold; }
    #quotation-print-sheet table { width: 100%; border-collapse: collapse; }
    #quotation-print-sheet th, #quotation-print-sheet td { border: 1px solid #aeb6c1; padding: 2mm 3mm; }
    #quotation-print-sheet th { text-align: left; }
    #quotation-print-sheet :is(th, td):last-child { text-align: right; }
    #quotation-print-sheet td { white-space: nowrap; }
    #quotation-print-sheet tr, #quotation-print-sheet footer { break-inside: avoid; }
    #quotation-print-sheet tfoot { display: table-row-group; }
    #quotation-print-sheet tfoot td { font-weight: bold; }
    #quotation-print-sheet footer { margin-top: 5mm; }
    #quotation-print-sheet .quotation-signature { width: 55%; margin: 5mm 0 0 auto; text-align: center; padding-bottom: 13mm; }
  }
`;

function dateFrom(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function QuotationPrintSheet({
  quote, buyerName, buyerPhone, leadCode, staffName, modelName, variantName, referenceLabel,
}: {
  quote: QuotationResponse;
  buyerName: string;
  buyerPhone: string;
  leadCode?: string;
  staffName?: string;
  modelName?: string;
  variantName?: string;
  referenceLabel?: string;
}) {
  const { approvedDiscount, promotionDiscount } = quotationDiscountBreakdown(quote);
  const createdAt = dateFrom(quote.createdAt);
  const validUntil = dateFrom(quote.validUntil);
  const validDate = validUntil ? printDate.format(validUntil) : null;
  const validTime = validUntil && quote.validUntil?.includes('T') ? printTime.format(validUntil) : null;
  const endOfDay = !validTime || validTime === '23:59';
  const expiry = endOfDay ? validDate : `${validTime} ngày ${validDate}`;
  const details = [
    ['Ngày lập', createdAt ? printDate.format(createdAt) : null],
    ['Hiệu lực đến', expiry],
    ['Khách hàng', buyerName],
    ['Số điện thoại', buyerPhone],
    ['Mã Lead', leadCode],
    ['Nhân viên tư vấn', staffName],
    ['Dòng xe', modelName],
    ['Phiên bản', variantName ? `${variantName} · Mã ${quote.variantId}` : `Mã ${quote.variantId}`],
  ];
  const lines = [
    ['Giá niêm yết', quote.basePrice, false],
    ['Chiết khấu', approvedDiscount.toFixed(2), approvedDiscount > 0],
    ...(quote.promotionCodeSnapshot || promotionDiscount > 0 ? [[
      ['Khuyến mãi', quote.promotionCodeSnapshot].filter(Boolean).join(' · '),
      promotionDiscount.toFixed(2),
      promotionDiscount > 0,
    ] as const] : []),
    ['Phụ kiện kèm theo', quote.accessoriesAmount, false],
    ['Bảo hiểm dự kiến', quote.insuranceEstimated, false],
    ['Lệ phí đăng ký dự kiến', quote.registrationFeeEstimated, false],
  ] as const;

  return (
    <section id="quotation-print-sheet" className="hidden print:block" aria-label="Bản in phiếu báo giá xe ô tô">
      <style>{printStyles}</style>
      <header>
        <p className="font-bold">MEKONG AUTO 3S</p>
        <h1>PHIẾU BÁO GIÁ XE Ô TÔ</h1>
        <p>Mã báo giá <strong>{quote.quotationCode}</strong></p>
        {referenceLabel && <p className="mt-1 font-bold">{referenceLabel}</p>}
      </header>
      <h2>Thông tin báo giá</h2>
      <dl>
        {details.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>
        ))}
      </dl>
      <h2>Chi tiết giá</h2>
      <table>
        <thead>
          <tr><th scope="col">Khoản mục</th><th scope="col">Số tiền</th></tr>
        </thead>
        <tbody>
          {lines.map(([label, value, subtract]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{subtract && '−'}{formatVietnameseMoney(value) ?? '—'}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row"><strong>Tổng dự toán lăn bánh</strong></th>
            <td>{formatVietnameseMoney(quote.totalAmount) ?? '—'}</td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-2"><strong>Bằng chữ</strong> · {vietnameseMoneyWords(quote.totalAmount) ?? '—'}</p>
      <footer>
        <p>
          {expiry && `Báo giá có hiệu lực đến ${endOfDay ? 'hết ngày ' : ''}${expiry}. `}
          Giá lăn bánh thực tế phụ thuộc thời điểm xuất hóa đơn và biểu phí nhà nước.
        </p>
        <div className="quotation-signature">
          <strong>Nhân viên tư vấn</strong>
          <p>Ký và ghi rõ họ tên</p>
        </div>
      </footer>
    </section>
  );
}
