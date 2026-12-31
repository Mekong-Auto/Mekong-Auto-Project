import type { SalesContract } from '../services/contracts';
import { selectEffectiveAccessory, type PreDeliveryAccessoryResponse } from '../services/pre-delivery-accessories';
import type { HandoverStatus } from '../services/vehicle-handovers';
import type { VinInventoryItem } from '../services/vin-reservations';

export function getHandoverContractGates(
  contract: SalesContract,
  status?: HandoverStatus,
  vehicle?: VinInventoryItem,
) {
  return {
    hasVerifiedSignature: contract.signedAt != null,
    isFullyPaid: contract.contractStatus === 'FULLY_PAID'
      && Number(contract.paidAmount) >= Number(contract.totalPrice),
    pdiPassed: status === 'COMPLETED'
      || (vehicle ? vehicle.pdiStatus === 'PASSED' : contract.pdiPassedSnapshot),
  };
}

export function isHandoverContractEligible(contract: SalesContract): boolean {
  const { hasVerifiedSignature, isFullyPaid } = getHandoverContractGates(contract);
  return hasVerifiedSignature && isFullyPaid;
}

export function getHandoverAccessoryGate(contract: SalesContract, requests?: PreDeliveryAccessoryResponse[]) {
  const obligation = requests ? selectEffectiveAccessory(requests) : undefined;
  const active = obligation?.active;
  const hasContractAccessory = contract.items?.some((item) => item.itemType === 'ACCESSORY') ?? false;
  return {
    active,
    hasContractAccessory,
    needsReview: hasContractAccessory || obligation?.hasCancelledOnly === true,
    ready: obligation !== undefined && (!active || active.handoverGateSatisfied === true),
  };
}
