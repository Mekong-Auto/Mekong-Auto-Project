import { formatVietnameseMoney, vietnameseMoneyWords } from '../../features/sales/lib/vietnamese-money-words';
import type { ContractLegalPrintDraft } from '../../features/sales/lib/contract-print-draft';

export interface ContractLegalPrintData extends ContractLegalPrintDraft {
  contractNumber: string;
  vin: string;
  totalPrice: string | number;
  paymentMethod: string;
  preview?: boolean;
}

const PLACEHOLDER = '............';

const printStyles = `
  #contract-legal-print-sheet {
    position: fixed;
    inset: 0 auto auto 0;
    visibility: hidden;
    pointer-events: none;
    width: 169.5mm;
    height: 256mm;
    overflow: hidden;
    font-family: "Times New Roman", Times, serif;
    font-size: 13pt;
    line-height: 1.45;
    color: black;
    background: white;
    overflow-wrap: anywhere;
  }
  #contract-legal-print-sheet header { text-align: center; }
  #contract-legal-print-sheet h1 { font-size: 16pt; font-weight: bold; margin: 2mm 0 0; }
  #contract-legal-print-sheet h2 { font-size: inherit; font-weight: bold; margin: 3mm 0 1mm; }
  #contract-legal-print-sheet p { margin: 0; }
  #contract-legal-print-sheet .legal-paragraph + .legal-paragraph { margin-top: 2mm; }
  #contract-legal-print-sheet .legal-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 5mm; }
  #contract-legal-print-sheet .legal-buyer { grid-template-columns: minmax(0, 3fr) minmax(0, 1fr); }
  #contract-legal-print-sheet .contract-legal-first-page h2 { margin: 1.5mm 0 0.5mm; }
  #contract-legal-print-sheet .legal-signatures { margin-top: 9mm; text-align: center; }
  #contract-legal-print-sheet .legal-multiline { white-space: pre-line; }
  @page { size: A4; margin: 20mm 18mm 20mm 22mm; }
  @media print {
    html, body { margin: 0 !important; padding: 0 !important; }
    body > :not(#contract-legal-print-sheet), #contract-print-sheet { display: none !important; }
    #contract-legal-print-sheet, #contract-legal-print-sheet * { visibility: visible !important; }
    #contract-legal-print-sheet {
      position: static;
      width: auto;
      height: auto;
      overflow: visible;
    }
    .contract-legal-page { break-inside: avoid; page-break-inside: avoid; }
    .contract-legal-page + .contract-legal-page { break-before: page; page-break-before: always; }
  }
`;

export function contractLegalPrintFits(sheet: HTMLElement): boolean {
  // The screen dimensions leave a little room for print-engine rounding.
  const capacity = sheet.getBoundingClientRect().height;
  return Array.from(sheet.querySelectorAll('.contract-legal-page')).every(
    (page) => page.getBoundingClientRect().height <= capacity,
  );
}

function valueOrDots(value: string | null): string {
  return value?.trim() || PLACEHOLDER;
}

function dateParts(value: string): string[] {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-') : [];
}

export function ContractLegalPrintSheet({ data }: { data: ContractLegalPrintData }) {
  const [year, month, day] = dateParts(data.signingDate);
  const issueDate = dateParts(data.identityIssueDate).reverse().join('/');
  const amountInWords = vietnameseMoneyWords(data.totalPrice);
  const amount = formatVietnameseMoney(data.totalPrice) ?? PLACEHOLDER;
  const deliveryDate = dateParts(data.deliveryDate).reverse().join('/');

  return (
    <section id="contract-legal-print-sheet" aria-label="Bản in hợp đồng mua bán xe ô tô">
      <style>{printStyles}</style>
      <section className="contract-legal-page contract-legal-first-page" aria-label="Trang 1">
        <header>
          <p><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong></p>
          <p><strong>Độc lập - Tự do - Hạnh phúc</strong></p>
          <h1>HỢP ĐỒNG MUA BÁN XE Ô TÔ</h1>
          <p>{data.preview ? 'BẢN NHÁP · ' : ''}Số {valueOrDots(data.contractNumber)}</p>
        </header>
        <p>Hôm nay, ngày {day ?? PLACEHOLDER} tháng {month ?? PLACEHOLDER} năm {year ?? PLACEHOLDER}{data.signingLocation.trim() ? `, tại ${data.signingLocation.trim()}` : ''}, chúng tôi gồm có:</p>

        <h2>BÊN BÁN (BÊN A)</h2>
        <p>Tên bên bán: {valueOrDots(data.sellerName)}</p>
        <p>Đại diện: {valueOrDots(data.sellerRepresentative)}</p>
        <p>Địa chỉ: {valueOrDots(data.sellerAddress)}</p>

        <h2>BÊN MUA (BÊN B)</h2>
        {data.companyName && <p>Doanh nghiệp: {data.companyName} · Mã số thuế: {valueOrDots(data.companyTaxCode)}</p>}
        {data.companyAddress && <p>Trụ sở: {data.companyAddress}</p>}
        {data.companyRepresentative && (
          <p>Đại diện: {data.companyRepresentative}{data.companyRepresentativeTitle && ` · ${data.companyRepresentativeTitle}`}</p>
        )}
        <div className="legal-pair legal-buyer">
          <p>Ông/bà: {valueOrDots(data.buyerName)}</p>
          <p>Sinh năm: {valueOrDots(data.birthYear)}</p>
        </div>
        <div className="legal-pair">
          <p>CMND/CCCD số: {valueOrDots(data.identityNumber)}</p>
          <p>Cấp ngày: {valueOrDots(issueDate)}</p>
        </div>
        <p>Tại công an/cơ quan cấp: {valueOrDots(data.identityIssuePlace)}</p>
        <p>Hộ khẩu thường trú: {valueOrDots(data.permanentAddress)}</p>
        {(data.buyerPhone || data.buyerEmail) && <p>Liên hệ: {[data.buyerPhone, data.buyerEmail].filter(Boolean).join(' · ')}</p>}

        <h2>ĐIỀU 1: XE Ô TÔ MUA BÁN</h2>
        <div className="legal-pair">
          <p>Biển số: {valueOrDots(data.plateNumber)}</p>
          <p>Nhãn hiệu: {valueOrDots(data.make)}</p>
          <p>Số loại: {valueOrDots(data.modelCode)}</p>
          <p>Loại xe: {valueOrDots(data.vehicleType)}</p>
          <p>Màu sơn: {valueOrDots(data.color)}</p>
          <p>Số máy: {valueOrDots(data.engineNumber)}</p>
          <p>Số chỗ ngồi: {valueOrDots(data.seats)}</p>
          <p>Năm sản xuất: {valueOrDots(data.manufactureYear)}</p>
        </div>
        <p>Số khung (VIN): {valueOrDots(data.vin)}</p>
        {(data.vehicleModel || data.vehicleVariant) && <p>Dòng xe / phiên bản: {[data.vehicleModel, data.vehicleVariant].filter(Boolean).join(' · ')}</p>}

        <h2>ĐIỀU 2: GIÁ MUA BÁN VÀ PHƯƠNG THỨC THANH TOÁN</h2>
        <p>Giá mua bán: <strong>{amount}</strong></p>
        <p>Bằng chữ: {valueOrDots(amountInWords)}</p>
        <p>Phương thức thanh toán: {valueOrDots(data.paymentMethod)}</p>
      </section>

      <section className="contract-legal-page" aria-label="Trang 2">
        <h2>ĐIỀU 3: PHƯƠNG THỨC GIAO NHẬN XE</h2>
        {data.accessoryDetails.trim() && <p className="legal-paragraph legal-multiline">Phụ kiện: {data.accessoryDetails.trim()}</p>}
        {(deliveryDate || data.deliveryLocation || data.deliveryRecipient) && (
          <p className="legal-paragraph">
            {[deliveryDate && `Ngày giao dự kiến: ${deliveryDate}`, data.deliveryLocation && `Địa điểm: ${data.deliveryLocation}`, data.deliveryRecipient && `Người nhận: ${data.deliveryRecipient}`].filter(Boolean).join(' · ')}
          </p>
        )}
        {data.deliveryItems && <p className="legal-paragraph">Hồ sơ và vật phẩm bàn giao: {data.deliveryItems}</p>}
        {data.deliveryConditions && <p className="legal-paragraph legal-multiline">Điều kiện bàn giao: {data.deliveryConditions}</p>}
        <p className="legal-paragraph">Bên A giao xe và giấy tờ kèm theo cho Bên B tại thời gian, địa điểm do hai bên thỏa thuận. Hai bên kiểm tra số khung, số máy, tình trạng xe, phụ kiện và hồ sơ khi giao nhận.</p>
        <p className="legal-paragraph">Hai bên lập biên bản giao nhận để xác nhận tình trạng xe, giấy tờ đã bàn giao và các nội dung còn phải thực hiện, nếu có.</p>

        <h2>ĐIỀU 4: QUYỀN SỞ HỮU ĐỐI VỚI XE MUA BÁN</h2>
        <p className="legal-paragraph">Hai bên phối hợp hoàn tất thủ tục chuyển quyền sở hữu, đăng ký hoặc sang tên xe theo quy định áp dụng. Bên A giao các chứng từ cần thiết để Bên B thực hiện thủ tục liên quan.</p>
        <p className="legal-paragraph">Thời điểm chuyển quyền sở hữu và chịu rủi ro được xác định theo quy định pháp luật và thỏa thuận hợp pháp của hai bên.</p>

        <h2>ĐIỀU 5: VIỆC NỘP THUẾ, PHÍ</h2>
        <p>Thuế, lệ phí trước bạ, phí đăng ký và các khoản chi phí liên quan do bên có nghĩa vụ thực hiện theo quy định áp dụng và thỏa thuận hợp pháp của hai bên. Các bên phối hợp cung cấp chứng từ khi cần.</p>

        <h2>ĐIỀU 6: PHƯƠNG THỨC GIẢI QUYẾT TRANH CHẤP</h2>
        <p>Khi có tranh chấp, hai bên trước hết trao đổi để giải quyết trên cơ sở tôn trọng quyền và lợi ích hợp pháp của nhau. Nếu không đạt được thỏa thuận, mỗi bên có quyền yêu cầu cơ quan có thẩm quyền giải quyết theo quy định.</p>

        <h2>ĐIỀU 7: CAM ĐOAN CỦA CÁC BÊN</h2>
        <p className="legal-paragraph">Bên A cam đoan có quyền bán xe, cung cấp thông tin trung thực về xe và giấy tờ kèm theo, đồng thời thông báo cho Bên B về quyền của bên thứ ba, nếu có.</p>
        <p className="legal-paragraph">Bên B cam đoan thông tin do mình cung cấp là chính xác, đã đọc và hiểu nội dung hợp đồng, đồng ý nhận xe và thanh toán theo thỏa thuận.</p>
        <p className="legal-paragraph">Hai bên tự nguyện giao kết, có quyền ký kết hoặc đại diện hợp pháp và chịu trách nhiệm về thông tin do mình cung cấp.</p>
      </section>

      <section className="contract-legal-page" aria-label="Trang 3">
        {data.paymentSchedule.trim() && <p className="legal-paragraph legal-multiline"><strong>Lịch thanh toán theo Điều 2</strong>{'\n'}{data.paymentSchedule.trim()}</p>}
        <h2>ĐIỀU 8: ĐIỀU KHOẢN CUỐI CÙNG</h2>
        <p className="legal-paragraph">Hợp đồng có hiệu lực kể từ khi hai bên ký hoặc điểm chỉ, trừ trường hợp các bên có thỏa thuận khác hoặc pháp luật yêu cầu thêm điều kiện để có hiệu lực.</p>
        <p className="legal-paragraph">Mọi sửa đổi, bổ sung được hai bên thống nhất bằng văn bản. Các phụ lục được hai bên ký là một phần của hợp đồng.</p>
        <p className="legal-paragraph">Hợp đồng được lập thành {data.numberOfCopies || '02'} bản có giá trị như nhau. Hai bên đã đọc lại, hiểu rõ và đồng ý với toàn bộ nội dung trước khi ký hoặc điểm chỉ dưới đây.</p>
        <div className="legal-pair legal-signatures">
          <div><strong>BÊN BÁN</strong><p><em>(Ký/ điểm chỉ, ghi rõ họ tên)</em></p></div>
          <div><strong>BÊN MUA</strong><p><em>(Ký/ điểm chỉ, ghi rõ họ tên)</em></p></div>
        </div>
      </section>
    </section>
  );
}
