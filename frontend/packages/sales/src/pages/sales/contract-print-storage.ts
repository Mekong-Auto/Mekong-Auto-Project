import {
  SUPPLEMENTAL_PRINT_FIELDS, pickPrintSupplement, readContractPrintDraft, saveContractPrintDraft,
  type ContractPrintDraftPatch, type ContractPrintSupplement,
} from '../../features/sales/lib/contract-print-draft';

export function readLegacyPrintSupplement(key: string): ContractPrintSupplement {
  const sessionDraft = pickPrintSupplement(readContractPrintDraft(key));
  try {
    const localDraft = JSON.parse(localStorage.getItem(key) ?? '{}');
    return localDraft && typeof localDraft === 'object'
      ? { ...pickPrintSupplement(localDraft), ...sessionDraft }
      : sessionDraft;
  } catch {
    return sessionDraft;
  }
}

export function sessionPrintFields(draft: ContractPrintDraftPatch): ContractPrintDraftPatch {
  const fields = { ...draft };
  for (const field of SUPPLEMENTAL_PRINT_FIELDS) delete fields[field];
  return fields;
}

export function saveSessionPrintFields(key: string, draft: ContractPrintDraftPatch) {
  saveContractPrintDraft(key, { ...readContractPrintDraft(key), ...sessionPrintFields(draft) });
}
