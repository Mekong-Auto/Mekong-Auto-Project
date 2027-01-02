import {
  getSalesApi,
  getSalesApiFile,
  patchSalesApi,
  postMultipartSalesApi,
  postSalesApi,
  SalesApiError,
} from './sales-api';
import { getLead } from './leads';
import { listQuotations } from './quotations';
import type { LeadResponse, PaginationMeta, QuotationResponse } from '../types';
import type { ContractPrintSupplement } from '../lib/contract-print-draft';

export type SalesContractStatus = 'DRAFT' | 'DEPOSITED' | 'DISBURSED' | 'FULLY_PAID' | 'CANCELLED';
export type SalesContractPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'FINANCING' | 'OTHER';
export type VinReservationStatus = 'PENDING_DEPOSIT' | 'LOCKED' | 'EXPIRED' | 'CANCELLED' | 'CONVERTED_CONTRACT';
export type ContractWorkflowStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'PENDING_SIGNATURE_VERIFICATION'
  | 'VERIFIED';
export type ContractWorkflowAction =
  | 'CONTRACT_CREATED'
  | 'SUBMITTED_FOR_REVIEW'
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'SIGNED_DOCUMENT_UPLOADED'
  | 'DOCUMENT_RESUBMISSION_REQUESTED'
  | 'SIGNATURE_VERIFIED'
  | 'CONTRACT_CANCELLED';
export type ContractSignedDocumentStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface ContractWorkflowEvent {
  id: string;
  action: ContractWorkflowAction;
  previousStatus: ContractWorkflowStatus;
  nextStatus: ContractWorkflowStatus;
  actorId: string;
  note: string | null;
  createdAt: string;
}

export interface ContractSignedDocument {
  id: string;
  contentType: 'application/pdf' | 'image/jpeg' | 'image/png';
  sizeBytes: number;
  status: ContractSignedDocumentStatus;
  uploadedAt: string;
  verifiedAt: string | null;
  verificationNote: string | null;
}

export interface ContractWorkflow {
  contractId: string;
  status: ContractWorkflowStatus;
  events: ContractWorkflowEvent[];
  latestSignedDocument: ContractSignedDocument | null;
}

export interface ContractReviewQueueItem {
  contractId: string;
  contractNumber: string;
  vin: string;
  customerId: string;
  customerName: string;
  salesStaffId: string;
  totalPrice: number | string;
  paymentStatus: SalesContractStatus;
  workflowStatus: 'PENDING_REVIEW' | 'PENDING_SIGNATURE_VERIFICATION';
  createdAt: string;
  latestSignedDocument: ContractSignedDocument | null;
}

export const CONTRACT_WORKFLOW_NOTE_MAX_LENGTH = 1000;
export const CONTRACT_CANCELLATION_REASON_MAX_LENGTH = 500;

export interface SalesContractItem {
  id: string;
  itemType: string;
  itemName: string;
  quantity: number;
  unitPrice: number | string;
  discountAmount: number | string;
  lineTotal: number | string;
  promotionId: string | null;
}

export interface SalesContract {
  id: string;
  contractNumber: string;
  quotationId: string | null;
  reservationId: string | null;
  leadId: string;
  customerId: string;
  customer: { id: string; fullName: string; phone: string } | null;
  salesStaffId: string;
  vin: string;
  totalPrice: number | string;
  paidAmount: number | string;
  contractStatus: SalesContractStatus;
  paymentMethodExpected: SalesContractPaymentMethod;
  signedAt: string | null;
  pdiPassedSnapshot: boolean;
  items?: SalesContractItem[] | null;
  printSupplement?: ContractPrintSupplement | null;
  createdAt: string;
  updatedAt: string;
}

export interface VinReservation {
  id: string;
  vin: string;
  leadId: string;
  quotationId: string | null;
  salesStaffId: string;
  depositId: string | null;
  status: VinReservationStatus;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  cashierContext?: {
    customerName: string | null;
    customerPhone: string | null;
    leadCode: string | null;
    quotationCode: string | null;
  } | null;
}

interface CancelContractResult {
  contract: SalesContract;
  reservationStatus: VinReservationStatus | null;
}

export interface VinReservationFilters {
  status?: VinReservationStatus;
  expired?: boolean;
}

export interface CreateVinReservationRequest {
  leadId: string;
  quotationId: string;
  vin: string;
  holdType: 'STOCK_HOLD' | 'PRE_ORDER_INCOMING';
}

export interface ContractCandidate {
  reservation: VinReservation;
  quotation: QuotationResponse;
}

export function contractAmountFromQuotation(quotation: QuotationResponse): number {
  return (toMinorUnits(quotation.basePrice) - toMinorUnits(quotation.discountAmount)
    + toMinorUnits(quotation.accessoriesAmount) + toMinorUnits(quotation.insuranceEstimated)) / 100;
}

function toMinorUnits(value: number | string) {
  return Math.round(Number(value) * 100);
}

export function contractBalance(contract: Pick<SalesContract, 'totalPrice' | 'paidAmount'>): number {
  return Math.max(0, toMinorUnits(contract.totalPrice) - toMinorUnits(contract.paidAmount)) / 100;
}

export function quotationDiscountBreakdown(quotation: QuotationResponse): {
  approvedDiscount: number;
  promotionDiscount: number;
} {
  const promotionDiscount = Math.min(
    Number(quotation.discountAmount),
    Math.max(0, Number(quotation.promotionDiscountAmount ?? 0)),
  );
  return {
    approvedDiscount: Number(quotation.discountAmount) - promotionDiscount,
    promotionDiscount,
  };
}

export async function getContractWorkflow(contractId: string, accessToken: string, signal?: AbortSignal): Promise<ContractWorkflow> {
  const payload = await getSalesApi<ContractWorkflow>(
    `contracts/${encodeURIComponent(contractId)}/workflow`,
    accessToken,
    undefined,
    signal,
  );
  return payload.data;
}

export async function submitContractForReview(contractId: string, accessToken: string): Promise<ContractWorkflow> {
  const payload = await postSalesApi<ContractWorkflow>(
    `contracts/${encodeURIComponent(contractId)}/workflow/submit`,
    accessToken,
    {},
  );
  return payload.data;
}

function isSignedDocument(value: unknown): value is ContractSignedDocument {
  if (!value || typeof value !== 'object') return false;
  const document = value as Record<string, unknown>;
  return typeof document.id === 'string'
    && ['application/pdf', 'image/jpeg', 'image/png'].includes(String(document.contentType))
    && Number.isSafeInteger(document.sizeBytes) && Number(document.sizeBytes) > 0
    && ['PENDING', 'VERIFIED', 'REJECTED'].includes(String(document.status))
    && typeof document.uploadedAt === 'string'
    && (document.verifiedAt == null || typeof document.verifiedAt === 'string')
    && (document.verificationNote == null || typeof document.verificationNote === 'string');
}

function isReviewQueueItem(value: unknown): value is ContractReviewQueueItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.contractId === 'string' && typeof item.contractNumber === 'string'
    && typeof item.vin === 'string' && typeof item.customerId === 'string'
    && typeof item.customerName === 'string' && typeof item.salesStaffId === 'string'
    && isAmount(item.totalPrice)
    && ['DRAFT', 'DEPOSITED', 'DISBURSED', 'FULLY_PAID', 'CANCELLED'].includes(String(item.paymentStatus))
    && (item.workflowStatus === 'PENDING_REVIEW' || item.workflowStatus === 'PENDING_SIGNATURE_VERIFICATION')
    && typeof item.createdAt === 'string'
    && (item.latestSignedDocument == null || isSignedDocument(item.latestSignedDocument));
}

export async function listContractReviewQueue(accessToken: string, signal?: AbortSignal): Promise<ContractReviewQueueItem[]> {
  const { data } = await getSalesApi<unknown>('contracts/review-queue', accessToken, undefined, signal);
  if (!Array.isArray(data) || !data.every(isReviewQueueItem)) {
    throw new SalesApiError('Sales API trả về hàng chờ hợp đồng không đúng cấu trúc mong đợi.');
  }
  return data;
}

function validateReviewNote(note?: string, required = false): string | null {
  const trimmed = note?.trim() || null;
  if (required && !trimmed) {
    throw new SalesApiError('Cần nhập lý do cho thao tác này.', 400, 'CONTRACT_WORKFLOW_NOTE_REQUIRED');
  }
  if (trimmed && trimmed.length > CONTRACT_WORKFLOW_NOTE_MAX_LENGTH) {
    throw new SalesApiError(`Ghi chú tối đa ${CONTRACT_WORKFLOW_NOTE_MAX_LENGTH} ký tự.`);
  }
  return trimmed;
}

async function postContractWorkflowDecision(
  contractId: string,
  accessToken: string,
  action: 'review' | 'verify' | 'signature-resubmission',
  expectedStatus: ContractWorkflowStatus,
  body?: unknown,
): Promise<ContractWorkflow> {
  const { data } = await postSalesApi<ContractWorkflow>(
    `contracts/${encodeURIComponent(contractId)}/workflow/${action}`,
    accessToken,
    body,
  );
  if (data?.contractId !== contractId || data.status !== expectedStatus || !Array.isArray(data.events)
    || (data.latestSignedDocument != null && !isSignedDocument(data.latestSignedDocument))) {
    throw new SalesApiError('Sales API trả về tiến độ hợp đồng không đúng cấu trúc mong đợi. Hãy tải lại để kiểm tra.');
  }
  return data;
}

export async function approveContractReview(contractId: string, accessToken: string, note?: string): Promise<ContractWorkflow> {
  return postContractWorkflowDecision(contractId, accessToken, 'review', 'APPROVED', {
    decision: 'APPROVE', note: validateReviewNote(note),
  });
}

export async function requestContractChangesReview(contractId: string, note: string, accessToken: string): Promise<ContractWorkflow> {
  return postContractWorkflowDecision(contractId, accessToken, 'review', 'CHANGES_REQUESTED', {
    decision: 'REQUEST_CHANGES', note: validateReviewNote(note, true),
  });
}

export async function verifyContractSignature(contractId: string, accessToken: string): Promise<ContractWorkflow> {
  return postContractWorkflowDecision(contractId, accessToken, 'verify', 'VERIFIED');
}

export async function uploadSignedContractDocument(
  contractId: string,
  file: File,
  accessToken: string,
): Promise<ContractWorkflow> {
  const body = new FormData();
  body.append('file', file);
  const payload = await postMultipartSalesApi<ContractWorkflow>(
    `contracts/${encodeURIComponent(contractId)}/workflow/signed-document`,
    accessToken,
    new URLSearchParams(),
    body,
  );
  return payload.data;
}

export async function requestContractChanges(
  contractId: string,
  note: string,
  accessToken: string,
): Promise<ContractWorkflow> {
  return postContractWorkflowDecision(contractId, accessToken, 'signature-resubmission', 'APPROVED', {
    note: validateReviewNote(note, true),
  });
}

export async function downloadSignedContractDocument(
  contractId: string,
  documentId: string,
  accessToken: string,
): Promise<Blob> {
  return getSalesApiFile(
    `contracts/${encodeURIComponent(contractId)}/workflow/documents/${encodeURIComponent(documentId)}`,
    accessToken,
    'application/pdf,image/jpeg,image/png',
    ['application/pdf', 'image/jpeg', 'image/png'],
  );
}

interface PageResult<T> {
  items: T[];
  meta: PaginationMeta;
}

function isAmount(value: unknown): value is number | string {
  return (typeof value === 'number' || typeof value === 'string') && Number.isFinite(Number(value));
}

function isContract(value: unknown): value is SalesContract {
  if (!value || typeof value !== 'object') return false;
  const contract = value as Record<string, unknown>;
  return (
    typeof contract.id === 'string' &&
    typeof contract.contractNumber === 'string' &&
    typeof contract.leadId === 'string' &&
    typeof contract.customerId === 'string' &&
    typeof contract.salesStaffId === 'string' &&
    typeof contract.vin === 'string' &&
    isAmount(contract.totalPrice) &&
    isAmount(contract.paidAmount) &&
    ['DRAFT', 'DEPOSITED', 'DISBURSED', 'FULLY_PAID', 'CANCELLED'].includes(String(contract.contractStatus)) &&
    ['CASH', 'BANK_TRANSFER', 'FINANCING', 'OTHER'].includes(String(contract.paymentMethodExpected)) &&
    typeof contract.createdAt === 'string' &&
    typeof contract.updatedAt === 'string'
  );
}

function isReservation(value: unknown): value is VinReservation {
  if (!value || typeof value !== 'object') return false;
  const reservation = value as Record<string, unknown>;
  const context = reservation.cashierContext;
  return (
    typeof reservation.id === 'string' &&
    typeof reservation.vin === 'string' &&
    typeof reservation.leadId === 'string' &&
    typeof reservation.salesStaffId === 'string' &&
    ['PENDING_DEPOSIT', 'LOCKED', 'EXPIRED', 'CANCELLED', 'CONVERTED_CONTRACT'].includes(
      String(reservation.status),
    ) &&
    typeof reservation.expiresAt === 'string' &&
    (context == null || (typeof context === 'object' &&
      ['customerName', 'customerPhone', 'leadCode', 'quotationCode'].every((key) => {
        const field = (context as Record<string, unknown>)[key];
        return field === null || typeof field === 'string';
      })))
  );
}

function validatePage<T>(
  data: unknown,
  meta: PaginationMeta | null,
  isItem: (item: unknown) => item is T,
  entityLabel: string,
): PageResult<T> {
  if (!Array.isArray(data) || data.some((item) => !isItem(item)) || !meta) {
    throw new SalesApiError(`Sales API trả về danh sách ${entityLabel} không đúng cấu trúc mong đợi.`);
  }
  return { items: data, meta };
}

async function listContractPage(accessToken: string, page: number, signal?: AbortSignal): Promise<PageResult<SalesContract>> {
  const params = new URLSearchParams({ page: String(page), pageSize: '100', sort: 'createdAt,desc' });
  const payload = await getSalesApi<SalesContract[]>('contracts', accessToken, params, signal);
  return validatePage(payload.data, payload.meta, isContract, 'hợp đồng');
}

export async function listAllContracts(accessToken: string, signal?: AbortSignal): Promise<SalesContract[]> {
  const firstPage = await listContractPage(accessToken, 1, signal);
  if (firstPage.meta.totalPages <= 1) return firstPage.items;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listContractPage(accessToken, index + 2, signal),
    ),
  );
  return [...firstPage.items, ...otherPages.flatMap((page) => page.items)];
}

export async function listReadableContractReviews(accessToken: string, signal?: AbortSignal): Promise<ContractReviewQueueItem[]> {
  // The approval queue is reserved for Sales Managers. Directors can read individual workflows.
  const contracts = (await listAllContracts(accessToken, signal))
    .filter((contract) => contract.contractStatus !== 'CANCELLED');
  const pending: ContractReviewQueueItem[] = [];
  const batchSize = 12;
  for (let start = 0; start < contracts.length; start += batchSize) {
    signal?.throwIfAborted();
    const entries = await Promise.all(contracts.slice(start, start + batchSize).map(async (contract) => ({
      contract,
      workflow: await getContractWorkflow(contract.id, accessToken, signal),
    })));
    for (const { contract, workflow } of entries) {
      if (workflow.status !== 'PENDING_REVIEW' && workflow.status !== 'PENDING_SIGNATURE_VERIFICATION') continue;
      pending.push({
        contractId: contract.id,
        contractNumber: contract.contractNumber,
        vin: contract.vin,
        customerId: contract.customerId,
        customerName: contract.customer?.fullName ?? 'Chưa có tên khách hàng',
        salesStaffId: contract.salesStaffId,
        totalPrice: contract.totalPrice,
        paymentStatus: contract.contractStatus,
        workflowStatus: workflow.status,
        createdAt: contract.createdAt,
        latestSignedDocument: workflow.latestSignedDocument,
      });
    }
  }
  return pending;
}

async function listReservationPage(
  accessToken: string,
  page: number,
  filters: VinReservationFilters = {},
): Promise<PageResult<VinReservation>> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: '100',
    sort: 'expiresAt,asc',
  });
  if (filters.status) params.set('status', filters.status);
  if (filters.expired !== undefined) params.set('expired', String(filters.expired));
  const payload = await getSalesApi<VinReservation[]>('vin-reservations', accessToken, params);
  return validatePage(payload.data, payload.meta, isReservation, 'giữ VIN');
}

export async function listAllVinReservations(
  accessToken: string,
  filters: VinReservationFilters = {},
): Promise<VinReservation[]> {
  const firstPage = await listReservationPage(accessToken, 1, filters);
  if (firstPage.meta.totalPages <= 1) return firstPage.items;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listReservationPage(accessToken, index + 2, filters),
    ),
  );
  return [...firstPage.items, ...otherPages.flatMap((page) => page.items)];
}

export async function createVinReservation(
  request: CreateVinReservationRequest,
  accessToken: string,
): Promise<VinReservation> {
  const payload = await postSalesApi<VinReservation>('vin-reservations', accessToken, request);
  if (!isReservation(payload.data)) {
    throw new SalesApiError('Sales API trả về thông tin giữ VIN vừa tạo không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function extendVinReservation(
  reservationId: string,
  minutes: number,
  accessToken: string,
): Promise<VinReservation> {
  const payload = await postSalesApi<VinReservation>(
    `vin-reservations/${encodeURIComponent(reservationId)}/extend`,
    accessToken,
    { minutes },
  );
  if (!isReservation(payload.data)) {
    throw new SalesApiError('Sales API trả về thông tin gia hạn giữ VIN không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function cancelVinReservation(
  reservationId: string,
  accessToken: string,
  reason?: string,
): Promise<VinReservation> {
  const payload = await postSalesApi<VinReservation>(
    `vin-reservations/${encodeURIComponent(reservationId)}/cancel`,
    accessToken,
    reason ? { reason } : {},
  );
  if (!isReservation(payload.data)) {
    throw new SalesApiError('Sales API trả về thông tin hủy giữ VIN không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export function isContractDraftReservation(
  reservation: Pick<VinReservation, 'status' | 'expiresAt'>,
  now: number,
): boolean {
  return (reservation.status === 'PENDING_DEPOSIT' || reservation.status === 'LOCKED')
    && Date.parse(reservation.expiresAt) > now;
}

export async function listContractCandidates(accessToken: string): Promise<ContractCandidate[]> {
  const [pendingDeposit, locked, quotations, contracts] = await Promise.all([
    listAllVinReservations(accessToken, { status: 'PENDING_DEPOSIT', expired: false }),
    listAllVinReservations(accessToken, { status: 'LOCKED', expired: false }),
    listQuotations(accessToken),
    listAllContracts(accessToken),
  ]);
  const now = Date.now();
  const approvedQuotes = new Map(
    quotations.items
      .filter(
        (quotation) =>
          quotation.approvalStatus === 'APPROVED' &&
          (!quotation.validUntil || new Date(quotation.validUntil).getTime() > now),
      )
      .map((quotation) => [quotation.id, quotation]),
  );
  const reservationsWithContracts = new Set(
    contracts.map((contract) => contract.reservationId).filter((id): id is string => Boolean(id)),
  );

  return [...pendingDeposit, ...locked]
    .filter(
      (reservation) =>
        isContractDraftReservation(reservation, now) &&
        reservation.quotationId !== null &&
        !reservationsWithContracts.has(reservation.id),
    )
    .flatMap((reservation) => {
      const quotation = approvedQuotes.get(reservation.quotationId!);
      return quotation && quotation.leadId === reservation.leadId ? [{ reservation, quotation }] : [];
    })
    .sort(
      (left, right) =>
        new Date(left.reservation.expiresAt).getTime() - new Date(right.reservation.expiresAt).getTime(),
    );
}

export async function getContract(contractId: string, accessToken: string): Promise<SalesContract> {
  const payload = await getSalesApi<SalesContract>(
    `contracts/${encodeURIComponent(contractId)}`,
    accessToken,
  );
  if (!isContract(payload.data)) {
    throw new SalesApiError('Sales API trả về chi tiết hợp đồng không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function getVinReservation(reservationId: string, accessToken: string): Promise<VinReservation> {
  const payload = await getSalesApi<VinReservation>(
    `vin-reservations/${encodeURIComponent(reservationId)}`,
    accessToken,
  );
  if (!isReservation(payload.data)) {
    throw new SalesApiError('Sales API trả về thông tin giữ VIN không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function getContractLead(leadId: string, accessToken: string): Promise<LeadResponse> {
  return getLead(leadId, accessToken);
}

export async function createContract(
  request: { reservationId: string; paymentMethodExpected: SalesContractPaymentMethod; printSupplement?: ContractPrintSupplement },
  accessToken: string,
): Promise<SalesContract> {
  const payload = await postSalesApi<SalesContract>('contracts', accessToken, request);
  if (!isContract(payload.data)) {
    throw new SalesApiError('Sales API trả về hợp đồng vừa tạo không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function updateContractPrintSupplement(contractId: string, printSupplement: ContractPrintSupplement, accessToken: string): Promise<SalesContract> {
  const { data } = await patchSalesApi<SalesContract>(`contracts/${encodeURIComponent(contractId)}`, accessToken, { printSupplement });
  if (!isContract(data) || data.id !== contractId || !data.printSupplement) {
    throw new SalesApiError('Sales API trả về dữ liệu bổ sung hợp đồng không hợp lệ.');
  }
  return data;
}

export async function updateContractPaymentMethod(
  contractId: string,
  paymentMethodExpected: SalesContractPaymentMethod,
  accessToken: string,
): Promise<SalesContract> {
  const payload = await patchSalesApi<SalesContract>(
    `contracts/${encodeURIComponent(contractId)}`,
    accessToken,
    { paymentMethodExpected },
  );
  if (!isContract(payload.data)) {
    throw new SalesApiError('Sales API trả về hợp đồng đã cập nhật không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function signContract(contractId: string, accessToken: string): Promise<SalesContract> {
  const payload = await postSalesApi<SalesContract>(
    `contracts/${encodeURIComponent(contractId)}/sign`,
    accessToken,
    {},
  );
  if (!isContract(payload.data)) {
    throw new SalesApiError('Sales API trả về hợp đồng đã ký không đúng cấu trúc mong đợi.');
  }
  return payload.data;
}

export async function cancelContract(contractId: string, reason: string, accessToken: string): Promise<CancelContractResult> {
  const trimmed = reason.trim();
  if (!trimmed || trimmed.length > CONTRACT_CANCELLATION_REASON_MAX_LENGTH) {
    throw new SalesApiError('Nhập lý do hủy hợp đồng, tối đa 500 ký tự.');
  }
  const { data } = await postSalesApi<CancelContractResult>(`contracts/${encodeURIComponent(contractId)}/cancel`, accessToken, { reason: trimmed });
  if (!isContract(data?.contract) || data.contract.id !== contractId || data.contract.contractStatus !== 'CANCELLED'
      || (data.reservationStatus != null && !['LOCKED', 'CANCELLED', 'EXPIRED'].includes(data.reservationStatus))) {
    throw new SalesApiError('Sales API trả về kết quả hủy hợp đồng không hợp lệ. Hãy tải lại hợp đồng để kiểm tra.');
  }
  return data;
}

export function contractErrorMessage(error: unknown): string {
  if (!(error instanceof SalesApiError)) {
    return error instanceof Error ? error.message : 'Không thể hoàn tất thao tác hợp đồng.';
  }

  const messages: Record<string, string> = {
    CONTRACT_VIN_ALREADY_USED: 'VIN này đã được gắn với một hợp đồng khác.',
    CONTRACT_ALREADY_EXISTS_FOR_RESERVATION: 'Lượt giữ VIN này đã được dùng để tạo hợp đồng.',
    RESERVATION_WITHOUT_QUOTATION: 'Lượt giữ VIN chưa gắn với báo giá.',
    RESERVATION_NOT_ELIGIBLE_FOR_CONTRACT: 'Lượt giữ VIN đã hết hạn hoặc không còn hợp lệ.',
    QUOTATION_NOT_APPROVED: 'Báo giá chưa được duyệt.',
    QUOTATION_EXPIRED: 'Báo giá đã hết hạn.',
    LEAD_NOT_ELIGIBLE_FOR_CONTRACT: 'Lead không còn đủ điều kiện lập hợp đồng.',
    LEAD_UNASSIGNED: 'Lead chưa được phân công cho nhân viên kinh doanh.',
    LEAD_WITHOUT_CUSTOMER: 'Lead chưa được chuyển thành hồ sơ khách hàng.',
    CONTRACT_NOT_EDITABLE: 'Chỉ được chỉnh thông tin hợp đồng khi còn ở trạng thái nháp hoặc cần chỉnh sửa.',
    INVALID_CONTRACT_PRINT_SUPPLEMENT: 'Thông tin bổ sung có trường không hợp lệ hoặc vượt độ dài cho phép.',
    CONTRACT_CANCELLED: 'Hợp đồng đã hủy.',
    CONTRACT_ALREADY_SIGNED: 'Hợp đồng đã ký hoặc đã xác minh chữ ký.',
    CONTRACT_PAYMENT_EXISTS: 'Hợp đồng đã ghi nhận thanh toán hoặc phí đăng ký. Kiểm tra với Thu ngân trước khi hủy.',
    CONTRACT_CANCEL_REASON_REQUIRED: 'Nhập lý do hủy hợp đồng, tối đa 500 ký tự.',
    CONTRACT_ACCESSORY_REQUEST_ACTIVE: 'Yêu cầu phụ kiện đang được Workshop xử lý. Hãy hủy yêu cầu phụ kiện trước.',
    CONTRACT_LOCK_TIMEOUT: 'Hợp đồng đang được xử lý. Tải lại và thử lại sau.',
    LOAN_DOSSIER_EXISTS: 'Hợp đồng còn hồ sơ vay. Xử lý hồ sơ vay trước khi tiếp tục.',
    DEPOSIT_NOT_CONFIRMED: 'Chưa thể ghi nhận ký: cần xác nhận tiền cọc và khóa VIN trước.',
    CONTRACT_RESERVATION_MISMATCH: 'Thông tin giữ VIN không khớp với hợp đồng.',
    HANDOVER_ALREADY_COMPLETED: 'Xe đã bàn giao, không thể thay đổi hợp đồng.',
    CONTRACT_NOT_SUBMITTABLE: 'Hợp đồng không ở trạng thái có thể gửi duyệt.',
    CONTRACT_NOT_FOUND: 'Không tìm thấy hợp đồng.',
    CONTRACT_NOT_AWAITING_REVIEW: 'Hợp đồng không còn chờ quản lý kiểm tra.',
    CONTRACT_NOT_AWAITING_SIGNATURE_VERIFICATION: 'Hợp đồng không còn chờ xác minh bản ký.',
    CONTRACT_NOT_APPROVED_FOR_SIGNED_DOCUMENT: 'Chỉ được nộp bản đã ký sau khi hợp đồng được quản lý duyệt.',
    CONTRACT_SIGNED_DOCUMENT_REQUIRED: 'Không có bản scan hợp lệ đang chờ xử lý.',
    CONTRACT_SIGNED_DOCUMENT_NOT_FOUND: 'Không tìm thấy bản scan hợp đồng.',
    CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE: 'Kho tài liệu chưa sẵn sàng hoặc không truy cập được.',
    CONTRACT_DOCUMENT_EMPTY: 'Chọn một file hợp đồng đã ký.',
    CONTRACT_DOCUMENT_TOO_LARGE: 'Dung lượng file vượt quá 10 MB.',
    CONTRACT_DOCUMENT_UNSUPPORTED_TYPE: 'Chỉ chấp nhận PDF, JPG hoặc PNG.',
    CONTRACT_DOCUMENT_INVALID: 'File không đúng định dạng hoặc bị hỏng.',
    CONTRACT_WORKFLOW_NOTE_REQUIRED: 'Cần nhập lý do cho thao tác này.',
  };
  return (error.code && messages[error.code])
    || (error.status === 403 ? 'Tài khoản không có quyền thực hiện thao tác này trên hợp đồng.' : error.message);
}
