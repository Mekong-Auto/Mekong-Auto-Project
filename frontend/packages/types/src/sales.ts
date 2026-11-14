export interface Customer {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
}

export interface Lead {
  id: string;
  customerId: string;
  source: string;
  score?: number;
  temperature?: 'HOT' | 'WARM' | 'COLD';
  status: string;
}

export interface SalesQuotation {
  id: string;
  customerId: string;
  vehicleVariantId: number;
  totalAmount: number;
  status: string;
}
