import { formatVietnameseMoney } from './vietnamese-money-words';
import type { CustomerResponse, LeadResponse } from '../types';

export const EMPTY_PRINT_DRAFT = {
  signingDate: '', signingLocation: '', sellerName: '', sellerRepresentative: '', sellerAddress: '',
  buyerName: '', buyerPhone: '', buyerEmail: '', birthYear: '', identityNumber: '', identityIssueDate: '',
  identityIssuePlace: '', permanentAddress: '', companyName: '', companyTaxCode: '', companyAddress: '',
  companyRepresentative: '', companyRepresentativeTitle: '',
  plateNumber: '', make: '', vehicleModel: '', vehicleVariant: '', modelCode: '', vehicleType: '',
  color: '', engineNumber: '', seats: '', manufactureYear: '', accessoryDetails: '',
  deliveryDate: '', deliveryLocation: '', deliveryRecipient: '', deliveryItems: '', deliveryConditions: '',
  numberOfCopies: '', paymentSchedule: '',
};

export type ContractLegalPrintDraft = typeof EMPTY_PRINT_DRAFT;
export type ContractPrintDraftPatch = Partial<ContractLegalPrintDraft>;

export const SUPPLEMENTAL_PRINT_FIELDS = [
  'signingDate', 'signingLocation', 'sellerName', 'sellerRepresentative', 'sellerAddress',
  'companyName', 'companyTaxCode', 'companyAddress', 'companyRepresentative', 'companyRepresentativeTitle',
  'deliveryDate', 'deliveryLocation', 'deliveryRecipient', 'deliveryItems', 'deliveryConditions',
  'numberOfCopies', 'paymentSchedule',
] as const satisfies readonly (keyof ContractLegalPrintDraft)[];
export type ContractPrintSupplement = Partial<Pick<ContractLegalPrintDraft, typeof SUPPLEMENTAL_PRINT_FIELDS[number]>>;

export function pickPrintSupplement(value: ContractPrintDraftPatch): ContractPrintSupplement {
  const fields: ContractPrintSupplement = {};
  for (const field of SUPPLEMENTAL_PRINT_FIELDS) {
    if (typeof value[field] === 'string') fields[field] = value[field];
  }
  return fields;
}

export function customerPrintFields(customer?: CustomerResponse): ContractPrintDraftPatch {
  if (!customer) return {};
  return {
    buyerName: customer.fullName,
    buyerPhone: customer.phone,
    buyerEmail: customer.email ?? '',
    birthYear: customer.dateOfBirth?.slice(0, 4) ?? '',
    identityNumber: customer.identityNumber ?? '',
    identityIssueDate: customer.identityIssueDate?.slice(0, 10) ?? '',
    identityIssuePlace: customer.identityIssuePlace ?? '',
    permanentAddress: customer.permanentAddress?.trim() || customer.address || '',
  };
}

export function leadPrintFields(lead?: LeadResponse | null): ContractPrintDraftPatch {
  if (!lead) return {};
  return {
    buyerName: lead.contactFullName || lead.customer?.fullName || '',
    buyerPhone: lead.contactPhone || lead.customer?.phone || '',
    buyerEmail: lead.contactEmail || lead.customer?.email || '',
    permanentAddress: lead.contactAddress ?? '',
  };
}

export function quotedAccessories(amount: string | number): string {
  const formatted = formatVietnameseMoney(amount);
  return Number(amount) > 0 && formatted ? `Tổng phụ kiện theo báo giá: ${formatted}` : '';
}

const memoryDrafts = new Map<string, ContractPrintDraftPatch>();

export function contractPrintDraftKey(userId: string | undefined, contractId: string): string {
  return `sales:contract-legal-print:${userId ?? ''}:${contractId}`;
}

export function readContractPrintDraft(key: string): ContractPrintDraftPatch {
  if (memoryDrafts.has(key)) return memoryDrafts.get(key) ?? {};
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? '{}');
    if (!saved || typeof saved !== 'object') return {};
    const draft: ContractPrintDraftPatch = {};
    for (const field of Object.keys(EMPTY_PRINT_DRAFT) as (keyof ContractLegalPrintDraft)[]) {
      if (typeof saved[field] === 'string') draft[field] = saved[field];
    }
    return draft;
  } catch {
    return {};
  }
}

export function saveContractPrintDraft(key: string, draft: ContractPrintDraftPatch): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(draft));
    memoryDrafts.delete(key);
  } catch {
    memoryDrafts.set(key, draft);
  }
}
