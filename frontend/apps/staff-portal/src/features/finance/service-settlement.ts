import { staffWorkshopHttp } from '@mekong/api-client';
import { FinanceReceiptError, requestFinanceJson, type ReceiptMethod } from './sales-receipts';

export interface SettlementJob {
  id: string;
  jobCardNumber: string;
  vin: string;
  customerName: string | null;
}

export interface SettlementInvoice {
  invoiceId: string;
  invoiceNumber: string;
  sourceId: string;
  sourceType: 'SERVICE_REPAIR';
  currency: string;
  status: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'VOIDED';
  isCleared: boolean;
  finalAmount: number | string;
  paidAmount: number | string;
  remainingAmount: number | string;
}

export interface SettlementPayment {
  invoiceId: string;
  key: string;
  amount: string;
  paymentMethod: ReceiptMethod;
}

export async function listSettlementJobs(page: number, token: string, signal?: AbortSignal) {
  const { data } = await staffWorkshopHttp.get<{ items: SettlementJob[]; hasNext: boolean }>('/job-cards/settlement-queue', {
    params: { page }, headers: { Authorization: `Bearer ${token}` }, signal,
  });
  if (!Array.isArray(data?.items) || typeof data.hasNext !== 'boolean') throw new Error('Workshop trả hàng chờ quyết toán không hợp lệ.');
  return data;
}

function requireInvoice(value: unknown, sourceId?: string, invoiceId?: string): SettlementInvoice {
  const invoice = value as Partial<SettlementInvoice> | null;
  if (!invoice?.invoiceId || !invoice.invoiceNumber || invoice.sourceType !== 'SERVICE_REPAIR' || !invoice.sourceId
    || (sourceId && invoice.sourceId !== sourceId) || (invoiceId && invoice.invoiceId !== invoiceId)
    || invoice.remainingAmount == null || invoice.finalAmount == null || invoice.paidAmount == null
    || !Number.isFinite(Number(invoice.remainingAmount)) || invoice.currency !== 'VND') {
    throw new Error('Finance trả hóa đơn dịch vụ không đúng định dạng.');
  }
  return invoice as SettlementInvoice;
}

export async function getSettlementInvoice(jobId: string, token: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ sourceType: 'SERVICE_REPAIR', sourceId: jobId });
  try {
    return requireInvoice(await requestFinanceJson(`invoices/by-source?${params}`, token, { signal }), jobId);
  } catch (error) {
    if (error instanceof FinanceReceiptError && error.status === 404 && error.code === 'INVOICE_NOT_FOUND') return null;
    throw error;
  }
}

export async function createSettlementInvoice(jobId: string, token: string) {
  return requireInvoice(await requestFinanceJson('invoices', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `service-invoice:${jobId}` },
    body: JSON.stringify({ sourceType: 'SERVICE_REPAIR', sourceId: jobId }),
  }), jobId);
}

export async function recordSettlementPayment(attempt: SettlementPayment, token: string) {
  return requireInvoice(await requestFinanceJson(`invoices/${encodeURIComponent(attempt.invoiceId)}/payments`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': attempt.key },
    body: JSON.stringify({ paymentPurpose: 'SERVICE_PAYMENT', currency: 'VND', amount: attempt.amount, paymentMethod: attempt.paymentMethod }),
  }), undefined, attempt.invoiceId);
}
