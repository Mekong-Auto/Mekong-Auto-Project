/** Public entry point for the Parts feature owned by FE 3. */
export * from './services/parts-api';
export * from './schemas/parts-schemas';
export { StockInboundModal } from './components/StockInboundModal';
export { JobCardOutboundTab } from './components/JobCardOutboundTab';
export { PurchaseOrdersTab } from './components/PurchaseOrdersTab';
export { BackordersTab } from './components/BackordersTab';
export { PartSubstitutesTab } from './components/PartSubstitutesTab';
export { CounterSalesTab } from './components/CounterSalesTab';
export { CustomerPartOrdersTab } from './components/CustomerPartOrdersTab';
export { ReorderSuggestionsTab } from './components/ReorderSuggestionsTab';
export { PartVehicleCategoryFilters } from './components/PartVehicleCategoryFilters';
export * from './utils/part-filters';
export * from './utils/uuid';
export * from './utils/parts-permissions';
export * from './services/parts-assistant-api';
export {
  PARTS_ASSISTANT_ALLOWED_ROLES,
  canUsePartsAssistant,
  canUsePartsInventoryTools,
} from './hooks/use-parts-assistant';
export { PartsAssistantDrawer } from './components/PartsAssistantDrawer';
