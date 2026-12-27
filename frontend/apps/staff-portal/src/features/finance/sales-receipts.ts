import { apiEndpoints } from '@mekong/api-client';

export type ReceiptKind = 'deposit' | 'payment';
export type ReceiptMethod = 'CASH' | 'BANK_TRANSFER' | 'POS' | 'CREDIT';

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
  syncStatus: 'APPLIED' | 'PENDING';
  lastErrorCode: string | null;
}

export interface ContractBalanceSync {
  contractId: string;
  financeConfirmedPaidAmount: number | string;
  salesConfirmedPaidAmount: number | string;
  syncStatus: 'APPLIED' | 'PENDING';
}

export type ReceiptSummaryStatus = 'NO_RECEIPT' | 'PENDING' | 'APPLIED' | 'MISMATCH';

export interface ContractReceiptSummary {
  contractId: string;
  financeConfirmedPaidAmount: number | string;
  salesConfirmedPaidAmount: number | string;
  receiptCount: number;
  pendingCount: number;
  syncStatus: ReceiptSummaryStatus;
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

async function requestJson(
  path: string,
  token: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<unknown> {
  const base = apiEndpoints.auth.replace(/\/+$/, '').replace(/\/api\/v1\/auth$/, '');
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);
  const timeoutMs = init?.timeoutMs ?? RECEIPT_REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let data: unknown = null;
  try {
    response = await fetch(`${base}/api/v1/finance/sales/${path}`, {
      ...init,
      headers,
      signal: controller.signal,
    });
    if (controller.signal.aborted) {
      throw new Error('AbortError');
    }
    try {
      data = await response.json();
    } catch (jsonError) {
      if (controller.signal.aborted || (jsonError instanceof Error && jsonError.name === 'AbortError')) {
        throw jsonError;
      }
      data = null;
    }
  } catch (error) {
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
  const receipt = (await requestJson(path, token, init)) as SalesReceipt | null;
  if (!receipt?.transactionId || !['APPLIED', 'PENDING'].includes(receipt.syncStatus)) {
    throw new Error('Finance trả phiếu thu không đúng định dạng.');
  }
  return receipt;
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
  const balance = (await requestJson(`contracts/${encodeURIComponent(contractId)}/sync-balance`, token, {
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

export async function getContractReceiptSummary(
  contractId: string,
  token: string,
  options?: { timeoutMs?: number },
): Promise<ContractReceiptSummary> {
  const summary = (await requestJson(
    `contracts/${encodeURIComponent(contractId)}/receipt-summary`,
    token,
    { method: 'GET', timeoutMs: options?.timeoutMs },
  )) as ContractReceiptSummary | null;
  if (
    !summary?.contractId ||
    summary.financeConfirmedPaidAmount == null ||
    summary.salesConfirmedPaidAmount == null ||
    typeof summary.receiptCount !== 'number' ||
    typeof summary.pendingCount !== 'number' ||
    !['NO_RECEIPT', 'PENDING', 'APPLIED', 'MISMATCH'].includes(summary.syncStatus)
  ) {
    throw new Error('Finance trả tổng hợp phiếu thu không đúng định dạng.');
  }
  return summary;
}
