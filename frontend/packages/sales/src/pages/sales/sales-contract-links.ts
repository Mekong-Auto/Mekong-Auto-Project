import type { VinReservationResponse } from '../../features/sales/services/vin-reservations';
import type { QuotationResponse } from '../../features/sales/types';

export function isCurrentApprovedQuotation(quote: Pick<QuotationResponse, 'approvalStatus' | 'validUntil'>, now: number): boolean {
  return quote.approvalStatus === 'APPROVED' && (!quote.validUntil || Date.parse(quote.validUntil) > now);
}

export function isLockedReservation(hold: Pick<VinReservationResponse, 'status' | 'expiresAt'>, now: number): boolean {
  return hold.status === 'LOCKED' && Date.parse(hold.expiresAt) > now;
}

export function newContractPath(salesBasePath: string, hold: Pick<VinReservationResponse, 'id' | 'quotationId'>): string {
  const params = new URLSearchParams({ reservationId: hold.id });
  if (hold.quotationId) params.set('quotationId', hold.quotationId);
  return `${salesBasePath}/contracts/new?${params}`;
}
