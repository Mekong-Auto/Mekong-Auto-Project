export interface VehicleModel {
  id: number;
  modelCode: string;
  name: string;
  brand: string;
  imageUrl?: string;
}

export interface VehicleVariant {
  id: number;
  modelId: number;
  name: string;
  price: number;
  imageUrl?: string;
}

export interface VehicleInventory {
  vin: string;
  variantId: number;
  status: string;
  pdiStatus?: string;
}
