export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'NO_INVENTORY_RECORD';
export type PartCommercialStatus = 'ACTIVE' | 'DISCONTINUED';

export interface CreatePartDTO {
  partNumber: string;
  partName: string;
  unit: string;
  unitCost: number;
  retailPrice: number;
  warrantyMonths?: number;
  minSafetyStock?: number;
  warehouseLocation?: string;
  initialQuantity?: number;
}

export interface UpdatePartDTO {
  partName?: string;
  unit?: string;
  unitCost?: number;
  retailPrice?: number;
  warrantyMonths?: number;
  minSafetyStock?: number;
  warehouseLocation?: string;
  status?: PartCommercialStatus;
}

export interface PartSummaryDTO {
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  retailPrice: number;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  minSafetyStock: number;
  stockStatus: StockStatus;
  status?: PartCommercialStatus;
}

export interface PartDetailDTO extends PartSummaryDTO {
  unitCost?: number;
  warrantyMonths: number;
  warehouseLocation: string;
}

export interface PartInventoryDTO {
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  retailPrice: number;
  warehouseLocation: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  minSafetyStock: number;
  stockStatus: StockStatus;
  status?: PartCommercialStatus;
}

export interface InventoryQueryParams {
  keyword?: string;
  location?: string;
  status?: StockStatus;
  page?: number;
  size?: number;
  sort?: string;
}

export interface PartsPageResponse<T = PartSummaryDTO> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface PartQueryParams {
  keyword?: string;
  status?: string;
  page?: number;
  size?: number;
  sort?: string;
}

// Giữ lại các interface nguyên bản để đảm bảo tương thích ngược
export interface Part {
  id: string;
  partNumber: string;
  name: string;
  unitPrice: number;
}

export interface PartInventory {
  partId: string;
  quantityAvailable: number;
  minimumStock: number;
}

export interface Backorder {
  id: string;
  partId: string;
  quantityOrdered: number;
  status: string;
  expectedDeliveryDate?: string;
}
