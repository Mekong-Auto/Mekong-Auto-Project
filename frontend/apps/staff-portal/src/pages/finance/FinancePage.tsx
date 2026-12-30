import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@mekong/auth';
import { Button, Card, DataTable, PageHeader, formatVND } from '@mekong/ui';
import { FinanceReceiptError, RECEIPT_METHODS, type ReceiptMethod } from '../../features/finance/sales-receipts';
import {
  createSettlementInvoice, getSettlementInvoice, listSettlementJobs, recordSettlementPayment,
  type SettlementInvoice, type SettlementPayment,
} from '../../features/finance/service-settlement';

function readAttempt(key: string): SettlementPayment | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? 'null') as SettlementPayment | null;
    return value ?? undefined;
  } catch {
    return undefined;
  }
}

export function FinancePage() {
  const { user, session } = useAuth();
  if (!user?.id || !session?.accessToken || session.accessToken.startsWith('demo.')) {
    return <p role="status">Đăng nhập bằng tài khoản Thu ngân để quyết toán dịch vụ.</p>;
  }
  return <SettlementPanel key={user.id} userId={user.id} token={session.accessToken} />;
}

function SettlementPanel({ userId, token }: { userId: string; token: string }) {
  const [page, setPage] = useState(0);
  const [jobId, setJobId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ReceiptMethod>('BANK_TRANSFER');
  const [settledInvoice, setSettledInvoice] = useState<SettlementInvoice>();
  const [message, setMessage] = useState('');
  const storageKey = `service-cashier:pending:${userId}`;
  const [pending, setPending] = useState(() => readAttempt(storageKey));
  const queryClient = useQueryClient();
  const queueKey = ['finance', 'service-settlement-queue', userId] as const;
  const queue = useQuery({
    queryKey: [...queueKey, page],
    queryFn: ({ signal }) => listSettlementJobs(page, token, signal),
  });
  const invoiceKey = ['finance', 'service-invoice', userId, jobId] as const;
  const invoiceQuery = useQuery({
    queryKey: invoiceKey,
    enabled: Boolean(jobId),
    queryFn: ({ signal }) => getSettlementInvoice(jobId, token, signal),
  });
  const invoice = invoiceQuery.data ?? (!jobId || settledInvoice?.sourceId === jobId ? settledInvoice : undefined);
  const createInvoice = useMutation({
    mutationFn: (sourceId: string) => createSettlementInvoice(sourceId, token),
    onSuccess: (result) => queryClient.setQueryData(['finance', 'service-invoice', userId, result.sourceId], result),
  });
  const collect = useMutation({
    mutationFn: (attempt: SettlementPayment) => recordSettlementPayment(attempt, token),
    onSuccess: async (result) => {
      sessionStorage.removeItem(storageKey);
      setPending(undefined);
      setAmount('');
      setSettledInvoice(result);
      setMessage(result.isCleared ? 'Finance đã ghi nhận thanh toán đủ.' : 'Finance đã ghi nhận khoản thu.');
      queryClient.setQueryData(['finance', 'service-invoice', userId, result.sourceId], result);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queueKey }),
        queryClient.invalidateQueries({ queryKey: ['staff-job-card-invoice', result.sourceId] }),
      ]);
    },
    onError: (error) => {
      if (error instanceof FinanceReceiptError && (error.status === 400 || error.status === 422
        || ['INVOICE_ALREADY_PAID', 'INVOICE_VOIDED', 'OVERPAYMENT_NOT_ALLOWED'].includes(error.code ?? ''))) {
        sessionStorage.removeItem(storageKey);
        setPending(undefined);
        void queryClient.invalidateQueries({ queryKey: invoiceKey });
      }
    },
  });
  const busy = createInvoice.isPending || collect.isPending;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setMessage('');
    const previous = pending ?? readAttempt(storageKey);
    if (previous) {
      collect.mutate(previous);
      return;
    }
    const value = amount.trim();
    if (!invoice || invoice.isCleared || invoice.status === 'VOIDED' || !/^\d{1,13}(\.\d{1,2})?$/.test(value)
      || Number(value) <= 0 || Number(value) > Number(invoice.remainingAmount)) {
      setMessage('Nhập số tiền dương và không vượt số tiền còn lại trên hóa đơn.');
      return;
    }
    try {
      const attempt = { invoiceId: invoice.invoiceId, key: crypto.randomUUID(), amount: value, paymentMethod: method };
      sessionStorage.setItem(storageKey, JSON.stringify(attempt));
      setPending(attempt);
      collect.mutate(attempt);
    } catch {
      setMessage('Không lưu được mã giao dịch. Kiểm tra lưu trữ phiên trước khi thu.');
    }
  }

  const error = invoiceQuery.error ?? createInvoice.error ?? collect.error;
  return (
    <div className="space-y-5">
      <PageHeader title="Quyết toán dịch vụ" sub="Chọn phiếu sửa chữa chờ thanh toán và ghi nhận khoản thu trên hóa đơn Finance." />
      <Card className="space-y-3 p-4">
        {queue.isPending && <p role="status">Đang tải phiếu chờ quyết toán…</p>}
        {queue.isError && <p role="alert">Không tải được hàng chờ Workshop. <Button variant="outline" onClick={() => void queue.refetch()}>Thử lại</Button></p>}
        {queue.data && (
          <DataTable rows={queue.data.items} rowKey={(row) => row.id} columns={[
            { key: 'job', header: 'Mã phiếu sửa chữa', render: (row) => row.jobCardNumber },
            { key: 'customer', header: 'Khách hàng', render: (row) => row.customerName ?? '—' },
            { key: 'vin', header: 'VIN', render: (row) => row.vin },
            { key: 'select', header: 'Thao tác', render: (row) => <Button size="sm" variant="outline" disabled={busy || Boolean(pending)} onClick={() => {
              setJobId(row.id);
              setAmount('');
              setMessage('');
              createInvoice.reset();
              collect.reset();
            }}>Mở quyết toán</Button> },
          ]} empty={<p className="text-sm text-muted">Không có phiếu chờ quyết toán.</p>} />
        )}
        {(page > 0 || queue.data?.hasNext) && <div className="flex items-center justify-end gap-2">
          <Button size="sm" variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>Trang trước</Button>
          <span>Trang {page + 1}</span>
          <Button size="sm" variant="outline" disabled={!queue.data?.hasNext} onClick={() => setPage(page + 1)}>Trang sau</Button>
        </div>}
      </Card>

      {(jobId || pending || invoice) && <Card className="space-y-3 p-5">
        {invoiceQuery.isFetching && <p role="status">Đang tra cứu hóa đơn Finance…</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error.message}{invoiceQuery.isError && (
          <> <Button size="sm" variant="outline" onClick={() => void invoiceQuery.refetch()}>Thử lại</Button></>
        )}</p>}
        {jobId && invoiceQuery.data === null && !pending && !invoiceQuery.isFetching && (
          <Button type="button" disabled={busy} onClick={() => createInvoice.mutate(jobId)}>
            {createInvoice.isPending ? 'Đang lập hóa đơn…' : 'Lập hóa đơn Finance'}
          </Button>
        )}
        {invoice && (
          <div className="space-y-1 text-sm">
            <h2 className="font-bold">Hóa đơn {invoice.invoiceNumber}</h2>
            <p>Tổng tiền {formatVND(Number(invoice.finalAmount))} · Đã thu {formatVND(Number(invoice.paidAmount))} · Còn lại {formatVND(Number(invoice.remainingAmount))}</p>
            <p>{invoice.isCleared ? 'Đã quyết toán' : invoice.status === 'VOIDED' ? 'Hóa đơn đã hủy' : 'Còn phải thu'}</p>
          </div>
        )}
        {(pending || (invoice && !invoice.isCleared && invoice.status !== 'VOIDED' && Number(invoice.remainingAmount) > 0)) && (
          <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
            {pending ? <p role="status">Đang chờ kết quả khoản thu {formatVND(Number(pending.amount))}.</p> : <>
              <label className="block text-sm">Số tiền thực nhận (VND)
                <input className="block rounded-lg border border-line p-2" inputMode="decimal" value={amount} disabled={busy}
                  onChange={(event) => setAmount(event.target.value.replace(',', '.'))} />
              </label>
              <label className="block text-sm">Phương thức
                <select className="block rounded-lg border border-line p-2" value={method} disabled={busy}
                  onChange={(event) => setMethod(event.target.value as ReceiptMethod)}>
                  {Object.entries(RECEIPT_METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </>}
            <Button type="submit" disabled={busy || (!pending && invoiceQuery.isError)}>
              {pending && !collect.isPending ? 'Kiểm tra lại giao dịch' : collect.isPending ? 'Đang ghi nhận…' : 'Ghi nhận thu tiền dịch vụ'}
            </Button>
          </form>
        )}
        {message && <p role="status">{message}</p>}
      </Card>}
    </div>
  );
}
