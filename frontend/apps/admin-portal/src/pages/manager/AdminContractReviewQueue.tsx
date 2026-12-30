import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiEndpoints } from '@mekong/api-client';
import { useAuth } from '@mekong/auth';
import { refreshContractWorkflow } from '@mekong/sales/features/hooks/refresh-contract-workflow';
import { contractReviewQueueKey } from '@mekong/sales/features/hooks/use-sales-approval-count';
import {
  approveContractReview, contractErrorMessage, listContractReviewQueue, requestContractChanges,
  requestContractChangesReview, verifyContractSignature, type ContractReviewQueueItem as ReviewQueueItem,
} from '@mekong/sales/features/services/contracts';
import { BadgeCheck, Download, FileCheck2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MANAGER_BASE_PATH } from './manager-navigation';

type WorkflowStatus = ReviewQueueItem['workflowStatus'];

interface ContractDetails {
  id: string;
  quotationId: string | null;
  reservationId: string | null;
  leadId: string;
  vin: string;
  totalPrice: number | string;
  paidAmount: number | string;
  contractStatus: string;
  paymentMethodExpected: string;
  customer: { fullName: string; phone: string } | null;
  items: Array<{
    id: string;
    itemName: string;
    quantity: number;
    unitPrice: number | string;
    discountAmount: number | string;
    lineTotal: number | string;
  }> | null;
}

const EMPTY_QUEUE: ReviewQueueItem[] = [];

function salesBaseUrl(): string {
  return apiEndpoints.sales.replace(/\/+$/, '').replace(/\/api\/v1\/sales$/, '');
}

function endpoint(path: string): URL {
  return new URL(`${salesBaseUrl()}/api/v1/sales/${path.replace(/^\/+/, '')}`, window.location.origin);
}

function isContractDetails(value: unknown): value is ContractDetails {
  if (!value || typeof value !== 'object') return false;
  const contract = value as Record<string, unknown>;
  const validCustomer = contract.customer === null
    || contract.customer === undefined
    || (
      typeof contract.customer === 'object'
      && 'fullName' in contract.customer
      && typeof contract.customer.fullName === 'string'
      && 'phone' in contract.customer
      && typeof contract.customer.phone === 'string'
    );
  const validItems = contract.items === null
    || contract.items === undefined
    || (Array.isArray(contract.items) && contract.items.every((line) => (
      Boolean(line)
      && typeof line === 'object'
      && 'id' in line
      && typeof line.id === 'string'
      && 'itemName' in line
      && typeof line.itemName === 'string'
      && 'quantity' in line
      && typeof line.quantity === 'number'
      && 'unitPrice' in line
      && (typeof line.unitPrice === 'number' || typeof line.unitPrice === 'string')
      && 'discountAmount' in line
      && (typeof line.discountAmount === 'number' || typeof line.discountAmount === 'string')
      && 'lineTotal' in line
      && (typeof line.lineTotal === 'number' || typeof line.lineTotal === 'string')
    )));
  return (
    typeof contract.id === 'string'
    && typeof contract.vin === 'string'
    && typeof contract.leadId === 'string'
    && (typeof contract.totalPrice === 'number' || typeof contract.totalPrice === 'string')
    && (typeof contract.paidAmount === 'number' || typeof contract.paidAmount === 'string')
    && typeof contract.contractStatus === 'string'
    && typeof contract.paymentMethodExpected === 'string'
    && validCustomer
    && validItems
  );
}

async function errorMessage(response: Response): Promise<string> {
  const body = await response.text();
  if (!body) return `Sales API trả về lỗi HTTP ${response.status}.`;
  try {
    const payload: unknown = JSON.parse(body);
    if (payload && typeof payload === 'object' && 'code' in payload && typeof payload.code === 'string') {
      const messages: Record<string, string> = {
        CONTRACT_NOT_AWAITING_REVIEW: 'Hợp đồng không còn chờ duyệt.',
        CONTRACT_NOT_AWAITING_SIGNATURE_VERIFICATION: 'Hợp đồng không còn chờ xác minh chữ ký.',
        CONTRACT_SIGNED_DOCUMENT_REQUIRED: 'Không có bản scan hợp lệ đang chờ xác minh.',
        DEPOSIT_NOT_CONFIRMED: 'Chưa thể xác minh: cần xác nhận tiền cọc và khóa VIN.',
        CONTRACT_DOCUMENT_STORAGE_UNAVAILABLE: 'Kho tài liệu chưa sẵn sàng hoặc không truy cập được.',
      };
      return messages[payload.code] ?? `Sales API từ chối yêu cầu (${payload.code}).`;
    }
    if (payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string') {
      return payload.message;
    }
  } catch {
    return `Sales API trả về lỗi HTTP ${response.status}.`;
  }
  return `Sales API trả về lỗi HTTP ${response.status}.`;
}

function formatCurrency(value: number | string): string {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(amount)
    : '—';
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('vi-VN');
}

function workflowLabel(status: WorkflowStatus): string {
  return status === 'PENDING_REVIEW' ? 'Chờ kiểm tra hợp đồng' : 'Chờ xác minh bản ký';
}

function paymentLabel(status: string): string {
  const labels: Record<string, string> = {
    DRAFT: 'Chưa thanh toán',
    DEPOSITED: 'Đã đặt cọc / đang thanh toán',
    DISBURSED: 'Đã giải ngân',
    FULLY_PAID: 'Đã thanh toán đủ',
    CANCELLED: 'Đã hủy giao dịch',
  };
  return labels[status] ?? status;
}

export function AdminContractReviewQueue() {
  const queryClient = useQueryClient();
  const { session, user } = useAuth();
  const accessToken = session?.accessToken;
  const isSalesManager = user?.roles.some((role) => role.replace(/^ROLE_/, '') === 'SALES_MANAGER') ?? false;
  const queueQuery = useQuery({
    queryKey: contractReviewQueueKey(user?.id),
    queryFn: ({ signal }) => listContractReviewQueue(accessToken ?? '', signal),
    enabled: isSalesManager && Boolean(accessToken && !accessToken.startsWith('demo.')),
  });
  const queue = queueQuery.data ?? EMPTY_QUEUE;
  const loading = queueQuery.isFetching;
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [expandedContract, setExpandedContract] = useState('');
  const [contractDetails, setContractDetails] = useState<Record<string, ContractDetails>>({});
  const [busyContract, setBusyContract] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const queueError = queueQuery.isError ? contractErrorMessage(queueQuery.error) : '';

  const reviewCount = useMemo(
    () => queue.filter((item) => item.workflowStatus === 'PENDING_REVIEW').length,
    [queue],
  );
  const verificationCount = queue.length - reviewCount;

  const performAction = async (
    item: ReviewQueueItem,
    action: 'approve' | 'request-changes' | 'verify' | 'request-resubmission',
  ) => {
    if (!accessToken) {
      setError('Phiên đăng nhập không có access token.');
      return;
    }
    const note = notes[item.contractId]?.trim() ?? '';
    if ((action === 'request-changes' || action === 'request-resubmission') && !note) {
      setError('Nhập lý do khi yêu cầu chỉnh sửa hoặc nộp lại bản ký.');
      return;
    }
    setBusyContract(item.contractId);
    setError('');
    setMessage('');
    try {
      const actions = {
        approve: () => approveContractReview(item.contractId, accessToken, note),
        'request-changes': () => requestContractChangesReview(item.contractId, note, accessToken),
        verify: () => verifyContractSignature(item.contractId, accessToken),
        'request-resubmission': () => requestContractChanges(item.contractId, note, accessToken),
      };
      const workflow = await actions[action]();
      setMessage(`Đã cập nhật quy trình hợp đồng ${item.contractNumber}.`);
      setNotes((current) => ({ ...current, [item.contractId]: '' }));
      await refreshContractWorkflow(queryClient, workflow);
    } catch (actionError) {
      setError(contractErrorMessage(actionError));
    } finally {
      setBusyContract('');
    }
  };

  const downloadDocument = async (item: ReviewQueueItem) => {
    const signedDocument = item.latestSignedDocument;
    if (!accessToken || !signedDocument) return;
    setBusyContract(item.contractId);
    setError('');
    try {
      const response = await fetch(
        endpoint(`contracts/${item.contractId}/workflow/documents/${signedDocument.id}`),
        { headers: { Accept: signedDocument.contentType, Authorization: `Bearer ${accessToken}` } },
      );
      if (!response.ok) throw new Error(await errorMessage(response));
      const contentType = response.headers.get('Content-Type')?.split(';')[0].trim();
      if (contentType !== signedDocument.contentType) {
        throw new Error('File tải về không khớp định dạng tài liệu đã lưu.');
      }
      const blob = await response.blob();
      const extension = contentType === 'application/pdf' ? 'pdf' : contentType === 'image/jpeg' ? 'jpg' : 'png';
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${item.contractNumber}-signed.${extension}`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Không tải được bản scan hợp đồng.');
    } finally {
      setBusyContract('');
    }
  };

  const toggleContractDetails = async (contractId: string) => {
    if (expandedContract === contractId) {
      setExpandedContract('');
      return;
    }
    setExpandedContract(contractId);
    if (contractDetails[contractId] || !accessToken) return;
    setBusyContract(contractId);
    setError('');
    try {
      const response = await fetch(endpoint(`contracts/${contractId}`), {
        headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const payload: unknown = await response.json();
      if (!payload || typeof payload !== 'object' || !('data' in payload)) {
        throw new Error('Sales API trả về chi tiết hợp đồng không đúng cấu trúc.');
      }
      const details = payload.data;
      if (!isContractDetails(details)) {
        throw new Error('Sales API trả về chi tiết hợp đồng không đúng cấu trúc.');
      }
      setContractDetails((current) => ({ ...current, [contractId]: details }));
    } catch (detailsError) {
      setError(detailsError instanceof Error ? detailsError.message : 'Không tải được chi tiết hợp đồng.');
    } finally {
      setBusyContract('');
    }
  };

  if (!isSalesManager) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        Hàng chờ duyệt và xác minh hợp đồng chỉ dành cho tài khoản SALES_MANAGER.
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-700">
            <ShieldCheck size={14} /> Quy trình hợp đồng
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-ink">Hàng chờ kiểm tra & ký</h2>
          <p className="mt-1 text-xs text-muted">Duyệt nội dung trước khi Sale in, sau đó xác minh bản scan đã ký.</p>
        </div>
        <button
          type="button"
          onClick={() => void queueQuery.refetch()}
          disabled={loading || !accessToken || accessToken.startsWith('demo.')}
          className="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs font-bold text-ink hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-amber-50 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">Chờ duyệt nội dung</p>
          <p className="mt-1 text-xl font-black text-amber-900">{reviewCount}</p>
        </div>
        <div className="rounded-xl bg-blue-50 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-blue-800">Chờ xác minh bản ký</p>
          <p className="mt-1 text-xl font-black text-blue-900">{verificationCount}</p>
        </div>
      </div>

      {error || queueError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">{error || queueError}</div> : null}
      {message ? <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{message}</div> : null}
      {loading && queue.length === 0 ? <p role="status" className="py-4 text-center text-xs text-muted">Đang tải hàng chờ…</p> : null}
      {!loading && queue.length === 0 && !error && !queueError ? (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-xs text-muted">Không có hợp đồng đang chờ xử lý.</p>
      ) : null}

      <div className="space-y-3">
        {queue.map((item) => {
          const busy = busyContract === item.contractId;
          const hasDocument = Boolean(item.latestSignedDocument);
          return (
            <article key={item.contractId} className="rounded-xl border border-line p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-extrabold text-ink">{item.contractNumber}</p>
                  <p className="mt-1 text-xs text-muted">{item.customerName} · VIN {item.vin}</p>
                  <p className="mt-1 text-[10px] text-muted">Sale ID {item.salesStaffId} · Tạo {formatDate(item.createdAt)}</p>
                </div>
                <div className="text-right">
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                    item.workflowStatus === 'PENDING_REVIEW'
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-blue-50 text-blue-800'
                  }`}>
                    {workflowLabel(item.workflowStatus)}
                  </span>
                  <p className="mt-2 text-[11px] font-extrabold text-ink">{formatCurrency(item.totalPrice)}</p>
                  <p className="text-[9px] text-muted">Thanh toán: {paymentLabel(item.paymentStatus)}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleContractDetails(item.contractId)}
                className="rounded-lg border border-line px-3 py-2 text-[10px] font-bold text-ink hover:bg-slate-50 disabled:opacity-50"
              >
                {expandedContract === item.contractId ? 'Ẩn chi tiết hồ sơ' : 'Xem khách hàng & cấu phần giá'}
              </button>
              <Link to={`${MANAGER_BASE_PATH}/contracts/${encodeURIComponent(item.contractId)}`} className="px-2 py-2 text-[11px] font-bold text-brand-700">
                Mở hợp đồng
              </Link>
              </div>
              {expandedContract === item.contractId ? (
                <div className="mt-2 rounded-xl border border-line bg-slate-50 p-3">
                  {contractDetails[item.contractId] ? (
                    <>
                      <div className="grid gap-2 text-[10px] sm:grid-cols-2">
                        <p className="text-muted">Khách hàng <strong className="text-ink">{contractDetails[item.contractId].customer?.fullName ?? item.customerName}</strong></p>
                        <p className="text-muted">Điện thoại <strong className="text-ink">{contractDetails[item.contractId].customer?.phone ?? '—'}</strong></p>
                        <p className="text-muted">Mã báo giá <strong className="font-mono text-ink">{contractDetails[item.contractId].quotationId ?? '—'}</strong></p>
                        <p className="text-muted">Phiếu giữ VIN <strong className="font-mono text-ink">{contractDetails[item.contractId].reservationId ?? '—'}</strong></p>
                        <p className="text-muted">Phương thức dự kiến <strong className="text-ink">{contractDetails[item.contractId].paymentMethodExpected}</strong></p>
                        <p className="text-muted">Đã thanh toán <strong className="text-ink">{formatCurrency(contractDetails[item.contractId].paidAmount)}</strong></p>
                      </div>
                      <div className="mt-3 overflow-x-auto rounded-lg border border-line bg-white">
                        <table className="w-full min-w-[500px] text-left text-[10px]">
                          <thead className="bg-white text-muted">
                            <tr>
                              <th className="px-2.5 py-2">Hạng mục</th>
                              <th className="px-2.5 py-2 text-right">SL</th>
                              <th className="px-2.5 py-2 text-right">Đơn giá</th>
                              <th className="px-2.5 py-2 text-right">Chiết khấu</th>
                              <th className="px-2.5 py-2 text-right">Thành tiền</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line">
                            {(contractDetails[item.contractId].items ?? []).map((line) => (
                              <tr key={line.id}>
                                <td className="px-2.5 py-2 font-semibold text-ink">{line.itemName}</td>
                                <td className="px-2.5 py-2 text-right">{line.quantity}</td>
                                <td className="px-2.5 py-2 text-right">{formatCurrency(line.unitPrice)}</td>
                                <td className="px-2.5 py-2 text-right">{formatCurrency(line.discountAmount)}</td>
                                <td className="px-2.5 py-2 text-right font-bold text-ink">{formatCurrency(line.lineTotal)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {contractDetails[item.contractId].items?.length ? null : (
                          <p className="p-3 text-[10px] text-muted">API không trả về hạng mục chi tiết cho hợp đồng này.</p>
                        )}
                      </div>
                    </>
                  ) : busy ? (
                    <p role="status" className="text-[10px] text-muted">Đang tải chi tiết hợp đồng…</p>
                  ) : (
                    <p className="text-[10px] text-muted">Chưa tải được chi tiết hợp đồng.</p>
                  )}
                </div>
              ) : null}

              {item.workflowStatus === 'PENDING_SIGNATURE_VERIFICATION' && item.latestSignedDocument ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
                  <div className="text-[10px] text-muted">
                    Bản scan {item.latestSignedDocument.contentType.split('/').pop()?.toUpperCase()} ·
                    {' '}{(item.latestSignedDocument.sizeBytes / 1024 / 1024).toFixed(2)} MB ·
                    {' '}Tải lên {formatDate(item.latestSignedDocument.uploadedAt)}
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void downloadDocument(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-2 text-[10px] font-bold text-ink disabled:opacity-50"
                  >
                    <Download size={13} /> Tải bản scan
                  </button>
                </div>
              ) : null}

              <label className="mt-3 block text-[10px] font-bold text-muted">
                Ghi chú / lý do yêu cầu chỉnh sửa
                <textarea
                  value={notes[item.contractId] ?? ''}
                  onChange={(event) => setNotes((current) => ({ ...current, [item.contractId]: event.target.value }))}
                  maxLength={1000}
                  rows={2}
                  className="mt-1.5 w-full resize-y rounded-lg border border-line bg-white p-2.5 text-xs font-normal text-ink outline-none focus:border-brand-500"
                  placeholder="Bắt buộc khi yêu cầu chỉnh sửa hoặc nộp lại bản ký"
                />
              </label>

              <div className="mt-3 flex flex-wrap gap-2">
                {item.workflowStatus === 'PENDING_REVIEW' ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void performAction(item, 'approve')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-[10px] font-bold text-white disabled:opacity-50"
                    >
                      <BadgeCheck size={13} /> Duyệt hợp đồng
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void performAction(item, 'request-changes')}
                      className="rounded-lg border border-amber-300 px-3 py-2 text-[10px] font-bold text-amber-900 disabled:opacity-50"
                    >
                      Yêu cầu chỉnh sửa
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busy || !hasDocument}
                      onClick={() => void performAction(item, 'verify')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-[10px] font-bold text-white disabled:opacity-50"
                    >
                      <FileCheck2 size={13} /> Xác minh đã ký
                    </button>
                    <button
                      type="button"
                      disabled={busy || !hasDocument}
                      onClick={() => void performAction(item, 'request-resubmission')}
                      className="rounded-lg border border-amber-300 px-3 py-2 text-[10px] font-bold text-amber-900 disabled:opacity-50"
                    >
                      Yêu cầu nộp lại bản ký
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
