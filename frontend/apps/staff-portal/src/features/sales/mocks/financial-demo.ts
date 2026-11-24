export type FinancingDemoStatus = 'approved' | 'review' | 'supplement';

export interface FinancingDemoRecord {
  id: string;
  customer: string;
  contract: string;
  vehicle: string;
  bank: string;
  loanAmount: number;
  termMonths: number;
  documentsReceived: number;
  documentsRequired: number;
  status: FinancingDemoStatus;
}

export const financingDemoRecords: FinancingDemoRecord[] = [
  {
    id: 'FIN-DEMO-001',
    customer: 'Nguyễn Văn A',
    contract: 'HD-2026-001',
    vehicle: 'Mazda CX-5 · 2.0 Premium',
    bank: 'TPBank',
    loanAmount: 632_800_000,
    termMonths: 60,
    documentsReceived: 4,
    documentsRequired: 4,
    status: 'approved',
  },
  {
    id: 'FIN-DEMO-002',
    customer: 'Trần Thị B',
    contract: 'HD-2026-002',
    vehicle: 'Mazda 3 · 1.5 Luxury',
    bank: 'Vietcombank',
    loanAmount: 514_500_000,
    termMonths: 60,
    documentsReceived: 3,
    documentsRequired: 4,
    status: 'review',
  },
  {
    id: 'FIN-DEMO-003',
    customer: 'Hoàng Văn E',
    contract: 'HD-2026-004',
    vehicle: 'Mazda BT-50 · 3.0 Premium',
    bank: 'BIDV',
    loanAmount: 594_300_000,
    termMonths: 48,
    documentsReceived: 2,
    documentsRequired: 4,
    status: 'supplement',
  },
];

export type RegistrationFeeDemoStatus = 'reconciled' | 'refund' | 'waiting';

export interface RegistrationFeeDemoRecord {
  id: string;
  customer: string;
  contract: string;
  vin: string;
  estimatedAmount: number;
  financeConfirmedAmount: number;
  actualExpenseAmount: number;
  status: RegistrationFeeDemoStatus;
}

export const registrationFeeDemoRecords: RegistrationFeeDemoRecord[] = [
  {
    id: 'REG-DEMO-001',
    customer: 'Nguyễn Văn A',
    contract: 'HD-2026-001',
    vin: 'DEMO-VIN-0001',
    estimatedAmount: 68_500_000,
    financeConfirmedAmount: 68_500_000,
    actualExpenseAmount: 68_500_000,
    status: 'reconciled',
  },
  {
    id: 'REG-DEMO-002',
    customer: 'Trần Thị B',
    contract: 'HD-2026-002',
    vin: 'DEMO-VIN-0002',
    estimatedAmount: 51_200_000,
    financeConfirmedAmount: 51_200_000,
    actualExpenseAmount: 48_600_000,
    status: 'refund',
  },
  {
    id: 'REG-DEMO-003',
    customer: 'Hoàng Văn E',
    contract: 'HD-2026-004',
    vin: 'DEMO-VIN-0003',
    estimatedAmount: 64_000_000,
    financeConfirmedAmount: 0,
    actualExpenseAmount: 0,
    status: 'waiting',
  },
];

export function getRegistrationFeeDifference(record: RegistrationFeeDemoRecord) {
  return record.financeConfirmedAmount - record.actualExpenseAmount;
}
