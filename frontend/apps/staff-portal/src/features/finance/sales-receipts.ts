import { apiEndpoints } from '@mekong/api-client';

export type ReceiptKind = 'deposit' | 'payment';
export type ReceiptMethod = 'CASH' | 'BANK_TRANSFER' | 'POS' | 'CREDIT';
export type ReceiptSyncStatus = 'APPLIED' | 'PENDING';
export type SalesReceiptKind = 'DEPOSIT' | 'CONTRACT_PAYMENT';

export const RECEIPT_METHODS: Record<ReceiptMethod, string> = {
  CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản', POS: 'Quẹt thẻ POS', CREDIT: 'Tín dụng',
};

export const RECEIPT_KINDS: Record<SalesReceiptKind, string> = {
  DEPOSIT: 'Cọc giữ VIN', CONTRACT_PAYMENT: 'Thanh toán hợp đồng',
};

export const RECEIPT_SYNC_LABELS: Record<ReceiptSyncStatus, string> = {
  APPLIED: 'Sales đã cập nhật (APPLIED)', PENDING: 'Sales đang chờ đồng bộ (PENDING)',
};

const receiptDate = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});

export function formatReceiptDate(value?: string) {
  const time = value ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? 'Chưa có dữ liệu' : receiptDate.format(time);
}

export interface ReceiptAttempt {
  kind: ReceiptKind;
  sourceId: string;
  key: string;
  amount: string;
  paymentMethod: ReceiptMethod;
}

export interface SalesReceipt {
  transactionId: string;
  amount: number | string;
  syncStatus: ReceiptSyncStatus;
  lastErrorCode: string | null;
  // Các phiên trình duyệt cũ có thể đã lưu phiếu chỉ với bốn trường trên.
  kind?: SalesReceiptKind;
  reservationId?: string;
  contractId?: string | null;
  leadId?: string;
  vin?: string;
  paymentMethod?: ReceiptMethod;
  createdAt?: string;
}

export interface SalesReceiptPage {
  items: SalesReceipt[];
  page: number;
  pageSize: number;
  hasNext: boolean;
}

export interface ContractBalanceSync {
  contractId: string;
  financeConfirmedPaidAmount: number | string;
  salesConfirmedPaidAmount: number | string;
  syncStatus: 'APPLIED' | 'PENDING';
}

export const RECEIPT_REQUEST_TIMEOUT_MS = 15_000;

export class FinanceReceiptError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export async function requestFinanceJson(
  path: string,
  token: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<unknown> {
  const base = apiEndpoints.finance.replace(/\/+$/, '').replace(/\/api\/v1\/finance$/, '');
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);
  const { timeoutMs = RECEIPT_REQUEST_TIMEOUT_MS, signal: callerSignal, ...request } = init ?? {};
  const controller = new AbortController();
  const signal = callerSignal ? AbortSignal.any([controller.signal, callerSignal]) : controller.signal;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let data: unknown = null;
  try {
    response = await fetch(`${base}/api/v1/finance/${path}`, {
      ...request,
      headers,
      signal,
    });
    signal.throwIfAborted();
    try {
      data = await response.json();
    } catch (jsonError) {
      if (signal.aborted || (jsonError instanceof Error && jsonError.name === 'AbortError')) {
        throw jsonError;
      }
      data = null;
    }
  } catch (error) {
    if (callerSignal?.aborted) throw error;
    if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
      throw new FinanceReceiptError(
        'Kết nối Finance quá thời gian chờ. Vui lòng thử lại để kiểm tra kết quả giao dịch cũ.',
        408,
        'REQUEST_TIMEOUT',
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    const error = data as { message?: string; code?: string } | null;
    throw new FinanceReceiptError(
      error?.message ?? `Finance trả lỗi HTTP ${response.status}.`,
      response.status,
      error?.code,
    );
  }
  return data;
}

async function requestReceipt(
  path: string,
  token: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<SalesReceipt> {
  const receipt = await requestFinanceJson(`sales/${path}`, token, init);
  if (!isReceipt(receipt)) {
    throw new Error('Finance trả phiếu thu không đúng định dạng.');
  }
  return receipt;
}

function isReceipt(value: unknown): value is SalesReceipt {
  if (!value || typeof value !== 'object') return false;
  const receipt = value as Partial<SalesReceipt>;
  return typeof receipt.transactionId === 'string' && receipt.transactionId.length > 0
    && (typeof receipt.amount === 'number' || typeof receipt.amount === 'string')
    && (receipt.syncStatus === 'APPLIED' || receipt.syncStatus === 'PENDING')
    && (receipt.kind === undefined || receipt.kind === 'DEPOSIT' || receipt.kind === 'CONTRACT_PAYMENT')
    && (receipt.paymentMethod === undefined || Object.hasOwn(RECEIPT_METHODS, receipt.paymentMethod));
}

export async function listSalesReceipts(
  filters: { kind?: SalesReceiptKind; sourceId?: string; syncStatus?: ReceiptSyncStatus; page?: number; pageSize?: number },
  token: string,
  signal?: AbortSignal,
): Promise<SalesReceiptPage> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value != null) params.set(key, String(value));
  });
  const suffix = params.size ? `?${params}` : '';
  const result = (await requestFinanceJson(`sales/receipts${suffix}`, token, { signal })) as SalesReceiptPage | null;
  if (!result || !Array.isArray(result.items) || !result.items.every(isReceipt)
      || !Number.isSafeInteger(result.page) || result.page < 1 || !Number.isSafeInteger(result.pageSize)
      || result.pageSize < 1 || typeof result.hasNext !== 'boolean') {
    throw new Error('Finance trả lịch sử phiếu thu không đúng định dạng.');
  }
  return result;
}

export function recordSalesReceipt(
  attempt: ReceiptAttempt,
  token: string,
  options?: { timeoutMs?: number },
) {
  const source = encodeURIComponent(attempt.sourceId);
  const path =
    attempt.kind === 'deposit'
      ? `vin-reservations/${source}/deposits`
      : `contracts/${source}/payments`;
  return requestReceipt(path, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.key },
    body: JSON.stringify({
      amount: attempt.amount,
      currency: 'VND',
      paymentMethod: attempt.paymentMethod,
    }),
    timeoutMs: options?.timeoutMs,
  });
}

export function syncSalesReceipt(id: string, token: string) {
  return requestReceipt(`receipts/${encodeURIComponent(id)}/sync`, token, { method: 'POST' });
}

export function getSalesReceipt(id: string, token: string) {
  return requestReceipt(`receipts/${encodeURIComponent(id)}`, token);
}

export async function syncContractBalance(
  contractId: string,
  token: string,
  options?: { timeoutMs?: number },
): Promise<ContractBalanceSync> {
  const balance = (await requestFinanceJson(`sales/contracts/${encodeURIComponent(contractId)}/sync-balance`, token, {
    method: 'POST',
    timeoutMs: options?.timeoutMs,
  })) as ContractBalanceSync | null;
  if (
    !balance?.contractId ||
    balance.financeConfirmedPaidAmount == null ||
    balance.salesConfirmedPaidAmount == null ||
    !['APPLIED', 'PENDING'].includes(balance.syncStatus)
  ) {
    throw new Error('Finance trả kết quả đối soát số dư không đúng định dạng.');
  }
  return balance;
}
