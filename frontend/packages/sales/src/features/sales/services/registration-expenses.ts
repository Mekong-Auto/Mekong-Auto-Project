import { apiEndpoints } from '@mekong/api-client';
import { getSalesApi, patchSalesApi, postSalesApi, SalesApiError } from './sales-api';

export interface RegistrationEstimate {
  taxFeeEstimated: number | string;
  plateFeeEstimated: number | string;
  inspectionFeeEstimated: number | string;
  serviceFee: number | string;
}

export interface RegistrationExpense extends RegistrationEstimate {
  id: string;
  contractId: string;
  caseCode: string;
  status:
    | 'NOT_STARTED'
    | 'PREPARING'
    | 'SUBMITTED'
    | 'PROCESSING'
    | 'COMPLETED'
    | 'SETTLED'
    | 'CANCELLED';
  estimatedTotal: number | string;
  totalCollected: number | string;
  totalActualSpent: number | string | null;
  refundOrSupplementAmount: number | string | null;
}

export type RegistrationEntryType = 'COLLECTION' | 'ACTUAL_SPENT';
export type RegistrationPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'POS' | 'CREDIT';

export interface RegistrationExpenseAttempt {
  registrationExpenseId: string;
  contractId: string;
  entryType: RegistrationEntryType;
  key: string;
  amount: string;
  paymentMethod: RegistrationPaymentMethod;
  referenceDocNo?: string;
  note?: string;
}

export interface RegistrationExpenseEntryTransaction {
  transactionId: string;
  registrationExpenseId: string;
  contractId: string;
  entryType: RegistrationEntryType;
  amount: number | string;
  currency: string;
  paymentMethod: RegistrationPaymentMethod;
  referenceDocNo: string | null;
  note: string | null;
  syncStatus: 'APPLIED' | 'PENDING';
  lastErrorCode: string | null;
  syncedTotalCollected: number | string | null;
  syncedTotalActualSpent: number | string | null;
}

export interface RegistrationExpenseFinanceSummary {
  registrationExpenseId: string;
  contractId: string;
  caseCode: string;
  status: string;
  estimatedTotal: number | string;
  totalCollected: number | string;
  totalActualSpent: number | string | null;
  differenceAmount: number | string | null;
  salesTotalCollected: number | string;
  salesTotalActualSpent: number | string | null;
  transactions: RegistrationExpenseEntryTransaction[];
}

export class FinanceRegistrationExpenseError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export const REGISTRATION_FINANCE_TIMEOUT_MS = 15_000;

export function formatRegistrationMoney(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return 'Chưa ghi nhận';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 'Chưa ghi nhận';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(numeric);
}

function path(contractId: string) {
  return `contracts/${encodeURIComponent(contractId)}/registration-expense`;
}

export async function getRegistrationExpense(contractId: string, token: string) {
  try {
    return (await getSalesApi<RegistrationExpense>(path(contractId), token)).data;
  } catch (error) {
    if (error instanceof SalesApiError && error.code === 'REGISTRATION_EXPENSE_NOT_FOUND')
      return null;
    throw error;
  }
}

export async function listRegistrationExpenses(token: string): Promise<RegistrationExpense[]> {
  function readPage(page: number) {
    const params = new URLSearchParams({ page: String(page), pageSize: '100' });
    return getSalesApi<RegistrationExpense[]>('registration-expenses', token, params);
  }
  const first = await readPage(1);
  const extraPages = await Promise.all(Array.from({ length: Math.max(0, (first.meta?.totalPages ?? 1) - 1) },
    (_, index) => readPage(index + 2)));
  return [first, ...extraPages].flatMap((payload) => Array.isArray(payload.data) ? payload.data : []);
}

export async function saveRegistrationEstimate(
  contractId: string,
  token: string,
  estimate: RegistrationEstimate,
  exists: boolean,
) {
  const call = exists ? patchSalesApi<RegistrationExpense> : postSalesApi<RegistrationExpense>;
  return (await call(path(contractId), token, estimate)).data;
}

function financeRegistrationBase(): string {
  const raw = apiEndpoints.finance || apiEndpoints.auth;
  return raw
    .replace(/\/+$/, '')
    .replace(/\/api\/v1\/finance$/, '')
    .replace(/\/api\/v1\/auth$/, '');
}

async function requestFinanceRegistrationJson(
  suffix: string,
  token: string,
  init?: RequestInit & { timeoutMs?: number },
): Promise<unknown> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);
  const timeoutMs = init?.timeoutMs ?? REGISTRATION_FINANCE_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let data: unknown = null;
  try {
    response = await fetch(`${financeRegistrationBase()}/api/v1/finance/registration-expenses/${suffix}`, {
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
      throw new FinanceRegistrationExpenseError(
        'Kết nối Finance quá thời gian chờ. Vui lòng kiểm tra lại giao dịch để dùng mã cũ.',
        408,
        'REQUEST_TIMEOUT',
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    const err = data as { message?: string; code?: string } | null;
    throw new FinanceRegistrationExpenseError(
      err?.message ?? `Finance trả lỗi HTTP ${response.status}.`,
      response.status,
      err?.code,
    );
  }
  return data;
}

export async function getRegistrationExpenseFinanceSummary(
  registrationExpenseId: string,
  token: string,
): Promise<RegistrationExpenseFinanceSummary> {
  const data = (await requestFinanceRegistrationJson(
    encodeURIComponent(registrationExpenseId),
    token,
  )) as RegistrationExpenseFinanceSummary | null;
  if (!data?.registrationExpenseId) {
    throw new FinanceRegistrationExpenseError('Finance trả tóm tắt chi phí đăng ký không hợp lệ.', 502);
  }
  return data;
}

export async function recordRegistrationExpenseEntry(
  attempt: RegistrationExpenseAttempt,
  token: string,
  options?: { timeoutMs?: number },
): Promise<RegistrationExpenseEntryTransaction> {
  const action = attempt.entryType === 'COLLECTION' ? 'collections' : 'actual-spent';
  const suffix = `${encodeURIComponent(attempt.registrationExpenseId)}/${action}`;
  const data = (await requestFinanceRegistrationJson(suffix, token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': attempt.key,
    },
    body: JSON.stringify({
      contractId: attempt.contractId,
      amount: attempt.amount,
      currency: 'VND',
      paymentMethod: attempt.paymentMethod,
      ...(attempt.referenceDocNo?.trim() ? { referenceDocNo: attempt.referenceDocNo.trim() } : {}),
      ...(attempt.note?.trim() ? { note: attempt.note.trim() } : {}),
    }),
    timeoutMs: options?.timeoutMs,
  })) as RegistrationExpenseEntryTransaction | null;
  if (!data?.transactionId || !['APPLIED', 'PENDING'].includes(data.syncStatus)) {
    throw new FinanceRegistrationExpenseError('Finance trả giao dịch chi phí đăng ký không hợp lệ.', 502);
  }
  return data;
}

export async function syncRegistrationExpenseFinance(
  registrationExpenseId: string,
  token: string,
): Promise<RegistrationExpenseFinanceSummary> {
  const data = (await requestFinanceRegistrationJson(
    `${encodeURIComponent(registrationExpenseId)}/sync`,
    token,
    { method: 'POST' },
  )) as RegistrationExpenseFinanceSummary | null;
  if (!data?.registrationExpenseId) {
    throw new FinanceRegistrationExpenseError('Finance trả kết quả đồng bộ không hợp lệ.', 502);
  }
  return data;
}
