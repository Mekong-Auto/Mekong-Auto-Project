import { useEffect, useRef, useState, type FormEvent } from 'react';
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
  FinanceRegistrationExpenseError,
  formatRegistrationMoney,
  getRegistrationExpenseFinanceSummary,
  listRegistrationExpenses,
  recordRegistrationExpenseEntry,
  syncRegistrationExpenseFinance,
  type RegistrationEntryType,
  type RegistrationExpenseAttempt,
  type RegistrationExpenseEntryTransaction,
} from '@mekong/sales/features/services/registration-expenses';
import {
  FinanceReceiptError,
  getContractReceiptSummary,
  getSalesReceipt,
  recordSalesReceipt,
  syncContractBalance,
  syncSalesReceipt,
  type ContractBalanceSync,
  type ContractReceiptSummary,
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

type CashierTab = ReceiptKind | 'registration-collect' | 'registration-spent';

function resolveTab(raw: string | null): CashierTab {
  if (raw === 'payment' || raw === 'registration-collect' || raw === 'registration-spent') return raw;
  return 'deposit';
}

function sameMoney(a: number | string | null | undefined, b: number | string | null | undefined): boolean {
  if (a == null || b == null) return false;
  const na = Number(a);
  const nb = Number(b);
  return Number.isFinite(na) && Number.isFinite(nb) && Math.round(na * 100) === Math.round(nb * 100);
}

function CashierForm({ userId, token }: { userId: string; token: string }) {
  const [params, setParams] = useSearchParams();
  const tab = resolveTab(params.get('kind'));
  const sourceId = params.get('source') ?? '';
  const onSelectTab = (nextTab: CashierTab, nextSource = '') =>
    setParams(nextSource ? { kind: nextTab, source: nextSource } : { kind: nextTab }, { replace: true });

  if (tab === 'registration-collect' || tab === 'registration-spent') {
    return (
      <RegistrationExpenseCashierPanel
        userId={userId}
        token={token}
        tab={tab}
        sourceId={sourceId}
        onSelectTab={onSelectTab}
      />
    );
  }
  return (
    <VehicleCashierPanel
      userId={userId}
      token={token}
      kind={tab}
      sourceId={sourceId}
      onSelectTab={onSelectTab}
    />
  );
}

function VehicleCashierPanel({
  userId,
  token,
  kind,
  sourceId,
  onSelectTab,
}: {
  userId: string;
  token: string;
  kind: ReceiptKind;
  sourceId: string;
  onSelectTab: (nextTab: CashierTab, source?: string) => void;
}) {
  const storageKey = `sales-cashier:pending:${userId}`;
  const [pending, setPending] = useState<PendingReceipt>(() => readPending(storageKey));
  const [receipt, setReceipt] = useState<SalesReceipt | undefined>(() => pending.receipt);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ReceiptMethod>('BANK_TRANSFER');
  const [lookupId, setLookupId] = useState('');
  const [formError, setFormError] = useState('');
  const [syncedBalance, setSyncedBalance] = useState<ContractBalanceSync | null>(null);
  const [receiptSummary, setReceiptSummary] = useState<ContractReceiptSummary | null>(null);
  const [summaryError, setSummaryError] = useState('');
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState('');
  const contextSeqRef = useRef(0);
  const activeContextRef = useRef({ userId, sourceId, kind });
  activeContextRef.current = { userId, sourceId, kind };

  useEffect(() => {
    contextSeqRef.current += 1;
    setSyncedBalance(null);
    setReceiptSummary(null);
    setSummaryError('');
  }, [userId, sourceId, kind]);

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
            paidAmount: null as number | null,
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
            paidAmount: Number(row.paidAmount),
            remaining: contractBalance(row),
          }));
  const selected = options.find((option) => option.id === sourceId);
  const activeBalance =
    kind === 'payment' && selected && syncedBalance?.contractId === selected.id
      ? syncedBalance
      : null;
  const activeSummary =
    kind === 'payment' && selected && receiptSummary?.contractId === selected.id
      ? receiptSummary
      : null;
  const effectiveRemaining =
    selected == null
      ? null
      : activeBalance?.syncStatus === 'APPLIED' && selected.totalPrice != null
        ? Math.max(0, selected.totalPrice - Number(activeBalance.financeConfirmedPaidAmount))
        : activeBalance?.syncStatus === 'PENDING' && selected.totalPrice != null
          ? Math.max(0, selected.totalPrice - Number(activeBalance.salesConfirmedPaidAmount))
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
    setReceiptSummary(null);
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
            'SALES_RECEIPT_PENDING_SYNC',
            'SALES_DEPOSIT_ALREADY_RECORDED',
            'SALES_DEPOSIT_NOT_PENDING',
          ].includes(failure.code ?? ''))
      ) {
        remember({});
        setSyncedBalance(null);
        setReceiptSummary(null);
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
  const summaryCheck = useMutation({
    mutationFn: async (vars: { contractId: string; userId: string; seq: number }) =>
      getContractReceiptSummary(vars.contractId, token),
    onSuccess: (summary, vars) => {
      if (
        vars.seq !== contextSeqRef.current ||
        vars.userId !== activeContextRef.current.userId ||
        vars.contractId !== activeContextRef.current.sourceId
      ) {
        return;
      }
      if (summary.contractId !== vars.contractId) {
        setReceiptSummary(null);
        setSummaryError('Kết quả tổng hợp phiếu thu sai hợp đồng.');
        return;
      }
      setReceiptSummary(summary);
      setSummaryError('');
      setFormError('');
    },
    onError: (err, vars) => {
      if (
        vars.seq !== contextSeqRef.current ||
        vars.userId !== activeContextRef.current.userId ||
        vars.contractId !== activeContextRef.current.sourceId
      ) {
        return;
      }
      setReceiptSummary(null);
      setSummaryError(
        err instanceof Error && err.message
          ? err.message
          : 'Không kiểm tra được tổng hợp phiếu thu. Vui lòng kiểm tra lại.',
      );
    },
  });
  const balanceSync = useMutation({
    mutationFn: async (vars: { contractId: string; userId: string; seq: number }) =>
      syncContractBalance(vars.contractId, token),
    onSuccess: async (balance, vars) => {
      if (
        vars.seq !== contextSeqRef.current ||
        vars.userId !== activeContextRef.current.userId ||
        vars.contractId !== activeContextRef.current.sourceId
      ) {
        return;
      }
      if (balance.contractId !== vars.contractId) {
        setSyncedBalance(null);
        setSummaryError('Kết quả đối soát số dư sai hợp đồng.');
        return;
      }
      setSyncedBalance(balance);
      setFormError('');
      if (balance.syncStatus === 'APPLIED') {
        await queryClient.invalidateQueries({ queryKey: ['sales', 'contracts'] });
        if (
          vars.seq === contextSeqRef.current &&
          vars.userId === activeContextRef.current.userId &&
          vars.contractId === activeContextRef.current.sourceId
        ) {
          summaryCheck.mutate({ contractId: vars.contractId, userId: vars.userId, seq: vars.seq });
        }
      }
    },
    onError: (_err, vars) => {
      if (
        vars.seq !== contextSeqRef.current ||
        vars.userId !== activeContextRef.current.userId ||
        vars.contractId !== activeContextRef.current.sourceId
      ) {
        return;
      }
      setSyncedBalance(null);
    },
  });
  const busy =
    record.isPending ||
    sync.isPending ||
    lookup.isPending ||
    balanceSync.isPending ||
    summaryCheck.isPending;
  const unresolved = Boolean(pending.attempt || pending.receipt);
  const balanceSummaryMismatch =
    activeBalance?.syncStatus === 'APPLIED' &&
    activeSummary?.syncStatus === 'APPLIED' &&
    (!sameMoney(activeBalance.financeConfirmedPaidAmount, activeSummary.financeConfirmedPaidAmount) ||
      !sameMoney(activeBalance.salesConfirmedPaidAmount, activeSummary.salesConfirmedPaidAmount));
  const summaryReady =
    activeSummary != null &&
    activeSummary.syncStatus === 'APPLIED' &&
    activeSummary.pendingCount === 0;
  const balanceBlocked =
    kind === 'payment' &&
    !pending.attempt &&
    (busy ||
      Boolean(summaryError) ||
      activeBalance?.syncStatus !== 'APPLIED' ||
      !summaryReady ||
      balanceSummaryMismatch);
  const failure =
    record.error ?? sync.error ?? lookup.error ?? balanceSync.error ?? summaryCheck.error;

  function selectSource(nextKind: ReceiptKind, id = '') {
    setFilter('');
    setAmount('');
    setFormError('');
    setSyncedBalance(null);
    setReceiptSummary(null);
    balanceSync.reset();
    summaryCheck.reset();
    record.reset();
    onSelectTab(nextKind, id);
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
          <Button
            variant="outline"
            disabled={busy || unresolved}
            onClick={() => onSelectTab('registration-collect')}
          >
            Thu hộ đăng ký
          </Button>
          <Button
            variant="outline"
            disabled={busy || unresolved}
            onClick={() => onSelectTab('registration-spent')}
          >
            Chi thực tế đăng ký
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
                          Số dư đã đối soát: {formatVND(Number(activeBalance.financeConfirmedPaidAmount))}{' '}
                          đã ghi nhận · Còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      ) : activeBalance?.syncStatus === 'PENDING' ? (
                        <>
                          Đang chờ đồng bộ · Theo ghi nhận của Sales: đã thu{' '}
                          <strong>{formatVND(Number(activeBalance.salesConfirmedPaidAmount))}</strong>, còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      ) : (
                        <>
                          Chưa có số dư Finance đã đối soát · Theo ghi nhận của Sales: đã thu{' '}
                          <strong>{formatVND(selected.paidAmount ?? 0)}</strong>, còn lại{' '}
                          <strong>{formatVND(effectiveRemaining ?? 0)}</strong>.
                        </>
                      )}{' '}
                      <Link className="underline" to={`/staff/sales/contracts/${selected.id}`}>
                        Xem hợp đồng
                      </Link>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy || sourceQuery.isError}
                        onClick={() =>
                          summaryCheck.mutate({
                            contractId: selected.id,
                            userId,
                            seq: contextSeqRef.current,
                          })
                        }
                      >
                        {summaryCheck.isPending ? 'Đang kiểm tra…' : 'Kiểm tra phiếu thu'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy || sourceQuery.isError}
                        onClick={() =>
                          balanceSync.mutate({
                            contractId: selected.id,
                            userId,
                            seq: contextSeqRef.current,
                          })
                        }
                      >
                        {balanceSync.isPending ? 'Đang đối soát…' : 'Đối soát số dư'}
                      </Button>
                    </div>
                  </div>
                  {activeSummary && (
                    <p role="status" className="text-ink-2">
                      Tổng hợp phiếu thu ({activeSummary.syncStatus}): {activeSummary.receiptCount} phiếu ·{' '}
                      {activeSummary.pendingCount} chờ đồng bộ · Finance xác nhận{' '}
                      {formatVND(Number(activeSummary.financeConfirmedPaidAmount))} · Sales ghi nhận{' '}
                      {formatVND(Number(activeSummary.salesConfirmedPaidAmount))}.
                    </p>
                  )}
                  {(summaryError ||
                    balanceSummaryMismatch ||
                    (activeSummary &&
                      (activeSummary.syncStatus !== 'APPLIED' || activeSummary.pendingCount > 0))) && (
                    <p role="status" className="text-amber-800">
                      {summaryError
                        ? `Không kiểm tra được tổng hợp phiếu thu (${summaryError}). Khóa ghi khoản thu mới; vui lòng bấm Kiểm tra phiếu thu lại.`
                        : balanceSummaryMismatch
                          ? 'Số dư đã đối soát và tổng hợp phiếu thu không khớp số tiền. Khóa ghi khoản thu mới; vui lòng bấm Đối soát số dư lại.'
                          : `Khóa ghi khoản thu mới vì tổng hợp phiếu thu đang ở trạng thái ${activeSummary?.syncStatus} (${activeSummary?.pendingCount ?? 0} phiếu chờ đồng bộ).`}
                    </p>
                  )}
                  {activeBalance?.syncStatus === 'PENDING' && (
                    <p role="status" className="text-amber-800">
                      Đang chờ đồng bộ (PENDING) — Theo ghi nhận của Finance:{' '}
                      {formatVND(Number(activeBalance.financeConfirmedPaidAmount))}; Theo ghi nhận của Sales:{' '}
                      {formatVND(Number(activeBalance.salesConfirmedPaidAmount))}. Khóa ghi khoản thu mới;
                      vẫn có thể kiểm tra lại giao dịch cũ.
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

interface PendingRegEntry {
  attempt?: RegistrationExpenseAttempt;
  transaction?: RegistrationExpenseEntryTransaction;
}

function readPendingReg(key: string): PendingRegEntry {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as PendingRegEntry;
  } catch {
    return {};
  }
}

function RegistrationExpenseCashierPanel({
  userId,
  token,
  tab,
  sourceId,
  onSelectTab,
}: {
  userId: string;
  token: string;
  tab: 'registration-collect' | 'registration-spent';
  sourceId: string;
  onSelectTab: (nextTab: CashierTab, source?: string) => void;
}) {
  const entryType: RegistrationEntryType =
    tab === 'registration-collect' ? 'COLLECTION' : 'ACTUAL_SPENT';
  const storageKey = `sales-cashier:reg-pending:${userId}`;
  const [pending, setPending] = useState<PendingRegEntry>(() => readPendingReg(storageKey));
  const [lastTx, setLastTx] = useState<RegistrationExpenseEntryTransaction | undefined>(
    () => pending.transaction,
  );
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<ReceiptMethod>('BANK_TRANSFER');
  const [referenceDocNo, setReferenceDocNo] = useState('');
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState('');
  const [formError, setFormError] = useState('');
  const queryClient = useQueryClient();

  function remember(value: PendingRegEntry) {
    sessionStorage.setItem(storageKey, JSON.stringify(value));
    setPending(value);
  }

  const casesQuery = useQuery({
    queryKey: ['sales', 'registration-expenses', 'cashier', userId],
    queryFn: () => listRegistrationExpenses(token),
  });
  const cases = (casesQuery.data ?? []).filter((row) => row.status !== 'CANCELLED');
  const selected = cases.find((row) => row.id === sourceId);
  const visible = cases.filter(
    (row) =>
      row === selected ||
      `${row.caseCode} ${row.contractId}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );

  const activeId = pending.attempt?.registrationExpenseId ?? pending.transaction?.registrationExpenseId ?? selected?.id ?? '';
  const summaryQuery = useQuery({
    queryKey: ['finance', 'registration-expense', activeId],
    enabled: Boolean(activeId),
    retry: false,
    queryFn: () => getRegistrationExpenseFinanceSummary(activeId, token),
  });

  async function refreshAfterMutation(registrationExpenseId: string, contractId: string) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['finance', 'registration-expense', registrationExpenseId] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'registration-expense', contractId] }),
      queryClient.invalidateQueries({ queryKey: ['sales', 'registration-expenses'] }),
    ]);
  }

  const recordMutation = useMutation({
    mutationFn: (attempt: RegistrationExpenseAttempt) => recordRegistrationExpenseEntry(attempt, token),
    onSuccess: async (tx) => {
      remember(tx.syncStatus === 'PENDING' ? { transaction: tx } : {});
      setLastTx(tx);
      if (tx.syncStatus === 'APPLIED') {
        setAmount('');
        setReferenceDocNo('');
        setNote('');
      }
      await refreshAfterMutation(tx.registrationExpenseId, tx.contractId);
    },
    onError: (err) => {
      if (err instanceof FinanceRegistrationExpenseError && [400, 422].includes(err.status)) {
        remember({});
      }
    },
  });

  const syncMutation = useMutation({
    mutationFn: (id: string) => syncRegistrationExpenseFinance(id, token),
    onSuccess: async (summary) => {
      remember({});
      setLastTx(undefined);
      await refreshAfterMutation(summary.registrationExpenseId, summary.contractId);
    },
  });

  const busy = recordMutation.isPending || syncMutation.isPending;
  const unresolved = Boolean(pending.attempt || pending.transaction);
  const failure = recordMutation.error ?? syncMutation.error;
  const summary = summaryQuery.data;
  const actualSpent = summary ? summary.totalActualSpent : selected?.totalActualSpent;
  const differenceAmount =
    actualSpent === null || actualSpent === undefined
      ? null
      : (summary?.differenceAmount ?? selected?.refundOrSupplementAmount ?? null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || pending.transaction) return;
    setFormError('');
    const previousAttempt = pending.attempt ?? readPendingReg(storageKey).attempt;
    if (previousAttempt) {
      recordMutation.mutate(previousAttempt);
      return;
    }
    const submittedAmount = amount.trim();
    if (!selected || casesQuery.isError || !/^\d{1,13}(\.\d{1,2})?$/.test(submittedAmount) || Number(submittedAmount) <= 0) {
      setFormError('Chọn hồ sơ chi phí đăng ký và nhập số tiền dương hợp lệ.');
      return;
    }
    const attempt: RegistrationExpenseAttempt = {
      registrationExpenseId: selected.id,
      contractId: selected.contractId,
      entryType,
      key: globalThis.crypto.randomUUID(),
      amount: submittedAmount,
      paymentMethod: method,
      referenceDocNo: referenceDocNo.trim() || undefined,
      note: note.trim() || undefined,
    };
    remember({ attempt });
    setLastTx(undefined);
    recordMutation.mutate(attempt);
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Thu tiền bán xe"
        sub="Ghi nhận cọc giữ VIN, thanh toán hợp đồng và thu hộ / chi thực tế chi phí đăng ký."
      />
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || unresolved} onClick={() => onSelectTab('deposit')}>
            Thu cọc giữ VIN
          </Button>
          <Button variant="outline" disabled={busy || unresolved} onClick={() => onSelectTab('payment')}>
            Thu tiền hợp đồng
          </Button>
          <Button
            variant={tab === 'registration-collect' ? 'primary' : 'outline'}
            disabled={busy || unresolved}
            onClick={() => onSelectTab('registration-collect', sourceId)}
          >
            Thu hộ đăng ký
          </Button>
          <Button
            variant={tab === 'registration-spent' ? 'primary' : 'outline'}
            disabled={busy || unresolved}
            onClick={() => onSelectTab('registration-spent', sourceId)}
          >
            Chi thực tế đăng ký
          </Button>
        </div>

        {!unresolved && (
          <>
            <label className="block space-y-1 text-sm">
              Tìm mã hồ sơ đăng ký hoặc hợp đồng
              <input
                className={inputClass}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
            {casesQuery.isPending && <p role="status">Đang tải hồ sơ chi phí đăng ký…</p>}
            {casesQuery.isError && (
              <p role="alert">
                Không tải được hồ sơ chi phí đăng ký.{' '}
                <Button variant="outline" size="sm" onClick={() => void casesQuery.refetch()}>
                  Thử lại
                </Button>
              </p>
            )}
          </>
        )}

        <form className="space-y-4" onSubmit={submit}>
          {!unresolved && (
            <label className="block space-y-1 text-sm">
              Hồ sơ chi phí đăng ký
              <select
                className={inputClass}
                value={selected?.id ?? ''}
                disabled={busy || casesQuery.isError}
                onChange={(event) => onSelectTab(tab, event.target.value)}
              >
                <option value="">Chọn hồ sơ</option>
                {visible.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.caseCode} · Hợp đồng {row.contractId}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(selected || summary) && (
            <div className="space-y-2 rounded-lg bg-mist-2 p-3 text-sm">
              {summaryQuery.isPending && <p role="status" className="text-xs text-muted">Đang tải số liệu từ Finance…</p>}
              {summaryQuery.isError && (
                <p role="alert" className="text-xs text-amber-800">
                  Chưa lấy được tóm tắt từ Finance ({summaryQuery.error.message}).
                </p>
              )}
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <p>Dự toán <strong>{formatVND(Number(summary?.estimatedTotal ?? selected?.estimatedTotal ?? 0))}</strong></p>
                <p>Đã thu hộ <strong>{formatVND(Number(summary?.totalCollected ?? selected?.totalCollected ?? 0))}</strong></p>
                <p>Chi thực tế <strong>{formatRegistrationMoney(actualSpent)}</strong></p>
                <p>Chênh lệch <strong>{formatRegistrationMoney(differenceAmount)}</strong></p>
              </div>
            </div>
          )}

          {!unresolved && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">
                Số tiền {entryType === 'COLLECTION' ? 'thu hộ' : 'chi thực tế'} (VND)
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
              <label className="block space-y-1 text-sm">
                Số chứng từ tham chiếu
                <input
                  className={inputClass}
                  value={referenceDocNo}
                  disabled={busy}
                  onChange={(event) => setReferenceDocNo(event.target.value)}
                />
              </label>
              <label className="block space-y-1 text-sm">
                Ghi chú
                <input
                  className={inputClass}
                  value={note}
                  disabled={busy}
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
            </div>
          )}

          {pending.attempt && (
            <p role="status">
              Đang chờ kết quả ghi nhận {formatVND(Number(pending.attempt.amount))}. Gửi lại sẽ sử
              dụng mã giao dịch đã lưu.
            </p>
          )}
          {!pending.transaction && (
            <Button
              type="submit"
              disabled={busy || (!pending.attempt && (!selected || casesQuery.isError))}
            >
              {recordMutation.isPending
                ? 'Đang ghi nhận…'
                : pending.attempt
                  ? 'Kiểm tra lại giao dịch'
                  : entryType === 'COLLECTION'
                    ? 'Ghi nhận thu hộ'
                    : 'Ghi nhận chi thực tế'}
            </Button>
          )}
        </form>

        {(formError || failure) && (
          <p role="alert" className="text-sm text-red-700">
            {formError || failure?.message}
          </p>
        )}

        {lastTx && (
          <div role="status" className="space-y-2 rounded-lg bg-mist-2 p-3 text-sm">
            <p>
              <strong>{formatVND(Number(lastTx.amount))}</strong> · Giao dịch {lastTx.transactionId}
            </p>
            <p>
              {lastTx.syncStatus === 'APPLIED'
                ? 'Finance đã ghi nhận và Sales đã cập nhật hồ sơ chi phí đăng ký.'
                : 'Finance đã ghi nhận. Sales đang chờ đồng bộ.'}
            </p>
            {lastTx.syncStatus === 'PENDING' && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => syncMutation.mutate(lastTx.registrationExpenseId)}
              >
                {syncMutation.isPending ? 'Đang đồng bộ…' : 'Đồng bộ lại chi phí đăng ký'}
              </Button>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
