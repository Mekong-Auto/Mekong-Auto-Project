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
