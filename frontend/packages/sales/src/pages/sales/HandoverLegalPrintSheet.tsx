import type { SalesContract } from '../../features/sales/services/contracts';
import type { VinInventoryItem } from '../../features/sales/services/vin-reservations';
import type { CustomerResponse } from '../../features/sales/types';
import { customerPrintFields, type ContractPrintDraftPatch } from '../../features/sales/lib/contract-print-draft';

export const HANDOVER_DOCUMENT_GROUPS = {
  UNREGISTERED: ['Hóa đơn mua xe', 'Phiếu kiểm tra chất lượng xuất xưởng', 'Hồ sơ nguồn gốc xe'],
  REGISTERED: ['Giấy chứng nhận đăng ký xe', 'Giấy chứng nhận kiểm định', 'Giấy chứng nhận bảo hiểm'],
};

export interface HandoverPrintDraft {
  deliveryLocation: string;
  fuelLevel: string;
  engineNumber: string;
  manufactureYear: string;
  plateNumber: string;
  notes: string;
  standardEquipment: string;
  promotionGifts: string;
  registrationStatus: '' | keyof typeof HANDOVER_DOCUMENT_GROUPS;
  documents: Record<string, { original?: boolean; copy?: boolean }>;
}

const emptyDraft: HandoverPrintDraft = {
  deliveryLocation: '', fuelLevel: '', engineNumber: '', manufactureYear: '', plateNumber: '', notes: '',
  standardEquipment: '', promotionGifts: '', registrationStatus: '', documents: {},
};

export function readHandoverPrintDraft(key: string, pendingKey: string, defaults: Partial<HandoverPrintDraft>) {
  const draft = { ...emptyDraft, ...defaults };
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? sessionStorage.getItem(pendingKey) ?? '{}');
    if (!saved || typeof saved !== 'object') return draft;
    for (const field of Object.keys(emptyDraft) as (keyof HandoverPrintDraft)[]) {
      if (field !== 'registrationStatus' && field !== 'documents' && typeof saved[field] === 'string') {
        draft[field] = saved[field];
      }
    }
    if (saved.registrationStatus === 'UNREGISTERED' || saved.registrationStatus === 'REGISTERED') {
      draft.registrationStatus = saved.registrationStatus;
    }
    draft.documents = Object.fromEntries(Object.values(HANDOVER_DOCUMENT_GROUPS).flat().map((name) => [
      name, { original: saved.documents?.[name]?.original === true, copy: saved.documents?.[name]?.copy === true },
    ]));
  } catch {
    // Printing remains available when the browser blocks session storage.
  }
  return draft;
}

const pageStyles = `
  @media print {
    @page { size: A4 portrait; margin: 17mm 18mm; }
    body > :not(#vehicle-handover-print-sheet) { display: none !important; }
    html, body { margin: 0 !important; padding: 0 !important; overflow: visible !important; }
    #vehicle-handover-print-sheet {
      display: block !important;
      font: 11pt/1.3 "Times New Roman", Times, serif;
      color: #111;
      overflow-wrap: anywhere;
    }
    #vehicle-handover-print-sheet :is(p, dl, dt, dd, ul) { margin: 0; padding: 0; }
    #vehicle-handover-print-sheet header { text-align: center; margin-bottom: 3mm; }
    #vehicle-handover-print-sheet h1 { font-size: 17pt; font-weight: bold; margin: 3mm 0 0; }
    #vehicle-handover-print-sheet h2 { font-size: 12pt; font-weight: bold; margin: 2.5mm 0 1mm; break-after: avoid; }
    #vehicle-handover-print-sheet .handover-print-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1mm 5mm; }
    #vehicle-handover-print-sheet table { width: 100%; border-collapse: collapse; }
    #vehicle-handover-print-sheet th, #vehicle-handover-print-sheet td { border: 1px solid #929292; padding: .75mm 2mm; }
    #vehicle-handover-print-sheet tr, #vehicle-handover-print-sheet footer { break-inside: avoid; }
    #vehicle-handover-print-sheet li { list-style: disc; margin-left: 5mm; }
    #vehicle-handover-print-sheet .handover-print-text { white-space: pre-wrap; }
    #vehicle-handover-print-sheet footer { text-align: center; padding-bottom: 10mm; margin-top: 4mm; }
  }
`;

const vietnamDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
});
const empty = '................................';

export function HandoverLegalPrintSheet({ contract, vehicle, customer, printDraft, contractDraft, handoverDate,
  odometer, checks, accessories }: {
  contract: SalesContract;
  vehicle?: VinInventoryItem;
  customer?: CustomerResponse;
  printDraft: HandoverPrintDraft;
  contractDraft: ContractPrintDraftPatch;
  handoverDate: string;
  odometer: number | null | undefined;
  checks: string[];
  accessories: { id: string; name: string; quantity: number }[];
}) {
  const supplement = contract.printSupplement;
  const buyer = customerPrintFields(customer);
  const isCompany = Boolean(supplement?.companyName || supplement?.companyTaxCode);
  const person = supplement?.deliveryRecipient || (isCompany ? supplement?.companyRepresentative : buyer.buyerName)
    || contract.customer?.fullName;
  const signedDate = contract.signedAt ? new Date(contract.signedAt) : null;
  const vehicleDetails = [
    ['Dòng xe', vehicle?.modelName || contractDraft.vehicleModel],
    ['Phiên bản', vehicle?.variantName || contractDraft.vehicleVariant],
    ['Số VIN', contract.vin],
    ['Số máy', printDraft.engineNumber],
    ['Màu sơn', vehicle?.color || contractDraft.color],
    ['Năm sản xuất', printDraft.manufactureYear],
    ['Biển số', printDraft.plateNumber],
    ['Số ODO', odometer == null ? '' : `${odometer.toLocaleString('vi-VN')} km`],
    ['Mức nhiên liệu', printDraft.fuelLevel],
  ];
  const documents = printDraft.registrationStatus ? HANDOVER_DOCUMENT_GROUPS[printDraft.registrationStatus] : [];
  return (
    <section id="vehicle-handover-print-sheet" className="hidden print:block" aria-label="Bản in biên bản bàn giao xe ô tô">
      <style>{pageStyles}</style>
      <header>
        <p className="font-bold">MEKONG AUTO 3S</p>
        <p className="font-bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
        <p className="font-bold">Độc lập – Tự do – Hạnh phúc</p>
        <h1>BIÊN BẢN BÀN GIAO XE Ô TÔ</h1>
      </header>
      <p>Căn cứ Hợp đồng số <strong>{contract.contractNumber}</strong>, ký ngày {signedDate && Number.isFinite(signedDate.getTime()) ? vietnamDate.format(signedDate) : empty}.</p>
      <p>Thời gian bàn giao {handoverDate}. Địa điểm {printDraft.deliveryLocation || empty}.</p>
      <div className="handover-print-grid">
        <div>
          <h2>Bên giao</h2>
          <p>{supplement?.sellerName || 'MEKONG AUTO 3S'}</p>
          <p>Đại diện {supplement?.sellerRepresentative || empty}</p>
          {supplement?.sellerAddress && <p>Địa chỉ {supplement.sellerAddress}</p>}
        </div>
        <div>
          <h2>Bên nhận</h2>
          {isCompany && <p>Doanh nghiệp {supplement?.companyName || empty} · MST {supplement?.companyTaxCode || empty}</p>}
          <p>{isCompany ? 'Người đại diện' : 'Ông/Bà'} {person || empty}{isCompany && supplement?.companyRepresentativeTitle
            ? ` · ${supplement.companyRepresentativeTitle}` : ''}</p>
          {!isCompany && buyer.identityNumber && <p>CCCD {buyer.identityNumber}</p>}
          <p>Địa chỉ {(isCompany ? supplement?.companyAddress : buyer.permanentAddress) || empty}</p>
          <p>Điện thoại {buyer.buyerPhone || contract.customer?.phone || empty}</p>
        </div>
      </div>
      <h2>1. Thông tin xe</h2>
      <dl className="handover-print-grid">
        {vehicleDetails.map(([label, value]) => <div key={label}><dt className="inline font-bold">{label} </dt><dd className="inline">{value || empty}</dd></div>)}
      </dl>
      <h2>2. Tình trạng xe</h2>
      {checks.length > 0 && <ul className="handover-print-grid">{checks.map((item, index) => <li key={index}>{item}</li>)}</ul>}
      <p className="handover-print-text">Ghi chú {printDraft.notes || empty}</p>
      <h2>3. Trang bị theo xe và phụ kiện lắp thêm</h2>
      <p className="handover-print-text">Trang bị tiêu chuẩn {printDraft.standardEquipment || empty}</p>
      {accessories.length > 0 && <ul>{accessories.map((item) => <li key={item.id}>{item.name} × {item.quantity}</li>)}</ul>}
      <h2>4. Bộ hồ sơ xe</h2>
      {documents.length > 0 ? (
        <table>
          <thead><tr><th>{printDraft.registrationStatus === 'REGISTERED' ? 'Xe đã đăng ký' : 'Xe chưa đăng ký'}</th><th>Bản chính</th><th>Bản sao</th></tr></thead>
          <tbody>{documents.map((name) => (
            <tr key={name}><th scope="row">{name}</th><td>{printDraft.documents[name]?.original ? '✓' : '—'}</td>
              <td>{printDraft.documents[name]?.copy ? '✓' : '—'}</td></tr>
          ))}</tbody>
        </table>
      ) : <p>Tình trạng bộ hồ sơ {empty}</p>}
      <h2>5. Quà tặng khuyến mãi</h2>
      <p className="handover-print-text">{printDraft.promotionGifts || 'Không ghi nhận.'}</p>
      <h2>6. Cam kết và chữ ký</h2>
      <p>Hai bên xác nhận đã kiểm tra xe và giao nhận các hạng mục được ghi trên biên bản. Biên bản lập thành 02 bản có giá trị như nhau, mỗi bên giữ 01 bản.</p>
      <footer className="handover-print-grid">
        <div><strong>ĐẠI DIỆN BÊN GIAO</strong><p>Ký và ghi rõ họ tên</p></div>
        <div><strong>ĐẠI DIỆN BÊN NHẬN</strong><p>Ký và ghi rõ họ tên</p></div>
      </footer>
    </section>
  );
}
