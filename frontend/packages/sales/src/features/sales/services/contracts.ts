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
  | 'SIGNATURE_VERIFIED';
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
  contentSha256?: string | null;
}

export interface ContractWorkflow {
  contractId: string;
  status: ContractWorkflowStatus;
  events: ContractWorkflowEvent[];
  latestSignedDocument: ContractSignedDocument | null;
}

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

export async function getContractWorkflow(contractId: string, accessToken: string): Promise<ContractWorkflow> {
  const payload = await getSalesApi<ContractWorkflow>(
    `contracts/${encodeURIComponent(contractId)}/workflow`,
    accessToken,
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
  const payload = await postSalesApi<ContractWorkflow>(
    `contracts/${encodeURIComponent(contractId)}/workflow/signature-resubmission`,
    accessToken,
    { note },
  );
  return payload.data;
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
  return (
    typeof reservation.id === 'string' &&
    typeof reservation.vin === 'string' &&
    typeof reservation.leadId === 'string' &&
    typeof reservation.salesStaffId === 'string' &&
    ['PENDING_DEPOSIT', 'LOCKED', 'EXPIRED', 'CANCELLED', 'CONVERTED_CONTRACT'].includes(
      String(reservation.status),
    ) &&
    typeof reservation.expiresAt === 'string'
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

async function listContractPage(accessToken: string, page: number): Promise<PageResult<SalesContract>> {
  const params = new URLSearchParams({ page: String(page), pageSize: '100', sort: 'createdAt,desc' });
  const payload = await getSalesApi<SalesContract[]>('contracts', accessToken, params);
  return validatePage(payload.data, payload.meta, isContract, 'hợp đồng');
}

export async function listAllContracts(accessToken: string): Promise<SalesContract[]> {
  const firstPage = await listContractPage(accessToken, 1);
  if (firstPage.meta.totalPages <= 1) return firstPage.items;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listContractPage(accessToken, index + 2),
    ),
  );
  return [...firstPage.items, ...otherPages.flatMap((page) => page.items)];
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

async function listActiveReservations(
  accessToken: string,
  status: Extract<VinReservationStatus, 'PENDING_DEPOSIT' | 'LOCKED'>,
): Promise<VinReservation[]> {
  const filters = { status, expired: false };
  const firstPage = await listReservationPage(accessToken, 1, filters);
  if (firstPage.meta.totalPages <= 1) return firstPage.items;

  const otherPages = await Promise.all(
    Array.from({ length: firstPage.meta.totalPages - 1 }, (_, index) =>
      listReservationPage(accessToken, index + 2, filters),
    ),
  );
  return [...firstPage.items, ...otherPages.flatMap((page) => page.items)];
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

export async function listContractCandidates(accessToken: string): Promise<ContractCandidate[]> {
  const [pendingDeposit, locked, quotations, contracts] = await Promise.all([
    listActiveReservations(accessToken, 'PENDING_DEPOSIT'),
    listActiveReservations(accessToken, 'LOCKED'),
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
        new Date(reservation.expiresAt).getTime() > now &&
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
  request: { reservationId: string; paymentMethodExpected: SalesContractPaymentMethod },
  accessToken: string,
): Promise<SalesContract> {
  const payload = await postSalesApi<SalesContract>('contracts', accessToken, request);
  if (!isContract(payload.data)) {
    throw new SalesApiError('Sales API trả về hợp đồng vừa tạo không đúng cấu trúc mong đợi.');
  }
  return payload.data;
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
    CONTRACT_NOT_EDITABLE: 'Chỉ có thể cập nhật phương thức thanh toán khi hợp đồng còn ở trạng thái nháp.',
    CONTRACT_CANCELLED: 'Hợp đồng đã hủy, không thể ghi nhận ký.',
    DEPOSIT_NOT_CONFIRMED: 'Chưa thể ghi nhận ký: cần xác nhận tiền cọc và khóa VIN trước.',
    CONTRACT_RESERVATION_MISMATCH: 'Thông tin giữ VIN không khớp với hợp đồng.',
    HANDOVER_ALREADY_COMPLETED: 'Xe đã bàn giao, không thể thay đổi trạng thái ký.',
    CONTRACT_NOT_SUBMITTABLE: 'Hợp đồng không ở trạng thái có thể gửi duyệt.',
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
  return (error.code && messages[error.code]) || error.message;
}
