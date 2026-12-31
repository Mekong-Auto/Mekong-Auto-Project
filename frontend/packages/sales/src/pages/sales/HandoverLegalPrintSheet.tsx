import type { SalesContract } from '../../features/sales/services/contracts';
import type { VinInventoryItem } from '../../features/sales/services/vin-reservations';
import type { CustomerResponse } from '../../features/sales/types';
import { customerPrintFields, type ContractPrintDraftPatch } from '../../features/sales/lib/contract-print-draft';
import { HandoverCheckTable, HandoverDocumentsTable, HandoverSignatures, HandoverVehicleTable, handoverTextRows,
  type HandoverCheckRow } from './HandoverRecordTables';

export const HANDOVER_DOCUMENT_GROUPS = {
  UNREGISTERED: ['Hóa đơn mua xe', 'Hóa đơn của nhà sản xuất', 'Hồ sơ nguồn gốc xe',
    'Giấy chứng nhận chất lượng an toàn kỹ thuật và bảo vệ môi trường',
    'Phiếu kiểm tra chất lượng xuất xưởng', 'Bản cà số khung / số máy'],
  REGISTERED: ['Giấy chứng nhận đăng ký xe', 'Giấy chứng nhận kiểm định', 'Giấy chứng nhận bảo hiểm',
    'Hóa đơn đăng kiểm', 'Biên lai lệ phí đăng ký', 'Biên lai lệ phí trước bạ'],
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
  odometer, checks, accessories, accessoryEmpty = 'Không có phụ kiện bàn giao' }: {
  contract: SalesContract;
  vehicle?: VinInventoryItem;
  customer?: CustomerResponse;
  printDraft: HandoverPrintDraft;
  contractDraft: ContractPrintDraftPatch;
  handoverDate: string;
  odometer: number | null | undefined;
  checks: HandoverCheckRow[];
  accessories: HandoverCheckRow[];
  accessoryEmpty?: string;
}) {
  const supplement = contract.printSupplement;
  const buyer = customerPrintFields(customer);
  const isCompany = Boolean(supplement?.companyName || supplement?.companyTaxCode);
  const person = supplement?.deliveryRecipient || (isCompany ? supplement?.companyRepresentative : buyer.buyerName)
    || contract.customer?.fullName;
  const signedDate = contract.signedAt ? new Date(contract.signedAt) : null;
  const vehicleDetails: [string, string | undefined][] = [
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
          {!isCompany && buyer.identityIssueDate && <p>Ngày cấp {buyer.identityIssueDate.split('-').reverse().join('/')}</p>}
          {!isCompany && buyer.identityIssuePlace && <p>Nơi cấp {buyer.identityIssuePlace}</p>}
          <p>Địa chỉ {(isCompany ? supplement?.companyAddress : buyer.permanentAddress) || empty}</p>
          <p>Điện thoại {buyer.buyerPhone || contract.customer?.phone || empty}</p>
        </div>
      </div>
      <h2>1. Thông tin xe</h2>
      <HandoverVehicleTable fields={vehicleDetails} />
      <h2>2. Tình trạng xe</h2>
      <HandoverCheckTable label="Tình trạng xe" rows={checks} empty="Chưa ghi nhận kết quả kiểm tra." />
      <p className="handover-print-text">Ghi chú {printDraft.notes || empty}</p>
      <h2>3. Trang bị theo xe và phụ kiện lắp thêm</h2>
      {printDraft.standardEquipment.trim() && (
        <HandoverCheckTable label="Trang bị tiêu chuẩn" rows={handoverTextRows(printDraft.standardEquipment)} empty="Không có" />
      )}
      <HandoverCheckTable label="Phụ kiện bàn giao" rows={accessories} empty={accessoryEmpty} quantities />
      <h2>4. Bộ hồ sơ xe</h2>
      {printDraft.registrationStatus && <p>{printDraft.registrationStatus === 'REGISTERED' ? 'Xe đã đăng ký' : 'Xe chưa đăng ký'}</p>}
      <HandoverDocumentsTable names={documents} documents={printDraft.documents} />
      <h2>5. Quà tặng khuyến mãi</h2>
      <HandoverCheckTable label="Quà tặng khuyến mãi" rows={handoverTextRows(printDraft.promotionGifts)} empty="Không có quà tặng khuyến mãi." />
      <h2>6. Cam kết và chữ ký</h2>
      <HandoverSignatures />
    </section>
  );
}
