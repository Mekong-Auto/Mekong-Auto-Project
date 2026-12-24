import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@mekong/auth';
import { Button, Card, PageHeader, formatVND } from '@mekong/ui';
import {
  contractBalance,
  listAllContracts,
  listAllVinReservations,
} from '@mekong/sales/features/services/contracts';
import {
  FinanceReceiptError,
  getSalesReceipt,
  recordSalesReceipt,
  syncContractBalance,
  syncSalesReceipt,
  type ContractBalanceSync,
  type ReceiptAttempt,
  type ReceiptKind,
  type ReceiptMethod,
  type SalesReceipt,
} from '../../features/finance/sales-receipts';

const METHODS: Record<ReceiptMethod, string> = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  POS: 'Quẹt thẻ POS',
  CREDIT: 'Tín dụng',
};
const inputClass =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink disabled:bg-mist-2';

interface PendingReceipt {
  attempt?: ReceiptAttempt;
  receipt?: SalesReceipt;
}

function readPending(key: string): PendingReceipt {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as PendingReceipt;
  } catch {
    return {};
  }
}

export function SalesCashierPage() {
  const { session, user } = useAuth();
  const token = session?.accessToken;
  const isCashier =
    user?.roles?.some((role) => role.replace(/^ROLE_/, '') === 'FINANCE_CASHIER') ?? false;
  if (!token || token.startsWith('demo.') || !user?.id || !isCashier) {
    return (
      <p role="status" className="p-5">
        Chỉ tài khoản FINANCE_CASHIER mới được phép ghi nhận tiền bán xe.
      </p>
    );
  }
  return <CashierForm key={user.id} userId={user.id} token={token} />;
}

function CashierForm({ userId, token }: { userId: string; token: string }) {
  const [params, setParams] = useSearchParams();
  const kind: ReceiptKind = params.get('kind') === 'payment' ? 'payment' : 'deposit';
  const sourceId = params.get('source') ?? '';
  const storageKey = `sales-cashier:pending:${userId}`;
  const [pending, setPending] = useState<PendingReceipt>(() => readPending(storageKey));
  const [receipt, setReceipt] = useState<SalesReceipt | undefined>(() => pending.receipt);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ReceiptMethod>('BANK_TRANSFER');
  const [lookupId, setLookupId] = useState('');
  const [formError, setFormError] = useState('');
  const [syncedBalance, setSyncedBalance] = useState<ContractBalanceSync | null>(null);
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState('');

  function remember(value: PendingReceipt) {
    sessionStorage.setItem(storageKey, JSON.stringify(value));
    setPending(value);
  }

  const deposits = useQuery({
    queryKey: ['sales', 'vin-reservations', 'cashier', userId],
    queryFn: () => listAllVinReservations(token, { status: 'PENDING_DEPOSIT', expired: false }),
    enabled: kind === 'deposit',
  });
  const contracts = useQuery({
    queryKey: ['sales', 'contracts', 'cashier', userId],
    queryFn: () => listAllContracts(token),
    enabled: kind === 'payment',
  });
  const sourceQuery = kind === 'deposit' ? deposits : contracts;
  const options =
    kind === 'deposit'
      ? (deposits.data ?? [])
          .filter((row) => !row.depositId && Date.parse(row.expiresAt) > Date.now())
          .map((row) => ({
            id: row.id,
            label: row.vin,
            ref: row.id,
            totalPrice: null as number | null,
            remaining: null as number | null,
          }))
      : (contracts.data ?? [])
          .filter(
            (row) =>
              row.reservationId &&
              row.contractStatus !== 'CANCELLED' &&
              Number(row.totalPrice) > Number(row.paidAmount),
          )
          .map((row) => ({
            id: row.id,
            label: row.contractNumber,
            ref: row.vin,
            totalPrice: Number(row.totalPrice),
            remaining: contractBalance(row),
          }));
  const selected = options.find((option) => option.id === sourceId);
  const activeBalance =
    kind === 'payment' && selected && syncedBalance?.contractId === selected.id
      ? syncedBalance
      : null;
  const effectiveRemaining =
    selected == null
      ? null
      : activeBalance?.syncStatus === 'APPLIED' && selected.totalPrice != null
        ? Math.max(0, selected.totalPrice - Number(activeBalance.financeConfirmedPaidAmount))
        : selected.remaining;
  const visible = options.filter(
    (option) =>
      option === selected ||
      `${option.label} ${option.ref}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );

  async function updateReceipt(value: SalesReceipt) {
    remember(value.syncStatus === 'PENDING' ? { receipt: value } : {});
    setReceipt(value);
    if (value.syncStatus !== 'APPLIED') return;
    setAmount('');
    setSyncedBalance(null);
    await Promise.all(
      [
        'contracts',
        'contract',
        'contract-candidates',
        'vin-reservations',
        'vin-inventory',
        'personal-report',
      ].map((key) => queryClient.invalidateQueries({ queryKey: ['sales', key] })),
    );
  }
  const record = useMutation({
    mutationFn: (attempt: ReceiptAttempt) => recordSalesReceipt(attempt, token),
    onSuccess: updateReceipt,
    onError: (failure) => {
      if (
        failure instanceof FinanceReceiptError &&
        ([400, 422].includes(failure.status) ||
          [
            'OVERPAYMENT_NOT_ALLOWED',
            'SALES_RECONCILIATION_REQUIRED',
            'SALES_DEPOSIT_ALREADY_RECORDED',
            'SALES_DEPOSIT_NOT_PENDING',
          ].includes(failure.code ?? ''))
      ) {
        remember({});
        setSyncedBalance(null);
        void queryClient.invalidateQueries({ queryKey: ['sales'] });
      }
    },
  });
  const sync = useMutation({
    mutationFn: (id: string) => syncSalesReceipt(id, token),
    onSuccess: updateReceipt,
  });
  const lookup = useMutation({
    mutationFn: (id: string) => getSalesReceipt(id, token),
    onSuccess: (found) => {
      if (found.syncStatus === 'PENDING') remember({ receipt: found });
      setReceipt(found);
    },
  });
  const balanceSync = useMutation({
    mutationFn: (contractId: string) => syncContractBalance(contractId, token),
    onSuccess: async (balance) => {
      setSyncedBalance(balance);
      setFormError('');
      if (balance.syncStatus === 'APPLIED') {
        await queryClient.invalidateQueries({ queryKey: ['sales', 'contracts'] });
      }
    },
    onError: () => {
      setSyncedBalance(null);
    },
  });
  const busy = record.isPending || sync.isPending || lookup.isPending || balanceSync.isPending;
  const unresolved = Boolean(pending.attempt || pending.receipt);
  const balanceBlocked =
    kind === 'payment' && !pending.attempt && activeBalance?.syncStatus !== 'APPLIED';
  const failure = record.error ?? sync.error ?? lookup.error ?? balanceSync.error;

  function selectSource(nextKind: ReceiptKind, id = '') {
    setFilter('');
    setAmount('');
    setFormError('');
    setSyncedBalance(null);
    balanceSync.reset();
    record.reset();
    setParams(id ? { kind: nextKind, source: id } : { kind: nextKind }, { replace: true });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || pending.receipt) return;
    setFormError('');
    const previousAttempt = pending.attempt ?? readPending(storageKey).attempt;
    if (previousAttempt) {
      record.mutate(previousAttempt);
      return;
    }
    if (balanceBlocked) {
      setFormError('Vui lòng đối soát số dư đạt trạng thái APPLIED trước khi ghi nhận khoản thu.');
      return;
    }
    const submittedAmount = amount.trim();
    if (
      !selected ||
      sourceQuery.isError ||
      !/^\d{1,13}(\.\d{1,2})?$/.test(submittedAmount) ||
      Number(submittedAmount) <= 0 ||
      (effectiveRemaining !== null && Number(submittedAmount) > effectiveRemaining)
    ) {
      setFormError('Chọn hồ sơ và nhập số tiền dương, không vượt số tiền còn lại trên hợp đồng.');
      return;
    }
    try {
      const attempt = {
        kind,
        sourceId,
        key: globalThis.crypto.randomUUID(),
        amount: submittedAmount,
        paymentMethod: method,
      };
      remember({ attempt });
      setReceipt(undefined);
      record.mutate(attempt);
    } catch {
      setFormError(
        'Không thể tạo và lưu mã giao dịch. Kiểm tra kết nối HTTPS và lưu trữ phiên của trình duyệt.',
      );
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Thu tiền bán xe"
        sub="Ghi nhận cọc giữ VIN và thanh toán hợp đồng qua Finance."
      />
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap gap-2">
          <Button
            variant={kind === 'deposit' ? 'primary' : 'outline'}
            disabled={busy || unresolved}
            onClick={() => selectSource('deposit')}
          >
            Thu cọc giữ VIN
          </Button>
          <Button
            variant={kind === 'payment' ? 'primary' : 'outline'}
            disabled={busy || unresolved}
            onClick={() => selectSource('payment')}
          >
            Thu tiền hợp đồng
          </Button>
        </div>
        {!unresolved && (
          <>
            <label className="block space-y-1 text-sm">
              Tìm VIN hoặc mã hợp đồng
              <input
                className={inputClass}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
            {sourceQuery.isPending && <p role="status">Đang tải hồ sơ Sales…</p>}
            {sourceQuery.isError && (
              <p role="alert">
                Không tải được hồ sơ.{' '}
                <Button variant="outline" size="sm" onClick={() => void sourceQuery.refetch()}>
                  Thử lại
                </Button>
              </p>
            )}
          </>
        )}
        <form className="space-y-4" onSubmit={submit}>
          {!unresolved && (
            <>
              <label className="block space-y-1 text-sm">
                {kind === 'deposit' ? 'Lượt giữ VIN' : 'Hợp đồng còn phải thu'}
                <select
                  className={inputClass}
                  value={selected?.id ?? ''}
                  disabled={busy || sourceQuery.isError}
                  onChange={(event) => selectSource(kind, event.target.value)}
                >
                  <option value="">Chọn hồ sơ</option>
                  {visible.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label} · {option.ref}
                    </option>
                  ))}
                </select>
              </label>
              {selected && kind === 'payment' && (
                <div className="space-y-2 rounded-lg bg-mist-2 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                      {activeBalance?.syncStatus === 'APPLIED' ? (
                        <>
                          Finance đã đối soát ({formatVND(Number(activeBalance.financeConfirmedPaidAmount))}{' '}
                          đã ghi nhận) · Còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      ) : activeBalance?.syncStatus === 'PENDING' ? (
                        <>
                          Chưa đối soát xong số dư · Sales ghi nhận còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      ) : (
                        <>
                          Chưa đối soát số dư · Sales ghi nhận còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      )}{' '}
                      <Link className="underline" to={`/staff/sales/contracts/${selected.id}`}>
                        Xem hợp đồng
                      </Link>
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy || sourceQuery.isError}
                      onClick={() => balanceSync.mutate(selected.id)}
                    >
                      {balanceSync.isPending ? 'Đang đối soát…' : 'Đối soát số dư'}
                    </Button>
                  </div>
                  {activeBalance?.syncStatus === 'PENDING' && (
                    <p role="status" className="text-amber-800">
                      Đối soát số dư đang PENDING (Finance đã ghi nhận{' '}
                      {formatVND(Number(activeBalance.financeConfirmedPaidAmount))}, Sales{' '}
                      {formatVND(Number(activeBalance.salesConfirmedPaidAmount))}). Chặn thu cho đến khi
                      đồng bộ hoàn tất.
                    </p>
                  )}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-sm">
                  Số tiền thực nhận (VND)
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    value={amount}
                    disabled={busy}
                    onChange={(event) => setAmount(event.target.value.replace(',', '.'))}
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  Phương thức
                  <select
                    className={inputClass}
                    value={method}
                    disabled={busy}
                    onChange={(event) => setMethod(event.target.value as ReceiptMethod)}
                  >
                    {Object.entries(METHODS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}
          {pending.attempt && (
            <p role="status">
              Đang chờ kết quả ghi nhận {formatVND(Number(pending.attempt.amount))}. Gửi lại sẽ sử
              dụng mã giao dịch đã lưu.
            </p>
          )}
          {!pending.receipt && (
            <Button
              type="submit"
              disabled={busy || balanceBlocked || (!pending.attempt && (!selected || sourceQuery.isError))}
            >
              {record.isPending
                ? 'Đang ghi nhận…'
                : pending.attempt
                  ? 'Kiểm tra lại giao dịch'
                  : 'Ghi nhận khoản thu'}
            </Button>
          )}
        </form>
        {(formError || failure) && (
          <p role="alert" className="text-sm text-red-700">
            {formError || failure?.message}
          </p>
        )}
        {receipt && (
          <div role="status" className="space-y-2 rounded-lg bg-mist-2 p-3 text-sm">
            <p>
              <strong>{formatVND(Number(receipt.amount))}</strong> · Phiếu {receipt.transactionId}
            </p>
            <p>
              {receipt.syncStatus === 'APPLIED'
                ? 'Finance đã ghi nhận và Sales đã cập nhật.'
                : 'Finance đã ghi nhận. Sales đang chờ đồng bộ.'}
            </p>
            {receipt.lastErrorCode && receipt.syncStatus === 'PENDING' && (
              <p>Mã đối soát: {receipt.lastErrorCode}</p>
            )}
            {receipt.syncStatus === 'PENDING' && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => sync.mutate(receipt.transactionId)}
              >
                {sync.isPending ? 'Đang đồng bộ…' : 'Đồng bộ lại phiếu thu'}
              </Button>
            )}
          </div>
        )}
      </Card>
      {!unresolved && (
        <Card className="p-5">
          <form
            className="flex flex-col items-start gap-2 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy && lookupId.trim()) lookup.mutate(lookupId.trim());
            }}
          >
            <label className="block w-full space-y-1 text-sm sm:max-w-md">
              Mã phiếu thu Finance
              <input
                className={inputClass}
                value={lookupId}
                onChange={(event) => setLookupId(event.target.value)}
              />
            </label>
            <Button type="submit" variant="outline" disabled={busy || !lookupId.trim()}>
              Tra cứu phiếu
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
