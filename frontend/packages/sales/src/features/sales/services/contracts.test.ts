import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSalesApi: vi.fn(),
  postSalesApi: vi.fn(),
  patchSalesApi: vi.fn(),
  listQuotations: vi.fn(),
}));

vi.mock('./sales-api', () => ({
  getSalesApi: mocks.getSalesApi,
  postSalesApi: mocks.postSalesApi,
  patchSalesApi: mocks.patchSalesApi,
  SalesApiError: class SalesApiError extends Error {
    constructor(message: string, readonly status?: number, readonly code?: string) {
      super(message);
    }
  },
}));

vi.mock('./quotations', () => ({
  listQuotations: mocks.listQuotations,
}));

vi.mock('./leads', () => ({
  getLead: vi.fn(),
}));

import {
  approveContractReview,
  cancelVinReservation,
  contractErrorMessage,
  contractAmountFromQuotation,
  createVinReservation,
  extendVinReservation,
  listAllVinReservations,
  listContractCandidates,
  listContractReviewQueue,
  quotationDiscountBreakdown,
  requestContractChanges,
  requestContractChangesReview,
  verifyContractSignature,
} from './contracts';
import { SalesApiError } from './sales-api';
import type { QuotationResponse } from '../types';

function page<T>(items: T[]) {
  return { data: items, meta: { page: 1, pageSize: 100, total: items.length, totalPages: 1 } };
}

describe('contract workflow API validation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('rejects an unexpected queue or a workflow returned for the wrong contract', async () => {
    mocks.getSalesApi.mockResolvedValue({ data: [{ contractId: 'contract-1', workflowStatus: 'DRAFT' }] });
    await expect(listContractReviewQueue('token')).rejects.toThrow('hàng chờ hợp đồng không đúng cấu trúc');

    mocks.postSalesApi.mockResolvedValue({ data: { contractId: 'contract-2', status: 'APPROVED', events: [] } });
    await expect(approveContractReview('contract-1', 'token')).rejects.toThrow('tiến độ hợp đồng không đúng cấu trúc');
  });

  it('validates required notes and the backend length limit before sending requests', async () => {
    await expect(requestContractChangesReview('contract-1', '  ', 'token')).rejects.toMatchObject({
      code: 'CONTRACT_WORKFLOW_NOTE_REQUIRED',
    });
    await expect(requestContractChanges('contract-1', 'x'.repeat(1001), 'token')).rejects.toThrow('Ghi chú tối đa 1000 ký tự.');
    expect(mocks.postSalesApi).not.toHaveBeenCalled();
  });

  it('translates storage errors without discarding the original API error code', async () => {
    const error = new SalesApiError('storage error', 503, 'CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE');
    mocks.postSalesApi.mockRejectedValue(error);
    await expect(verifyContractSignature('contract-1', 'token')).rejects.toBe(error);
    expect(contractErrorMessage(error)).toBe('Kho tài liệu chưa sẵn sàng hoặc không truy cập được.');
  });
});

describe('contract creation eligibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('only offers unexpired active VIN holds tied to approved unexpired quotes and no existing contract', async () => {
    const now = Date.now();
    const reservation = (id: string, quotationId: string, status = 'PENDING_DEPOSIT', expiresIn = 60_000) => ({
      id,
      vin: `VIN-${id}`,
      leadId: `lead-${quotationId}`,
      quotationId,
      salesStaffId: 'staff-1',
      depositId: null,
      status,
      expiresAt: new Date(now + expiresIn).toISOString(),
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    });
    const quotation = (id: string, approvalStatus: string, validUntil: string | null) => ({
      id,
      leadId: `lead-${id}`,
      salesStaffId: 'staff-1',
      variantId: 7,
      basePrice: 1_000_000,
      discountAmount: 0,
      registrationFeeEstimated: 0,
      insuranceEstimated: 0,
      totalAmount: 1_000_000,
      requiresManagerApproval: false,
      approvalStatus,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      quotationCode: `Q-${id}`,
      versionNo: 1,
      accessoriesAmount: 0,
      validUntil,
      approvedByManagerId: null,
      approvedAt: null,
      rejectionReason: null,
    });

    const eligibleReservation = reservation('eligible', 'approved');
    const eligibleLockedReservation = reservation('eligible-locked', 'approved', 'LOCKED');
    const usedReservation = reservation('used', 'approved-used', 'LOCKED');
    const expiredReservation = reservation('expired', 'approved', 'LOCKED', -1);
    const expiredPendingReservation = reservation('expired-pending', 'approved', 'PENDING_DEPOSIT', -1);
    const pendingQuoteReservation = reservation('pending-quote', 'pending');
    const expiredQuoteReservation = reservation('expired-quote', 'expired-quote');
    mocks.getSalesApi.mockImplementation((path: string, _token: string, params?: URLSearchParams) => {
      if (path === 'contracts') {
        return Promise.resolve(page([
          {
            id: 'existing-contract',
            contractNumber: 'HD-OLD',
            quotationId: 'approved-used',
            reservationId: usedReservation.id,
            leadId: usedReservation.leadId,
            customerId: 'customer-1',
            customer: null,
            salesStaffId: 'staff-1',
            vin: usedReservation.vin,
            totalPrice: 1_000_000,
            paidAmount: 0,
            contractStatus: 'DRAFT',
            paymentMethodExpected: 'BANK_TRANSFER',
            signedAt: null,
            pdiPassedSnapshot: false,
            createdAt: new Date(now).toISOString(),
            updatedAt: new Date(now).toISOString(),
          },
        ]));
      }

      const status = params?.get('status');
      const reservations = status === 'PENDING_DEPOSIT'
        ? [eligibleReservation, pendingQuoteReservation, expiredQuoteReservation, expiredPendingReservation]
        : [eligibleLockedReservation, usedReservation, expiredReservation];
      return Promise.resolve(page(reservations));
    });
    mocks.listQuotations.mockResolvedValue({
      items: [
        quotation('approved', 'APPROVED', new Date(now + 60_000).toISOString()),
        quotation('approved-used', 'APPROVED', null),
        quotation('pending', 'PENDING', null),
        quotation('expired-quote', 'APPROVED', new Date(now - 60_000).toISOString()),
      ],
      meta: { page: 1, pageSize: 100, total: 4, totalPages: 1 },
    });

    const result = await listContractCandidates('access-token');

    expect(result.map(({ reservation, quotation }) => [reservation.id, quotation.quotationCode])).toEqual([
      [eligibleReservation.id, 'Q-approved'],
      [eligibleLockedReservation.id, 'Q-approved'],
    ]);
    expect(mocks.getSalesApi).toHaveBeenCalledWith(
      'vin-reservations',
      'access-token',
      expect.objectContaining({ get: expect.any(Function) }),
    );
  });

  it('lists VIN reservations and creates, extends, and cancels holds through Sales API', async () => {
    const reservation = {
      id: 'reservation-1',
      vin: 'VIN123',
      leadId: 'lead-1',
      quotationId: 'quote-1',
      salesStaffId: 'staff-1',
      depositId: null,
      status: 'PENDING_DEPOSIT',
      expiresAt: '2026-12-12T00:00:00Z',
      createdAt: '2026-12-10T00:00:00Z',
      updatedAt: '2026-12-10T00:00:00Z',
    };
    mocks.getSalesApi.mockResolvedValue(page([reservation]));
    mocks.postSalesApi.mockResolvedValue({ data: reservation });

    await expect(listAllVinReservations('access-token', { status: 'PENDING_DEPOSIT', expired: false }))
      .resolves.toEqual([reservation]);
    expect(mocks.getSalesApi).toHaveBeenCalledWith(
      'vin-reservations',
      'access-token',
      expect.objectContaining({ get: expect.any(Function) }),
    );

    const cashierContext = { customerName: 'Nguyễn Văn An', customerPhone: null, leadCode: 'LEAD-01', quotationCode: 'BG-01' };
    mocks.getSalesApi.mockResolvedValueOnce(page([{ ...reservation, cashierContext }, { ...reservation, cashierContext: null }]));
    await expect(listAllVinReservations('access-token')).resolves.toEqual([
      { ...reservation, cashierContext }, { ...reservation, cashierContext: null },
    ]);
    mocks.getSalesApi.mockResolvedValueOnce(page([{ ...reservation, cashierContext: { ...cashierContext, customerPhone: 901 } }]));
    await expect(listAllVinReservations('access-token')).rejects.toThrow(/không đúng cấu trúc/);

    await expect(createVinReservation({
      leadId: 'lead-1',
      quotationId: 'quote-1',
      vin: 'VIN123',
      holdType: 'STOCK_HOLD',
    }, 'access-token')).resolves.toEqual(reservation);
    expect(mocks.postSalesApi).toHaveBeenLastCalledWith('vin-reservations', 'access-token', {
      leadId: 'lead-1',
      quotationId: 'quote-1',
      vin: 'VIN123',
      holdType: 'STOCK_HOLD',
    });

    await extendVinReservation('reservation-1', 60, 'access-token');
    expect(mocks.postSalesApi).toHaveBeenLastCalledWith(
      'vin-reservations/reservation-1/extend',
      'access-token',
      { minutes: 60 },
    );

    await cancelVinReservation('reservation-1', 'access-token', 'Khách đổi lựa chọn');
    expect(mocks.postSalesApi).toHaveBeenLastCalledWith(
      'vin-reservations/reservation-1/cancel',
      'access-token',
      { reason: 'Khách đổi lựa chọn' },
    );
  });

  it('calculates contract value without registration fees and separates approved discounts', () => {
    const quotation: QuotationResponse = {
      id: 'quotation-1',
      leadId: 'lead-1',
      salesStaffId: 'staff-1',
      variantId: 7,
      basePrice: '850000000',
      accessoriesAmount: '15000000',
      discountAmount: '15000000',
      promotionDiscountAmount: '5000000',
      insuranceEstimated: '2000000',
      registrationFeeEstimated: '35000000',
      totalAmount: '887000000',
      requiresManagerApproval: false,
      approvalStatus: 'APPROVED',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      quotationCode: 'Q-1',
      versionNo: 1,
      validUntil: null,
      approvedByManagerId: null,
      approvedAt: null,
      rejectionReason: null,
    };

    expect(quotationDiscountBreakdown(quotation)).toEqual({
      approvedDiscount: 10_000_000,
      promotionDiscount: 5_000_000,
    });
    expect(contractAmountFromQuotation(quotation)).toBe(852_000_000);
  });
});
