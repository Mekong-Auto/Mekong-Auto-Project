export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'NO_INVENTORY_RECORD';
export type PartCommercialStatus = 'ACTIVE' | 'DISCONTINUED';

export type JobCardPartStatus =
  | 'DRAFT'
  | 'WAITING_APPROVAL'
  | 'APPROVED'
  | 'RESERVED'
  | 'OUT_OF_STOCK'
  | 'ISSUED'
  | 'RETURNED';

export type PartReservationStatus = 'ACTIVE' | 'RELEASED' | 'CANCELLED' | 'FULFILLED';

export type PartBackorderHoldStatus = 'HELD' | 'ADOPTED' | 'RELEASED' | 'CLOSED';

export type PartPurchaseOrderStatus = 'DRAFT' | 'ORDERED_FACTORY' | 'IN_TRANSIT' | 'RECEIVED';

// ==========================================
// 1. Catalog & Inventory Types
// ==========================================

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

export interface PartReorderSuggestionDTO {
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  commercialStatus: PartCommercialStatus;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  minSafetyStock: number;
  incomingQuantity: number;
  suggestedOrderQuantity: number;
  warehouseLocation?: string;
  reason: string;
}

export interface ReorderSuggestionsQueryParams {
  location?: string;
  keyword?: string;
  onlySuggested?: boolean;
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

// ==========================================
// 2. Stock Inbound & WAC Types
// ==========================================

export interface StockInboundRequestDTO {
  quantity: number;
  unitCost: number;
  warehouseLocation?: string;
  referenceNumber?: string;
  notes?: string;
  performedBy?: string;
}

export interface StockInboundResponseDTO {
  partId: string;
  partNumber: string;
  previousQuantity: number;
  addedQuantity: number;
  newQuantityOnHand: number;
  quantityAvailable: number;
  previousUnitCost: number;
  newUnitCost: number;
  warehouseLocation?: string;
  referenceNumber?: string;
  notes?: string;
  transactionId?: string;
  performedBy?: string;
}

// ==========================================
// 3. Stock Outbound & Job Card Reservation Types
// ==========================================

export interface JobCardPartResponseDTO {
  itemId: string;
  jobCardId: string;
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  quantityRequested: number;
  quantityIssued: number;
  unitPrice: number;
  totalAmount: number;
  status: JobCardPartStatus;
  issuedBy?: string;
  issuedAt?: string;
}

export interface JobCardPartPreviewItemDTO {
  itemId: string;
  jobCardId: string;
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  unitPrice: number;
  quantityRequested: number;
  quantityIssued: number;
  quantityRemaining: number;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  status: JobCardPartStatus;
  fulfillmentStatus: string;
  shortageQuantity: number;
  canFulfill: boolean;
  message?: string;
}

export interface JobCardOutboundPreviewDTO {
  jobCardId: string;
  totalItems: number;
  eligibleItemsCount: number;
  sufficientItemsCount: number;
  insufficientItemsCount: number;
  completedItemsCount: number;
  allSufficient: boolean;
  canProceedToIssue: boolean;
  items: JobCardPartPreviewItemDTO[];
  previewAt?: string;
  note?: string;
}

export interface PartReservationItemRequestDTO {
  partNumber: string;
  quantity: number;
}

export interface PartReservationRequestDTO {
  quotationId: string;
  quotationVersion: number;
  items: PartReservationItemRequestDTO[];
  notes?: string;
}

export interface PartReservationItemResponseDTO {
  itemId: string;
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  quantityReserved: number;
  quantityOnHand: number;
  quantityReservedTotal: number;
  quantityAvailable: number;
}

export interface PartReservationResponseDTO {
  reservationId: string;
  jobCardId: string;
  quotationId: string;
  quotationVersion: number;
  status: PartReservationStatus;
  reservedAt: string;
  totalItems: number;
  totalQuantity: number;
  notes?: string;
  items: PartReservationItemResponseDTO[];
}

export interface PartReservationShortageDTO {
  partId: string;
  partNumber: string;
  partName: string;
  quantityRequested: number;
  quantityAvailable: number;
  shortageQuantity: number;
  reason: string;
}

export interface PartReservationConflictResponseDTO {
  jobCardId: string;
  quotationId: string;
  quotationVersion: number;
  conflictType: string;
  shortages: PartReservationShortageDTO[];
}

export interface PartReservationReleaseRequestDTO {
  quotationId: string;
  quotationVersion?: number;
  reason?: string;
  notes?: string;
}

export interface PartReservationReleaseItemDTO {
  partId: string;
  partNumber: string;
  quantityReleased: number;
  remainingReservedQuantity: number;
}

export interface PartReservationReleaseResponseDTO {
  reservationId: string;
  jobCardId: string;
  quotationId: string;
  quotationVersion?: number;
  status: PartReservationStatus;
  reason?: string;
  releasedAt: string;
  totalItemsReleased: number;
  totalQuantityReleased: number;
  notes?: string;
  items: PartReservationReleaseItemDTO[];
}

export interface PartOutboundIssueItemRequestDTO {
  partNumber: string;
  quantity: number;
}

export interface PartOutboundIssueRequestDTO {
  quotationId: string;
  quotationVersion: number;
  requestId: string;
  items: PartOutboundIssueItemRequestDTO[];
  notes?: string;
  performedBy?: string;
}

export interface PartOutboundIssueItemResponseDTO {
  issueItemId: string;
  reservationItemId?: string;
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  quantityIssuedThisTime: number;
  quantityReserved: number;
  totalQuantityIssued: number;
  quantityRemaining: number;
  quantityOnHandAfter: number;
  quantityReservedAfter: number;
  quantityAvailableAfter: number;
  stockTransactionId?: string;
}

export interface PartOutboundIssueResponseDTO {
  issueId: string;
  requestId: string;
  jobCardId: string;
  quotationId: string;
  quotationVersion: number;
  reservationId: string;
  reservationStatus: PartReservationStatus;
  totalItems: number;
  totalQuantityIssued: number;
  notes?: string;
  performedBy?: string;
  issuedAt: string;
  items: PartOutboundIssueItemResponseDTO[];
}

export interface PartBackorderHoldReleaseRequestDTO {
  requestId: string;
  holdId?: string;
  partId?: string;
  quantity?: number;
  reason?: string;
  notes?: string;
}

export interface PartBackorderHoldReleaseItemDTO {
  holdId: string;
  partId: string;
  partNumber: string;
  quantityReleased: number;
  remainingHeldQuantity: number;
  status: PartBackorderHoldStatus;
}

export interface PartBackorderHoldReleaseResponseDTO {
  jobCardId: string;
  status: string;
  totalQuantityReleased: number;
  releasedAt: string;
  reason?: string;
  notes?: string;
  items: PartBackorderHoldReleaseItemDTO[];
}

// ==========================================
// 4. OEM Purchase Orders Types
// ==========================================

export interface PartPurchaseOrderItemRequestDTO {
  partNumber: string;
  quantity: number;
}

export interface PartPurchaseOrderCreateRequestDTO {
  requestId?: string;
  expectedDeliveryDate?: string;
  notes?: string;
  createdBy?: string;
  items: PartPurchaseOrderItemRequestDTO[];
}

export interface PartPurchaseOrderItemResponseDTO {
  poItemId: number;
  partId: string;
  partNumber: string;
  partName: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityPending: number;
}

export interface PartPurchaseOrderResponseDTO {
  poId: string;
  poNumber: string;
  orderStatus: PartPurchaseOrderStatus;
  expectedDeliveryDate?: string;
  createdBy?: string;
  createdAt: string;
  totalItems: number;
  totalQuantityOrdered: number;
  totalQuantityReceived: number;
  items: PartPurchaseOrderItemResponseDTO[];
}

export interface PartPurchaseOrderReceiveItemRequestDTO {
  poItemId?: number;
  partId?: string;
  partNumber?: string;
  quantity: number;
  unitCost: number;
  warehouseLocation?: string;
}

export interface PartPurchaseOrderReceiveRequestDTO {
  requestId?: string;
  referenceNumber?: string;
  performedBy?: string;
  notes?: string;
  items: PartPurchaseOrderReceiveItemRequestDTO[];
}

export interface PartPurchaseOrderReceiveItemResponseDTO {
  poItemId: number;
  partId: string;
  partNumber: string;
  partName: string;
  quantityReceivedThisTime: number;
  totalQuantityReceived: number;
  quantityOrdered: number;
  remainingQuantity: number;
  previousQuantityOnHand: number;
  newQuantityOnHand: number;
  quantityAvailable: number;
  previousUnitCost: number;
  newUnitCost: number;
  warehouseLocation?: string;
  stockTransactionId?: string;
}

export interface PartPurchaseOrderReceiveResponseDTO {
  poId: string;
  poNumber: string;
  orderStatus: PartPurchaseOrderStatus;
  receivedAt: string;
  referenceNumber?: string;
  notes?: string;
  performedBy?: string;
  fullyReceived: boolean;
  totalQuantityReceivedThisTime: number;
  items: PartPurchaseOrderReceiveItemResponseDTO[];
}

export interface PartPurchaseOrderQueryParams {
  status?: PartPurchaseOrderStatus;
  page?: number;
  size?: number;
  sort?: string;
}

// ==========================================
// 5. Backorder & Auto-Hold Types
// ==========================================

export interface PartBackorderItemRequestDTO {
  partNumber: string;
  quantity: number;
  targetPartRequestId?: string;
}

export interface PartBackorderCreateRequestDTO {
  items: PartBackorderItemRequestDTO[];
  requestId?: string;
  createdBy?: string;
  expectedDeliveryDate?: string;
  notes?: string;
}

export interface PartBackorderItemResponseDTO {
  poItemId: number;
  partId: string;
  partNumber: string;
  partName: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityPending: number;
  targetJobCardId?: string;
  targetPartRequestId?: string;
}

export interface PartBackorderResponseDTO {
  poId: string;
  poNumber: string;
  orderStatus: PartPurchaseOrderStatus;
  expectedDeliveryDate?: string;
  createdBy?: string;
  createdAt: string;
  targetJobCardId?: string;
  totalItems: number;
  totalQuantityOrdered: number;
  totalQuantityReceived: number;
  items: PartBackorderItemResponseDTO[];
}

export interface PartBackorderReceiveItemRequestDTO {
  poItemId?: number;
  partId?: string;
  partNumber?: string;
  quantity: number;
  unitCost: number;
  warehouseLocation?: string;
}

export interface PartBackorderReceiveRequestDTO {
  requestId?: string;
  referenceNumber?: string;
  notes?: string;
  performedBy?: string;
  items: PartBackorderReceiveItemRequestDTO[];
}

export interface PartBackorderReceiveItemResponseDTO {
  poItemId: number;
  partId: string;
  partNumber: string;
  partName: string;
  quantityReceivedThisTime: number;
  totalQuantityReceived: number;
  quantityOrdered: number;
  remainingQuantity: number;
  previousQuantityOnHand: number;
  newQuantityOnHand: number;
  quantityAvailable: number;
  previousUnitCost: number;
  newUnitCost: number;
  warehouseLocation?: string;
  stockTransactionId?: string;
}

export interface PartBackorderReceiveResponseDTO {
  poId: string;
  poNumber: string;
  orderStatus: PartPurchaseOrderStatus;
  targetJobCardId?: string;
  receivedAt: string;
  referenceNumber?: string;
  notes?: string;
  performedBy?: string;
  fullyReceived: boolean;
  totalQuantityReceivedThisTime: number;
  items: PartBackorderReceiveItemResponseDTO[];
}

// ==========================================
// 6. Part Substitutes Types
// ==========================================

export interface PartSubstituteCreateRequestDTO {
  substitutePartId: string;
  notes?: string;
  bidirectional?: boolean;
}

export interface PartSubstituteUpdateRequestDTO {
  notes?: string;
}

export interface PartSubstituteResponseDTO {
  partId: string;
  partNumber: string;
  substitutePartId: string;
  substitutePartNumber: string;
  notes?: string;
  bidirectional: boolean;
}

export interface PartSubstituteItemResponseDTO {
  substitutePartId: string;
  substitutePartNumber: string;
  substitutePartName: string;
  unit: string;
  retailPrice: number;
  warrantyMonths?: number;
  warehouseLocation: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  stockStatus: StockStatus;
  commercialStatus: string;
  notes?: string;
}

// ==========================================
// 7. POS Counter Sales Types
// ==========================================

export interface CounterSaleItemRequestDTO {
  partId: string;
  quantity: number;
  expectedUnitPrice?: number;
  unitPrice?: number;
}

export interface CounterSalePreviewRequestDTO {
  items: CounterSaleItemRequestDTO[];
}

export interface CounterSalePreviewItemResponseDTO {
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  quantityRequested: number;
  quantityAvailable: number;
  unitPrice: number;
  totalPrice: number;
  available: boolean;
  shortageQuantity: number;
}

export interface CounterSalePreviewResponseDTO {
  totalAmount: number;
  allAvailable: boolean;
  items: CounterSalePreviewItemResponseDTO[];
}

export interface CreateCounterSaleRequestDTO {
  requestId?: string;
  customerId?: string;
  warehouseStaffId: string;
  items: CounterSaleItemRequestDTO[];
}

export interface CounterSaleItemResponseDTO {
  itemId: string;
  partId: string;
  partNumber: string;
  partName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface CounterSaleResponseDTO {
  saleId: string;
  saleNumber: string;
  requestId?: string;
  customerId?: string;
  warehouseStaffId: string;
  totalAmount: number;
  createdAt: string;
  items: CounterSaleItemResponseDTO[];
}

export interface CounterSaleSummaryResponseDTO {
  saleId: string;
  saleNumber: string;
  customerId?: string;
  warehouseStaffId: string;
  totalAmount: number;
  totalItemCount: number;
  createdAt: string;
}

export interface CounterSaleQueryParams {
  warehouseStaffId?: string;
  customerId?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  page?: number;
  size?: number;
  sort?: string;
  sortBy?: string;
  sortDirection?: string;
}

// ==========================================
// 8. Health & Miscellaneous
// ==========================================

export interface PartsHealthDTO {
  status: string;
  service?: string;
  database?: string;
  timestamp?: string;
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
