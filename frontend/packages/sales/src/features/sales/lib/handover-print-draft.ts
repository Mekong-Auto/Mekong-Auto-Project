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

export interface HandoverCheckRow {
  id: string;
  name: string;
  code?: string;
  quantity?: number;
  checked?: boolean;
}

export function handoverTextRows(value: string): HandoverCheckRow[] {
  return value.split(/\r?\n/).map((name, index) => ({ id: String(index), name: name.trim() }))
    .filter((row) => row.name);
}
