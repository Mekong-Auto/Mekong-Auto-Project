export type InventoryStatus = 'INCOMING' | 'IN_WAREHOUSE' | 'DISPLAY' | 'TEST_DRIVE' | 'HOLD' | 'SOLD' | 'DELIVERED';
export type PdiStatus = 'PENDING' | 'PASSED' | 'FAILED';
export type PdiResult = Exclude<PdiStatus, 'PENDING'>;

export interface InventoryVehicle {
  vin: string;
  modelId: number;
  modelName: string;
  variantId: number;
  variantName: string;
  color: string | null;
  status: InventoryStatus;
  pdiStatus: PdiStatus;
  location: string | null;
  salesStatus?: string | null;
}

export interface VehicleVinDetail extends InventoryVehicle {
  engineNumber?: string | null;
  arrivalDate?: string | null;
  expectedArrivalDate?: string | null;
}

export interface PdiInspection {
  pdiId: string;
  vin: string;
  inspectedBy: string;
  inspectedAt: string;
  batteryVoltage: number | null;
  tirePressureOk: boolean;
  exteriorInteriorOk: boolean;
  fluidLevelsOk: boolean;
  checklistDetails: unknown;
  result: PdiResult;
  notes: string | null;
  appliedToInventory: boolean;
  currentPdiStatus: PdiStatus;
  currentPdiCheckedAt: string | null;
}

export interface VehiclePdiHistory {
  vin: string;
  inventoryStatus: InventoryStatus;
  currentPdiStatus: PdiStatus;
  pdiCheckedBy: string | null;
  pdiCheckedAt: string | null;
  history: PdiInspection[];
}

export interface RecordPdiInput {
  result: PdiResult;
  tirePressureOk: boolean;
  exteriorInteriorOk: boolean;
  fluidLevelsOk: boolean;
  batteryVoltage?: number;
  notes?: string;
}
