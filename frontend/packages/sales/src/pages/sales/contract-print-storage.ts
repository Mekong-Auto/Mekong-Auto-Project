import {
  readContractPrintDraft,
  saveContractPrintDraft,
  type ContractPrintDraftPatch,
} from '../../features/sales/lib/contract-print-draft';

const SUPPLEMENTAL_FIELDS = [
  'signingDate', 'signingLocation', 'sellerName', 'sellerRepresentative', 'sellerAddress',
  'companyName', 'companyTaxCode', 'companyAddress', 'companyRepresentative', 'companyRepresentativeTitle',
  'deliveryDate', 'deliveryLocation', 'deliveryRecipient', 'deliveryItems', 'deliveryConditions',
  'numberOfCopies', 'paymentSchedule',
] as const satisfies readonly (keyof ContractPrintDraftPatch)[];

function pickSupplementalFields(value: ContractPrintDraftPatch): ContractPrintDraftPatch {
  const fields: ContractPrintDraftPatch = {};
  for (const field of SUPPLEMENTAL_FIELDS) {
    if (typeof value[field] === 'string') fields[field] = value[field];
  }
  return fields;
}

export function readStoredContractPrintDraft(key: string): ContractPrintDraftPatch {
  const sessionDraft = readContractPrintDraft(key);
  try {
    const localDraft = JSON.parse(localStorage.getItem(key) ?? '{}');
    return localDraft && typeof localDraft === 'object'
      ? { ...pickSupplementalFields(localDraft), ...sessionDraft }
      : sessionDraft;
  } catch {
    return sessionDraft;
  }
}

export function saveStoredContractPrintDraft(key: string, draft: ContractPrintDraftPatch): void {
  const sessionDraft = { ...draft };
  try {
    localStorage.setItem(key, JSON.stringify(pickSupplementalFields(draft)));
    for (const field of SUPPLEMENTAL_FIELDS) delete sessionDraft[field];
  } catch {
    // The session draft remains available when local storage is disabled or full.
  }
  saveContractPrintDraft(key, sessionDraft);
}
