export type QuotationApprovalStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface DemoQuotationPriceBreakdown {
  basePrice: number;
  accessories: number;
  insuranceEstimate: number;
  registrationFeeEstimate: number;
  discountAmount: number;
}

export interface DemoQuotationRecord {
  id: string;
  leadId: string;
  model: string;
  variant: string;
  color: string;
  createdAt: string;
  status: QuotationApprovalStatus;
  price: DemoQuotationPriceBreakdown;
}

export interface DemoVehicleVariant {
  id: string;
  name: string;
  basePrice: number;
  insuranceEstimate: number;
  registrationFeeEstimate: number;
  colors: string[];
}

export interface DemoVehicleModel {
  id: string;
  name: string;
  variants: DemoVehicleVariant[];
}

export const quotationDemoVehicles: DemoVehicleModel[] = [
  {
    id: 'DEMO-SEDAN',
    name: 'Sedan Demo',
    variants: [
      {
        id: 'DEMO-SEDAN-STD',
        name: 'Tiêu chuẩn · Demo',
        basePrice: 650_000_000,
        insuranceEstimate: 9_000_000,
        registrationFeeEstimate: 52_000_000,
        colors: ['Trắng Demo', 'Đen Demo'],
      },
      {
        id: 'DEMO-SEDAN-PRE',
        name: 'Cao cấp · Demo',
        basePrice: 780_000_000,
        insuranceEstimate: 11_000_000,
        registrationFeeEstimate: 62_000_000,
        colors: ['Trắng Demo', 'Đỏ Demo'],
      },
    ],
  },
  {
    id: 'DEMO-SUV',
    name: 'SUV Demo',
    variants: [
      {
        id: 'DEMO-SUV-STD',
        name: 'Tiêu chuẩn · Demo',
        basePrice: 820_000_000,
        insuranceEstimate: 12_000_000,
        registrationFeeEstimate: 68_000_000,
        colors: ['Bạc Demo', 'Đen Demo'],
      },
      {
        id: 'DEMO-SUV-PRE',
        name: 'Cao cấp · Demo',
        basePrice: 960_000_000,
        insuranceEstimate: 14_000_000,
        registrationFeeEstimate: 78_000_000,
        colors: ['Bạc Demo', 'Xanh Demo'],
      },
    ],
  },
];

export const quotationDemoAccessories = [
  { id: 'DEMO-ACC-01', name: 'Phụ kiện gói A · Demo', price: 8_000_000 },
  { id: 'DEMO-ACC-02', name: 'Camera hành trình · Demo', price: 4_500_000 },
  { id: 'DEMO-ACC-03', name: 'Thảm sàn · Demo', price: 2_000_000 },
];

export const quotationDemoRecords: DemoQuotationRecord[] = [
  {
    id: 'QT-DEMO-001',
    leadId: 'LD-2026-006',
    model: 'SUV Demo',
    variant: 'Cao cấp · Demo',
    color: 'Bạc Demo',
    createdAt: '2026-11-12',
    status: 'DRAFT',
    price: {
      basePrice: 960_000_000,
      accessories: 12_500_000,
      insuranceEstimate: 14_000_000,
      registrationFeeEstimate: 78_000_000,
      discountAmount: 0,
    },
  },
  {
    id: 'QT-DEMO-002',
    leadId: 'LD-2026-001',
    model: 'Sedan Demo',
    variant: 'Tiêu chuẩn · Demo',
    color: 'Trắng Demo',
    createdAt: '2026-11-14',
    status: 'DRAFT',
    price: {
      basePrice: 650_000_000,
      accessories: 0,
      insuranceEstimate: 9_000_000,
      registrationFeeEstimate: 52_000_000,
      discountAmount: 0,
    },
  },
];

export function getDemoQuotationTotal(price: DemoQuotationPriceBreakdown) {
  return price.basePrice
    + price.accessories
    + price.insuranceEstimate
    + price.registrationFeeEstimate
    - price.discountAmount;
}
